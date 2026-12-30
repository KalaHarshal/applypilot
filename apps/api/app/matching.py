"""Deterministic evidence coverage. No network calls or selection predictions."""

import re

from app.eligibility import evaluate, extra_checks

WEIGHTS = {"Required": 50, "Responsibilities": 30, "Preferred": 20}
NAMES = [
    "Java",
    "Python",
    "C++",
    "C",
    ".NET",
    "C#",
    "Kotlin",
    "Swift",
    "Dart",
    "Go",
    "Rust",
    "PHP",
    "Ruby",
    "JavaScript",
    "TypeScript",
    "React Native",
    "React",
    "Next.js",
    "Vue",
    "Angular",
    "Node.js",
    "Express",
    "Spring Boot",
    "Django",
    "Flask",
    "FastAPI",
    "Flutter",
    "Android",
    "iOS",
    "HTML",
    "CSS",
    "Tailwind",
    "Redux",
    "SQL",
    "PostgreSQL",
    "MySQL",
    "MongoDB",
    "SQLite",
    "Redis",
    "Neo4j",
    "Cassandra",
    "Firebase",
    "Supabase",
    "GraphQL",
    "REST",
    "WebSocket",
    "Socket.IO",
    "Git",
    "GitHub Actions",
    "Docker",
    "Kubernetes",
    "AWS",
    "Azure",
    "GCP",
    "Linux",
    "CI/CD",
    "Terraform",
    "Jenkins",
    "Kafka",
    "RabbitMQ",
    "Celery",
    "PyTorch",
    "TensorFlow",
    "Machine Learning",
    "Deep Learning",
    "LLMs",
    "NLP",
    "Pandas",
    "Matplotlib",
    "Seaborn",
    "Scikit-learn",
    "Postman",
    "OpenAI",
    "JWT",
    "Cloudinary",
    "Firestore",
    "Twilio",
    "NumPy",
    "Spark",
    "Hadoop",
    "Power BI",
    "Tableau",
    "Excel",
    "Figma",
    "Playwright",
    "Pytest",
    "Jest",
    "Selenium",
    "JUnit",
    "Microservices",
    "DSA",
    "System Design",
    "Agile",
    "API testing",
    "Unit testing",
    "Data analysis",
    "Communication",
    "Problem solving",
]
ALIASES = {
    ".NET": ["dotnet", "asp.net", "asp.net core"],
    "JavaScript": ["JS"],
    "TypeScript": ["TS"],
    "Go": ["Golang"],
    "React": ["reactjs", "react.js"],
    "Vue": ["vue.js", "vuejs"],
    "Next.js": ["nextjs"],
    "Node.js": ["nodejs", "node js"],
    "Express": ["express.js", "expressjs"],
    "PostgreSQL": ["postgres"],
    "Tailwind": ["tailwindcss"],
    "Kubernetes": ["k8s"],
    "CI/CD": ["cicd", "ci cd"],
    "GCP": ["google cloud"],
    "AWS": ["amazon web services"],
    "REST": ["restful", "rest apis", "rest api"],
    "WebSocket": ["websockets"],
    "LLMs": ["llm", "large language models"],
    "DSA": ["data structures and algorithms"],
    "Problem solving": ["problem-solving"],
    "HTML": ["html5"],
    "CSS": ["css3"],
    "Machine Learning": ["ML"],
}
INDEX = {v.casefold(): n for n in NAMES for v in [n, *ALIASES.get(n, [])]}
PATTERN = re.compile(
    r"(?<![\w+#])(?:"
    + "|".join(map(re.escape, sorted(INDEX, key=len, reverse=True)))
    + r")(?![\w+#])",
    re.IGNORECASE,
)


