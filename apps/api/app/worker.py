"""Isolate periodic tasks so a failed provider cannot stop reminders."""

import logging
import sys
import time
from datetime import UTC, datetime, timedelta

from sqlalchemy import func
from sqlalchemy.dialects.postgresql import insert

from app.db import Heartbeat, Session
from app.discovery import sync_one
from app.mail import send_due


def tick():
    with Session.begin() as db:
        db.execute(
            insert(Heartbeat)
            .values(name="worker")
            .on_conflict_do_update(
                index_elements=[Heartbeat.name], set_={"seen_at": func.now()}
            )
        )


def cycle():
    for task in (tick, send_due, sync_one):
        try:
            task()
        except Exception as exc:  # noqa: BLE001 - isolate tasks without logging private response bodies
            logging.getLogger(__name__).warning(
                "Worker task %s failed (%s)", task.__name__, type(exc).__name__
            )


if __name__ == "__main__":
    if "--health" in sys.argv:
        with Session() as db:
            beat = db.get(Heartbeat, "worker")
            sys.exit(
                0
                if beat and datetime.now(UTC) - beat.seen_at < timedelta(seconds=90)
                else 1
            )
    while True:
        cycle()
        time.sleep(15)
