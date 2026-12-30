"""Opt-in SMTP over TLS. A committed Review state prevents blind retries."""

import os
import smtplib
import ssl
from datetime import UTC, datetime, timedelta
from email.message import EmailMessage
from zoneinfo import ZoneInfo

from pydantic import EmailStr, TypeAdapter, ValidationError
from sqlalchemy import or_, select

from app.db import Activity, Session


def configured():
    try:
        TypeAdapter(EmailStr).validate_python(os.getenv("PILOT_INBOX", ""))
        return bool(
            os.getenv("PILOT_SMTP_HOST")
            and os.getenv("PILOT_SMTP_PASSWORD")
            and 0 < int(os.getenv("PILOT_SMTP_PORT", "465")) < 65536
        )
    except (ValidationError, ValueError):
        return False


def send_due():
    if not configured():
        return
    now = datetime.now(UTC)
    with Session.begin() as db:
        row = db.scalar(
            select(Activity)
            .where(
                Activity.delivery == "Queued",
                Activity.status == "Open",
                Activity.notify_at <= now,
                or_(
                    Activity.attempts == 0,
                    Activity.updated <= now - timedelta(minutes=5),
                ),
            )
            .order_by(Activity.notify_at)
            .limit(1)
            .with_for_update(skip_locked=True)
        )
        if not row:
            return
        row.delivery = "Review"
        row.attempts += 1
        row.version += 1
        version = row.version
    # If the worker stops after this commit, delivery is uncertain. Never resend automatically.
    inbox = os.environ["PILOT_INBOX"]
    message = EmailMessage()
    message["Subject"] = "ApplyPilot · " + row.kind
    message["To"] = message["From"] = inbox
    message.set_content(
        f"{row.title}\n{row.starts.astimezone(ZoneInfo(row.zone)):%d %b %Y %H:%M} ({row.zone})\nOpen your local ApplyPilot planner for details."
    )
    sending = False
    try:
        with smtplib.SMTP_SSL(
            os.environ["PILOT_SMTP_HOST"],
            int(os.getenv("PILOT_SMTP_PORT", "465")),
            context=ssl.create_default_context(),
            timeout=10,
        ) as client:
            client.login(inbox, os.environ["PILOT_SMTP_PASSWORD"])
            sending = True
            client.send_message(message, from_addr=inbox, to_addrs=[inbox])
        state = "Sent"
    except (OSError, smtplib.SMTPException, ValueError):
        state = "Review" if sending else "Queued" if row.attempts < 3 else "Failed"
    with Session.begin() as db:
        current = db.get(Activity, row.id, with_for_update=True)
        if current and current.version == version:
            current.delivery = state
            current.version += 1
