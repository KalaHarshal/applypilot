"""Opt-in Gmail desktop companion. No refresh token or message files on disk."""

import argparse
import html
import json
import os
import re
import time
from datetime import UTC, datetime
from pathlib import Path
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

BASE = "http://127.0.0.1:3000"
SCOPE = "https://www.googleapis.com/auth/gmail.readonly"
GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me/messages"


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise ValueError("Unexpected redirect")


def workspace(messages=None):
    url = BASE + "/api/v1/" + ("inbox" if messages is not None else "health")
    request = Request(
        url,
        method="PUT" if messages is not None else "GET",
        data=json.dumps({"messages": messages}).encode()
        if messages is not None
        else None,
        headers={
            "Origin": BASE,
            "Content-Type": "application/json",
            "X-ApplyPilot": "1",
        },
    )
    if messages is not None:
        key = os.getenv("PILOT_ACCESS_KEY", "")
        file = Path(__file__).resolve().parents[1] / ".env"
        if not key and file.exists():
            match = re.search(
                r"^PILOT_ACCESS_KEY=([a-f0-9]{48})\s*$", file.read_text(), re.M
            )
            key = match[1] if match else ""
        if not key:
            raise ValueError("Run npm run setup to configure personal access.")
        request.add_header("Authorization", "Bearer " + key)
    with build_opener(ProxyHandler({}), NoRedirect).open(
        request, timeout=15
    ) as response:
        return json.load(response)


def read(session, path, params):
    response = session.get(path, params=params, timeout=20, allow_redirects=False)
    if response.status_code != 200:
        raise RuntimeError("Gmail query failed")
    return response.json()


def collect(session, seen):
    listing = read(
        session,
        GMAIL,
        {
            "q": "label:ApplyPilot newer_than:30d -in:sent -in:drafts",
            "maxResults": 50,
            "fields": "messages/id,nextPageToken",
        },
    )
    messages = []
    for item in listing.get("messages", []):
        key = item["id"]
        if key in seen or not re.fullmatch("[a-zA-Z0-9_-]{1,128}", key):
            continue
        data = read(
            session,
            GMAIL + "/" + key,
            {"format": "full", "fields": "snippet,internalDate,payload/headers"},
        )
        headers = data.get("payload", {}).get("headers", [])
        subject = next(
            (h["value"] for h in headers if h["name"].lower() == "subject"), ""
        )
        messages.append(
            {
                "gmail_id": key,
                "received": datetime.fromtimestamp(
                    int(data["internalDate"]) / 1000, UTC
                ).isoformat(),
                "subject": " ".join(subject.replace("\x00", "").split())[:300]
                or "(No subject)",
                "snippet": html.unescape(data.get("snippet", "")).replace("\x00", "")[
                    :5000
                ],
            }
        )
    return messages, bool(listing.get("nextPageToken"))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "client", type=Path, help="Desktop OAuth client JSON outside the project"
    )
    parser.add_argument(
        "--watch", action="store_true", help="Check every 15 minutes until Ctrl+C"
    )
    args = parser.parse_args()
    from google.auth.transport.requests import AuthorizedSession
    from google_auth_oauthlib.flow import InstalledAppFlow

    if workspace()["mode"] != "personal":
        raise SystemExit("Start your personal ApplyPilot workspace first.")
    flow = InstalledAppFlow.from_client_secrets_file(str(args.client), scopes=[SCOPE])
    creds = flow.run_local_server(
        host="127.0.0.1", port=0, access_type="offline", timeout_seconds=180
    )
    seen = set()
    with AuthorizedSession(creds) as session:
        while True:
            messages, more = collect(session, seen)
            if messages:
                result = workspace(messages)
                seen.update(m["gmail_id"] for m in messages)
                print(
                    result["added"], "new suggestions in Planner > Inbox.", flush=True
                )
            else:
                print("No new labeled messages.", flush=True)
            if more:
                print(
                    "Only the latest 50 results are checked. Remove the label on reviewed mail to include older results."
                )
            if not args.watch:
                break
            time.sleep(900)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("Stopped.")
    except ImportError:
        raise SystemExit("Install tools/gmail-requirements.txt first.") from None
    except Exception as exc:  # noqa: BLE001 - avoid logging OAuth response data
        raise SystemExit(
            f"Sync stopped ({type(exc).__name__}). Check OAuth setup, label, connection and local dashboard."
        ) from None