MATCHER_VERSION = 2
CONTEXT = re.compile(
    r"\b(?:skills?|required|experience|proficiency|technologies|knowledge|using|language|programming|developer|development|framework|backend|apache|microsoft|ms|ios|apple|api|apis|sql|python|node|javascript|kotlin|dataframes?|spreadsheets?|vba|pivots?|formulas?|hadoop|xcode|json|http|android|c\+\+)\b",
    re.IGNORECASE,
)
ORDINARY = re.compile(
    r"^(?:excel\s+(?:at|in|as)|swift\s+(?:delivery|response|action)|spark\s+(?:curiosity|interest|innovation)|express\s+(?:your\s+)?(?:interest|yourself|ideas)|rest\s+(?:assured|of)|c-(?:suite|level))\b",
    re.IGNORECASE,
)


def hits(text):
    for m in PATTERN.finditer(text):
        raw = m[0]
        if raw.lower() in {"go", "ts", "c"} and raw.islower():
            continue
        if raw.lower() in {"excel", "swift", "spark", "express", "rest", "c"}:
            left, right = (
                text[max(0, m.start() - 65) : m.start()],
                text[m.end() : m.end() + 65],
            )
            if ORDINARY.match(text[m.start() : m.start() + 40]):
                continue
            listed = (
                not left.strip() or left.rstrip().endswith((",", "/", ":", "•", "|"))
            ) and (not right.strip(". ") or right.lstrip().startswith((",", "/", "|")))
            if (
                not listed
                and not CONTEXT.search(left + " " + right)
                and not re.match(r"\s+\d", right)
            ):
                continue
        if re.search(
            r"\b(?:no|without|do not require|don't require)\s+(?:prior |experience (?:in|with) )?$",
            text[max(0, m.start() - 36) : m.start()],
            re.IGNORECASE,
        ) or re.match(
            r"\s+(?:experience\s+)?(?:(?:is|are)\s+)?not\s+(?:required|necessary|needed)",
            text[m.end() : m.end() + 45],
            re.IGNORECASE,
        ):
            continue
        if raw.lower() == "go" and re.match(
            r"[- ](?:to|beyond|above|through|further|live)",
            text[m.end() :],
            re.IGNORECASE,
        ):
            continue
        yield INDEX[raw.casefold()], m.start(), m.end()


def skills(text):
    return sorted({name for name, _, _ in hits(text)})


optional = re.compile(
    r"preferred|nice.to.have|good.to.have|desirable|bonus|a plus|optional",
    re.IGNORECASE,
)
required = re.compile(
    r"must.have|requirements?|required|qualifications?|what you bring|what we.re looking for",
    re.IGNORECASE,
)
duties = re.compile(
    r"responsibilit|what you.ll do|what you will do|day.to.day", re.IGNORECASE
)
conditions = [
    (
        "experience",
        r"(?:at least |minimum (?:of )?)?(\d{1,2}(?:\.\d)?)(?:\s*[-–]\s*\d+)?\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:(?:relevant|professional|work|industry|software|engineering|development|full.time|prior|hands.on)\s+){0,4}experience",
    ),
    (
        "cgpa",
        r"(?:minimum\s+)?cgpa\s*(?:of|:|>=|at least|minimum)?\s*(\d{1,2}(?:\.\d+)?)",
    ),
    ("cgpa", r"(?:minimum|at least)\s*(\d{1,2}(?:\.\d+)?)\s*cgpa"),
    (
        "grad_year",
        r"(?:batch(?: of)?|graduation year|graduating in|class of)\s*:?\s*(20\d\d)(?!\s*(?:or|/|,|-)\s*\d)",
    ),
    ("grad_year", r"(?<![\d/])(20\d\d)\s+(?:batch|graduates)\b"),
]


