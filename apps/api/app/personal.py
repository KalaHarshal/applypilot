import os
from http.client import HTTPConnection
from http.client import HTTPException as TransportError
from shutil import which
from typing import Literal

from fastapi import APIRouter, HTTPException, Response
from pydantic import Field
from sqlalchemy import select

from app.db import Posting, Revision, Session, TailoredCopy
from app.matching import extract, score, skills
from app.profile import Profile, Project
from app.relevance import rank
from app.renderer import check_pdf_text, compile_profile, render
from app.tailoring import project_plan, rewrite
from app.validation import InputModel

router = APIRouter(prefix="/api/v1/personal")


@router.get("/mode")
def mode():
    return {"pdf": os.getenv("PDF_SERVICE") == "1" or bool(which("pdflatex"))}


def fit(p, description, semantic=False):
    analysis = extract(description)
    requested = {s for item in analysis["items"] for s in item["options"]}

    def overlap(v):
        return sorted(requested.intersection(skills(v)))

    ranking, engine = rank(p.projects, description, requested, semantic)
    result = score(analysis, p.model_dump())
    grouped = []
    for row in (p.skill_groups or ", ".join(p.skills)).splitlines():
        key, sep, values = row.partition(":")
        entries = [t.strip() for t in (values if sep else row).split(",") if t.strip()]
        grouped.append(
            (key + sep + " " if sep else "")
            + ", ".join(sorted(entries, key=lambda x: -len(overlap(x))))
        )
    base = "\n".join(grouped)
    matches = {v for item in result["items"] for v in item["profile"] + item["resume"]}
    return {
        "score": result["score"],
        "checks": result["checks"],
        "items": result["items"],
        "order": ranking,
        "engine": engine,
        "resume_score": result["resume_score"],
        "ai": bool(os.getenv("OLLAMA_MODEL")),
        "groups": base,
        "extra": sorted(matches - set(skills(base))),
    }


@router.get("/suggest/{target}")
def suggest(target: int):
    with Session() as db:
        job = db.get(Posting, target)
        row = db.scalar(select(Revision).order_by(Revision.version.desc()).limit(1))
        if not row or not job:
            raise HTTPException(404, "Save a profile and select an application first.")
        profile, description, version = (
            Profile.model_validate(row.profile),
            job.description,
            row.version,
        )
    advice = fit(profile, description, True)
    plan = project_plan(profile.projects, advice["items"], advice["order"])
    return {**advice, "version": version, "plan": plan}


class Copy(InputModel):
    confirmed: Literal[True]
    version: int
    projects: list[Project] = Field(max_length=20)
    groups: str = Field(max_length=3000)


@router.put("/export/{kind}")
def export(kind: str, body: Copy):
    with Session() as db:
        row = db.scalar(select(Revision).order_by(Revision.version.desc()).limit(1))
        if not row or row.version != body.version:
            raise HTTPException(409, "Profile changed. Reload and review again.")
        p = Profile.model_validate(row.profile)
    p.projects = body.projects
    p.skill_groups = body.groups.strip()
    p.skills = []
    if kind == "tex":
        return Response(render(p), media_type="text/plain")
    if kind != "pdf":
        raise HTTPException(404)
    check_pdf_text(render(p))
    if os.getenv("PDF_SERVICE") != "1":
        if not which("pdflatex"):
            raise HTTPException(503, "Start full mode or download .tex for Overleaf.")
        return compile_profile(p)
    fields = {
        name: True
        for name in (
            "name",
            "email",
            "phone",
            "linkedin",
            "github",
            "portfolio",
            "education",
            "schools",
            "employment",
            "certificates",
            "skill_groups",
        )
    }
    fields["projects"] = {"__all__": {"name", "stack", "contribution"}}
    payload = p.model_dump_json(include=fields)
    client = HTTPConnection("renderer", 8010, timeout=20)
    try:
        client.request(
            "POST",
            "/render",
            body=payload.encode(),
            headers={"Content-Type": "application/json"},
        )
        result = client.getresponse()
        pdf = result.read(8_000_001)
        if result.status != 200 or len(pdf) > 8_000_000 or not pdf.startswith(b"%PDF-"):
            raise HTTPException(
                422, "Renderer could not compile this resume. Check .tex in Overleaf."
            )
        return Response(pdf, media_type="application/pdf")
    except (OSError, TransportError) as exc:
        raise HTTPException(
            503, "PDF renderer unavailable. Start full mode or use Overleaf."
        ) from exc
    finally:
        client.close()


class Rewrite(InputModel):
    version: int
    project: int = Field(ge=0)
    line: int = Field(ge=0)


