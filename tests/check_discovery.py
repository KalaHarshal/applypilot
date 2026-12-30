"""Exercise the review controls, navigation history and a multi-page demo feed."""

import os
from playwright.sync_api import sync_playwright, expect

base = os.getenv("PILOT_TEST_URL", "http://127.0.0.1:3000/")
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv("CHROME_BIN"),
        args=["--no-sandbox", "--disable-dev-shm-usage"],
    )
    p = browser.new_page(
        viewport={"width": 1280, "height": 900}, reduced_motion="reduce"
    )
    p.set_default_timeout(6000)
    assert p.request.get(base + "api/v1/health").json()["mode"] == "demo"
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))

    def click(name):
        p.get_by_role("button", name=name, exact=True).click()

    p.goto(base + "#discover")
    p.get_by_label("Order", exact=True).select_option("Resume fit")
    p.get_by_label("Filter", exact=True).select_option("Required skills and checks met")
    p.get_by_text("Shows open roles with", exact=False).wait_for()
    p.get_by_label("Filter", exact=True).select_option("All open")
    p.locator(".vacancy").filter(has_text="Canopy").click()
    p.locator(".fit41").wait_for()
    scoring = p.get_by_label("Scoring for this role")
    scoring.select_option("Core skills")
    expect(scoring).to_have_value("Core skills")
    expect(scoring).to_be_enabled()
    p.locator(".evidence details").first.locator("summary").click()
    p.locator(".evidence details").first.get_by_text("Dismiss requirement").click()
    expect(p.get_by_text("Dismissed (1)")).to_be_visible()
    p.reload()
    p.locator(".vacancy").filter(has_text="Canopy").click()
    expect(scoring).to_have_value("Core skills")
    click("Restore requirement")
    expect(p.get_by_text("Dismissed (1)")).to_have_count(0)
    click("Reset this match")
    expect(scoring).to_have_value("Balanced")
    click("Close panel")
    click("My profile")
    field = p.get_by_label("Full name *", exact=True)
    field.fill("Pending")
    p.once("dialog", lambda dialog: dialog.dismiss())
    p.go_back()
    p.wait_for_url(base + "#profile", timeout=4000)
    expect(field).to_have_value("Pending")
    p.once("dialog", lambda dialog: dialog.accept())
    p.go_back()
    expect(p.locator(".vacancy").first).to_be_visible()
    p.go_forward()
    expect(field).to_have_value("Maya Rao")
    click("Version history")
    p.reload()
    expect(p.get_by_role("heading", name="Version history")).to_be_visible()
    click("System status")
    p.go_back()
    expect(p.get_by_role("heading", name="Version history")).to_be_visible()
    p.set_viewport_size({"width": 375, "height": 812})

    def fixture(route):
        response = route.fetch()
        data = response.json()
        sample = data["jobs"][0]
        data["jobs"] = [
            {**sample, "fingerprint": str(i), "id": i, "company": f"Example {i}"}
            for i in range(30, 0, -1)
        ]
        data["next"] = None
        route.fulfill(response=response, json=data)

    p.route("**/api/v1/discover?*", fixture)
    p.goto(base + "#discover")
    p.reload()
    expect(p.locator(".vacancy")).to_have_count(24)
    click("Next page")
    expect(p.locator(".vacancy")).to_have_count(6)
    p.get_by_label("Search vacancies").fill("Example 30")
    expect(p.locator(".vacancy")).to_have_count(1)
    assert p.evaluate("document.documentElement.scrollWidth") <= 375
    assert not errors, errors
    browser.close()
    print(
        "Review, restore, scoring, browser history, dirty guard and mobile pagination passed"
    )
