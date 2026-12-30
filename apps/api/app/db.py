import os
from datetime import date, datetime

from sqlalchemy import DateTime, ForeignKey, String, create_engine, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.engine import make_url
from sqlalchemy.orm import (
    DeclarativeBase,
    Mapped,
    mapped_column,
    relationship,
    sessionmaker,
)

if (
    os.getenv("WORKSPACE") == "personal"
    and make_url(os.environ["DATABASE_URL"]).password == "localdemo"
):
    raise RuntimeError(
        "Personal mode requires a unique password. Run npm run secure-db after backing up."
    )
engine = create_engine(
    os.environ["DATABASE_URL"], pool_pre_ping=True, connect_args={"connect_timeout": 4}
)
Session = sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


class Revision(Base):
    """One append-only timeline for the single local workspace."""

    __tablename__ = "profile_revisions"
    version: Mapped[int] = mapped_column(primary_key=True, autoincrement=False)
    profile: Mapped[dict] = mapped_column(JSONB)
    saved_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class Heartbeat(Base):
    __tablename__ = "heartbeats"
    name: Mapped[str] = mapped_column(String(32), primary_key=True)
    seen_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class Posting(Base):
    __tablename__ = "postings"
    url_key: Mapped[str | None] = mapped_column(String(64), index=True)
    id: Mapped[int] = mapped_column(primary_key=True)
    fingerprint: Mapped[str] = mapped_column(String(64), unique=True)
    source: Mapped[str]
    title: Mapped[str]
    company: Mapped[str]
    url: Mapped[str]
    location: Mapped[str]
    description: Mapped[str]


class Application(Base):
    __tablename__ = "applications"
    id: Mapped[int] = mapped_column(ForeignKey("postings.id"), primary_key=True)
    stage: Mapped[str] = mapped_column(default="Saved", index=True)
    starred: Mapped[bool] = mapped_column(default=False, server_default="false")
    version: Mapped[int] = mapped_column(default=1)
    notes: Mapped[str] = mapped_column(default="")
    follow_up: Mapped[date | None] = mapped_column(index=True)
    applied_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    posting: Mapped[Posting] = relationship(lazy="joined", innerjoin=True)


class Event(Base):
    __tablename__ = "application_events"
    id: Mapped[int] = mapped_column(primary_key=True)
    application_id: Mapped[int] = mapped_column(
        ForeignKey("applications.id"), index=True
    )
    summary: Mapped[str]
    occurred_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class Pairing(Base):
    __tablename__ = "extension_pairing"
    slot: Mapped[str] = mapped_column(primary_key=True)
    digest: Mapped[str] = mapped_column(String(64))
    expires: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    origin: Mapped[str] = mapped_column(default="")


class Watch(Base):
    __tablename__ = "watches"
    token: Mapped[str] = mapped_column(primary_key=True)
    company: Mapped[str]
    enabled: Mapped[bool] = mapped_column(default=True)
    claimed_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    synced: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    next_run: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), index=True
    )
    error: Mapped[str | None]


class Vacancy(Base):
    review: Mapped[dict] = mapped_column(JSONB, server_default="{}")
    __tablename__ = "vacancies"
    url_key: Mapped[str | None] = mapped_column(String(64))
    id: Mapped[int] = mapped_column(primary_key=True)
    token: Mapped[str] = mapped_column(ForeignKey("watches.token"), index=True)
    identity: Mapped[str] = mapped_column(unique=True)
    payload: Mapped[dict] = mapped_column(JSONB)
    analysis: Mapped[dict] = mapped_column(JSONB)
    fingerprint: Mapped[str]
    missing: Mapped[int] = mapped_column(default=0)
    first_seen: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    published: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Submission(Base):
    """One immutable record per confirmed application."""

    __tablename__ = "submissions"
    application_id: Mapped[int] = mapped_column(
        ForeignKey("applications.id"), primary_key=True
    )
    profile_version: Mapped[int | None] = mapped_column(
        ForeignKey("profile_revisions.version")
    )
    recorded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    question: Mapped[str]
    answer: Mapped[str]
    bullet: Mapped[str]
    filename: Mapped[str]
    checksum: Mapped[str]
    document: Mapped[bytes | None]


class ResumeVersion(Base):
    __tablename__ = "resume_versions"
    id: Mapped[int] = mapped_column(primary_key=True)
    label: Mapped[str]
    parent: Mapped[int | None] = mapped_column(ForeignKey("resume_versions.id"))
    target: Mapped[int | None] = mapped_column(ForeignKey("postings.id"))
    body: Mapped[dict] = mapped_column(JSONB)
    created: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class SearchRule(Base):
    __tablename__ = "search_rules"
    id: Mapped[int] = mapped_column(primary_key=True)
    criteria: Mapped[dict] = mapped_column(JSONB)
    seen: Mapped[int]
    enabled: Mapped[bool] = mapped_column(default=True)


class Activity(Base):
    """A versioned planner entry scoped to a tracked job."""

    __tablename__ = "activities"
    id: Mapped[int] = mapped_column(primary_key=True)
    application_id: Mapped[int] = mapped_column(
        ForeignKey("applications.id"), index=True
    )
    version: Mapped[int] = mapped_column(default=1)
    kind: Mapped[str]
    title: Mapped[str]
    starts: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)
    zone: Mapped[str]
    details: Mapped[dict] = mapped_column(JSONB)
    status: Mapped[str]
    notify_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), index=True
    )
    delivery: Mapped[str]
    attempts: Mapped[int] = mapped_column(default=0)
    updated: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class TailoredCopy(Base):
    __tablename__ = "tailored_copies"
    id: Mapped[int] = mapped_column(primary_key=True)
    target: Mapped[int] = mapped_column(
        ForeignKey("postings.id", ondelete="CASCADE"), index=True
    )
    version: Mapped[int]
    source: Mapped[str]
    description: Mapped[str]
    analysis: Mapped[dict] = mapped_column(JSONB)
    created: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class InboxItem(Base):
    __tablename__ = "inbox_items"
    id: Mapped[int] = mapped_column(primary_key=True)
    fingerprint: Mapped[str] = mapped_column(String(64), unique=True)
    subject: Mapped[str]
    source: Mapped[str]
    received: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    proposal: Mapped[str]
    signal: Mapped[str]
    candidates: Mapped[list] = mapped_column(JSONB)
    status: Mapped[str] = mapped_column(default="Pending", index=True)
