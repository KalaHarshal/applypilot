"""Public employer boards with fixed API hosts."""

import html
import json
import re
import subprocess
import sys
from datetime import UTC, datetime, timedelta
from html.parser import HTMLParser
from http.client import HTTPException as TransportError
from pathlib import Path
from typing import Literal
from urllib.request import HTTPRedirectHandler, build_opener

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import Field
from sqlalchemy import or_, select, text
from sqlalchemy.dialects.postgresql import insert

from app.db import Posting, Revision, SearchRule, Session, Vacancy, Watch
from app.importer import parse_resume
from app.matching import PRESETS, extract, reviewed, score, skill_sets, skills
from app.tracker import Capture, store
from app.validation import InputModel

router = APIRouter(prefix="/api/v1")


class Text(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_data(self, data):
        self.parts.append(data)

    def handle_starttag(self, tag, attrs):
        if tag in {"p", "div", "li", "br", "h1", "h2", "h3", "h4", "tr"}:
            self.parts.append("\n")


def clean(raw):
    parser = Text()
    parser.feed(html.unescape(raw))
    parser.close()
    return "\n".join(
        line.strip() for line in "".join(parser.parts).splitlines() if line.strip()
    )[:40000]


class FixedHost(HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise ValueError("Unexpected redirect")


def read_board(url):
    client = build_opener(FixedHost)
    client.addheaders = [
        ("User-Agent", "ApplyPilot/0.5 (+local job tracker)"),
        ("Accept", "application/json"),
    ]
    with client.open(url, timeout=12) as response:
        data = response.read(16_000_001)
    if len(data) > 16_000_000:
        raise ValueError
    return json.loads(data)


ROW_ERRORS = (ValueError, KeyError, TypeError, AttributeError, OverflowError, OSError)
REMOTE = "remotive:software-dev"


def lever(token):
    jobs = []
    for skip in range(0, 5000, 100):
        page = read_board(
            f"https://api.lever.co/v0/postings/{token}?mode=json&limit=100&skip={skip}"
        )
        if not isinstance(page, list) or len(page) > 100:
            raise ValueError
        jobs.extend(page)
        if len(page) < 100:
            return jobs
    raise ValueError("Feed exceeds supported page count")


def fetch(token):
    provider, _, slug = token.rpartition(":")
    if not re.fullmatch("[a-zA-Z0-9_-]{1,90}", slug):
        raise ValueError
    if not provider:
        return read_board(
            f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=true"
        )
    if provider == "lever":
        jobs = lever(slug)
    elif provider == "ashby":
        jobs = read_board(f"https://api.ashbyhq.com/posting-api/job-board/{slug}")[
            "jobs"
        ]
    elif token == REMOTE:
        data = read_board("https://remotive.com/api/remote-jobs?category=software-dev")
        if data["job-count"] != len(data["jobs"]):
            raise ValueError
        jobs = data["jobs"]
    else:
        raise ValueError
    return {"jobs": jobs, "provider": provider, "meta": {"total": len(jobs)}}


def listing(job, provider, company):
    external = job["id"]
    if (
        isinstance(external, bool)
        or not isinstance(external, (int, str))
        or not external
        or len(str(external)) > 200
        or "\x00" in str(external)
    ):
        raise ValueError
    title = job.get("title")
    published = None
    if provider == "lever":
        title = job["text"]
        url = job["hostedUrl"]
        location = (job.get("categories") or {}).get("location")
        parts = [job.get("descriptionPlain") or ""]
        for block in job.get("lists") or []:
            parts.extend([block["text"], clean(block["content"])])
        parts.append(job.get("additionalPlain") or "")
        description = "\n".join(parts)
        if job.get("createdAt"):
            published = datetime.fromtimestamp(job["createdAt"] / 1000, UTC)
    elif provider == "ashby":
        if job["isListed"] is not True:
            raise ValueError
        url = job["jobUrl"]
        location = job.get("location")
        description = job["descriptionPlain"]
        published = job.get("publishedAt")
    elif provider == "remotive":
        url = job["url"]
        if not re.match(r"^https://(?:www\.)?remotive\.com/", url):
            raise ValueError
        company = job["company_name"]
        location = "Remote · " + (
            job.get("candidate_required_location") or "Check region"
        )
        description = clean(job.get("description") or "")
        published = job["publication_date"]
    else:
        url = job["absolute_url"]
        location = (job.get("location") or {}).get("name")
        description = (
            job["plain"] if "plain" in job else clean(job.get("content") or "")
        )
        published = job.get("first_published")
    if not url or not url.strip():
        raise ValueError
    capture = Capture(
        company=company.strip()[:150],
        title=title.strip()[:180],
        location=(location or "").strip()[:180],
        url=url,
        description=description[:40000],
    )
    # PostgreSQL text and JSONB reject NULs and unpaired surrogates.
    for value in (str(external), *capture.model_dump().values()):
        if "\x00" in value:
            raise ValueError
        value.encode("utf-8")
    if isinstance(published, str) and published:
        published = datetime.fromisoformat(published)
    if published and published.tzinfo is None:
        published = published.replace(tzinfo=UTC)
    return str(external), (capture, published or None)


def normalize(data, company, *, stats=None):
    jobs = data["jobs"]
    if not isinstance(jobs, list) or not jobs or len(jobs) != data["meta"]["total"]:
        raise ValueError
    results = {}
    skipped = 0
    provider = data.get("provider")
    for job in jobs:
        if (
            provider == "ashby"
            and isinstance(job, dict)
            and job.get("isListed") is False
        ):
            continue
        try:
            key, value = listing(job, provider, company)
            if key in results:
                raise ValueError
            results[key] = value
        except ROW_ERRORS:
            skipped += 1
    if not results:
        raise ValueError
    if stats is not None and skipped:
        stats["skipped"] = skipped
    return results


def apply_scan(db, watch, jobs, skipped=0):
    existing = {
        v.identity: v
        for v in db.scalars(select(Vacancy).where(Vacancy.token == watch.token))
    }
    for external, (capture, published) in jobs.items():
        key = f"{watch.token}/{external}"
        row = existing.pop(key, None)
        if row is None:
            row = Vacancy(identity=key, token=watch.token)
            db.add(row)
        row.missing = 0
        row.published = published
        if row.payload != capture.model_dump():
            row.payload = capture.model_dump()
            row.review = {}
            row.analysis = extract(capture.description)
            row.url_key = capture.link_key()
            row.fingerprint = capture.key()
    if not skipped:
        for old in existing.values():
            old.missing += 1
    watch.synced = datetime.now(UTC)
    watch.next_run = watch.synced + timedelta(hours=6)
    watch.error = (
        f"Skipped {skipped} invalid listings. Closure checks paused for this scan."
        if skipped
        else None
    )


def sync_one(token=None):
    # Commit the claim before network I/O. A crashed worker loses its lease automatically.
    now = datetime.now(UTC)
    lease = now + timedelta(minutes=15)
    with Session.begin() as db:
        stmt = select(Watch).where(
            Watch.enabled,
            Watch.token != "demo",
            or_(Watch.claimed_until.is_(None), Watch.claimed_until <= now),
        )
        if token:
            stmt = stmt.where(Watch.token == token)
        else:
            stmt = stmt.where(Watch.next_run <= datetime.now(UTC)).order_by(
                Watch.next_run
            )
        watch = db.scalar(stmt.limit(1).with_for_update(skip_locked=True))
        if not watch:
            return (
                {"error": "Board is paused, missing or already syncing."}
                if token
                else None
            )
        if watch.token == REMOTE and watch.next_run > datetime.now(UTC):
            return {
                "error": "Remotive refreshes at most once every six hours. Check the cached listings."
            }
        watch.claimed_until = lease
        key, company = watch.token, watch.company
    stats = {}
    try:
        jobs = normalize(fetch(key), company, stats=stats)
    except (*ROW_ERRORS, TransportError):
        jobs = None
    with Session.begin() as db:
        watch = db.get(Watch, key, with_for_update=True)
        if not watch or not watch.enabled or watch.claimed_until != lease:
            return {"error": "Refresh cancelled or superseded."}
        watch.claimed_until = None
        if jobs is None:
            watch.error = "Could not confirm a complete, nonempty feed. Check the board token and connection. Cached jobs were kept."
            watch.next_run = datetime.now(UTC) + timedelta(
                minutes=360 if watch.token == REMOTE else 30
            )
            return {"error": watch.error}
        apply_scan(db, watch, jobs, **stats)
        return {"count": len(jobs), **stats}


class Source(InputModel):
    provider: Literal["greenhouse", "ashby", "lever", "remotive"] = "greenhouse"
    token: str = Field(pattern=r"^[a-zA-Z0-9_-]{1,90}$")
    company: str = Field(min_length=1, max_length=120)


@router.put("/watch")
def watch(source: Source):
    token = (
        source.token
        if source.provider == "greenhouse"
        else f"{source.provider}:{source.token}"
    )
    if source.provider == "remotive":
        if token != REMOTE:
            raise HTTPException(422, "Select the Remotive software feed.")
        source.company = "Remotive · Software"
    if source.token == "demo" or not source.company.strip():
        raise HTTPException(422, "Enter a valid board and company")
    with Session.begin() as db:
        db.execute(
            insert(Watch)
            .values(token=token, company=source.company.strip())
            .on_conflict_do_update(index_elements=["token"], set_={"enabled": True})
        )
    return sync_one(token)


@router.put("/watch/{token}/refresh")
def refresh(token: str):
    return sync_one(token)


@router.put("/watch/{token}/toggle")
def toggle(token: str):
    with Session.begin() as db:
        w = db.get(Watch, token, with_for_update=True)
        if not w:
            raise HTTPException(404, "Unknown board")
        w.enabled = not w.enabled
        w.claimed_until = None
        if w.enabled and token != REMOTE:
            w.next_run = datetime.now(UTC)
        return {"enabled": w.enabled}


def current(db):
    return (
        db.scalar(select(Revision.profile).order_by(Revision.version.desc()).limit(1))
        or {}
    )


def revision(row):
    from hashlib import sha256

    return sha256(
        json.dumps([row.analysis, row.review], sort_keys=True).encode()
    ).hexdigest()


class Review(InputModel):
    revision: str = Field(min_length=64, max_length=64)
    action: Literal["ignore", "restore", "preset", "reset"]
    value: str = Field(default="", max_length=80)


@router.put("/discover/{number}/review")
def review_listing(number: int, body: Review):
    with Session.begin() as db:
        row = db.get(Vacancy, number, with_for_update=True)
        if not row:
            raise HTTPException(404, "Listing unavailable")
        if revision(row) != body.revision:
            raise HTTPException(409, "The match changed. Reopen it before editing.")
        state = dict(row.review)
        if body.action == "reset":
            state = {}
        elif body.action == "preset":
            if body.value not in PRESETS:
                raise HTTPException(422, "Unknown scoring preset")
            state["preset"] = body.value
        else:
            valid = {
                f"{section}-{i}"
                for section in ("items", "checks")
                for i in range(len(row.analysis[section]))
            }
            if body.value not in valid:
                raise HTTPException(422, "Unknown requirement")
            ignored = set(state.get("ignored", []))
            if body.action == "ignore":
                ignored.add(body.value)
            else:
                ignored.discard(body.value)
            state["ignored"] = sorted(ignored)
        row.review = state
        return {"revision": revision(row)}


# One small row per relation. xmin changes on updates, including a review
# on an older page. Use an order-independent aggregate so query plans do
# not affect the token. These fixed identifiers never come from requests.
_FEED_STAMP = text(
    "SELECT "
    + ", ".join(
        f"(SELECT bit_xor(hashtextextended({key}::text, xmin::text::bigint)) FROM {table})"
        for table, key in (
            ("vacancies", "id"),
            ("watches", "token"),
            ("postings", "id"),
            ("profile_revisions", "version"),
            ("search_rules", "id"),
        )
    )
)


def feed_stamp(db):
    from hashlib import sha256

    return sha256(str(tuple(db.execute(_FEED_STAMP).one())).encode()).hexdigest()


@router.get("/discover/stamp")
def discovery_stamp():
    with Session() as db:
        return {"stamp": feed_stamp(db)}


@router.get("/discover")
def discover(
    before: int | None = Query(None, gt=0), limit: int = Query(100, ge=1, le=250)
):
    with Session() as db:
        # Capture before reading page one so concurrent writes trigger a retry.
        stamp = feed_stamp(db) if before is None else None
        profile = current(db)
        evidence = skill_sets(profile)
        watches = list(db.scalars(select(Watch).order_by(Watch.company)))
        stmt = (
            select(Vacancy, Posting.id)
            .join(Watch, Watch.token == Vacancy.token)
            .outerjoin(Posting, Posting.fingerprint == Vacancy.fingerprint)
            .where(Watch.enabled)
            .order_by(Vacancy.id.desc())
        )
        if before is not None:
            stmt = stmt.where(Vacancy.id < before)
        rows = db.execute(stmt.limit(limit + 1)).all()
        results = []
        for v, saved in rows[:limit]:
            result = reviewed(v.analysis, profile, v.review, evidence)
            results.append(
                {
                    "id": v.id,
                    "token": v.token,
                    "first_seen": v.first_seen,
                    "published": v.published,
                    "closed": v.missing >= 2,
                    "saved": saved,
                    "fingerprint": v.fingerprint,
                    "revision": revision(v),
                    **{
                        k: v.payload[k] for k in ("title", "company", "location", "url")
                    },
                    "preview": v.payload["description"][:190],
                    **result,
                }
            )
        return {
            "stamp": stamp,
            "boards": watches,
            "next": rows[limit - 1][0].id if len(rows) > limit else None,
            "rules": list(
                db.scalars(select(SearchRule).order_by(SearchRule.id.desc()))
            ),
            "preferences": {
                "experience": profile.get("experience"),
                "project_skills": sorted(
                    skills(
                        " ".join(
                            (p.get("stack") or "") + " " + p.get("contribution", "")
                            for p in profile.get("projects", [])
                            if p.get("status", "Completed") == "Completed"
                        )
                    )
                ),
                **{k: profile.get(k, "") for k in ("role", "city", "work_mode")},
                **{
                    k: (profile.get("career") or {}).get(k, "")
                    for k in ("roles", "cities")
                },
            },
            "jobs": results,
            "version": db.scalar(
                select(Revision.version).order_by(Revision.version.desc()).limit(1)
            ),
        }


@router.get("/discover/{number}")
def description(number: int):
    with Session() as db:
        row = db.get(Vacancy, number)
        if not row:
            raise HTTPException(404, "Vacancy unavailable")
        return row.payload


@router.put("/discover/{number}/save")
def save(number: int):
    with Session.begin() as db:
        row = db.get(Vacancy, number)
        if not row or row.missing >= 2:
            raise HTTPException(409, "Listing may have closed. Refresh the feed.")
        return store(
            db,
            Capture(**row.payload),
            "Demo"
            if row.token == "demo"
            else row.token.split(":")[0].title()
            if ":" in row.token
            else "Greenhouse",
        )


class InputText(InputModel):
    text: str = Field(min_length=1, max_length=65000)


@router.put("/analyze")
def analyze(body: InputText):
    with Session() as db:
        return score(extract(body.text), current(db))


@router.put("/resume/text")
def resume(body: InputText):
    return parse_resume(body.text)


async def pdf_data(request: Request):
    raw = bytearray()
    async for chunk in request.stream():
        if len(raw) + len(chunk) > 5 * 1024 * 1024:
            raise HTTPException(413, "Maximum PDF size is 5 MB.")
        raw.extend(chunk)
    if not raw.startswith(b"%PDF-"):
        raise HTTPException(422, "Choose a PDF file.")
    try:
        result = await run_in_threadpool(
            subprocess.run,
            [sys.executable, "-I", str(Path(__file__).with_name("pdf_text.py"))],
            input=bytes(raw),
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            timeout=10,
            check=True,
        )
        return json.loads(result.stdout)
    except subprocess.SubprocessError as exc:
        raise HTTPException(
            422, "Use an unlocked text PDF of up to 12 pages, or paste the text."
        ) from exc


@router.put("/resume/pdf")
async def resume_pdf(request: Request):
    text = (await pdf_data(request))["text"].strip()
    if not text:
        raise HTTPException(422, "No readable text. Paste the resume text instead.")
    return parse_resume(text)


@router.put("/resume/audit")
async def audit_pdf(request: Request, target: int | None = None):
    data = await pdf_data(request)
    text = data["text"]
    warnings = []
    if len(data["pages"]) > 1:
        warnings.append(
            "For a one-page resume, shorten repeated points or remove the least relevant project first."
        )
    if any(n < 60 for n in data["pages"]):
        warnings.append(
            "A page contains very little extractable text. Check for a scanned page, hidden text or a page break."
        )
    if data["truncated"]:
        warnings.append(
            "Text exceeds 65,000 characters. Only the beginning was checked."
        )
    if not re.search(r"[\w.+-]+@[\w.-]+\.\w+", text):
        warnings.append(
            "No readable email found. Print the email address as visible text."
        )
    for name, pattern in (
        ("education", "education|academics"),
        ("skills", "skills|technologies|technical proficiency"),
        ("experience or projects", "experience|projects|internships|employment"),
    ):
        if not re.search(r"\b(?:" + pattern + r")\b", text, re.IGNORECASE):
            warnings.append("Check the " + name + " heading in the extracted text.")
    if "\ufffd" in text or "(cid:" in text:
        warnings.append(
            "Possible encoding errors. Check fonts and copy text from your PDF."
        )
    found = skills(text)
    missing = []
    coverage = None
    if target is not None:
        with Session() as db:
            posting = db.get(Posting, target)
            if not posting:
                raise HTTPException(404, "Job unavailable.")
            report = score(extract(posting.description), {"resume_skills": found})
            missing = [
                " or ".join(item["options"])
                for item in report["items"]
                if not item["resume"]
            ]
            coverage = report["resume_score"] if found or not missing else 0
    return {
        **data,
        "warnings": warnings,
        "skills": found,
        "missing": missing,
        "coverage": coverage,
    }


class Criteria(InputModel):
    stage: Literal["", "Internship", "Fresher"] | None = None
    india: bool | None = None
    eligibility: (
        Literal["", "Detected checks met", "Needs review", "Conflict"] | None
    ) = None
    group: (
        Literal["All roles", "Reviewed", "Profile-only skills", "Grouped listings"]
        | None
    ) = None
    city: str = Field(default="", max_length=100)
    mode: Literal["", "Remote", "Hybrid", "On-site"] = ""
    days: int = Field(default=0, ge=0, le=365)
    minimum: int = Field(default=0, ge=0, le=100)
    skill: str = Field(default="", max_length=80)
    exclude: str = Field(default="", max_length=150)
    hide_saved: bool = False
    name: str = Field(min_length=1, max_length=80, pattern=r"\S")
    search: str = Field(max_length=300)
    source: str = Field(max_length=110)
    sort: Literal["Recommended", "Best match", "Newest", "Resume fit"]
    filter: Literal[
        "All open",
        "Unsaved",
        "Internships",
        "No known conflicts",
        "70% or higher",
        "Required skills and checks met",
        "Possibly closed",
    ]


@router.put("/searches")
def remember(query: Criteria):
    with Session.begin() as db:
        latest = db.scalar(select(Vacancy.id).order_by(Vacancy.id.desc()).limit(1))
        db.add(
            SearchRule(criteria=query.model_dump(exclude_none=True), seen=latest or 0)
        )
    return {"saved": True}


class Action(InputModel):
    action: Literal["read", "pause", "resume", "remove"]
    through: int = Field(ge=0, default=0)


@router.put("/searches/{number}")
def update_rule(number: int, change: Action):
    with Session.begin() as db:
        rule = db.get(SearchRule, number, with_for_update=True)
        if not rule:
            raise HTTPException(404, "Search unavailable")
        if change.action == "remove":
            db.delete(rule)
        elif change.action == "read":
            rule.seen = max(rule.seen, change.through)
        else:
            rule.enabled = change.action == "resume"
    return {"updated": True}