def context(db, target, version):
    row = db.scalar(select(Revision).order_by(Revision.version.desc()).limit(1))
    job = db.get(Posting, target)
    if not job or not row:
        raise HTTPException(404, "Profile or job unavailable.")
    if row.version != version:
        raise HTTPException(409, "Profile changed. Reload before reviewing.")
    return Profile.model_validate(row.profile), job.description


@router.put("/rewrite/{target}")
def change(target: int, body: Rewrite):
    with Session() as db:
        master, jd = context(db, target, body.version)
    if body.project >= len(master.projects):
        raise HTTPException(422, "Project no longer exists.")
    return rewrite(master.projects[body.project], body.line, jd)


class Preview(InputModel):
    version: int
    projects: list[Project] = Field(max_length=20)
    groups: str = Field(max_length=3000)


def inspect_copy(p, jd, body):
    p.projects = body.projects
    p.skill_groups = body.groups.strip()
    p.skills = []
    source = render(p)
    evidence = skills(
        "\n".join(
            [
                p.skill_groups,
                p.employment,
                p.schools or p.education,
                p.certificates,
                *[x.stack + " " + x.contribution for x in p.projects],
            ]
        )
    )
    requirements = extract(jd)
    analysis = score(requirements, {"resume_skills": evidence})
    missing = [" or ".join(x["options"]) for x in analysis["items"] if not x["resume"]]
    return source, {
        "score": analysis["resume_score"]
        if evidence or not requirements["items"]
        else 0,
        "missing": missing,
        "long_lines": sum(
            len(line) > 300
            for line in source.splitlines()
            if line.startswith(r"\point{")
        ),
    }


@router.put("/preview/{target}")
def preview(target: int, body: Preview):
    with Session() as db:
        master, jd = context(db, target, body.version)
    return inspect_copy(master, jd, body)[1]


@router.put("/archive/{target}")
def archive(target: int, body: Copy):
    with Session.begin() as db:
        master, jd = context(db, target, body.version)
        source, analysis = inspect_copy(master, jd, body)
        entry = TailoredCopy(
            target=target,
            version=body.version,
            description=jd,
            source=source,
            analysis=analysis,
        )
        db.add(entry)
        db.flush()
        return {"id": entry.id}


@router.get("/history/{target}")
def history(target: int):
    with Session() as db:
        return [
            {
                "id": row.id,
                "created": row.created,
                "version": row.version,
                "analysis": row.analysis,
            }
            for row in db.execute(
                select(
                    TailoredCopy.id,
                    TailoredCopy.created,
                    TailoredCopy.version,
                    TailoredCopy.analysis,
                )
                .where(TailoredCopy.target == target)
                .order_by(TailoredCopy.id.desc())
                .limit(50)
            )
        ]


@router.get("/history/{target}/{number}")
def archived(target: int, number: int):
    with Session() as db:
        row = db.get(TailoredCopy, number)
        if not row or row.target != target:
            raise HTTPException(404)
        return Response(
            row.source,
            media_type="text/plain",
            headers={
                "Content-Disposition": f'attachment; filename="ApplyPilot-{target}-v{number}.tex"'
            },
        )


class EvidenceBullet(InputModel):
    version: int
    project: int = Field(ge=0)
    requirement: str = Field(min_length=1, max_length=500)
    action: str = Field(min_length=5, max_length=500)
    outcome: str = Field(default="", max_length=160)


@router.put("/coach/{target}")
def coach(target: int, body: EvidenceBullet):
    """Only rephrase an explicit example provided for this job and project."""
    with Session() as db:
        master, jd = context(db, target, body.version)
    if (
        body.project >= len(master.projects)
        or master.projects[body.project].status != "Completed"
    ):
        raise HTTPException(422, "Choose a completed project.")
    options = next(
        (
            row["options"]
            for row in extract(jd)["items"]
            if " or ".join(row["options"]) == body.requirement
        ),
        None,
    )
    if not options:
        raise HTTPException(
            422, "Reload the listing and choose a detected requirement."
        )
    action = " ".join(body.action.split())
    outcome = " ".join(body.outcome.split())
    if len(action) < 5 or not set(options).intersection(skills(action)):
        raise HTTPException(
            422, "Mention the technology you used in your example, or skip this gap."
        )
    text = action if not outcome else action.rstrip(".!?") + ". " + outcome
    project = Project(name=master.projects[body.project].name, contribution=text)
    result = rewrite(project, 0, jd)
    if not set(options).intersection(skills(result["proposed"])):
        result.update(proposed=text, method="Keep original")
    return result