def extract(text):
    items = []
    checks = []
    section = "Required"
    for line in re.split(r"[\n;]+|(?<=[.!?])\s+", text):
        line = line.strip(" -•\t")
        if not line:
            continue
        group = section
        if optional.search(line):
            group = "Preferred"
        elif required.search(line):
            group = "Required"
        elif duties.search(line) or re.match(
            r"(?:build|develop|maintain|design|implement)\b", line, re.IGNORECASE
        ):
            group = "Responsibilities"
        if len(line) < 80 and (
            line.endswith(":")
            or not list(hits(line))
            and (duties.search(line) or required.search(line) or optional.search(line))
        ):
            section = group
        company_history = re.search(
            r"^(?:our (?:company|team|firm)|we|the company)\b.{0,65}\b(?:has|have|brings?|with|offers?)\b.*\byears?\b",
            line,
            re.IGNORECASE,
        )
        if group != "Preferred" and not company_history:
            for extra in extra_checks(line):
                if not any(c["field"] == extra["field"] for c in checks):
                    checks.append(extra)
            for key, regex in conditions:
                if key == "grad_year" and re.search(
                    r"20\d\d\s*(?:or|/|,|to|[-–])\s*20\d\d", line, re.IGNORECASE
                ):
                    continue
                match = re.search(regex, line, re.IGNORECASE)
                if match and not any(c["field"] == key for c in checks):
                    checks.append(
                        {"field": key, "value": float(match[1]), "quote": line[:400]}
                    )
        end = None
        for name, start, stop in hits(line):
            if end is not None and re.fullmatch(
                r"\s*(?:or|/)\s*", line[end:start], re.IGNORECASE
            ):
                if name not in items[-1]["options"]:
                    items[-1]["options"].append(name)
            else:
                items.append(
                    {
                        "options": [name],
                        "group": group,
                        "quote": line[max(0, start - 110) : stop + 120],
                    }
                )
            end = stop
    unique = {}
    for item in items:
        key = tuple(sorted(item["options"]))
        if key not in unique or WEIGHTS[item["group"]] > WEIGHTS[unique[key]["group"]]:
            unique[key] = item
    return {
        "matcher": MATCHER_VERSION,
        "items": list(unique.values()),
        "checks": checks,
    }


def score(analysis, profile, *, weights=None, evidence=None):
    manual, resume = evidence if evidence is not None else skill_sets(profile)
    items = []
    for item in analysis["items"]:
        choices = set(item["options"])
        items.append(
            {
                **item,
                "profile": sorted(choices & manual),
                "resume": sorted(choices & resume),
            }
        )

    def coverage(resume_only):
        earned = total = 0
        for group, weight in (weights or WEIGHTS).items():
            group_items = [i for i in items if i["group"] == group]
            if not group_items:
                continue
            total += weight
            earned += (
                weight
                * sum(
                    bool(i["resume"] or (not resume_only and i["profile"]))
                    for i in group_items
                )
                / len(group_items)
            )
        return round(100 * earned / total, 1) if total else None

    checks = []
    for check in analysis["checks"]:
        outcome, actual = evaluate(check, profile)
        checks.append({**check, "actual": actual, "result": outcome})
    return {
        "score": coverage(False) if manual or resume else None,
        "resume_score": coverage(True) if resume else None,
        "items": items,
        "checks": checks,
    }


def skill_sets(profile):
    return tuple(
        set(skills(", ".join(profile.get(key, []))))
        for key in ("skills", "resume_skills")
    )


PRESETS = {
    "Balanced": WEIGHTS,
    "Core skills": {"Required": 70, "Responsibilities": 20, "Preferred": 10},
    "Day-to-day work": {"Required": 35, "Responsibilities": 50, "Preferred": 15},
}


def reviewed(analysis, profile, review, evidence):
    """Only Discover uses these overrides. Keep original evidence intact."""
    preset = review.get("preset", "Balanced")
    weights = PRESETS[preset]
    hidden = set(review.get("ignored", []))
    active = {"items": [], "checks": []}
    ignored = []
    for section, entries in active.items():
        for i, item in enumerate(analysis[section]):
            key = f"{section}-{i}"
            entry = {**item, "key": key}
            (ignored if key in hidden else entries).append(entry)
    result = score(active, profile, weights=weights, evidence=evidence)
    return {**result, "ignored": ignored, "preset": preset, "weights": weights}
