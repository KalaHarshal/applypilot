"""Exercise the production static mount in a separate process with STATIC_DIR set."""

import os

import pytest
from fastapi.testclient import TestClient

from app.main import app

navigation = {
    "sec-fetch-site": "cross-site",
    "sec-fetch-mode": "navigate",
    "sec-fetch-dest": "document",
}


@pytest.mark.skipif(not os.getenv("STATIC_DIR"), reason="requires built dashboard")
@pytest.mark.parametrize("host", ["localhost", "127.0.0.1"])
def test_open_dashboard_link(host):
    with TestClient(app, base_url=f"http://{host}:3000") as client:
        response = client.get("/", headers=navigation)
        assert response.status_code == 200
        assert "text/html" in response.headers["content-type"]
        assert client.get("/", headers={"sec-fetch-site": "none"}).status_code == 200


def test_cross_site_requests_stay_blocked():
    with TestClient(app, base_url="http://localhost:3000") as client:
        for path, headers in [
            ("/api/v1/profile", navigation),
            ("/", {**navigation, "sec-fetch-dest": "iframe"}),
            ("/", {**navigation, "sec-fetch-mode": "cors"}),
            ("/", {**navigation, "origin": "https://other.example"}),
            ("/", {"sec-fetch-site": "cross-site"}),
        ]:
            assert client.get(path, headers=headers).status_code == 403
        assert client.post("/", headers=navigation).status_code == 403
