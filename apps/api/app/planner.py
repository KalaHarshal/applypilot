"""Planner records, private calendar exports and application cohorts."""

from collections import defaultdict
from datetime import UTC, datetime, timedelta
from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, HTTPException, Response
from pydantic import AwareDatetime, ConfigDict, EmailStr, Field
from sqlalchemy import select

from app.db import Activity, Application, Event, Session, Submission
from app.mail import configured
from app.tracker import closed
from app.validation import InputModel

router = APIRouter(prefix="/api/v1/planner")


class Details(InputModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    duration: int = Field(default=45, ge=5, le=480)
    lead: int = Field(default=0, ge=0, le=10080)
    email: bool = False
    location: str = Field(default="", max_length=500)
    notes: str = Field(default="", max_length=8000)
    questions: str = Field(default="", max_length=5000)
    outcome: str = Field(default="", max_length=1000)
    role: str = Field(default="", max_length=100)
    address: EmailStr | None = None
    phone: str = Field(default="", max_length=60)


class Entry(InputModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    id: int | None = None
    version: int = 0
    application_id: int
    kind: Literal["Interview", "Reminder", "Contact", "Response", "Practice"]
    title: str = Field(min_length=1, max_length=140, pattern=r"^[^\r\n]+$")
    starts: AwareDatetime | None = None
    zone: str = Field(max_length=100)
    status: Literal["Open", "Done", "Cancelled"] = "Open"
    details: Details
    retry: bool = False


@router.get("")
def planner():
    with Session() as db:
        return {
            "entries": list(
                db.scalars(select(Activity).order_by(Activity.starts, Activity.id))
            ),
            "mail": configured(),
        }


@router.put("")
def save(data: Entry):
    try:
        ZoneInfo(data.zone)
    except (ZoneInfoNotFoundError, ValueError) as exc:
        raise HTTPException(422, "Unknown time zone") from exc
    timed = data.kind in {"Interview", "Reminder"}
    if timed and (not data.starts or not 1970 <= data.starts.year <= 2100):
        raise HTTPException(422, "Choose a date and time between 1970 and 2100")
    starts = data.starts if timed else None
    with Session.begin() as db:
        app = db.scalar(
            select(Application)
            .where(Application.id == data.application_id)
            .with_for_update(of=Application)
        )
        if not app:
            raise HTTPException(404, "Application unavailable")
        if timed and data.status == "Open" and app.stage in closed:
            raise HTTPException(409, "Reopen this application before scheduling.")
        if data.kind == "Response" and not app.applied_at:
            raise HTTPException(
                409, "Record the application stage before adding a response."
            )
        if data.id is None:
            row = Activity(application_id=app.id, kind=data.kind, version=1)
            db.add(row)
        else:
            row = db.get(Activity, data.id, with_for_update=True)
            if (
                not row
                or row.application_id != app.id
                or row.kind != data.kind
                or row.version != data.version
            ):
                raise HTTPException(
                    409, "Entry changed. Close and reopen the latest version."
                )
            row.version += 1
        notify = (
            starts - timedelta(minutes=data.details.lead)
            if starts and data.details.email and data.status == "Open"
            else None
        )
        if data.retry and row.delivery not in {"Review", "Failed"}:
            raise HTTPException(
                409, "Only failed or uncertain deliveries can be retried."
            )
        if data.retry or notify != row.notify_at or data.id is None:
            if notify and not configured():
                raise HTTPException(
                    409, "Configure self-mail in the worker settings first."
                )
            row.notify_at = notify
            row.delivery = "Queued" if notify else "Off"
            row.attempts = 0
        row.status = data.status
        row.starts = starts
        row.zone = data.zone
        row.title = data.title
        row.details = data.details.model_dump(mode="json")
        db.add(
            Event(
                application_id=app.id,
                summary=f"{row.kind} · {row.title} · {row.status}",
            )
        )
        db.flush()
        return row


def ical_line(line):
    # RFC 5545 limits physical lines to 75 octets. Never split a UTF-8 character.
    parts = [""]
    for c in line:
        if len((parts[-1] + c).encode()) > 75:
            parts.append(" ")
        parts[-1] += c
    return "\r\n".join(parts)


def escape(text):
    return (
        text.replace("\\", "\\\\")
        .replace(";", "\\;")
        .replace(",", "\\,")
        .replace("\r", "")
        .replace("\n", "\\n")
    )


@router.get("/{number}/calendar")
def calendar(number: int):
    with Session() as db:
        row = db.get(Activity, number)
        if not row or not row.starts or row.status == "Cancelled":
            raise HTTPException(404, "No active calendar item")
        company = db.get(Application, row.application_id).posting.company
        end = row.starts + timedelta(
            minutes=row.details["duration"] if row.kind == "Interview" else 15
        )

        def fmt(t):
            return t.astimezone(UTC).strftime("%Y%m%dT%H%M%SZ")

        lines = [
            "BEGIN:VCALENDAR",
            "VERSION:2.0",
            "PRODID:-//ApplyPilot//Planner//EN",
            "BEGIN:VEVENT",
            f"UID:applypilot-{number}-{row.application_id}@localhost",
            f"SEQUENCE:{row.version}",
            "DTSTAMP:" + fmt(row.updated),
            "DTSTART:" + fmt(row.starts),
            "DTEND:" + fmt(end),
            "SUMMARY:" + escape(company + " - " + row.title),
            "LOCATION:" + escape(row.details["location"]),
            "CLASS:PRIVATE",
            "END:VEVENT",
            "END:VCALENDAR",
            "",
        ]
        return Response(
            "\r\n".join(map(ical_line, lines)),
            media_type="text/calendar",
            headers={
                "Content-Disposition": f'attachment; filename="applypilot-{number}.ics"'
            },
        )


@router.get("/metrics")
def metrics(days: Literal["all", "30", "90"] = "all", exclude_recent: bool = False):
    now = datetime.now(UTC)
    with Session() as db:
        apps = list(
            db.scalars(select(Application).where(Application.applied_at.is_not(None)))
        )
        stages = defaultdict(set)
        for number, summary in db.execute(select(Event.application_id, Event.summary)):
            head = summary.split(" · ")[0]
            if " → " in head:
                stages[number].update(head.split(" → "))
        responses = set(
            db.scalars(
                select(Activity.application_id).where(
                    Activity.kind == "Response", Activity.status != "Cancelled"
                )
            )
        )
        resumes = {
            s.application_id: (
                s.checksum[:12] or "No PDF",
                f"v{s.profile_version}" if s.profile_version else "Unrecorded",
            )
            for s in db.execute(
                select(
                    Submission.application_id,
                    Submission.checksum,
                    Submission.profile_version,
                )
            )
        }
        results = []
        for app in apps:
            age = (now - app.applied_at).days
            if (days != "all" and age >= int(days)) or (exclude_recent and age < 7):
                continue
            reached = stages[app.id] | {app.stage}
            pdf, profile = resumes.get(app.id, ("No PDF", "Unrecorded"))
            results.append(
                {
                    "source": app.posting.source,
                    "age": max(0, age),
                    "pdf": pdf,
                    "profile": profile,
                    "month": app.applied_at.astimezone(UTC).strftime("%Y-%m"),
                    "outcome": app.stage if app.stage in closed else "Active",
                    "interview": "Interview" in reached,
                    "offer": "Offer" in reached,
                    "response": app.id in responses,
                    "pending": app.stage not in closed and app.id not in responses,
                }
            )
        return results
