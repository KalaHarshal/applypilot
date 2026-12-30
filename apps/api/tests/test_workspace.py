import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.db import (
    Activity,
    Application,
    Event,
    Heartbeat,
    InboxItem,
    Pairing,
    Posting,
    ResumeVersion,
    Revision,
    SearchRule,
    Session,
    Submission,
    Vacancy,
    Watch,
    engine,
)
from app.main import app
from app.seed import seed
from app.worker import tick

client = TestClient(app, base_url="http://localhost:3000")
headers = {"origin": "http://localhost:3000", "x-applypilot": "1"}
url = "/api/v1/profile"


@pytest.fixture(autouse=True)
def empty_workspace():
    if not engine.url.database.endswith("_test"):
        pytest.fail("Use a disposable database ending in _test")
    with Session.begin() as db:
        for model in [
            Activity,
            InboxItem,
            ResumeVersion,
            SearchRule,
            Submission,
            Event,
            Application,
            Posting,
            Pairing,
            Vacancy,
            Watch,
        ]:
            db.execute(delete(model))
        db.execute(delete(Revision))
        db.execute(delete(Heartbeat))


def save(version, **fields):
    return client.put(
        url, json={"version": version, "profile": fields}, headers=headers
    )


def test_new_profile():
    assert client.get(url).json() is None
    result = save(0, name=" Asha ", skills=["React", "react", "C++"]).json()
    assert result["profile"]["skills"] == ["React", "C++"]
    assert result["profile"]["name"] == "Asha"
    assert save(1, name="Asha", skills=["React", "C++"]).json()["version"] == 1


def test_seed_preserves_edits():
    seed()
    save(1, name="Asha")
    seed()
    assert client.get(url).json()["profile"]["name"] == "Asha"
    assert [r["version"] for r in client.get("/api/v1/history").json()] == [2, 1]


def test_stale_update():
    assert save(0, name="Asha").status_code == 200
    assert save(0, name="Dee").status_code == 409


@pytest.mark.parametrize(
    "fields",
    [
        {"name": "  "},
        {"name": "M", "portfolio": "file:///bad"},
        {"name": "M", "email": "bad"},
        {"name": "M", "skills": ["x" * 41]},
    ],
)
def test_invalid(fields):
    assert save(0, **fields).status_code == 422


def test_local_origin_required():
    assert client.put(url).status_code == 403
    assert (
        client.get(url, headers={"origin": "https://other.example"}).status_code == 403
    )
    assert client.get(url, headers={"host": "bad.example"}).status_code == 400


def test_heartbeat():
    assert client.get("/api/v1/health").json()["worker"] == "waiting"
    tick()
    tick()
    assert client.get("/api/v1/health").json()["worker"] == "online"


board = "/api/v1/applications"
job = {
    "title": "Web Intern",
    "company": "Local Demo",
    "url": "https://example.org/jobs?id=42&utm_source=abc",
    "description": "React role",
}
ext = {"Origin": "chrome-extension://" + "a" * 32, "sec-fetch-site": "cross-site"}


def test_duplicate_save_preserves_snapshot():
    first = client.put(board, headers=headers, json=job).json()
    retry = client.put(
        board,
        headers=headers,
        json={
            **job,
            "url": "https://example.org/jobs/?id=42",
            "description": "changed",
        },
    ).json()
    assert retry == {"id": first["id"], "duplicate": True}
    assert client.get(f"{board}/{first['id']}").json()["description"] == "React role"
    assert not client.put(
        board, headers=headers, json={**job, "url": "https://example.org/jobs?id=43"}
    ).json()["duplicate"]


def test_manual_normalization():
    data = {**job, "url": ""}
    client.put(board, headers=headers, json=data)
    assert client.put(
        board, headers=headers, json={**data, "company": " LOCAL   demo "}
    ).json()["duplicate"]


def test_history_and_followup():
    number = client.put(board, headers=headers, json=job).json()["id"]
    path = f"{board}/{number}"
    state = {
        "version": 1,
        "follow_up": "2026-12-17",
        "notes": "Ask about stipend",
        "stage": "Interview",
    }
    assert client.put(path, headers=headers, json=state).json()["version"] == 2
    assert client.put(path, headers=headers, json=state).status_code == 409
    assert (
        client.put(
            path, headers=headers, json={**state, "version": 2, "stage": "Rejected"}
        ).status_code
        == 200
    )
    saved = client.get(board).json()[0]
    assert saved["follow_up"] is None and saved["applied_at"]
    assert len(client.get(path).json()["events"]) == 3


@pytest.mark.parametrize(
    "link", ["file:///home", "javascript:alert(1)", "https://user:pass@example.org"]
)
def test_invalid_link(link):
    assert (
        client.put(board, headers=headers, json={**job, "url": link}).status_code == 422
    )


def test_pair_capture_revoke():
    endpoint = "/api/v1/extension/"
    code = client.put("/api/v1/connection?action=generate", headers=headers).json()
    assert client.post(endpoint + "pair", headers=headers, json=code).status_code == 403
    token = client.post(endpoint + "pair", headers=ext, json=code).json()["token"]
    assert client.post(endpoint + "pair", headers=ext, json=code).status_code == 401
    auth = {**ext, "Authorization": "Bearer " + token}

    def send(h):
        return client.post(endpoint + "capture", headers=h, json=job)

    assert send(ext).status_code == 401
    assert send({**auth, "Origin": "chrome-extension://" + "b" * 32}).status_code == 401
    assert not send(auth).json()["duplicate"]
    assert send(auth).json()["duplicate"]
    assert client.get(board, headers=auth).status_code == 403
    assert client.get(url, headers=auth).status_code == 403
    client.put("/api/v1/connection?action=revoke", headers=headers)
    assert send(auth).status_code == 401


def test_demo_repeat():
    seed()
    seed()
    assert len(client.get(board).json()) == 7


def board_data(*numbers):
    return {
        "meta": {"total": len(numbers)},
        "jobs": [
            {
                "id": i,
                "absolute_url": f"https://example.org/jobs/{i}",
                "title": "Frontend Intern",
                "location": {"name": "Pune"},
                "content": "&lt;p&gt;React or Vue required&lt;/p&gt;",
            }
            for i in numbers
        ],
    }


def test_discovery_lifecycle(monkeypatch):
    feed = "/api/v1/discover"
    config = "/api/v1/watch"

    def data():
        return client.get(feed).json()["jobs"]

    def set_response(value):
        monkeypatch.setattr("app.discovery.fetch", lambda token: value)

    set_response(board_data(1, 2))
    assert client.put(
        config, json={"company": "Example", "token": "example"}, headers=headers
    ).json() == {"count": 2}

    def sync():
        return client.put(config + "/example/refresh", headers=headers).json()

    sync()
    assert len(data()) == 2
    assert not client.get(board).json()
    target = next(j for j in data() if j["url"].endswith("/1"))
    path = feed + "/" + str(target["id"])
    assert client.get(path).json()["description"] == "React or Vue required"
    stamp = client.get(feed).json()["stamp"]
    assert client.get(feed + "/stamp").json() == {"stamp": stamp}
    assert not client.put(path + "/save", headers=headers).json()["duplicate"]
    assert client.get(feed + "/stamp").json()["stamp"] != stamp
    assert client.put(path + "/save", headers=headers).json()["duplicate"]
    assert len(client.get(board).json()) == 1
    for broken in [
        board_data(),
        {**board_data(2), "meta": {"total": 2}},
        {"jobs": [None], "meta": {"total": 1}},
    ]:
        set_response(broken)
        assert sync()["error"]
        assert len(data()) == 2 and not any(j["closed"] for j in data())
    set_response(board_data(2))
    sync()
    assert not any(j["closed"] for j in data())
    sync()
    assert sum(j["closed"] for j in data()) == 1
    assert client.put(path + "/save", headers=headers).status_code == 409
    assert client.get(board).json()[0]["stage"] == "Saved"
    set_response(board_data(1, 2))
    sync()
    assert not any(j["closed"] for j in data())
    assert not client.put(config + "/example/toggle", headers=headers).json()["enabled"]
    assert not data()


