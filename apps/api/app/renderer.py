"""Only accept structured fields and compile a fixed template."""

import os
import re
import subprocess
import unicodedata
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from fastapi import FastAPI, HTTPException, Response

from app.profile import Profile

service = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
PREAMBLE = r"""% Overleaf: compile with pdfLaTeX
\documentclass[a4paper,11pt]{article}
\usepackage[T1]{fontenc}
\usepackage{mathptmx}
\usepackage[margin=36pt,top=37pt,bottom=37pt,footskip=27pt]{geometry}
\usepackage[colorlinks=true,urlcolor=blue]{hyperref}
\input{glyphtounicode}
\pdfgentounicode=1
\setlength{\parindent}{0pt}
\setlength{\parskip}{0pt}
\setlength{\emergencystretch}{2em}
\newcommand{\heading}[1]{\par\vspace{11pt}{\large\bfseries\scshape #1}\par\vspace{1pt}\hrule\vspace{4pt}}
\newcommand{\entry}[2]{\par\vspace{4pt}\textbf{#1}\hfill #2\par}
\newcommand{\detail}[2]{\textit{#1}\hfill\textit{#2}\par}
\newcommand{\point}[1]{\par\vspace{4pt}\hangindent=11pt\hangafter=1\makebox[11pt][l]{--}#1\par}
\newcommand{\project}[2]{\par\vspace{6pt}\textbf{#1}\ifx\relax#2\relax\else{} \textbar{} \textit{#2}\fi\par}
\begin{document}
\fontsize{11.2}{14.1}\selectfont
"""
SPECIAL = {c: "\\" + c for c in "%&$#_{}"}
SPECIAL["₹"] = "INR "
SPECIAL.update(
    {
        "\\": r"\textbackslash{}",
        "^": r"\textasciicircum{}",
        "~": r"\textasciitilde{}",
        "|": r"\textbar{}",
        "–": "--",
        "—": "---",
        "•": r"\textbullet{}",
    }
)


def esc(value):
    return "".join(SPECIAL.get(c, c) for c in " ".join(value.split()))


def cmd(name, left, right=""):
    return "\\" + name + "{" + esc(left) + "}{" + esc(right) + "}"


def render(p):
    links = []
    for value in [p.phone, p.email, p.linkedin, p.github, p.portfolio]:
        if not value:
            continue
        href = (
            "tel:" + re.sub(r"[^+0-9]", "", value)
            if value == p.phone
            else "mailto:" + value
            if value == p.email
            else value
        )
        label = re.sub(r"^https?://(www\.)?", "", value)
        links.append(
            cmd("href", href, label)
            if urlsplit(href).scheme in {"https", "http", "mailto", "tel"}
            else esc(label)
        )
    lines = [
        PREAMBLE,
        r"{\centering {\Huge\scshape " + esc(p.name) + r"}\par\vspace{6pt}",
        r"\normalsize " + r" \textbar{} ".join(links) + r"\par}",
    ]
    schools = p.schools or p.education
    if schools:
        lines.append(r"\heading{Education}")
        for i, line in enumerate(filter(str.strip, schools.splitlines())):
            lines.append(cmd("detail" if i % 2 else "entry", *line.split("|", 1)))
    if p.employment:
        lines.append(r"\heading{Experience}")
        bullet = False
        for line in filter(str.strip, p.employment.splitlines()):
            if re.match(r"^[–•-]\s", line):
                lines.append(r"\point{" + esc(line[2:]) + "}")
                bullet = True
            elif "|" in line:
                left, right = line.split("|", 1)
                lines.append(
                    cmd(
                        "entry" if re.search(r"\d{4}", right) else "detail", left, right
                    )
                )
                bullet = False
            elif bullet:
                lines[-1] = lines[-1][:-1] + " " + esc(line) + "}"
            else:
                lines.append(esc(line) + r"\par")
    if p.projects:
        lines.append(r"\heading{Projects}")
        for project in p.projects:
            lines.append(cmd("project", project.name, project.stack))
            for line in filter(str.strip, project.contribution.splitlines()):
                lines.append(r"\point{" + esc(line.lstrip("–• ")) + "}")
    if p.certificates:
        lines.append(r"\heading{Certifications}")
        for line in filter(str.strip, p.certificates.splitlines()):
            title, sep, org = re.sub(r"\s*\|?\s*(\d{4})$", "", line).partition("—")
            year = re.search(r"\d{4}$", line)
            lines.append(
                r"\hspace*{11pt}\textbf{"
                + esc(title)
                + "} "
                + esc(sep + org)
                + r"\hfill "
                + (year[0] if year else "")
                + r"\par\vspace{4pt}"
            )
    if p.skill_groups or p.skills:
        lines.append(r"\heading{Skills}")
        for line in (p.skill_groups or ", ".join(p.skills)).splitlines():
            key, sep, values = line.partition(":")
            lines.append(
                r"\hspace*{11pt}"
                + (r"\textbf{" + esc(key) + ":} " + esc(values) if sep else esc(line))
                + r"\par"
            )
    return "\n".join(lines + [r"\end{document}", ""])


@service.get("/ready")
def ready():
    from shutil import which

    return {"pdf": bool(which("pdflatex"))}


def check_pdf_text(source):
    for char in source:
        if ord(char) > 255 and char not in "–—‘’“”•…€":
            label = unicodedata.name(char, "unknown character")
            raise HTTPException(
                422,
                f"pdfLaTeX cannot reliably render {label} (U+{ord(char):04X}). Download .tex and use a compatible font in Overleaf.",
            )


@service.post("/render")
def compile_profile(profile: Profile):
    source = render(profile)
    check_pdf_text(source)
    with TemporaryDirectory() as folder:
        Path(folder, "resume.tex").write_text(source, encoding="utf-8")
        try:
            subprocess.run(
                [
                    "pdflatex",
                    "-no-shell-escape",
                    "-interaction=batchmode",
                    "-halt-on-error",
                    "resume.tex",
                ],
                cwd=folder,
                timeout=15,
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                env={**os.environ, "openin_any": "p", "openout_any": "p"},
            )
            return Response(
                Path(folder, "resume.pdf").read_bytes(), media_type="application/pdf"
            )
        except (OSError, subprocess.SubprocessError) as exc:
            raise HTTPException(
                422,
                "PDF compilation failed. Download the .tex file to check fonts or unsupported characters in Overleaf.",
            ) from exc
