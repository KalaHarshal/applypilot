import os
import re
from datetime import UTC, datetime, timedelta

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError, OperationalError
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app import access
from app.assistant import router as assistant_router
from app.db import Activity, Heartbeat, ResumeVersion, Revision, Session, Watch
from app.discovery import router as discovery_router
from app.github import router as github_router
from app.inbox import router as inbox_router
from app.personal import router as personal_router
from app.planner import router as planner_router
from app.privacy import router as privacy_router
from app.profile import Edit, Snapshot
from app.studio import router as studio_router
from app.tracker import router
from app.transfer import router as transfer_router

app = FastAPI(title="ApplyPilot", version="0.44.2", docs_url=None, redoc_url=None)
app.include_router(access.router)
app.include_router(router)
app.include_router(privacy_router)
app.include_router(inbox_router)
app.include_router(personal_router)
app.include_router(assistant_router)
app.include_router(discovery_router)
app.include_router(studio_router)
app.include_router(transfer_router)
app.include_router(github_router)
app.include_router(planner_router)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1"])
origins = set(
    os.getenv("APP_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
)


@app.middleware("http")
async def local_only(request: Request, call_next):
    origin = request.headers.get("origin")
    if request.url.path.startswith("/api/v1/extension/"):
        if request.method != "POST" or not re.fullmatch(
            r"chrome-extension://[a-p]{32}", origin or ""
        ):
            return JSONResponse({"detail": "Open the Chrome extension"}, 403)
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        return response
    # A link from another site can open the static dashboard shell only.
    opening_dashboard = (
        request.method == "GET"
        and request.url.path == "/"
        and origin is None
        and request.headers.get("sec-fetch-mode") == "navigate"
        and request.headers.get("sec-fetch-dest") == "document"
    )
    cross_site = request.headers.get("sec-fetch-site") == "cross-site"
    if (origin and origin not in origins) or (cross_site and not opening_dashboard):
        return JSONResponse({"detail": "Untrusted origin"}, 403)
    if request.method != "GET" and (
        origin not in origins or request.headers.get("x-applypilot") != "1"
    ):
        return JSONResponse({"detail": "Use the local dashboard"}, 403)
    if (
        request.url.path.startswith("/api/")
        and request.url.path not in {"/api/v1/health", "/api/v1/session"}
        and not access.allowed(request)
    ):
        return JSONResponse(
            {"detail": "Unlock the personal workspace"},
            401,
            headers={"Cache-Control": "no-store"},
        )
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(OperationalError)
async def unavailable(request, exc):
    return JSONResponse({"detail": "Database unavailable"}, 503)


@app.get("/api/v1/health")
def health():
    with Session() as db:
        stamp = db.scalar(select(Heartbeat.seen_at).where(Heartbeat.name == "worker"))
        fresh = bool(stamp and datetime.now(UTC) - stamp < timedelta(seconds=50))
        return {
            "database": "online",
            "worker": "online" if fresh else "waiting",
            "heartbeat": stamp,
            "mode": os.getenv("WORKSPACE", "demo"),
        }


def latest(db):
    return db.scalar(select(Revision).order_by(Revision.version.desc()).limit(1))


@app.get("/api/v1/profile", response_model=Snapshot | None)
def read():
    with Session() as db:
        return latest(db)


@app.get("/api/v1/history", response_model=list[Snapshot])
def history():
    with Session() as db:
        return db.scalars(
            select(Revision).order_by(Revision.version.desc()).limit(20)
        ).all()


@app.put("/api/v1/profile", response_model=Snapshot)
def save(edit: Edit):
    conflict = HTTPException(
        409, "Profile changed in another tab. Reload before saving."
    )
    try:
        with Session.begin() as db:
            current = latest(db)
            if edit.version != (current.version if current else 0):
                raise conflict
            data = edit.profile.model_dump()
            if current and current.profile == data:
                return current
            # The unique version also prevents two concurrent writers from committing.
            row = Revision(version=edit.version + 1, profile=data)
            db.add(row)
            db.flush()
            return row
    except IntegrityError as exc:
        if getattr(exc.orig, "sqlstate", None) == "23505":
            raise conflict from exc
        raise


@app.get("/api/v1/setup-counts")
def setup_counts():
    with Session() as db:
        return {
            "boards": db.scalar(
                select(func.count(Watch.token)).where(
                    Watch.enabled, Watch.token != "demo"
                )
            ),
            "activities": db.scalar(
                select(func.count(Activity.id)).where(Activity.status != "Cancelled")
            ),
            "resumes": db.scalar(select(func.count(ResumeVersion.id))),
        }


if static_path := os.getenv("STATIC_DIR"):
    from fastapi.staticfiles import StaticFiles

    app.mount("/", StaticFiles(directory=static_path, html=True), name="dashboard")