def test_invalid_source():
    assert (
        client.put(
            "/api/v1/watch",
            json={"company": "Test", "token": "https://example.org/"},
            headers=headers,
        ).status_code
        == 422
    )


def test_match_evidence():
    result = client.put(
        "/api/v1/analyze",
        headers=headers,
        json={"text": "React, SQL. Preferred: Docker."},
    )
    assert result.json()["score"] is None
    save(
        0,
        name="User",
        skills=["React", "Python"],
        resume_skills=["React"],
        grad_year=2026,
    )
    result = client.put(
        "/api/v1/analyze",
        headers=headers,
        json={
            "text": "React or Vue, SQL. Responsibilities: Build Python services. Preferred: Docker. Batch of 2027."
        },
    ).json()
    assert result["score"] == 55 and result["resume_score"] == 25
    assert result["checks"][0]["result"] == "Conflict"
    assert result["items"][0]["options"] == ["React", "Vue"]


def test_resume_aliases():
    assert client.put(
        "/api/v1/resume/text",
        headers=headers,
        json={"text": "NodeJS JavaScript React.js C++ Postgres"},
    ).json()["skills"] == ["C++", "JavaScript", "Node.js", "PostgreSQL", "React"]
    assert client.get(url).json() is None


def test_bad_pdf():
    assert (
        client.put("/api/v1/resume/pdf", headers=headers, content=b"bad").status_code
        == 422
    )
    assert (
        client.put(
            "/api/v1/resume/pdf", headers=headers, content=b"%PDF-1.5 broken"
        ).status_code
        == 422
    )


def test_worker_runs_only_due_boards(monkeypatch):
    from app.discovery import sync_one

    monkeypatch.setattr("app.discovery.fetch", lambda token: board_data(42))
    with Session.begin() as db:
        db.add(Watch(token="scheduled", company="Test"))
        db.add(Watch(token="disabled", company="Paused", enabled=False))
    assert sync_one() == {"count": 1}
    assert sync_one() is None
    with Session() as db:
        watch = db.get(Watch, "scheduled")
        assert (watch.next_run - watch.synced).total_seconds() == 21600
        assert db.get(Watch, "disabled").synced is None


def test_rules_and_unknowns():
    from app.matching import extract, score

    data = extract(
        "Minimum 2 years of experience. Required: Java. Preferred: Docker or AWS. Minimum CGPA 7.5."
    )
    result = score(data, {"skills": ["JavaScript", "AWS"], "experience": 1})
    assert result["score"] == 28.6
    assert [c["result"] for c in result["checks"]] == ["Conflict", "Unknown"]
    assert score(extract("Read the posting."), {"skills": ["Java"]})["score"] is None


def test_scoped_contact_values():
    save(0, name="Maya Rao", email="maya@example.org", phone="+91 00000", city="Pune")

    def pair(allow):
        code = client.put(
            "/api/v1/connection?action=generate&autofill=" + allow, headers=headers
        ).json()
        token = client.post("/api/v1/extension/pair", headers=ext, json=code).json()[
            "token"
        ]
        return {**ext, "Authorization": "Bearer " + token}

    path = "/api/v1/extension/fields"
    keys = {"keys": ["email", "first_name"]}
    old = pair("false")
    assert client.post(path, json=keys, headers=old).status_code == 403
    auth = pair("true")
    assert client.post(path, json=keys, headers=old).status_code == 401
    assert client.post(path, json=keys, headers=auth).json() == {
        "values": {"email": "maya@example.org"}
    }
    assert (
        client.post(path, json={"keys": ["projects"]}, headers=auth).status_code == 422
    )
    client.put("/api/v1/connection?action=revoke", headers=headers)
    assert client.post(path, json=keys, headers=auth).status_code == 401


def test_draft_ranking(monkeypatch):
    monkeypatch.delenv("OLLAMA_MODEL", raising=False)
    save(
        0,
        name="Maya",
        projects=[
            {"name": "Other", "contribution": "I wrote SQL reports."},
            {"name": "Planner", "contribution": "I developed a React UI."},
        ],
    )
    number = client.put(board, headers=headers, json=job).json()["id"]
    path = f"{board}/{number}"
    assert client.get(path + "/assistant").json()["projects"][0]["name"] == "Planner"
    params = {"question": "What did you build?", "version": 1, "project": 0}
    draft = client.put(path + "/draft", headers=headers, json=params).json()
    assert "Planner" in draft["answer"] and "React" in draft["bullet"]
    assert (
        client.put(
            path + "/draft", headers=headers, json={**params, "ai": True}
        ).status_code
        == 409
    )
    save(1, name="Maya")
    assert client.put(path + "/draft", headers=headers, json=params).status_code == 409


def test_confirm_once():
    import base64
    import hashlib

    number = client.put(board, headers=headers, json=job).json()["id"]
    path = f"{board}/{number}"
    pdf = b"%PDF-1.7\nexample\n%%EOF"
    payload = {
        "version": 1,
        "profile_version": None,
        "confirmed": True,
        "filename": "my.pdf",
        "pdf": base64.b64encode(pdf).decode(),
        "answer": "Reviewed",
    }

    def send(**overrides):
        return client.put(
            path + "/confirm", headers=headers, json={**payload, **overrides}
        )

    assert send(confirmed=False).status_code == 422
    assert send(pdf="bad").status_code == 422
    assert send(version=2).status_code == 409
    assert send().json()["checksum"] == hashlib.sha256(pdf).hexdigest()
    assert send().status_code == 409
    assert client.get(path + "/resume").content == pdf
    assert client.get(path + "/assistant").json()["record"]["answer"] == "Reviewed"
    assert client.get(board).json()[0]["stage"] == "Applied"
    assert len(client.get(path).json()["events"]) == 2
    row = client.get("/api/v1/planner/metrics").json()[0]
    assert row["profile"] == "Unrecorded" and row["outcome"] == "Active"
    assert row["pdf"] == hashlib.sha256(pdf).hexdigest()[:12]


def test_metrics_keep_submitted_profile_version():
    save(0, name="Maya")
    number = client.put(board, headers=headers, json=job).json()["id"]
    assert client.put(
        f"{board}/{number}/confirm",
        headers=headers,
        json={"version": 1, "profile_version": 1, "confirmed": True},
    ).is_success
    save(1, name="Maya Rao")
    row = client.get("/api/v1/planner/metrics").json()[0]
    assert row["profile"] == "v1" and row["pdf"] == "No PDF"
    assert len(row["month"]) == 7


def test_local_model_guard(monkeypatch):
    import json

    from app import assistant

    class Model:
        status = 200
        text = "I built a React UI."

        def request(self, *args, **kwargs):
            assert "React" in kwargs["body"]

        def getresponse(self):
            return self

        def read(self, limit):
            return json.dumps(
                {
                    "response": json.dumps(
                        {"answer": self.text, "bullet": "Built the interface."}
                    )
                }
            )

        def close(self):
            pass

    monkeypatch.setattr(assistant, "HTTPConnection", lambda *args, **kwargs: Model())
    facts = {"project": "Planner", "contribution": "I built a React UI."}
    assert assistant.generate("test", facts).answer == Model.text
    Model.text = "I saved 30% using Docker."
    with pytest.raises(ValueError):
        assistant.generate("test", facts)


