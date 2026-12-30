"""Local workspace inventory, portable export and explicit destructive actions."""

import json
import os
from base64 import b64encode
from typing import Literal

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import Field
from sqlalchemy import delete, func, select, text, update
from sqlalchemy.exc import IntegrityError

from app.db import (
    Activity,
    Application,
    Base,
    Event,
    Heartbeat,
    InboxItem,
    Pairing,
    Posting,
    ResumeVersion,
    Revision,
    Session,
    Submission,
    TailoredCopy,
)
from app.profile import Profile
from app.validation import InputModel

router = APIRouter(prefix="/api/v1/data")


def mode():
    return os.getenv("WORKSPACE", "demo")


@router.get("")
def inventory():
    with Session() as db:
        versions = db.execute(
            select(Revision.version, Revision.saved_at).order_by(
                Revision.version.desc()
            )
        ).all()
        latest = versions[0].version if versions else 0
        items = []

        def add(kind, id, label, version=0):
            items.append({"kind": kind, "id": id, "label": label, "version": version})

        for version, stamp in versions[1:]:
            label = f"Profile v{version} · {stamp.date()}"
            add("restore", version, label, latest)
            add("revision", version, label, latest)
        for app in db.scalars(select(Application).order_by(Application.id.desc())):
            add(
                "application",
                app.id,
                f"{app.posting.company} · {app.posting.title}",
                app.version,
            )
        for id, label in db.execute(select(ResumeVersion.id, ResumeVersion.label)):
            add("resume", id, label)
        for id, company in db.execute(
            select(TailoredCopy.id, Posting.company).join(
                Posting, Posting.id == TailoredCopy.target
            )
        ):
            add("copy", id, company)
        for id, name in db.execute(
            select(Submission.application_id, Submission.filename).where(
                Submission.document.is_not(None)
            )
        ):
            add("pdf", id, name)
        for id, subject in db.execute(select(InboxItem.id, InboxItem.subject)):
            add("message", id, subject)
        return {"mode": mode(), "items": items}


def encode(value):
    if isinstance(value, bytes):
        return {"base64": b64encode(value).decode("ascii")}
    return value.isoformat()


def records():
    with Session.begin() as db:
        db.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY"))
        for table in Base.metadata.sorted_tables:
            if table in (Heartbeat.__table__, Pairing.__table__):
                continue
            rows = db.execute(
                select(table)
                .order_by(*table.primary_key.columns)
                .execution_options(yield_per=10)
            )
            for row in rows.mappings():
                yield (
                    json.dumps(
                        {"table": table.name, "record": dict(row)}, default=encode
                    )
                    + "\n"
                )


@router.get("/export")
def export_data():
    return StreamingResponse(
        records(),
        media_type="application/x-ndjson",
        headers={
            "Content-Disposition": 'attachment; filename="applypilot-private.ndjson"'
        },
    )


class Action(InputModel):
    kind: Literal[
        "restore",
        "revision",
        "application",
        "resume",
        "pdf",
        "copy",
        "message",
        "purge",
    ]
    id: int = Field(ge=0)
    version: int = Field(ge=0)
    confirmation: str


conflict = "Data changed. Reload before continuing."


def remove_application(db, action):
    id = action.id
    app = db.scalar(
        select(Application).where(Application.id == id).with_for_update(of=Application)
    )
    if not app or app.version != action.version:
        raise HTTPException(409, conflict)
    for model in (Activity, Event, Submission):
        db.execute(delete(model).where(model.application_id == id))
    db.execute(
        update(ResumeVersion).where(ResumeVersion.target == id).values(target=None)
    )
    for message in db.scalars(
        select(InboxItem).where(InboxItem.candidates.contains([id])).with_for_update()
    ):
        message.candidates = [x for x in message.candidates if x != id]
    db.execute(delete(Application).where(Application.id == id))
    db.execute(delete(Posting).where(Posting.id == id))


def change(db, action):
    kind, id = action.kind, action.id
    if kind == "purge":
        for table in reversed(Base.metadata.sorted_tables):
            if table is not Heartbeat.__table__:
                db.execute(delete(table))
        return
    if kind == "application":
        return remove_application(db, action)
    model = {
        "restore": Revision,
        "revision": Revision,
        "resume": ResumeVersion,
        "pdf": Submission,
        "copy": TailoredCopy,
        "message": InboxItem,
    }[kind]
    row = db.get(model, id, with_for_update=True)
    if not row:
        raise HTTPException(404, "Record no longer exists.")
    if model is Revision:
        latest = db.scalar(select(func.max(Revision.version)))
        if latest != action.version or latest <= id:
            raise HTTPException(409, conflict)
        if kind == "restore":
            db.add(
                Revision(
                    version=latest + 1,
                    profile=Profile.model_validate(row.profile).model_dump(),
                )
            )
            return
        db.execute(
            update(Submission)
            .where(Submission.profile_version == id)
            .values(profile_version=None)
        )
    if kind == "pdf":
        row.document = None
        row.filename = row.checksum = ""
        return
    if kind == "resume":
        db.execute(
            update(ResumeVersion).where(ResumeVersion.parent == id).values(parent=None)
        )
    db.delete(row)


@router.put("")
def manage(action: Action):
    expected = f"DELETE {action.kind} {action.id}"
    if action.kind == "purge":
        expected = f"PURGE {mode()}"
    elif action.kind == "restore":
        expected = f"RESTORE {action.id}"
    if action.confirmation != expected:
        raise HTTPException(422, "Confirmation did not match.")
    try:
        with Session.begin() as db:
            change(db, action)
    except IntegrityError as exc:
        raise HTTPException(409, conflict) from exc
    return {"ok": True}
