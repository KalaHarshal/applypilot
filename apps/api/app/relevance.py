"""Local-only project similarity. Never convert inferred concepts to skills."""

import json
import math
import os
import re
from http.client import HTTPConnection, HTTPException

CONCEPTS = {
    "Real-time systems": r"real[- ]?time|live updates|instant messaging|websockets?|socket\.io|bidirectional",
    "API integration": r"rest(?:ful)? apis?|http endpoints?|web services?|third.party integrations?",
    "Relational data": r"relational database|sql queries|postgres(?:ql)?|mysql|sqlite",
    "Background processing": r"asynchronous tasks?|background (?:jobs|workers|tasks)|task queues?|celery|bullmq",
    "Frontend interfaces": r"responsive (?:ui|web)|user interfaces?|frontend|front-end|react(?:\.js)?|vue\.js|angular",
    "Access control": r"authentication|identity management|role.based access|jwt|oauth|rbac",
    "Mobile development": r"mobile (?:app|development)|flutter|react native|android|ios",
    "Delivery automation": r"ci/cd|continuous integration|deployment pipeline|github actions|jenkins",
}


def concepts(text):
    return {
        label
        for label, pattern in CONCEPTS.items()
        if re.search(r"\b(?:" + pattern + r")\b", text, re.IGNORECASE)
    }


def cosine(a, b):
    if not a or len(a) != len(b):
        raise ValueError
    norm = math.hypot(*a) * math.hypot(*b)
    if not norm:
        raise ValueError
    value = sum(x * y for x, y in zip(a, b, strict=True)) / norm
    if not math.isfinite(value):
        raise ValueError
    return round(max(-1, min(1, value)), 3)


def embeddings(texts):
    host = "host.docker.internal" if os.getenv("OLLAMA_DOCKER") == "1" else "127.0.0.1"
    conn = HTTPConnection(host, 11434, timeout=15)
    try:
        conn.request(
            "POST",
            "/api/embed",
            json.dumps({"model": os.environ["OLLAMA_EMBED_MODEL"], "input": texts}),
            {"Content-Type": "application/json"},
        )
        response = conn.getresponse()
        if response.status != 200:
            raise ValueError
        vectors = json.loads(response.read(4000000))["embeddings"]
        if len(vectors) != len(texts):
            raise ValueError
        return [cosine(vectors[0], v) for v in vectors[1:]]
    finally:
        conn.close()


def rank(projects, description, requested, semantic):
    from app.matching import skills

    rows = []
    texts = [description[:8000]]
    themes = concepts(description)
    for index, p in enumerate(projects):
        if p.status != "Completed":
            continue
        text = p.stack + " " + p.contribution
        rows.append(
            {
                "index": index,
                "name": p.name,
                "hits": sorted(requested.intersection(skills(text))),
                "themes": sorted(themes & concepts(text)),
                "similarity": None,
            }
        )
        texts.append(text)
    mode = "concepts"
    if rows and description.strip() and semantic and os.getenv("OLLAMA_EMBED_MODEL"):
        try:
            values = embeddings(texts)
            for row, value in zip(rows, values, strict=True):
                row["similarity"] = value
            mode = "embeddings"
        except (
            HTTPException,
            OSError,
            KeyError,
            TypeError,
            ValueError,
            OverflowError,
            IndexError,
        ):
            mode = "fallback"

    def weight(row):
        return (
            len(row["hits"])
            + 0.35 * len(row["themes"])
            + 2 * max(0, row["similarity"] or 0)
        )

    return sorted(rows, key=weight, reverse=True), mode