def test_resume_round_trip():
    from io import BytesIO

    from pypdf import PdfReader

    seed()
    target = client.get(board).json()[0]["id"]
    path = "/api/v1/resumes"
    body = {
        "name": "Maya & Co",
        "headline": "Engineer",
        "contact": "a@example.org",
        "layout": "Editorial",
        "order": ["projects", "skills", "summary", "education", "experience"],
        "projects": "React <UI>",
        "skills": "Java, React",
        "summary": "",
        "education": "",
        "experience": "Built tools.\n" * 120,
    }
    draft = {"label": "First", "target": target, "body": body}
    v = client.put(path, json=draft, headers=headers).json()
    draft.update(parent=v["id"], label="Second")
    body.update(layout="Classic", projects="New project")
    assert client.put(path, json=draft, headers=headers).is_success
    assert client.get(path).json()[1] == v
    pdf = client.get(f"{path}/{v['id']}/pdf")
    pages = PdfReader(BytesIO(pdf.content)).pages
    assert len(pages) > 1 and "React <UI>" in pages[0].extract_text()
    body["order"][0] = "skills"
    assert client.put(path, json=draft, headers=headers).status_code == 422


def test_search_watermark_and_provider(monkeypatch):
    job = {
        "id": "abc",
        "title": "Frontend",
        "descriptionPlain": "React",
        "jobUrl": "https://example.org/job",
        "isListed": True,
    }
    monkeypatch.setattr(
        "app.discovery.read_board",
        lambda url: {"jobs": [job, dict(job, isListed=False, id="private")]},
    )
    path = "/api/v1/searches"
    criteria = {
        "name": "React",
        "filter": "Unsaved",
        "search": "React",
        "source": "",
        "sort": "Recommended",
    }
    assert client.put(path, json=criteria, headers=headers).is_success
    assert client.put(
        "/api/v1/watch",
        json={"provider": "ashby", "company": "Test", "token": "test"},
        headers=headers,
    ).json() == {"count": 1}

    def feed():
        return client.get("/api/v1/discover").json()

    rule = feed()["rules"][0]
    vacancy = feed()["jobs"][0]
    assert vacancy["token"] == "ashby:test" and vacancy["id"] > rule["seen"]
    path += f"/{rule['id']}"
    for action in ["read", "pause", "resume", "remove"]:
        assert client.put(
            path, json={"action": action, "through": vacancy["id"]}, headers=headers
        ).is_success
        if action == "read":
            assert feed()["rules"][0]["seen"] == vacancy["id"]
        if action == "pause":
            assert not feed()["rules"][0]["enabled"]
    assert not feed()["rules"]


def test_lever_pages(monkeypatch):
    from app.discovery import fetch, normalize

    def page(url):
        count = 100 if url.endswith("skip=0") else 1
        return [
            {
                "id": f"{count}-{n}",
                "categories": {},
                "text": "Developer",
                "hostedUrl": "https://example.org/job",
                "lists": [{"text": "Skills", "content": "<li>Python</li>"}],
            }
            for n in range(count)
        ]

    monkeypatch.setattr("app.discovery.read_board", page)
    roles = normalize(fetch("lever:test"), "Example")
    assert len(roles) == 101 and "Python" in roles["1-0"][0].description


planner = "/api/v1/planner"


def sample_plan():
    seed()
    card = next(c for c in client.get(board).json() if c["stage"] == "Applied")
    return {
        "kind": "Interview",
        "application_id": card["id"],
        "title": "Review, " + "É" * 65,
        "starts": "2026-01-01T15:30:00+05:30",
        "zone": "Asia/Kolkata",
        "details": {"notes": "private notes", "location": "Pune; Office"},
    }


def plan(data):
    return client.put(planner, json=data, headers=headers)


def test_private_calendar_and_edits():
    data = sample_plan()
    data["zone"] = "Asia/Calcutta"  # Chromium alias for Asia/Kolkata
    row = plan(data).json()
    path = planner + f"/{row['id']}/calendar"
    calendar = client.get(path)
    assert "DTSTART:20260101T100000Z" in calendar.text
    assert "DTEND:20260101T104500Z" in calendar.text
    assert "private notes" not in calendar.text
    assert all(len(line) <= 75 for line in calendar.content.split(b"\r\n"))
    assert r"Pune\; Office" in calendar.text
    data.update(id=row["id"], version=row["version"], starts="2026-02-02T12:00:00Z")
    assert plan(data).is_success
    assert plan(data).status_code == 409
    assert "DTSTART:20260202T120000Z" in client.get(path).text
    assert plan({**data, "starts": "2026-01-01T00:00:00"}).status_code == 422
    assert plan({**data, "zone": "Bad/Zone"}).status_code == 422


def test_closed_cancels_schedule_preserves_interviews():
    data = sample_plan()
    assert plan(data).is_success
    for _ in range(2):
        assert plan({**data, "kind": "Response"}).is_success
    for version, stage in enumerate(["Interview", "Rejected"], 1):
        assert client.put(
            board + "/" + str(data["application_id"]),
            headers=headers,
            json={"stage": stage, "version": version, "notes": "", "follow_up": None},
        ).is_success
    assert plan(data).status_code == 409
    entries = client.get(planner).json()["entries"]
    assert entries[0]["status"] == "Cancelled"
    metrics = client.get(planner + "/metrics").json()
    assert any(m["interview"] and m["outcome"] == "Rejected" for m in metrics)
    assert sum(m["interview"] for m in metrics) == 2
    assert sum(m["response"] for m in metrics) == 1
    assert client.get(planner + "/metrics?exclude_recent=true").json() == []


@pytest.mark.parametrize("failure", ["none", "connect", "uncertain"])
def test_mail_delivery(monkeypatch, failure):
    from unittest.mock import MagicMock

    from app.mail import send_due

    data = sample_plan()
    data["details"]["email"] = True
    monkeypatch.setenv("PILOT_INBOX", "")
    assert plan(data).status_code == 409
    monkeypatch.setenv("PILOT_INBOX", "owner@example.org")
    monkeypatch.setenv("PILOT_SMTP_PASSWORD", "test")
    monkeypatch.setenv("PILOT_SMTP_HOST", "smtp.example.org")
    server = MagicMock()
    transport = server.return_value.__enter__.return_value
    if failure == "connect":
        server.side_effect = OSError()
    if failure == "uncertain":
        transport.send_message.side_effect = OSError()
    monkeypatch.setattr("app.mail.smtplib.SMTP_SSL", server)
    assert plan(data).is_success
    send_due()
    send_due()
    assert server.call_count == 1
    row = client.get(planner).json()["entries"][0]
    assert (
        row["delivery"]
        == {"none": "Sent", "connect": "Queued", "uncertain": "Review"}[failure]
    )
    if failure != "connect":
        assert transport.send_message.call_args.kwargs["to_addrs"] == [
            "owner@example.org"
        ]
        assert "private notes" not in str(transport.send_message.call_args.args[0])


def test_github_selection_and_minimal_payload(monkeypatch):
    sha = "a" * 40
    public = {
        "sha": sha,
        "commit": {
            "message": "Build page\nprivate detail",
            "author": {"email": "hidden@example.org"},
        },
        "files": [
            {"filename": "src/My App.tsx", "patch": "private diff", "status": "added"},
            {"filename": "old.ts", "status": "removed"},
        ],
    }

    def fixture(path):
        assert path.startswith("sample/app/commits")
        return [public] if path.endswith("commits") else public

    monkeypatch.setattr("app.github.request", fixture)
    data = {"repo": "https://github.com/sample/app.git"}
    history = client.put("/api/v1/github/commits", json=data, headers=headers)
    assert history.json()["commits"][0]["title"] == "Build page"
    response = client.put(
        "/api/v1/github/inspect",
        json={**data, "sha": sha, "contribution": "I used React."},
        headers=headers,
    )
    assert response.json()["paths"] == ["src/My App.tsx"]
    assert response.json()["tags"] == ["React"]
    for output in [history, response]:
        assert "private" not in output.text and "hidden@example.org" not in output.text


