"""The authenticated extension may add postings, never read the board."""

import hashlib
import re
import secrets
from datetime import UTC, date, datetime, timedelta
from typing import Literal
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from fastapi import APIRouter, HTTPException, Request
from pydantic import ConfigDict, Field, HttpUrl, field_validator
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert

from app.db import Activity, Application, Event, Pairing, Posting, Revision, Session
from app.identity import role_key
from app.validation import InputModel

router = APIRouter(prefix="/api/v1")
Stage = Literal[
    "Saved",
    "Preparing",
    "Applied",
    "Assessment",
    "Interview",
    "Offer",
    "Accepted",
    "Declined",
    "Rejected",
    "Withdrawn",
]
closed = {"Accepted", "Declined", "Rejected", "Withdrawn"}


def digest(value: str):
    return hashlib.sha256(value.encode()).hexdigest()


class Capture(InputModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    company: str = Field(min_length=1, max_length=150)
    title: str = Field(min_length=1, max_length=180)
    location: str = Field(default="", max_length=180)
    url: str = Field(default="", max_length=2000)
    description: str = Field(default="", max_length=40000)

    @field_validator("url")
    @classmethod
    def safe_url(cls, value):
        if not value:
            return ""
        parsed = HttpUrl(value)
        if parsed.username or parsed.password:
            raise ValueError("Remove URL credentials")
        return str(parsed)

    @staticmethod
    def identity_url(url):
        parts = urlsplit(url)
        params = [
            (k, v)
            for k, v in parse_qsl(parts.query, keep_blank_values=True)
            if not k.lower().startswith("utm_")
            and k.lower() not in {"gclid", "fbclid", "gh_src", "trackingid"}
        ]
        # Keep hash-routed job IDs and query identifiers.
        return urlunsplit(
            parts._replace(
                path=parts.path.rstrip("/") or "/", query=urlencode(sorted(params))
            )
        )

    def link_key(self):
        return digest(self.identity_url(self.url)) if self.url else None

    def key(self):
        if link := self.link_key():
            return role_key(link, self.company, self.title)
        values = [self.company, self.title, self.location, self.description]
        return digest("\x1f".join(" ".join(s.casefold().split()) for s in values))


class Change(InputModel):
    model_config = ConfigDict(extra="forbid")
    version: int = Field(ge=1)
    stage: Stage
    notes: str = Field(max_length=10000)
    follow_up: date | None


class Ticket(InputModel):
    code: str = Field(min_length=8, max_length=64)


def store(db, job: Capture, source: str, stage: Stage = "Saved"):
    key = job.key()
    new_id = db.scalar(
        insert(Posting)
        .values(
            **job.model_dump(), source=source, fingerprint=key, url_key=job.link_key()
        )
        .on_conflict_do_nothing(index_elements=["fingerprint"])
        .returning(Posting.id)
    )
    if new_id is None:
        return {
            "id": db.scalar(select(Posting.id).where(Posting.fingerprint == key)),
            "duplicate": True,
        }
    row = Application(id=new_id, stage=stage)
    if stage in {"Applied", "Assessment", "Interview", "Offer"}:
        row.applied_at = datetime.now(UTC)
    db.add(row)
    db.flush()
    db.add(Event(application_id=new_id, summary=f"{stage} · {source}"))
    return {"id": new_id, "duplicate": False}


@router.put("/applications")
def add(job: Capture, review_shared: bool = False):
    with Session.begin() as db:
        if review_shared and job.url:
            matches = db.execute(
                select(Posting.fingerprint, Posting.company, Posting.title).where(
                    Posting.url_key == job.link_key()
                )
            ).all()
            if matches and not any(m.fingerprint == job.key() for m in matches):
                return {
                    "shared": {"title": matches[0].title, "company": matches[0].company}
                }
        return store(db, job, "Manual")


@router.get("/applications")
def board():
    with Session() as db:
        rows = db.scalars(select(Application).order_by(Application.id.desc()))
        return [
            {
                "id": a.id,
                "stage": a.stage,
                "starred": a.starred,
                "version": a.version,
                "notes": a.notes,
                "follow_up": a.follow_up,
                "applied_at": a.applied_at,
                "created_at": a.created_at,
                "title": a.posting.title,
                "company": a.posting.company,
                "location": a.posting.location,
                "url": a.posting.url,
                "source": a.posting.source,
            }
            for a in rows
        ]


@router.get("/applications/{number}")
def detail(number: int):
    with Session() as db:
        job = db.get(Posting, number)
        if not job:
            raise HTTPException(404, "Unknown posting")
        events = db.scalars(
            select(Event)
            .where(Event.application_id == number)
            .order_by(Event.id.desc())
        )
        return {
            "description": job.description,
            "events": [{"summary": e.summary, "at": e.occurred_at} for e in events],
        }


@router.put("/applications/{number}")
def update(number: int, change: Change):
    with Session.begin() as db:
        row = db.scalar(
            select(Application)
            .where(Application.id == number)
            .with_for_update(of=Application)
        )
        if not row:
            raise HTTPException(404, "Unknown application")
        if row.version != change.version:
            raise HTTPException(
                409,
                "This card was updated. Close and reopen it to see the latest values.",
            )
        return change_card(db, row, change)


def change_card(db, row, change):
    number = row.id
    changes = []
    if row.stage != change.stage:
        changes.append(f"{row.stage} → {change.stage}")
        if (
            change.stage in {"Applied", "Assessment", "Interview", "Offer", "Accepted"}
            and not row.applied_at
        ):
            row.applied_at = datetime.now(UTC)
        row.stage = change.stage
        if row.stage in closed:
            entries = db.scalars(
                select(Activity)
                .where(
                    Activity.application_id == number,
                    Activity.status == "Open",
                    Activity.starts.is_not(None),
                )
                .with_for_update()
            )
            for entry in entries:
                entry.status = "Cancelled"
                entry.notify_at = None
                entry.delivery = "Off"
                entry.version += 1
    follow = None if change.stage in closed else change.follow_up
    if follow != row.follow_up:
        changes.append(f"Follow-up on {follow}" if follow else "Follow-up cleared")
        row.follow_up = follow
    if row.notes != change.notes:
        changes.append("Notes edited")
        row.notes = change.notes
    if changes:
        row.version += 1
        db.add(Event(application_id=number, summary=" · ".join(changes)))
    return {"version": row.version}


class Pick(InputModel):
    id: int = Field(gt=0)
    version: int = Field(ge=1)


class Batch(InputModel):
    cards: list[Pick] = Field(min_length=1, max_length=100)
    stage: Stage | None = None
    starred: bool | None = None


@router.put("/batch")
def batch(data: Batch):
    expected = {c.id: c.version for c in data.cards}
    if len(expected) != len(data.cards) or (data.starred is None) == (
        data.stage is None
    ):
        raise HTTPException(422, "Choose distinct cards and one action.")
    with Session.begin() as db:
        rows = list(
            db.scalars(
                select(Application)
                .where(Application.id.in_(expected))
                .order_by(Application.id)
                .with_for_update(of=Application)
            )
        )
        if {a.id: a.version for a in rows} != expected:
            raise HTTPException(
                409,
                "Selection changed. Nothing was updated. Refresh and reselect the cards.",
            )
        changed = 0
        for row in rows:
            if data.stage is not None and row.stage != data.stage:
                change_card(
                    db,
                    row,
                    Change(
                        stage=data.stage,
                        version=row.version,
                        follow_up=row.follow_up,
                        notes=row.notes,
                    ),
                )
            elif data.starred is not None and data.starred != row.starred:
                row.starred = data.starred
                row.version += 1
                db.add(
                    Event(
                        application_id=row.id,
                        summary="Shortlisted"
                        if row.starred
                        else "Removed from shortlist",
                    )
                )
            else:
                continue
            changed += 1
        return {"changed": changed}


def grant(db, slot, secret, ttl, origin=""):
    values = {
        "digest": digest(secret),
        "expires": datetime.now(UTC) + ttl,
        "origin": origin,
    }
    db.execute(
        insert(Pairing)
        .values(slot=slot, **values)
        .on_conflict_do_update(index_elements=["slot"], set_=values)
    )


@router.put("/connection")
def connection(
    action: Literal["generate", "revoke"],
    autofill: bool = False,
    matching: bool = False,
    education: bool = False,
    answers: bool = False,
):
    with Session.begin() as db:
        if action == "revoke":
            db.execute(delete(Pairing))
            return {"code": ""}
        code = secrets.token_hex(6)
        grant(
            db,
            "code",
            code,
            timedelta(minutes=5),
            ("fill" if autofill else "")
            + ("match" if matching else "")
            + ("edu" if education else "")
            + ("qa" if answers else ""),
        )
        return {"code": code}


@router.get("/connection")
def status():
    with Session() as db:
        token = db.get(Pairing, "token")
        paired = bool(token and token.expires > datetime.now(UTC))
        return {
            "paired": paired,
            "matching": paired and bool(db.get(Pairing, "match")),
            "autofill": paired and bool(db.get(Pairing, "fill")),
            "education": paired and bool(db.get(Pairing, "edu")),
            "answers": paired and bool(db.get(Pairing, "qa")),
        }


@router.post("/extension/pair")
def exchange(ticket: Ticket, request: Request):
    with Session.begin() as db:
        used = db.scalar(
            delete(Pairing)
            .where(
                Pairing.slot == "code",
                Pairing.digest == digest(ticket.code),
                Pairing.expires > datetime.now(UTC),
            )
            .returning(Pairing.origin)
        )
        if used is None:
            raise HTTPException(
                401, "Invalid or expired code. Generate another in Applications."
            )
        token = secrets.token_urlsafe(32)
        grant(db, "token", token, timedelta(days=90), request.headers["origin"])
        db.execute(delete(Pairing).where(Pairing.slot == "fill"))
        db.execute(delete(Pairing).where(Pairing.slot == "match"))
        for slot in ("edu", "qa"):
            db.execute(delete(Pairing).where(Pairing.slot == slot))
            if slot in used:
                grant(db, slot, token, timedelta(days=90), request.headers["origin"])
        if "match" in used:
            grant(db, "match", token, timedelta(days=90), request.headers["origin"])
        if "fill" in used:
            grant(db, "fill", token, timedelta(days=90), request.headers["origin"])
        return {"token": token}


def authorized(db, request, slot):
    token = db.get(Pairing, slot)
    auth = request.headers.get("authorization", "")
    if (
        not token
        or token.origin != request.headers["origin"]
        or token.expires <= datetime.now(UTC)
        or not auth.startswith("Bearer ")
        or not secrets.compare_digest(token.digest, digest(auth[7:]))
    ):
        raise HTTPException(401, "Pair this extension again.")


@router.post("/extension/capture")
def capture(job: Capture, request: Request):
    with Session.begin() as db:
        authorized(db, request, "token")
        return store(db, job, "Chrome")


class Fields(InputModel):
    keys: list[
        Literal[
            "name",
            "first_name",
            "last_name",
            "email",
            "phone",
            "city",
            "linkedin",
            "github",
            "portfolio",
            "college",
            "university",
            "degree",
            "branch",
            "grad_year",
            "cgpa",
            "tenth",
            "twelfth",
            "availability",
            "notice",
            "experience",
            "leetcode",
            "introduction",
            "highlight",
            "strengths",
            "internship",
            "challenge",
            "motivation",
        ]
    ] = Field(min_length=1, max_length=32)


@router.post("/extension/fields")
def field_values(body: Fields, request: Request):
    with Session() as db:
        authorized(db, request, "token")
        scopes = set()
        for slot in ("fill", "edu", "qa"):
            if db.get(Pairing, slot):
                authorized(db, request, slot)
                scopes.add(slot)
        if not scopes:
            raise HTTPException(403, "Pair again with at least one form permission.")
        profile = (
            db.scalar(
                select(Revision.profile).order_by(Revision.version.desc()).limit(1)
            )
            or {}
        )
        values = {}
        restricted = []
        for key in body.keys:
            if key in {
                "introduction",
                "highlight",
                "strengths",
                "internship",
                "challenge",
                "motivation",
            }:
                slot, data = "qa", profile.get("answers", {})
            elif key in {"grad_year", "experience", "cgpa"}:
                slot, data = "edu", profile
            elif key in {
                "college",
                "university",
                "degree",
                "branch",
                "tenth",
                "twelfth",
                "availability",
                "notice",
                "leetcode",
            }:
                slot, data = "edu", profile.get("career", {})
            else:
                slot, data = "fill", profile
            if slot not in scopes:
                restricted.append(key)
            elif data.get(key) is not None and data[key] != "":
                values[key] = str(data[key])
        return {"values": values, **({"restricted": restricted} if restricted else {})}


class PageText(InputModel):
    title: str = Field(default="", max_length=180)
    company: str = Field(default="", max_length=150)
    url: HttpUrl | None = None

    @field_validator("url", mode="before")
    @classmethod
    def empty_url(cls, v):
        return v or None

    description: str = Field(min_length=1, max_length=40000)


@router.post("/extension/check")
def check_page(body: PageText, request: Request):
    from app.personal import fit
    from app.profile import Profile

    with Session() as db:
        authorized(db, request, "token")
        if not db.get(Pairing, "match"):
            raise HTTPException(
                403,
                "Re-pair with job matching enabled in Applications → Chrome extension.",
            )
        authorized(db, request, "match")
        row = db.scalar(select(Revision).order_by(Revision.version.desc()).limit(1))
        if not row:
            raise HTTPException(422, "Import and save your resume in My profile first.")
        result = fit(Profile.model_validate(row.profile), body.description)
        existing = None
        if body.url:
            key = digest(Capture.identity_url(str(body.url)))
            stmt = (
                select(Application)
                .join(Posting, Posting.id == Application.id)
                .where(Posting.url_key == key)
            )
            if body.title.strip() and body.company.strip():
                stmt = stmt.where(
                    Posting.fingerprint == role_key(key, body.company, body.title)
                )
            entries = db.scalars(stmt.limit(2)).all()
            entry = entries[0] if len(entries) == 1 else None
            if entry:
                existing = {"id": entry.id, "stage": entry.stage}
        facts = [
            line.strip()[:160]
            for line in body.description.splitlines()
            if re.search(
                r"deadline|apply by|last date|stipend|salary|₹|\b(?:INR|LPA|USD)\b",
                line,
                re.IGNORECASE,
            )
        ][:3]
        # Never return the full skill inventory, projects or contact fields.
        return {
            "existing": existing,
            "facts": facts,
            "checks": [
                {"field": x["field"], "result": x["result"]} for x in result["checks"]
            ],
            "score": result["score"],
            "resume_score": result["resume_score"],
            "items": result["items"],
            "projects": [v for v in result["order"] if v["hits"] or v["themes"]][:3],
        }


@router.post("/extension/status")
def extension_status(request: Request):
    import os

    with Session() as db:
        authorized(db, request, "token")
        return {
            "mode": os.getenv("WORKSPACE", "demo"),
            "matching": bool(db.get(Pairing, "match")),
            "autofill": bool(db.get(Pairing, "fill")),
            "education": bool(db.get(Pairing, "edu")),
            "answers": bool(db.get(Pairing, "qa")),
        }
