"""Read public commit metadata on demand. Never persist raw GitHub responses."""

import json
import re
from http.client import HTTPException as TransportError
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, Request, build_opener

from fastapi import APIRouter, HTTPException
from pydantic import ConfigDict, Field, field_validator

from app.matching import skills
from app.validation import InputModel

router = APIRouter(prefix="/api/v1/github")
SHA = r"^[0-9a-f]{40}$"


class Repository(InputModel):
    model_config = ConfigDict(extra="forbid")
    repo: str = Field(max_length=200)

    @field_validator("repo")
    @classmethod
    def normalize(cls, value):
        value = (
            value.strip()
            .removeprefix("https://github.com/")
            .removesuffix("/")
            .removesuffix(".git")
        )
        if not re.fullmatch(
            r"[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9._-]{1,100}", value
        ) or value.split("/")[1] in {".", ".."}:
            raise ValueError("Use owner/repository or its public GitHub URL")
        return value


class Commit(Repository):
    sha: str = Field(pattern=SHA)


class Evidence(Commit):
    paths: list[str] = Field(min_length=1, max_length=8)
    confirmed: bool = Field(strict=True)
    tags: list[str] = Field(min_length=1, max_length=12)

    @field_validator("confirmed")
    @classmethod
    def ownership(cls, value):
        if not value:
            raise ValueError("Confirm your personal contribution")
        return value

    @field_validator("paths")
    @classmethod
    def valid_files(cls, paths):
        if len(set(paths)) != len(paths) or not all(valid_path(p) for p in paths):
            raise ValueError("Choose distinct repository files")
        return paths


def valid_path(path):
    return (
        isinstance(path, str)
        and 0 < len(path) <= 500
        and path.isprintable()
        and "\\" not in path
        and not set(path.split("/")).intersection({"", ".", ".."})
    )


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise HTTPException(422, "Repository moved. Use its current GitHub address.")


def request(path):
    return github_json("repos/" + path)


def github_json(path):
    req = Request(
        "https://api.github.com/" + path,
        headers={
            "User-Agent": "ApplyPilot/0.7",
            "Accept": "application/vnd.github+json",
        },
    )
    try:
        with build_opener(NoRedirect).open(req, timeout=12) as response:
            body = response.read(5_000_001)
        if len(body) > 5_000_000:
            raise HTTPException(413, "GitHub response too large. Narrow the request.")
        return json.loads(body)
    except HTTPError as exc:
        if exc.code in (403, 429):
            raise HTTPException(
                429, "GitHub limited this request. Try again later."
            ) from exc
        if exc.code in (404, 409):
            raise HTTPException(
                404, "No public GitHub data found. Check the username or repository."
            ) from exc
        raise HTTPException(502, "GitHub could not complete this request.") from exc
    except (OSError, TransportError, ValueError) as exc:
        raise HTTPException(
            502, "Cannot reach GitHub. Check your connection and retry."
        ) from exc


def summary(row):
    sha = row["sha"]
    if not re.fullmatch(SHA, sha):
        raise ValueError
    commit = row["commit"]
    return {
        "sha": sha,
        "title": commit["message"].partition("\n")[0][:160],
        "author": (row.get("author") or {}).get("login") or "Unlinked author",
        "date": (commit.get("author") or {}).get("date"),
    }


@router.put("/commits")
def commits(body: Repository):
    rows = request(body.repo + "/commits")
    try:
        return {"repo": body.repo, "commits": [summary(r) for r in rows[:30]]}
    except (KeyError, TypeError, ValueError, AttributeError) as exc:
        raise HTTPException(502, "Incomplete GitHub history.") from exc


class Inspect(Commit):
    contribution: str = Field(max_length=700)


@router.put("/inspect")
def inspect(body: Inspect):
    row = request(body.repo + "/commits/" + body.sha)
    try:
        if row["sha"] != body.sha:
            raise ValueError
        paths = [
            f["filename"]
            for f in row["files"]
            if f["status"] != "removed" and valid_path(f["filename"])
        ]
        return {
            **summary(row),
            "repo": body.repo,
            "paths": paths,
            "tags": skills(body.contribution),
        }
    except (KeyError, TypeError, ValueError, AttributeError) as exc:
        raise HTTPException(502, "Incomplete GitHub commit.") from exc


@router.put("/project")
def project_overview(body: Repository):
    """Return compact suggestions only. Never run repository code."""
    import base64

    row = request(body.repo)
    languages = request(body.repo + "/languages")
    if not isinstance(row, dict) or not isinstance(languages, dict):
        raise HTTPException(502, "Incomplete repository metadata.")
    hints = list(languages)[:10]
    manifests = []
    for path in ("package.json", "requirements.txt", "pubspec.yaml"):
        try:
            data = request(body.repo + "/contents/" + path)
        except HTTPException as exc:
            if exc.status_code == 404:
                continue
            raise
        if (
            not isinstance(data, dict)
            or data.get("encoding") != "base64"
            or len(data.get("content", "")) > 300000
        ):
            continue
        try:
            text = base64.b64decode(data["content"]).decode("utf-8")
            if path == "package.json":
                packages = json.loads(text)
                deps = list(packages.get("dependencies", {})) + list(
                    packages.get("devDependencies", {})
                )
            else:
                deps = re.findall(r"(?m)^\s*([a-zA-Z][\w.-]*)\s*(?=[:=<>~!\[]|$)", text)
            manifests.append(path)
            hints.extend(
                {
                    "next": "Next.js",
                    "socket.io-client": "Socket.IO",
                    "express": "Express",
                    "pg": "PostgreSQL",
                    "mongoose": "MongoDB",
                    "firebase_core": "Firebase",
                    "react-native": "React Native",
                }.get(x, x)
                for x in deps[:250]
            )
        except (KeyError, TypeError, ValueError, AttributeError):
            continue
    return {
        "repo": body.repo,
        "description": str(row.get("description") or "")[:500],
        "languages": list(languages)[:10],
        "manifests": manifests,
        "skills": skills(", ".join(hints))[:24],
    }


class ProjectList(InputModel):
    owner: str = Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9-]{0,38}$")
    page: int = Field(default=1, ge=1, le=10000)
    confirmed: bool = Field(strict=True)


@router.put("/repositories")
def repositories(body: ProjectList):
    if not body.confirmed:
        raise HTTPException(403, "Confirm the GitHub username first.")
    rows = github_json(
        f"users/{body.owner}/repos?type=owner&per_page=100&sort=updated&page={body.page}"
    )
    if not isinstance(rows, list):
        raise HTTPException(502, "GitHub returned an invalid repository list.")
    items = []
    for row in rows:
        if not isinstance(row, dict) or row.get("private") is not False:
            continue
        owner, _, name = str(row.get("full_name", "")).partition("/")
        if (
            owner.casefold() != body.owner.casefold()
            or not re.fullmatch(r"[\w.-]{1,100}", name, re.ASCII)
            or name in (".", "..")
        ):
            continue
        items.append(
            {
                "name": name,
                "language": str(row.get("language") or "")[:80],
                "description": str(row.get("description") or "")[:400],
                "fork": bool(row.get("fork")),
                "archived": bool(row.get("archived")),
            }
        )
    return {"items": items, "more": len(rows) == 100}
