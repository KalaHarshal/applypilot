"""Exercise the mobile dock and a two-page feed without changing user data."""

import os
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:3000/"
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv("CHROME_BIN"),
        args=["--no-sandbox", "--disable-dev-shm-usage"],
    )
    page = browser.new_page(
        viewport={"width": 320, "height": 640}, reduced_motion="reduce"
    )
    page.set_default_timeout(6500)
    assert page.request.get(base + "api/v1/health").json()["mode"] == "demo"
    sample = page.request.get(base + "api/v1/discover").json()
    calls = []
    stamps = []
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def listings(route):
        second = "before=" in route.request.url
        calls.append(second)
        row = {
            **sample["jobs"][0],
            "id": 1 if second else 2,
            "fingerprint": str(second),
        }
        route.fulfill(
            json={
                **sample,
                "stamp": current,
                "jobs": [row],
                "next": None if second else 2,
            }
        )

    def probe(route):
        stamps.append(current)
        route.fulfill(json={"stamp": current})

    current = "original"
    page.route("**/api/v1/discover?*", listings)
    page.route("**/api/v1/discover/stamp", probe)
    page.clock.install()
    page.goto(base + "#discover")
    expect(page.locator(".vacancy")).to_have_count(2)
    page.wait_for_timeout(250)
    assert calls == [False, True] and stamps
    previous = len(stamps)
    page.clock.fast_forward(61000)
    page.wait_for_timeout(300)
    assert len(stamps) > previous and calls == [False, True], (stamps, calls)
    current = "updated"
    with page.expect_response("**/api/v1/discover?*before=*"):
        page.clock.fast_forward(61000)
    page.wait_for_timeout(300)
    assert calls == [False, True] * 2, calls
    nav = page.get_by_role("navigation", name="Workspace")
    more = nav.get_by_role("button", name="More", exact=True)
    for width in (320, 375, 768):
        page.set_viewport_size({"width": width, "height": 680})
        assert page.evaluate("document.documentElement.scrollWidth") <= width
        box = nav.bounding_box()
        assert box["height"] <= 76 and box["y"] + box["height"] == 680, box
        more.click()
        expect(nav.get_by_role("button", name="Resume Studio")).to_be_visible()
        page.keyboard.press("Escape")
        expect(nav.get_by_role("button", name="Resume Studio")).to_be_hidden()
    more.click()
    nav.get_by_role("button", name="System status").click()
    expect(page.get_by_role("heading", name="System status")).to_be_visible()
    page.go_back()
    expect(page.locator(".vacancy")).to_have_count(2)
    page.set_viewport_size({"width": 1280, "height": 900})
    expect(more).to_be_hidden()
    expect(nav.get_by_role("button")).to_have_count(8)
    assert not errors, errors
    browser.close()
    print("Mobile dock, history, idle checks and two-page refresh passed")