def test_github_consent_and_ranking():
    from app.assistant import ranked

    entry = {
        "repo": "example/widgets",
        "sha": "f" * 40,
        "confirmed": True,
        "paths": ["src/main.tsx"],
        "tags": ["React"],
    }
    base = {"name": "Widgets", "contribution": "I built a React form"}

    def submit(item):
        return save(0, name="Alex", projects=[{**base, "evidence": [item]}])

    for change in [
        {"confirmed": False},
        {"tags": ["Python"]},
        {"paths": ["../secret"]},
        {"repo": "https://evil.org/team/widgets"},
        {"sha": "main"},
        {"repo": "a/.."},
    ]:
        assert submit({**entry, **change}).status_code == 422
    stored = submit(entry).json()["profile"]["projects"]
    assert stored[0]["evidence"] == [entry]
    results = ranked([base, *stored], "Build in React and TypeScript")
    assert results[0]["linked"] == ["React"]
    assert results[1]["linked"] == []
    assert ranked(stored, "TypeScript")[0]["overlap"] == []
    assert save(1, name="Alex", projects=[base]).is_success
    assert client.get("/api/v1/history").json()[1]["profile"]["projects"] == stored


def test_github_rate_limit(monkeypatch):
    from unittest.mock import MagicMock
    from urllib.error import HTTPError

    opener = MagicMock()
    opener.open.side_effect = HTTPError(
        "https://api.github.com", 403, "Limited", {}, None
    )
    monkeypatch.setattr("app.github.build_opener", lambda handler: opener)
    path = "/api/v1/github/commits"
    assert (
        client.put(path, json={"repo": "example/app"}, headers=headers).status_code
        == 429
    )
    assert client.put(path, json={"repo": "example/app"}).status_code == 403


def test_practice_is_private_and_has_no_side_effects():
    data = sample_plan()
    before = client.get(board).json()
    row = plan(
        {
            **data,
            "kind": "Practice",
            "status": "Done",
            "starts": None,
            "details": {"notes": "my answer", "outcome": "2/9 checks"},
        }
    ).json()
    assert row["delivery"] == "Off" and row["starts"] is None
    assert client.get(board).json() == before
    assert client.get("/api/v1/setup-counts").json()["activities"] == 1
    assert not any(m["response"] for m in client.get(planner + "/metrics").json())
    assert client.get(planner + f"/{row['id']}/calendar").status_code == 404
    assert "my answer" not in client.get(board + "/" + str(data["application_id"])).text


@pytest.mark.parametrize(
    "filter_name,sort",
    [("All open", "Recommended"), ("Required skills and checks met", "Resume fit")],
)
def test_advanced_search_persists(filter_name, sort):
    params = {
        "name": "Pune",
        "group": "Reviewed",
        "search": "Developer",
        "source": "",
        "filter": filter_name,
        "sort": sort,
        "city": "Pune",
        "mode": "Hybrid",
        "days": 7,
        "minimum": 60,
        "exclude": "Lead",
        "skill": "React",
        "hide_saved": True,
    }
    assert client.put("/api/v1/searches", json=params, headers=headers).is_success
    assert client.get("/api/v1/discover").json()["rules"][0]["criteria"] == params
    for patch in [{"days": 400}, {"minimum": 105}, {"mode": "Anywhere"}]:
        assert (
            client.put(
                "/api/v1/searches", json={**params, **patch}, headers=headers
            ).status_code
            == 422
        )


def test_batch_is_atomic_and_tracks_changes():
    seed()
    items = client.get(board).json()[:2]
    selected = [{"id": a["id"], "version": a["version"]} for a in items]

    def apply(**kwargs):
        return client.put(
            "/api/v1/batch", headers=headers, json={"cards": selected, **kwargs}
        )

    assert apply(starred=True, stage="Applied").status_code == 422
    selected[1]["version"] += 1
    assert apply(starred=True).status_code == 409
    assert not any(a["starred"] for a in client.get(board).json())
    selected[1]["version"] -= 1
    assert apply(starred=True).json() == {"changed": 2}
    assert apply(stage="Rejected").status_code == 409
    for card in selected:
        card["version"] += 1
    assert apply(stage="Rejected").json() == {"changed": 2}
    for a in client.get(board).json()[:2]:
        assert a["starred"] and a["stage"] == "Rejected" and not a["follow_up"]
        events = client.get(board + f"/{a['id']}").json()["events"]
        assert (
            "Rejected" in events[0]["summary"] and events[1]["summary"] == "Shortlisted"
        )


def test_preview_dedup_selection_and_export():
    import csv
    import io

    endpoint = "/api/v1/transfer/"
    text = (
        "\ufeffCompany,Role,Status,URL,Application Date,Starred,Notes\r\n"
        '"Data, Inc",Developer,Applied,https://example.org/a?utm_source=a,2026-04-03,yes,"=formula\nsecond line"\r\n'
        '"Data, Inc",Developer,Saved,https://example.org/a,,,\n'
        "Bad,Dev,Applied,javascript:alert(1),,,\n"
        "Later,Developer,Interview,,,,\n"
    )

    def send(**params):
        return client.put(
            endpoint + "import", headers=headers, json={"text": text, **params}
        ).json()

    preview = send()
    assert [r["status"] for r in preview["rows"]] == [
        "Ready",
        "Duplicate",
        "Invalid url",
        "Ready",
    ]
    assert client.get(board).json() == []
    assert send(selected=[2, 3, 4])["added"] == 1
    assert send(selected=[2, 3, 4])["added"] == 0
    row = client.get(board).json()[0]
    assert row["starred"] and row["applied_at"].startswith("2026-04-03")

    def export(private):
        response = client.put(
            endpoint + "export",
            headers=headers,
            json={"ids": [row["id"]], "private": private},
        )
        return next(iter(csv.DictReader(io.StringIO(response.json()["text"]))))

    assert "Notes" not in export(False)
    assert export(True)["Notes"] == "'=formula\nsecond line"
    assert export(True)["Company"] == "Data, Inc"
    assert send(selected=[5])["added"] == 1
    assert client.get(board).json()[0]["applied_at"] is None


@pytest.mark.parametrize(
    "text",
    [
        "x,y\na,b",
        "Company,Role,Title\na,b,c",
        'Company,Role\n"x,y',
        "Company,Role\n",
        "Company,Role\na,\x00b",
        "Company,Role\n" + "x,y\n" * 501,
    ],
)
def test_bad_csv_has_no_writes(text):
    assert (
        client.put(
            "/api/v1/transfer/import",
            headers=headers,
            json={"text": text, "selected": [2]},
        ).status_code
        == 422
    )
    assert not client.get(board).json()


def test_batch_closing_cancels_planned_interview():
    data = sample_plan()
    assert plan(data).is_success
    assert client.put(
        "/api/v1/batch",
        headers=headers,
        json={
            "cards": [{"id": data["application_id"], "version": 1}],
            "stage": "Rejected",
        },
    ).is_success
    assert client.get(planner).json()["entries"][0]["status"] == "Cancelled"


def test_personal_import_is_review_only():
    text = """MAYA RAO
+91 1234567890 | maya@example.org | github.com/maya
EDUCATION
Engineering College | Pune
B.Tech CGPA: 9.15 | Aug 2023 – Jun 2027
EXPERIENCE
Developer | 2025
Lab | Remote
– Built a reporting tool.
PROJECTS
Reporting | React, Node.js,
PostgreSQL
– Delivered a dashboard
and filters.
– Tested with Jest.
CERTIFICATIONS
Intro to Data — College 2026
SKILLS
Tools & DevOps: Git, Docker
1"""
    result = client.put(
        "/api/v1/resume/text", headers=headers, json={"text": text}
    ).json()
    p = result["profile"]
    assert p["grad_year"] == 2027 and p["cgpa"] == 9.15
    assert p["name"] == "Maya Rao" and p["github"] == "https://github.com/maya"
    assert p["skills"] == ["Git", "Docker"]
    assert p["projects"][0]["stack"] == "React, Node.js, PostgreSQL"
    assert (
        p["projects"][0]["contribution"]
        == "Delivered a dashboard and filters.\nTested with Jest."
    )
    assert "Lab" in p["employment"] and "Intro" in p["certificates"]
    assert client.get(url).json() is None


