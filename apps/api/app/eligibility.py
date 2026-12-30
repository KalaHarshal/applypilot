"""Conservative eligibility extraction for placement notices."""

import re

BATCH = re.compile(
    r"\b(20\d\d)\s*(or|/|,|to|[-–])\s*(20\d\d)\b",
    re.IGNORECASE,
)
GRADE = re.compile(
    r"\b(10th|12th|class xii|class x|ssc|hsc)\b\s*(?::|>=|minimum|at least|marks|of|with|percentage|in|score|[-–]){0,2}\s*(\d{1,3}(?:\.\d+)?)\s*%",
    re.IGNORECASE,
)
PERCENT_FIRST = re.compile(
    r"(?<![.\d])(\d{1,3}(?:\.\d+)?)\s*%\s*(?:marks\s*)?(?:in|at)\s+(10th|12th|class xii|class x|ssc|hsc)\b(?:\s*(?:and|&)\s*(10th|12th|class xii|class x|ssc|hsc)\b)?",
    re.IGNORECASE,
)
EXPERIENCE = re.compile(
    r"\b(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})\s*(?:years?|yrs?)\s+(?:of )?(?:work |relevant )?experience",
    re.IGNORECASE,
)


def extra_checks(line):
    result = []

    def add(field, value, op="min"):
        result.append({"field": field, "value": value, "op": op, "quote": line[:400]})

    m = BATCH.search(line)
    if m and re.search(r"batch|graduat|class of|passing|pass.out", line, re.IGNORECASE):
        a, b = int(m[1]), int(m[3])
        if a <= b and b - a <= 10:
            years = (
                list(range(a, b + 1)) if m[2].lower() in {"-", "–", "to"} else [a, b]
            )
            if not re.match(r"\s*(?:,|or|/)\s*20\d\d", line[m.end() :]):
                add("grad_year", years, "one")
    if re.search(
        r"\b(?:no|zero|0)\s+(?:active |pending |standing )?backlogs?\b",
        line,
        re.IGNORECASE,
    ):
        add("backlogs", 0, "max")

    def grade(label, minimum):
        if label and float(minimum) <= 100:
            add(
                "tenth" if label.lower() in {"10th", "class x", "ssc"} else "twelfth",
                float(minimum),
            )

    for m in PERCENT_FIRST.finditer(line):
        grade(m[2], m[1])
        grade(m[3], m[1])
    for m in GRADE.finditer(line):
        grade(m[1], m[2])
    if m := EXPERIENCE.search(line):
        add("experience", [int(m[1]), int(m[2])], "range")
    if m := re.search(
        r"\b(?:maximum|max|up to)\s*(\d{1,2})\s*(?:years?|yrs?)\s+(?:of )?experience",
        line,
        re.IGNORECASE,
    ):
        add("experience", int(m[1]), "max")
    if m := re.search(
        r"\b(?:notice period|join within)\s*(?:of|:|<=|up to)?\s*(\d+)\s*days",
        line,
        re.IGNORECASE,
    ):
        add("notice", int(m[1]), "max")
    return result


def evaluate(check, profile):
    field = check["field"]
    actual = profile.get(field, (profile.get("career") or {}).get(field))
    value = check["value"]
    op = check.get("op", "eq" if field == "grad_year" else "min")
    if actual is None or actual == "":
        return "Unknown", None
    if op == "range":
        ok = value[0] <= actual <= value[1]
    elif op == "one":
        ok = actual in value
    elif op == "max":
        ok = actual <= value
    elif op == "eq":
        ok = actual == value
    else:
        ok = actual >= value
    return ("Meets" if ok else "Conflict"), actual
