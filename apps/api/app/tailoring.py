"""Per-bullet local drafting and evidence checks. Never accept model-supplied LaTeX."""

import os
import re
from collections import Counter
from http.client import HTTPException as TransportError

from fastapi import HTTPException

from app.assistant import generate
from app.matching import skills


def numbers(text):
    return Counter(re.findall(r"\d+(?:[.,]\d+)*(?:\s*%|x\b|\+)?", text.lower()))


def validate(original, proposed):
    if not 5 <= len(proposed) <= 700 or "\n" in proposed or "\\" in proposed:
        raise ValueError
    if numbers(original) != numbers(proposed) or set(skills(proposed)) - set(
        skills(original)
    ):
        raise ValueError
    if re.search(
        r"\b(?:can|could|would|may|potential|estimated|projected|expected|aims?)\b",
        original,
        re.IGNORECASE,
    ):
        raise ValueError
    # Restrict changes to connective words and equivalent phrasing.
    whitelist = set(
        "a an the to using with for in and by of on via from through into that as across I".lower().split()
    )

    def terms(s):
        tokens = re.findall(r"[\w+#]+", s.lower())
        synonyms = {
            "built": "developed",
            "created": "developed",
            "implemented": "developed",
            "designed": "designed",
            "utilized": "used",
            "leveraged": "used",
        }
        return {synonyms.get(t, t) for t in tokens if t not in whitelist}

    if terms(proposed) - terms(original):
        raise ValueError
    for word in (
        "not",
        "without",
        "assisted",
        "helped",
        "contributed",
        "prototype",
        "simulated",
        "planned",
    ):
        if word in terms(original) and word not in terms(proposed):
            raise ValueError


def rewrite(project, idx, description):
    lines = project.contribution.splitlines()
    if idx >= len(lines) or project.status != "Completed":
        raise HTTPException(422, "Select an existing completed project bullet.")
    original = lines[idx]
    relevant = sorted(set(skills(original)) & set(skills(description)))
    model = os.getenv("OLLAMA_MODEL")
    if model:
        try:
            result = generate(
                model,
                {
                    "project": project.name,
                    "contribution": original,
                    "relevant_skills": relevant,
                    "question": "Rephrase this bullet using the original vocabulary. Preserve all facts and numbers. Prioritize the listed relevant skills. Return the same text in answer and bullet.",
                },
            )
            proposed = result.bullet.strip()
            validate(original, proposed)
            if proposed != original:
                return {
                    "source": original,
                    "proposed": proposed,
                    "method": "Ollama",
                    "skills": relevant,
                }
        except (
            ValueError,
            OSError,
            TransportError,
            KeyError,
            TypeError,
            AttributeError,
        ):
            pass
    return local_edit(original, relevant)


def local_edit(original, relevant):
    proposed = re.sub(r"^I\s+", "", original)
    proposed = re.sub(r"\b(?:in order to)\b", "to", proposed)
    proposed = re.sub(
        r"^(?:Developed|Implemented|Created)\b", "Built", proposed, flags=re.IGNORECASE
    )
    proposed = proposed[:1].upper() + proposed[1:]
    try:
        validate(original, proposed)
    except ValueError:
        proposed = original
    return {
        "source": original,
        "proposed": proposed,
        "method": "Local template" if original != proposed else "Keep original",
        "skills": relevant,
    }


def project_plan(projects, items, ranking):
    """Choose complementary evidence. Alternatives count as one requirement."""
    from app.matching import WEIGHTS

    counts = Counter(i["group"] for i in items)
    weights = [WEIGHTS[i["group"]] / counts[i["group"]] for i in items]
    requirements = [set(i["options"]) for i in items]
    pool = {}
    for row in ranking:
        project = projects[row["index"]]
        if project.status != "Completed":
            continue
        hits = set(row["hits"])
        covered = {n for n, choices in enumerate(requirements) if choices & hits}
        if covered:
            pool[row["index"]] = covered
    chosen = []
    used = set()
    while pool and len(chosen) < 3:
        best = max(pool, key=lambda i: sum(weights[n] for n in pool[i] - used))
        gain = pool.pop(best) - used
        if not gain:
            break
        used.update(gain)
        project = projects[best]
        changes = []
        for index, line in enumerate(project.contribution.split("\n")):
            evidence = set(skills(line))
            relevant = sorted(
                {skill for group in requirements for skill in group & evidence}
            )
            if not relevant:
                continue
            edit = local_edit(line, relevant)
            if edit["source"] != edit["proposed"]:
                changes.append({"line": index, **edit})
        chosen.append(
            {
                "index": best,
                "adds": [" or ".join(items[n]["options"]) for n in sorted(gain)],
                "edits": changes,
            }
        )
    return chosen