def test_match_permission_and_revocation():
    save(
        0,
        name="Test",
        skills=["React"],
        projects=[{"name": "Example", "contribution": "Built with React."}],
    )
    path = "/api/v1/extension/check"
    body = {"description": "Requires React and AWS."}

    def pair(flag):
        code = client.put(
            "/api/v1/connection?action=generate&matching=" + flag, headers=headers
        ).json()
        token = client.post("/api/v1/extension/pair", headers=ext, json=code).json()[
            "token"
        ]
        return {**ext, "Authorization": "Bearer " + token}

    auth = pair("true")
    response = client.post(path, headers=auth, json=body).json()
    assert response["score"] == 50 and response["projects"][0]["name"] == "Example"
    assert "contribution" not in str(response)
    assert (
        client.post(
            "/api/v1/extension/fields", headers=auth, json={"keys": ["email"]}
        ).status_code
        == 403
    )
    restricted = pair("false")
    assert client.post(path, headers=restricted, json=body).status_code == 403
    assert client.post(path, headers=auth, json=body).status_code == 401


def test_copy_requires_confirmation_and_preserves_master():
    save(0, name="A & B", skills=["Git"])
    endpoint = "/api/v1/personal/export/tex"
    payload = {"version": 1, "projects": [], "groups": r"Tools: C# 50% & \input{other}"}
    assert client.put(endpoint, headers=headers, json=payload).status_code == 422
    payload["confirmed"] = True
    content = client.put(endpoint, headers=headers, json=payload).text
    assert r"A \& B" in content and r"50\%" in content
    assert r"\input{other}" not in content
    assert client.get(url).json()["profile"]["skills"] == ["Git"]
    save(1, name="Updated")
    assert client.put(endpoint, headers=headers, json=payload).status_code == 409


def test_placement_history_and_private_fields():
    from app.importer import parse_resume
    from app.personal import fit
    from app.profile import Profile
    from app.renderer import render

    result = parse_resume(
        "MAYA RAO\nEducation\nExample College | Pune\nB.Tech in CSE, CGPA: 9.1 | 2023 – 2027\n12th HSC, GPA: 90%\n10th CBSE, GPA: 88.5%"
    )["profile"]
    assert result["career"] == {
        "college": "Example College",
        "degree": "B.Tech",
        "branch": "CSE",
        "twelfth": 90,
        "tenth": 88.5,
    }
    result["career"]["permanent_address"] = "private information"
    result["projects"] = [
        {
            "name": "Project",
            "status": "Idea",
            "contribution": "Proposed FastAPI application",
        }
    ]
    assert save(0, **result).status_code == 200
    data = client.get(url).json()["profile"]
    assert data["career"]["branch"] == "CSE"
    profile = Profile(**data)
    assert not fit(profile, "FastAPI required")["order"]
    assert "private information" not in render(profile)
    assert save(1, name="Maya", career={"tenth": 150}).status_code == 422


def test_optional_pdf_mode(monkeypatch):
    from app import personal

    monkeypatch.delenv("PDF_SERVICE", raising=False)
    monkeypatch.setattr(personal, "which", lambda _: None)
    assert not personal.mode()["pdf"]
    save(0, name="Testing", career={"permanent_address": "private street"})
    payload = {"groups": "Tools: SQL", "version": 1, "confirmed": True, "projects": []}
    path = "/api/v1/personal/export/"
    assert client.put(path + "tex", json=payload, headers=headers).status_code == 200
    assert client.put(path + "pdf", json=payload, headers=headers).status_code == 503
    monkeypatch.setenv("PDF_SERVICE", "1")

    class Fake:
        status = 200

        def request(self, *args, body, headers):
            assert b"private street" not in body
            assert b"Tools: SQL" in body

        def getresponse(self):
            return self

        def read(self, size):
            return b"%PDF-test"

        def close(self):
            pass

    monkeypatch.setattr(personal, "HTTPConnection", lambda *args, **kwargs: Fake())
    assert (
        client.put(path + "pdf", json=payload, headers=headers).content == b"%PDF-test"
    )


def test_github_project_metadata(monkeypatch):
    import base64

    from app import github

    def fake(path):
        if path.endswith("languages"):
            return {"TypeScript": 123}
        if path.endswith("package.json"):
            return {
                "encoding": "base64",
                "content": base64.b64encode(
                    b'{"dependencies":{"express":"1","react":"2"}}'
                ).decode(),
            }
        if "contents/" in path:
            raise github.HTTPException(404)
        return {"description": "A tool"}

    monkeypatch.setattr(github, "request", fake)
    r = client.put(
        "/api/v1/github/project",
        json={"repo": "https://github.com/demo/tool"},
        headers=headers,
    )
    assert set(r.json()["skills"]) == {"Express", "React", "TypeScript"}
    assert r.json()["manifests"] == ["package.json"]


def test_panel_checks_existing_url_and_terms():
    save(0, name="Test", skills=["React"])
    code = client.put(
        "/api/v1/connection?action=generate&matching=true", headers=headers
    ).json()
    token = client.post("/api/v1/extension/pair", headers=ext, json=code).json()[
        "token"
    ]
    auth = {**ext, "Authorization": "Bearer " + token}
    base = "/api/v1/extension/"
    assert client.post(base + "status", headers=auth).json()["matching"]
    post = {
        "company": "Example",
        "title": "Intern",
        "url": "https://example.org/12",
        "description": "React\nStipend ₹20,000\nDeadline tomorrow",
    }
    client.post(base + "capture", headers=auth, json=post).raise_for_status()
    result = client.post(
        base + "check",
        headers=auth,
        json={
            "url": post["url"] + "?utm_source=test",
            "description": post["description"],
        },
    ).json()
    assert result["existing"]["stage"] == "Saved"
    assert len(result["facts"]) == 2


def test_eligibility_ranges():
    from app.matching import extract, score

    spec = extract(
        "Batch 2025–2027. No active backlogs. 10th: 60%. 12th: 70%. Notice period: 30 days. 0-2 years experience. Required React"
    )
    report = score(
        spec,
        {
            "skills": ["React"],
            "grad_year": 2026,
            "experience": 3,
            "career": {"backlogs": 0, "tenth": 58, "notice": 30},
        },
    )
    assert len(extract("60% in 10th and 12th")["checks"]) == 2
    assert report["score"] == 100
    assert {c["field"]: c["result"] for c in report["checks"]} == {
        "grad_year": "Meets",
        "backlogs": "Meets",
        "tenth": "Conflict",
        "twelfth": "Unknown",
        "notice": "Meets",
        "experience": "Conflict",
    }


def test_embedding_order_and_fallback(monkeypatch):
    from app import relevance
    from app.profile import Project

    projects = [
        Project(name="One", contribution="Mobile development"),
        Project(name="Two", contribution="Live updates"),
    ]

    def rank():
        return relevance.rank(projects, "real time systems", set(), True)

    assert rank()[0][0]["index"] == 1
    monkeypatch.setenv("OLLAMA_EMBED_MODEL", "test")
    monkeypatch.setattr(relevance, "embeddings", lambda _: [1.0, 0.1])
    assert rank()[0][0]["index"] == 0

    def fail(_):
        raise OSError

    monkeypatch.setattr(relevance, "embeddings", fail)
    assert rank()[1] == "fallback"
    assert relevance.cosine([1, 0], [0, 1]) == 0


