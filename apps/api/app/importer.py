"""Reviewable profile suggestions for a single-column Overleaf resume."""

import re
from collections import defaultdict

from app.matching import skills


def split_sections(text):
    sections = defaultdict(list)
    key = "contact"
    headings = {
        "education": "schools",
        "experience": "employment",
        "workexperience": "employment",
        "internships": "employment",
        "projects": "projects",
        "personalprojects": "projects",
        "certifications": "certificates",
        "certificates": "certificates",
        "skills": "skill_groups",
        "technicalskills": "skill_groups",
        "summary": "summary",
        "achievements": "achievements",
        "interests": "interests",
        "awards": "awards",
    }
    for raw in text.splitlines():
        line = raw.strip()
        heading = "".join(line.lower().rstrip(":").split())
        if heading in headings:
            key = headings[heading]
        elif line and not re.fullmatch(r"\d{1,2}", line):
            sections[key].append(line)
    return sections


def projects(lines):
    result = []
    current = None
    for line in lines:
        if "|" in line and not re.match(r"[•–-]", line):
            name, stack = line.split("|", 1)
            current = {"name": name.strip(), "stack": stack.strip(), "contribution": ""}
            result.append(current)
        elif current:
            bullet = re.match(r"^[•–-]\s+", line)
            if bullet:
                current["contribution"] = (
                    current["contribution"] + "\n" + line[bullet.end() :]
                ).strip()
            else:
                field = "contribution" if current["contribution"] else "stack"
                current[field] += " " + line
    return [p for p in result if len(p["contribution"]) >= 5 and p["name"]][:20]


def parse_resume(text):
    s = split_sections(text)
    info = {}
    contact = "\n".join(s["contact"])
    if s["contact"]:
        name = s["contact"][0]
        if re.fullmatch(r"[^\W\d_][^@|:/\d]{1,79}", name):
            name = name.title() if name.isupper() else name
            info.update(name=name, first_name=name.split()[0])
            if len(name.split()) > 1:
                info["last_name"] = name.split()[-1]
    for key, pattern in {
        "email": r"[\w.+-]+@[\w.-]+\.[a-z]{2,}",
        "phone": r"\+?\d[\d ()-]{8,28}\d",
        "github": r"(?:https?://)?(?:www\.)?github\.com/[\w.-]+",
        "linkedin": r"(?:https?://)?(?:www\.)?linkedin\.com/in/[\w%-]+",
    }.items():
        if match := re.search(pattern, contact, re.IGNORECASE):
            value = match[0]
            if key in ("github", "linkedin") and not value.lower().startswith("http"):
                value = "https://" + value
            info[key] = value
    for link in re.findall(r"https?://[^\s|]+", contact):
        if not re.search(r"github\.com|linkedin\.com", link, re.IGNORECASE):
            info["portfolio"] = link
            break
    for key in ("schools", "employment", "certificates", "skill_groups"):
        if s[key]:
            info[key] = "\n".join(s[key])
    if s["schools"]:
        first = " ".join(s["schools"][:2])
        info["education"] = ", ".join(
            row.split("|")[0].strip() for row in s["schools"][:2]
        )[:140]
        career = {"college": s["schools"][0].split("|")[0].strip()[:500]}
        if len(s["schools"]) > 1:
            degree = s["schools"][1].split("|")[0].split(",")[0]
            parts = re.split(r"\s+in\s+", degree, maxsplit=1, flags=re.IGNORECASE)
            if len(parts) == 2:
                career.update(degree=parts[0][:500], branch=parts[1][:500])
        for line in s["schools"]:
            grade = re.search(
                r"\b(10th|12th|XII|X)\b.{0,50}?(\d{1,3}(?:\.\d+)?)\s*%",
                line,
                re.IGNORECASE,
            )
            if grade and float(grade[2]) <= 100:
                career["tenth" if grade[1].lower() in {"10th", "x"} else "twelfth"] = (
                    float(grade[2])
                )
        info["career"] = career
        years = re.findall(r"\b20\d{2}\b", first)
        if years:
            info["grad_year"] = int(years[-1])
        mark = re.search(r"CGPA\s*[:=-]?\s*(\d+(?:\.\d+)?)", first, re.IGNORECASE)
        if mark and float(mark[1]) <= 10:
            info["cgpa"] = float(mark[1])
    if items := projects(s["projects"]):
        info["projects"] = items
    detected = skills(text)
    listed = [
        v.strip()
        for row in s["skill_groups"]
        for v in row.split(":", 1)[-1].split(",")
        if 0 < len(v.strip()) <= 40
    ]
    if listed:
        info["skills"] = list(dict.fromkeys(listed))[:120]
    return {"text": text, "skills": detected, "profile": info}
