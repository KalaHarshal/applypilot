"""Local personal workspace sessions for the single-process dashboard."""

import os
import re
import secrets
import time

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import Field

from app.validation import InputModel

router = APIRouter(prefix="/api/v1")
COOKIE = "pilot_session"
LIFETIME = 12 * 3600
_sessions: dict[str, float] = {}


class Unlock(InputModel):
    key: str = Field(max_length=128)


def protected():
    return os.getenv("WORKSPACE") == "personal"


def valid(key: str):
    expected = os.getenv("PILOT_ACCESS_KEY", "")
    return bool(re.fullmatch("[a-f0-9]{48}", expected)) and secrets.compare_digest(
        key.encode(), expected.encode()
    )


def allowed(request: Request):
    if not protected():
        return True
    header = request.headers.get("authorization", "")
    if header.startswith("Bearer ") and valid(header[7:]):
        return True
    return _sessions.get(request.cookies.get(COOKIE, ""), 0) > time.monotonic()


@router.get("/session")
async def state(request: Request):
    return {"protected": protected(), "unlocked": allowed(request)}


@router.put("/session")
async def unlock(body: Unlock, request: Request, response: Response):
    if not protected() or not valid(body.key):
        raise HTTPException(401, "Check the personal access key in your current .env.")
    now = time.monotonic()
    _sessions.pop(request.cookies.get(COOKIE, ""), None)
    for sid, expiry in list(_sessions.items()):
        if expiry <= now:
            del _sessions[sid]
    if len(_sessions) >= 64:
        del _sessions[next(iter(_sessions))]
    sid = secrets.token_urlsafe(32)
    _sessions[sid] = now + LIFETIME
    response.set_cookie(
        COOKIE, sid, max_age=LIFETIME, httponly=True, samesite="strict", path="/api/v1"
    )
    return {"unlocked": True}


@router.put("/session/lock")
async def lock(request: Request, response: Response):
    _sessions.pop(request.cookies.get(COOKIE, ""), None)
    response.delete_cookie(COOKIE, path="/api/v1")
    return {"unlocked": False}