def test_reviewed_copy(monkeypatch):
    from app import tailoring

    project = {
        "name": "Widget",
        "contribution": "I developed a React app for 50 users.",
    }
    save(0, name="Test", projects=[project], answers={"strengths": "private text"})
    target = client.put(
        board, headers=headers, json={**job, "description": "Required React, Docker"}
    ).json()["id"]
    base = "/api/v1/personal/"

    def request(path, body):
        return client.put(f"{base}{path}/{target}", headers=headers, json=body)

    monkeypatch.delenv("OLLAMA_MODEL", raising=False)
    result = request("rewrite", {"version": 1, "project": 0, "line": 0}).json()
    assert result["proposed"] == "Built a React app for 50 users."
    for text in [
        "Built a React app for 500 users.",
        "Built a Docker app for 50 users.",
    ]:
        with pytest.raises(ValueError):
            tailoring.validate(project["contribution"], text)
    draft = {"version": 1, "projects": [project], "groups": "React"}
    assert request("preview", draft).json()["missing"] == ["Docker"]
    assert request("archive", draft).status_code == 422
    draft["confirmed"] = True
    number = request("archive", draft).json()["id"]
    history = f"{base}history/{target}"
    assert client.get(history).json()[0]["id"] == number
    save(1, name="Changed")
    assert request("archive", draft).status_code == 409
    source = client.get(f"{history}/{number}").text
    assert (
        "Widget" in source and "private text" not in source and "Changed" not in source
    )


def test_separate_permissions():
    save(
        0,
        name="Test",
        career={"notice": 0, "college": "College"},
        answers={"strengths": "Communication"},
    )

    def pair(scope):
        code = client.put(
            "/api/v1/connection?action=generate&" + scope + "=true", headers=headers
        ).json()
        token = client.post("/api/v1/extension/pair", headers=ext, json=code).json()[
            "token"
        ]
        return {**ext, "Authorization": "Bearer " + token}

    def fields(auth):
        return client.post(
            "/api/v1/extension/fields",
            headers=auth,
            json={"keys": ["name", "college", "notice", "strengths"]},
        )

    old = pair("autofill")
    assert fields(old).json()["values"] == {"name": "Test"}
    assert fields(pair("education")).json()["values"] == {
        "notice": "0",
        "college": "College",
    }
    assert fields(old).status_code == 401
    assert fields(pair("answers")).json()["values"] == {"strengths": "Communication"}


def test_remotive_cache_and_credit(monkeypatch):
    from app import discovery

    calls = []

    def feed(url):
        calls.append(url)
        return {
            "job-count": 1,
            "jobs": [
                {
                    "id": 111,
                    "url": "https://remotive.com/remote-jobs/software-dev/demo-111",
                    "company_name": "Example",
                    "title": "Dev",
                    "candidate_required_location": "India",
                    "description": "<p>Required React</p>",
                    "publication_date": "2026-12-01T12:20:00",
                }
            ],
        }

    monkeypatch.setattr(discovery, "read_board", feed)
    save(
        0,
        name="Demo",
        projects=[
            {"name": "Example", "contribution": "Used React"},
            {"name": "Idea", "status": "Idea", "contribution": "Use Docker"},
        ],
    )
    source = {"provider": "remotive", "token": "software-dev", "company": "Test"}
    assert client.put("/api/v1/watch", headers=headers, json=source).json() == {
        "count": 1
    }
    result = client.get("/api/v1/discover").json()
    assert result["preferences"]["project_skills"] == ["React"]
    listing = result["jobs"][0]
    assert listing["company"] == "Example" and listing["location"] == "Remote · India"
    assert client.put(
        "/api/v1/watch/remotive:software-dev/refresh", headers=headers
    ).json()["error"]
    assert len(calls) == 1
    assert (
        client.put(
            f"/api/v1/discover/{listing['id']}/save", headers=headers
        ).status_code
        == 200
    )
    assert client.get(board).json()[0]["source"] == "Remotive"


@pytest.mark.parametrize(
    ("text", "stage"),
    [
        ("Your application received", "Applied"),
        ("Invitation to interview", "Interview"),
        ("Online assessment", "Assessment"),
        ("Job offer", "Offer"),
        ("You have not been selected", "Rejected"),
        ("Interview scheduled but cancelled", ""),
        ("Interview invitation and assessment link", ""),
        ("Generic news", ""),
    ],
)
def test_inbox_signals(text, stage):
    from app.inbox import classify

    assert classify(text)[0] == stage


def test_gmail_review_and_conflicts(monkeypatch):
    path = "/api/v1/inbox"
    target = client.put(board, headers=headers, json=job).json()["id"]
    message = {
        "messages": [
            {
                "gmail_id": "abc123",
                "subject": "Local Demo · Web Intern",
                "snippet": "Your interview invitation. Private marker.",
            }
        ]
    }
    monkeypatch.setenv("WORKSPACE", "demo")
    assert client.put(path, headers=headers, json=message).status_code == 403
    monkeypatch.setenv("WORKSPACE", "personal")
    monkeypatch.setenv("PILOT_ACCESS_KEY", "d" * 48)
    monkeypatch.setitem(client.headers, "Authorization", "Bearer " + "d" * 48)
    assert client.put(path, headers=headers, json=message).json()["added"] == 1
    assert client.put(path, headers=headers, json=message).json()["duplicates"] == 1
    assert "Private marker" not in client.get(path).text
    item = client.get(path).json()[0]
    assert item["proposal"] == "Interview" and item["candidates"] == [target]
    assert client.get(board).json()[0]["stage"] == "Saved"
    decision = {
        "action": "accept",
        "target": target,
        "version": 2,
        "response": True,
        "stage": "Interview",
    }

    def decide():
        return client.put(f"{path}/{item['id']}", headers=headers, json=decision)

    assert decide().status_code == 422
    decision["confirmed"] = True
    assert decide().status_code == 409
    decision["version"] = 1
    assert decide().status_code == 200
    assert decide().status_code == 409
    assert not client.get(path).json()
    assert client.get(board).json()[0]["stage"] == "Interview"
    assert client.get(planner + "/metrics").json()[0]["response"]
    assert len(client.get(planner).json()["entries"]) == 1
    with Session() as db:
        assert db.get(InboxItem, item["id"]).subject == ""


def test_ambiguous_company_dismissal():
    path = "/api/v1/inbox"
    for i in range(2):
        client.put(
            board,
            headers=headers,
            json={**job, "url": "https://example.org/roles/" + str(i)},
        )
    client.put(
        path, headers=headers, json={"messages": [{"subject": "Local Demo Job offer"}]}
    )
    item = client.get(path).json()[0]
    assert len(item["candidates"]) == 2
    assert (
        client.put(
            f"{path}/{item['id']}", headers=headers, json={"action": "dismiss"}
        ).status_code
        == 200
    )
    assert all(c["stage"] == "Saved" for c in client.get(board).json())


def test_pdf_preflight_page_count_gaps_and_readability():
    from io import BytesIO

    from reportlab.pdfgen.canvas import Canvas

    target = client.put(
        board, headers=headers, json={**job, "description": "Required React and Docker"}
    ).json()["id"]
    path = f"/api/v1/resume/audit?target={target}"
    stream = BytesIO()
    c = Canvas(stream)
    c.drawString(
        60,
        750,
        "hello@example.org Education Projects Technical Skills React internship",
    )
    c.showPage()
    c.drawString(60, 750, "More")
    c.save()
    report = client.put(path, headers=headers, content=stream.getvalue()).json()
    assert len(report["pages"]) == 2
    assert report["coverage"] == 50 and report["missing"] == ["Docker"]
    assert len(report["warnings"]) == 2
    assert client.get(url).json() is None
    assert client.put(path, headers=headers, content=b"invalid").status_code == 422
    assert (
        client.put(path, headers=headers, content=b"%PDF-" + b"A" * 5242880).status_code
        == 413
    )


@pytest.mark.parametrize(
    "phrase",
    [
        "You will excel in a fast-paced team",
        "We value swift delivery",
        "Ideas that spark curiosity",
        "Express interest by Friday",
        "Rest assured, we care",
        "No Java experience is required",
        "Our company has 10 years of experience in the industry",
    ],
)
def test_match_context(phrase):
    from app.matching import extract

    result = extract(phrase)
    assert not result["items"] and not result["checks"]


