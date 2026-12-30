"""Reviewed application transfers. Preview never writes to the database."""

import csv
from datetime import UTC, date, datetime, time
from io import StringIO
from typing import get_args

from fastapi import APIRouter, HTTPException
from pydantic import Field, ValidationError
from sqlalchemy import select

from app.db import Application, Posting, Session
from app.tracker import Capture, Stage, closed, store
from app.validation import InputModel

router = APIRouter(prefix="/api/v1/transfer")
aliases = {
    "role": "title",
    "position": "title",
    "job title": "title",
    "employer": "company",
    "status": "stage",
    "job description": "description",
    "application date": "applied",
    "applied at": "applied",
    "date applied": "applied",
    "link": "url",
    "job url": "url",
    "follow-up": "follow up",
    "shortlist": "starred",
}
fields = [
    "Company",
    "Title",
    "Stage",
    "Location",
    "URL",
    "Source",
    "Application Date",
    "Follow-up",
    "Starred",
    "Notes",
    "Description",
]
stages = {s.lower(): s for s in get_args(Stage)}
stages.update(
    {
        "wishlist": "Saved",
        "interviewing": "Interview",
        "screening": "Assessment",
        "offered": "Offer",
        "saved job": "Saved",
    }
)


class Import(InputModel):
    text: str = Field(min_length=1, max_length=2_000_000)
    selected: list[int] | None = Field(default=None, max_length=500)


def parse_date(value):
    if not value:
        return None
    try:
        return date.fromisoformat(value)
    except ValueError as exc:
        raise ValueError("Use YYYY-MM-DD dates") from exc


def parse(row):
    job = Capture(
        **{
            k: row.get(k, "")
            for k in ("company", "title", "location", "url", "description")
        }
    )
    applied = parse_date(row.get("applied"))
    stage = stages.get(
        (row.get("stage") or ("applied" if applied else "saved")).lower()
    )
    if not stage:
        raise ValueError("Unknown stage")
    follow = parse_date(row.get("follow up"))
    if follow and stage in closed:
        raise ValueError("Remove follow-up for a closed application")
    star = row.get("starred", "").lower()
    if star not in {"yes", "no", "true", "false", "1", "0", ""}:
        raise ValueError("Use yes or no for starred")
    notes = row.get("notes", "")
    source = row.get("source") or "CSV"
    if len(notes) > 10000 or len(source) > 100 or not source.isprintable():
        raise ValueError("Check notes (10,000 characters) and source (100 characters)")
    return (
        job,
        stage,
        source,
        {
            "notes": notes,
            "starred": star in {"yes", "true", "1"},
            "follow_up": follow,
            "applied_at": datetime.combine(applied, time.min, UTC) if applied else None,
        },
    )


def records(text):
    if "\x00" in text or len(text.encode()) > 2_000_000:
        raise HTTPException(422, "Choose a UTF-8 CSV under 2 MB.")
    reader = csv.reader(StringIO(text.lstrip("\ufeff"), newline=""), strict=True)
    try:
        names = [s.strip().lower().replace("_", " ") for s in next(reader, [])]
        keys = [aliases.get(k, k) for k in names]
        if len(set(keys)) != len(keys) or not {"company", "title"} <= set(keys):
            raise HTTPException(
                422, "Use distinct headers including Company and Title (or Role)."
            )
        result = []
        for n, values in enumerate(reader, 2):
            if not any(v.strip() for v in values):
                continue
            if len(result) >= 500:
                raise HTTPException(422, "Split files into batches of up to 500 rows.")
            row = dict(zip(keys, [v.strip() for v in values], strict=False))
            item = {
                "row": n,
                "company": row.get("company", "")[:150],
                "title": row.get("title", "")[:180],
            }
            record = None
            try:
                if len(values) != len(keys):
                    raise ValueError("Unexpected column count")
                record = parse(row)
                item.update(
                    stage=record[1],
                    status="Ready",
                    url=record[0].url,
                    location=record[0].location,
                )
                if (
                    record[1] not in {"Saved", "Preparing"}
                    and not record[3]["applied_at"]
                ):
                    item["warning"] = (
                        "No application date. Excluded from date-based metrics."
                    )
            except ValidationError as exc:
                item["status"] = "Invalid " + str(exc.errors()[0]["loc"][0])
            except ValueError as exc:
                item["status"] = str(exc)
            result.append((item, record))
        if not result:
            raise HTTPException(422, "No data rows found.")
        return result
    except csv.Error as exc:
        raise HTTPException(
            422, "Check CSV quoting near line " + str(reader.line_num)
        ) from exc


@router.put("/import")
def transfer(data: Import):
    parsed = records(data.text)
    selected = set(data.selected or [])
    added = 0
    with Session.begin() as db:
        keys = [record[0].key() for _, record in parsed if record]
        known = set(
            db.scalars(select(Posting.fingerprint).where(Posting.fingerprint.in_(keys)))
        )
        for item, record in parsed:
            if not record:
                continue
            job, stage, source, metadata = record
            key = job.key()
            if key in known:
                item["status"] = "Duplicate"
                continue
            known.add(key)
            if item["row"] not in selected:
                continue
            saved = store(db, job, source, stage)
            if saved["duplicate"]:
                item["status"] = "Duplicate"
                continue
            app = db.get(Application, saved["id"])
            for name, value in metadata.items():
                setattr(app, name, value)
            item["status"] = "Imported"
            added += 1
    return {"rows": [item for item, _ in parsed], "added": added}


class Export(InputModel):
    ids: list[int] = Field(min_length=1, max_length=5000)
    private: bool = False


def safe_cell(value):
    text = str(value or "")
    if text.lstrip().startswith(("=", "+", "-", "@")) or text.startswith(
        ("\t", "\r", "\n")
    ):
        return "'" + text
    return text


@router.put("/export")
def export_csv(request: Export):
    buf = StringIO(newline="")
    writer = csv.writer(buf)
    writer.writerow(fields if request.private else fields[:-2])
    with Session() as db:
        rows = {
            a.id: a
            for a in db.scalars(
                select(Application).where(Application.id.in_(request.ids))
            )
        }
        for number in dict.fromkeys(request.ids):
            if number not in rows:
                raise HTTPException(409, "Refresh the board before exporting.")
            a = rows[number]
            job = a.posting
            values = [
                job.company,
                job.title,
                a.stage,
                job.location,
                job.url,
                job.source,
                a.applied_at.astimezone(UTC).date() if a.applied_at else "",
                a.follow_up,
                "yes" if a.starred else "no",
            ]
            if request.private:
                values.extend([a.notes, job.description])
            writer.writerow(map(safe_cell, values))
    return {"text": buf.getvalue()}
