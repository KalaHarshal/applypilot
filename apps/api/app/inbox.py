"""Local review queue. Discard the message snippet after extracting signals."""

import os
import re
from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import AwareDatetime, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from app.db import Activity, Application, Event, InboxItem, Session
from app.planner import Details
from app.tracker import Change, change_card, closed, digest
from app.validation import InputModel

router = APIRouter(prefix="/api/v1/inbox")
RULES = [
    (
        "Rejected",
        r"not (?:be )?(?:moving|proceeding|move|proceed) (?:forward|further)|not (?:been )?(?:selected|shortlisted)|decided to pursue other candidates|regret to inform|application (?:was )?unsuccessful",
    ),
    ("Offer", r"offer letter|pleased to offer you|job offer|employment offer"),
    (
        "Interview",
        r"interview (?:invitation|scheduled|confirmation|request)|invite you (?:to|for) (?:an? )?(?:\w+ )?interview|schedule (?:an?|your) interview|invitation to interview",
    ),
    (
        "Assessment",
        r"coding (?:challenge|test|assessment)|online (?:assessment|test)|assessment (?:link|invitation)",
    ),
    (
        "Applied",
        r"application (?:received|submitted)|received your application|thank you for applying|thanks for applying",
    ),
]
STAGES = ["Saved", "Preparing", "Applied", "Assessment", "Interview", "Offer"]


class Message(InputModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    subject: str = Field(min_length=1, max_length=300, pattern=r"^[^\r\n\x00]+$")
    snippet: str = Field(default="", max_length=5000, pattern=r"^[^\x00]*$")
    gmail_id: str = Field(default="", pattern=r"^[a-zA-Z0-9_-]{0,128}$")
    received: AwareDatetime | None = None


class Import(InputModel):
    messages: list[Message] = Field(min_length=1, max_length=50)


def classify(text):
    if re.search(
        r"\bcancel(?:led|ed|lation)|rescind|withdrawn|on hold|no longer available",
        text,
        re.IGNORECASE,
    ):
        return "", "Check cancellation or hold"
    matches = [
        (stage, match.group())
        for stage, pattern in RULES
        if (match := re.search(r"\b(?:" + pattern + r")\b", text, re.IGNORECASE))
    ]
    specific = [m for m in matches if m[0] != "Applied"]
    if len(specific) > 1:
        return "", "Multiple signals"
    return matches[0] if matches else ("", "No clear stage")


def words(text):
    return " ".join(re.findall(r"\w+", text.casefold()))


def candidates(text, apps):
    normalized = " " + words(text) + " "
    found = []
    for app in apps:
        company = words(app.posting.company)
        if len(company) >= 2 and f" {company} " in normalized:
            exact = f" {words(app.posting.title)} " in normalized
            found.append((not exact, app.id))
    return [item[1] for item in sorted(found)]


@router.put("")
def ingest(data: Import):

    if os.getenv("WORKSPACE", "demo") != "personal" and any(
        m.gmail_id for m in data.messages
    ):
        raise HTTPException(403, "Use a personal workspace for Gmail.")
    added = 0
    with Session.begin() as db:
        apps = list(
            db.scalars(select(Application).where(Application.stage.not_in(closed)))
        )
        for msg in data.messages:
            text = msg.subject + " " + msg.snippet
            stage, signal = classify(text)
            key = digest(
                "gmail:" + msg.gmail_id if msg.gmail_id else "paste:" + text.casefold()
            )
            row = db.scalar(
                insert(InboxItem)
                .values(
                    fingerprint=key,
                    subject=msg.subject,
                    received=msg.received or datetime.now(UTC),
                    proposal=stage,
                    signal=signal,
                    source="Gmail" if msg.gmail_id else "Paste",
                    candidates=candidates(text, apps),
                    status="Pending",
                )
                .on_conflict_do_nothing(index_elements=["fingerprint"])
                .returning(InboxItem.id)
            )
            added += int(row is not None)
    return {"added": added, "duplicates": len(data.messages) - added}


@router.get("")
def queue():
    with Session() as db:
        return [
            {
                "id": r.id,
                "subject": r.subject,
                "received": r.received,
                "proposal": r.proposal,
                "signal": r.signal,
                "source": r.source,
                "candidates": r.candidates,
            }
            for r in db.scalars(
                select(InboxItem)
                .where(InboxItem.status == "Pending")
                .order_by(InboxItem.received, InboxItem.id)
                .limit(100)
            )
        ]


class Decision(InputModel):
    model_config = ConfigDict(extra="forbid")
    action: Literal["accept", "dismiss"]
    target: int | None = None
    version: int | None = None
    stage: Literal["Applied", "Assessment", "Interview", "Offer", "Rejected"] | None = (
        None
    )
    response: bool = False
    confirmed: bool = False


@router.put("/{number}")
def decide(number: int, body: Decision):
    with Session.begin() as db:
        item = db.get(InboxItem, number, with_for_update=True)
        if not item or item.status != "Pending":
            raise HTTPException(409, "Message already reviewed. Refresh your inbox.")
        if body.action == "accept":
            if not body.confirmed or not body.target or not body.stage:
                raise HTTPException(422, "Confirm the application and stage first.")
            app = db.scalar(
                select(Application)
                .where(Application.id == body.target)
                .with_for_update(of=Application)
            )
            if not app or app.version != body.version or app.stage in closed:
                raise HTTPException(
                    409, "Application changed. Refresh and review it again."
                )
            if body.stage != "Rejected" and STAGES.index(body.stage) < STAGES.index(
                app.stage
            ):
                raise HTTPException(
                    409,
                    "This would move your card backwards. Review older messages on the board.",
                )
            if body.response and not app.applied_at and body.stage == "Rejected":
                raise HTTPException(
                    409, "Record the original application before logging this response."
                )
            was_applied = app.applied_at
            change_card(
                db,
                app,
                Change(
                    version=app.version,
                    stage=body.stage,
                    notes=app.notes,
                    follow_up=app.follow_up,
                ),
            )
            if not was_applied and app.applied_at and item.received < app.applied_at:
                app.applied_at = item.received
            if body.response:
                db.add(
                    Activity(
                        application_id=app.id,
                        kind="Response",
                        title="Reviewed reply · " + body.stage,
                        zone="UTC",
                        status="Done",
                        details=Details().model_dump(mode="json"),
                        delivery="Off",
                    )
                )
            db.add(
                Event(
                    application_id=app.id,
                    summary=f"Reviewed {item.source} update · {body.stage}"
                    + (" · Response logged" if body.response else ""),
                )
            )
        item.status = body.action
        item.subject = ""
        item.signal = ""
        item.candidates = []
        return {"status": body.action}