def test_match_aliases_and_context():
    from app.matching import extract, score, skills

    assert (
        score(extract("React, PostgreSQL"), {"resume_skills": ["ReactJS", "Postgres"]})[
            "resume_score"
        ]
        == 100
    )
    assert set(
        skills(
            "C, C++, .NET, Microsoft Excel, Swift for iOS, Apache Spark, Express.js, REST APIs"
        )
    ) == {"C", "C++", ".NET", "Excel", "Swift", "iOS", "Spark", "Express", "REST"}
    assert skills("No Java experience is required. Python required.") == ["Python"]


def test_partial_board(monkeypatch):
    data = board_data(1, 2)
    monkeypatch.setattr("app.discovery.fetch", lambda token: data)
    path = "/api/v1/watch"
    assert client.put(
        path, json={"company": "Example", "token": "example"}, headers=headers
    ).json() == {"count": 2}
    data["jobs"][0]["location"]["name"] = "a" * 220
    data["jobs"][1] = None
    for _ in range(3):
        assert client.put(path + "/example/refresh", headers=headers).json() == {
            "count": 1,
            "skipped": 1,
        }
    with Session() as db:
        assert all(v.missing == 0 for v in db.query(Vacancy))
        assert db.get(Watch, "example").error.startswith("Skipped 1")


def test_worker_failure(monkeypatch):
    from app import worker

    ran = []

    def fail():
        raise RuntimeError()

    monkeypatch.setattr(worker, "send_due", fail)
    monkeypatch.setattr(worker, "sync_one", lambda: ran.append(True))
    worker.cycle()
    assert ran == [True]


def test_pdf_glyphs():
    from io import BytesIO

    from fastapi import HTTPException
    from pypdf import PdfReader

    from app import renderer, studio

    body = studio.Content(
        name="Example",
        headline="",
        contact="",
        layout="Classic",
        order=["summary", "skills", "experience", "projects", "education"],
        summary="Saved ₹250",
        skills="",
        experience="",
        projects="",
        education="",
    )
    assert "INR 250" in PdfReader(BytesIO(studio.render(body))).pages[0].extract_text()
    assert renderer.esc("₹250") == "INR 250"
    body.name = "भारत"
    for fn, arg in [(studio.render, body), (renderer.check_pdf_text, body.name)]:
        with pytest.raises(HTTPException) as err:
            fn(arg)
        assert "DEVANAGARI" in err.value.detail and err.value.status_code == 422


def test_project_answer_preserves_acronyms():
    fact = "REST API for bookings with Python"
    save(0, name="Test", projects=[{"name": "API Kit", "contribution": fact}])
    number = client.put(board, headers=headers, json=job).json()["id"]
    response = client.put(
        f"{board}/{number}/draft",
        headers=headers,
        json={"question": "What did you build?", "version": 1, "project": 0},
    )
    assert response.json()["answer"].startswith("On API Kit: " + fact)


def test_data_controls():
    import json

    path = "/api/v1/data"

    def change(kind, id, version, confirmation):
        return client.put(
            path,
            headers=headers,
            json={
                "kind": kind,
                "id": id,
                "version": version,
                "confirmation": confirmation,
            },
        )

    save(0, name="First")
    save(1, name="Second")
    number = client.put(board, headers=headers, json=job).json()["id"]
    with Session.begin() as db:
        db.add(
            Submission(
                application_id=number,
                profile_version=1,
                question="",
                answer="Kept",
                bullet="",
                filename="submitted.pdf",
                checksum="abc",
                document=b"abc",
            )
        )
        db.add(ResumeVersion(label="A", target=number, body={}))
    items = client.get(path).json()["items"]
    assert {i["kind"] for i in items} == {
        "application",
        "restore",
        "revision",
        "pdf",
        "resume",
    }
    exported = [
        json.loads(line) for line in client.get(path + "/export").text.splitlines()
    ]
    assert any(r["record"].get("document") == {"base64": "YWJj"} for r in exported)
    assert change("restore", 1, 1, "RESTORE 1").status_code == 409
    assert change("restore", 1, 2, "RESTORE 1").is_success
    assert client.get(url).json()["version"] == 3
    assert client.get(url).json()["profile"]["name"] == "First"
    assert change("revision", 3, 3, "DELETE revision 3").status_code == 409
    assert change("revision", 1, 3, "DELETE revision 1").is_success
    assert change("pdf", number, 0, f"DELETE pdf {number}").is_success
    with Session() as db:
        record = db.get(Submission, number)
        assert (
            record.document is None
            and record.profile_version is None
            and record.answer == "Kept"
        )
    assert change("application", number, 1, f"DELETE application {number}").is_success
    assert client.get(board).json() == []
    resume = next(i["id"] for i in items if i["kind"] == "resume")
    assert change("resume", resume, 0, f"DELETE resume {resume}").is_success
    seed_mode = client.get(path).json()["mode"]
    assert change("purge", 0, 0, "PURGE").status_code == 422
    assert change("purge", 0, 0, f"PURGE {seed_mode}").is_success
    assert client.get(url).json() is None and client.get(path + "/export").text == ""


def test_interrupted_refresh(monkeypatch):
    from http.client import IncompleteRead

    def incomplete(token):
        raise IncompleteRead(b"broken")

    monkeypatch.setattr("app.discovery.fetch", incomplete)
    result = client.put(
        "/api/v1/watch",
        json={"company": "Example", "token": "example"},
        headers=headers,
    )
    assert "error" in result.json()
    with Session() as db:
        assert db.get(Watch, "example").error


def test_listing_review_and_pagination(monkeypatch):
    from app import discovery

    feed = board_data(1, 2, 3)
    feed["jobs"][2]["content"] = (
        "Required: React. Preferred: Docker. Minimum 3 years of experience."
    )
    monkeypatch.setattr(discovery, "fetch", lambda token: feed)
    assert save(0, name="Example", skills=["React"]).is_success
    assert client.put(
        "/api/v1/watch", headers=headers, json={"token": "jobs", "company": "Demo"}
    ).is_success
    path = "/api/v1/discover"

    def current():
        return client.get(path + "?limit=1").json()["jobs"][0]

    page = client.get(path + "?limit=2").json()
    tail = client.get(path + "?before=" + str(page["next"])).json()
    assert len(page["jobs"]) == 2 and len(tail["jobs"]) == 1 and tail["next"] is None
    assert len({x["id"] for x in page["jobs"] + tail["jobs"]}) == 3
    assert client.get(path + "?limit=9999").status_code == 422
    job = current()

    def act(action, value, revision=None):
        return client.put(
            f"{path}/{job['id']}/review",
            headers=headers,
            json={
                "action": action,
                "value": value,
                "revision": revision or current()["revision"],
            },
        )

    assert job["score"] == 71.4
    assert act("preset", "Core skills").is_success
    assert current()["score"] == 87.5
    assert act("ignore", "items-1", job["revision"]).status_code == 409
    assert act("ignore", "items-9").status_code == 422
    assert act("ignore", "items-1").is_success
    assert current()["score"] == 100 and current()["ignored"][0]["options"] == [
        "Docker"
    ]
    assert act("ignore", "checks-0").is_success
    assert not current()["checks"]
    assert act("restore", "items-1").is_success
    assert current()["score"] == 87.5
    assert act("reset", "").is_success
    assert current()["revision"] == job["revision"]
    assert act("ignore", "items-0").is_success
    discovery.sync_one("jobs")
    assert current()["ignored"]
    feed["jobs"][2]["content"] = "Python required"
    discovery.sync_one("jobs")
    assert current()["ignored"] == [] and current()["score"] == 0
    assert client.get(url).json()["version"] == 1


