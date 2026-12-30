"""Immutable resume drafts and local text-based PDF export."""

import re
import unicodedata
from io import BytesIO
from pathlib import Path
from typing import Literal
from xml.sax.saxutils import escape

import reportlab
from fastapi import APIRouter, HTTPException, Response
from pydantic import ConfigDict, Field, model_validator
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate
from sqlalchemy import select

from app.db import Posting, ResumeVersion, Session
from app.matching import skills
from app.validation import InputModel

router = APIRouter(prefix="/api/v1/resumes")
fonts = Path(reportlab.__file__).parent / "fonts"
for face in ("Vera", "VeraBd"):
    pdfmetrics.registerFont(TTFont(face, str(fonts / f"{face}.ttf")))


class Content(InputModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    name: str = Field(min_length=1, max_length=100)
    headline: str = Field(max_length=180)
    contact: str = Field(max_length=1800)
    layout: Literal["Editorial", "Classic"]
    order: list[Literal["summary", "skills", "experience", "projects", "education"]]
    summary: str = Field(max_length=2000)
    skills: str = Field(max_length=6000)
    experience: str = Field(max_length=9000)
    projects: str = Field(max_length=28000)
    education: str = Field(max_length=6200)

    @model_validator(mode="after")
    def validate_sections(self):
        if len(set(self.order)) != 5 or len(self.order) != 5:
            raise ValueError("Include each section exactly once")
        if not any(getattr(self, key) for key in self.order):
            raise ValueError("Complete at least one section")
        return self


class Draft(InputModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    label: str = Field(min_length=1, max_length=100)
    parent: int | None = None
    target: int | None = None
    body: Content


@router.get("")
def versions():
    with Session() as db:
        return list(db.scalars(select(ResumeVersion).order_by(ResumeVersion.id.desc())))


@router.put("")
def save(draft: Draft):
    with Session.begin() as db:
        if draft.parent is not None and not db.get(ResumeVersion, draft.parent):
            raise HTTPException(404, "Missing parent version")
        if draft.target is not None and not db.get(Posting, draft.target):
            raise HTTPException(404, "Missing target job")
        row = ResumeVersion(**draft.model_dump())
        db.add(row)
        db.flush()
        return row


@router.put("/tailor/{number}")
def tailor(number: int, body: Content):
    with Session() as db:
        job = db.get(Posting, number)
        if not job:
            raise HTTPException(404, "Job unavailable")
        required = skills(job.description)

    def hits(line):
        return len(set(skills(line)).intersection(required))

    def sort_group(line):
        label, colon, values = line.partition(":")
        entries = (values if colon else line).split(",")
        if len(entries) < 2 or any(not item.strip() for item in entries):
            return line
        ordered = sorted(entries, key=hits, reverse=True)
        if ordered == entries:
            return line
        return (label + ": " if colon else "") + ", ".join(
            item.strip() for item in ordered
        )

    # Legacy drafts have no reliable project boundary. Keep them as one block.
    blocks = re.split(r"\r?\n(?:[ \t]*\r?\n)+", body.projects)
    ordered = sorted(blocks, key=hits, reverse=True)
    evidence = set(skills("\n".join(getattr(body, k) for k in body.order)))
    return {
        "matched": [s for s in required if s in evidence],
        "missing": [s for s in required if s not in evidence],
        "skills": "\n".join(sort_group(line) for line in body.skills.splitlines()),
        "projects": body.projects if ordered == blocks else "\n\n".join(ordered),
    }


def render(body: Content):
    output = BytesIO()
    document = SimpleDocTemplate(
        output,
        pagesize=A4,
        leftMargin=44,
        rightMargin=44,
        topMargin=42,
        bottomMargin=42,
        title=body.name,
    )
    editorial = body.layout == "Editorial"
    accent = "#116555" if editorial else "#202630"
    story = []

    def add(text, size, bold=False, heading=False, header=False):
        style = ParagraphStyle(
            "resume",
            fontName="VeraBd" if bold else "Vera",
            fontSize=size,
            leading=size * 1.43,
            textColor=accent if bold else "#232f38",
            spaceBefore=12 if heading else 0,
            spaceAfter=4,
            keepWithNext=heading,
            alignment=1 if header and not editorial else 0,
        )
        text = text.replace("₹", "INR ")
        glyphs = pdfmetrics.getFont(style.fontName).face.charToGlyph
        for char in text:
            if not char.isspace() and not glyphs.get(ord(char)):
                label = unicodedata.name(char, "unknown character")
                raise HTTPException(
                    422,
                    f"Studio font lacks {label} (U+{ord(char):04X}). Use an Overleaf template with a compatible font.",
                )
        for line in text.splitlines():
            if line.strip():
                story.append(Paragraph(escape(line), style))

    add(body.name, 24, True, header=True)
    add(body.headline, 12, header=True)
    add(body.contact, 9, header=True)
    for section in body.order:
        value = getattr(body, section)
        if value:
            add(section.upper() if editorial else section.title(), 11, True, True)
            add(value, 10)
    document.build(story)
    return output.getvalue()


@router.get("/{number}/pdf")
def download(number: int):
    with Session() as db:
        version = db.get(ResumeVersion, number)
        if not version:
            raise HTTPException(404, "Version unavailable")
        body = Content(**version.body)
    return Response(
        render(body),
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="Resume-v{number}.pdf"',
            "Cache-Control": "no-store",
        },
    )