def test_claim_does_not_lock_during_network(monkeypatch):
    from app import discovery

    with Session.begin() as db:
        db.add(Watch(token="test", company="Test"))

    def fetch(token):
        assert "error" in discovery.sync_one(token)
        with Session.begin() as db:
            watch = db.get(Watch, token, with_for_update={"nowait": True})
            assert watch.claimed_until
            watch.enabled = False
        return board_data(1)

    monkeypatch.setattr(discovery, "fetch", fetch)
    assert "cancelled" in discovery.sync_one("test")["error"]
    with Session() as db:
        assert db.query(Vacancy).count() == 0


def test_complementary_project_shortlist():
    projects = [
        {
            "name": "Portal",
            "contribution": "I developed a React interface for 120 users.",
        },
        {"name": "Duplicate", "contribution": "I created another React dashboard."},
        {"name": "Storage", "contribution": "I implemented PostgreSQL tables."},
        {
            "name": "Idea",
            "contribution": "I developed Docker images.",
            "status": "Idea",
        },
    ]
    assert save(0, name="Example", projects=projects).is_success
    target = client.put(
        board,
        headers=headers,
        json={
            **job,
            "description": "Required: React or Vue, PostgreSQL. Preferred: Docker.",
        },
    ).json()["id"]
    result = client.get(f"/api/v1/personal/suggest/{target}").json()["plan"]
    assert {row["index"] for row in result} == {0, 2}
    edit = next(row for row in result if row["index"] == 0)["edits"][0]
    assert edit["proposed"] == "Built a React interface for 120 users."
    assert (
        client.get(url).json()["profile"]["projects"][0]["contribution"]
        == edit["source"]
    )


def test_india_filters_saved():
    params = {
        "name": "India",
        "search": "",
        "source": "",
        "sort": "Recommended",
        "filter": "All open",
        "stage": "Internship",
        "india": True,
        "eligibility": "Needs review",
    }
    assert client.put("/api/v1/searches", headers=headers, json=params).is_success
    saved = client.get("/api/v1/discover").json()["rules"][0]["criteria"]
    assert all(saved[k] == v for k, v in params.items())
    assert (
        client.put(
            "/api/v1/searches", headers=headers, json={**params, "stage": "unknown"}
        ).status_code
        == 422
    )


def test_studio_preserves_bullets_and_skill_rows():
    saved = client.put(
        board,
        headers=headers,
        json={**job, "description": "Python and PostgreSQL required."},
    ).json()
    path = f"/api/v1/resumes/tailor/{saved['id']}"
    shop = "Shop — Built a UI in React.\nAdded CSS theming."
    chat = "Chat — Wrote a server.\nStored messages in PostgreSQL with Python."
    body = {
        "name": "Test",
        "headline": "",
        "contact": "",
        "layout": "Classic",
        "order": ["summary", "skills", "experience", "projects", "education"],
        "summary": "",
        "skills": "Languages: Java, Python\nDatabases: MySQL, PostgreSQL",
        "experience": "",
        "projects": shop + "\n\n" + chat,
        "education": "",
    }
    result = client.put(path, json=body, headers=headers).json()
    assert result["projects"] == chat + "\n\n" + shop
    assert result["skills"] == "Languages: Python, Java\nDatabases: PostgreSQL, MySQL"
    body["projects"] = shop + "\n" + chat
    assert (
        client.put(path, json=body, headers=headers).json()["projects"]
        == body["projects"]
    )


def test_shared_careers_link_is_not_role_identity():
    first = client.put(board, headers=headers, json=job).json()
    other = {**job, "title": "Data Analyst", "url": "https://example.org/jobs?id=42"}
    warning = client.put(
        board + "?review_shared=true", headers=headers, json=other
    ).json()
    assert warning["shared"]["title"] == job["title"]
    assert len(client.get(board).json()) == 1
    second = client.put(board, headers=headers, json=other).json()
    assert not second["duplicate"] and second["id"] != first["id"]
    assert client.put(
        board, headers=headers, json={**other, "title": " DATA  analyst "}
    ).json() == {"id": second["id"], "duplicate": True}
    assert len(client.get(board).json()) == 2


def test_reject_null_characters_before_persistence():
    assert (
        client.put(
            board, headers=headers, json={**job, "company": "Oops\x00"}
        ).status_code
        == 422
    )
    assert (
        save(
            0,
            name="Test",
            projects=[{"name": "App", "contribution": "I wrote\x00 this"}],
        ).status_code
        == 422
    )
    assert save(0, name="Test", skills=["Java\x00Script"]).status_code == 422
    assert client.get(board).json() == [] and client.get(url).json() is None


def test_csv_distinguishes_shared_urls():
    text = "Company,Role,URL\nAcme,Developer,https://example.org/jobs\nAcme,Analyst,https://example.org/jobs\nAcme,Developer,https://example.org/jobs?utm_medium=web"
    result = client.put(
        "/api/v1/transfer/import",
        headers=headers,
        json={"text": text, "selected": [2, 3, 4]},
    ).json()
    assert result["added"] == 2
    assert result["rows"][2]["status"] == "Duplicate"


def test_discovery_separates_roles_on_shared_page(monkeypatch):
    data = board_data(1, 2)
    data["jobs"][1].update(
        title="Analyst", absolute_url=data["jobs"][0]["absolute_url"]
    )
    monkeypatch.setattr("app.discovery.fetch", lambda _: data)
    client.put(
        "/api/v1/watch",
        headers=headers,
        json={"token": "example", "company": "Example"},
    ).raise_for_status()
    path = "/api/v1/discover"
    rows = client.get(path).json()["jobs"]
    assert len({j["fingerprint"] for j in rows}) == 2
    client.put(f"{path}/{rows[0]['id']}/save", headers=headers).raise_for_status()
    rows = client.get(path).json()["jobs"]
    assert rows[0]["saved"] and not rows[1]["saved"]


def test_personal_access(monkeypatch):
    monkeypatch.setenv("WORKSPACE", "personal")
    monkeypatch.delenv("PILOT_ACCESS_KEY", raising=False)
    c = TestClient(app, base_url="http://localhost:3000")
    session = "/api/v1/session"
    key = "a" * 48
    assert c.get(url).status_code == 401
    assert c.get("/api/v1/health").status_code == 200
    assert c.put(session, json={"key": key}, headers=headers).status_code == 401
    monkeypatch.setenv("PILOT_ACCESS_KEY", key)
    assert c.get(url, headers={"Authorization": "Bearer " + key}).status_code == 200
    assert c.put(session, json={"key": key}).status_code == 403
    assert c.put(session, json={"key": "wrong"}, headers=headers).status_code == 401
    response = c.put(session, json={"key": key}, headers=headers)
    assert response.status_code == 200 and "HttpOnly" in response.headers["set-cookie"]
    assert c.get(url).status_code == 200
    token = c.cookies.get("pilot_session")
    assert c.put(session + "/lock", json={}, headers=headers).status_code == 200
    assert c.get(url, headers={"cookie": "pilot_session=" + token}).status_code == 401


def test_public_picker(monkeypatch):
    urls = []

    def fixture(path):
        urls.append(path)
        return [
            {"full_name": "Dev/Hello", "private": False, "language": "Python"},
            {"full_name": "Dev/private", "private": True},
            {"full_name": "Other/Hello", "private": False},
        ]

    monkeypatch.setattr("app.github.github_json", fixture)
    path = "/api/v1/github/repositories"

    def fetch(owner, confirmed=True):
        return client.put(
            path,
            json={"owner": owner, "confirmed": confirmed, "page": 2},
            headers=headers,
        )

    assert fetch("Dev", False).status_code == 403
    assert fetch("dev/other").status_code == 422
    assert not urls
    result = fetch("dev").json()
    assert len(result["items"]) == 1 and result["items"][0]["name"] == "Hello"
    assert urls == ["users/dev/repos?type=owner&per_page=100&sort=updated&page=2"]
