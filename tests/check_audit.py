"""Run last, only on a disposable seeded demo. Adds two application cards."""

import os
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:3000"
headers = {"origin": base, "X-ApplyPilot": "1"}
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv("CHROME_BIN"),
        args=["--no-sandbox", "--disable-dev-shm-usage"],
    )
    p = browser.new_page(reduced_motion="reduce")
    p.set_default_timeout(6500)

    def api(path):
        return p.request.get(base + "/api/v1/" + path).json()

    def click(name):
        p.get_by_role("button", name=name, exact=True).click()

    assert api("health")["mode"] == "demo"
    original = api("profile")
    assert original["profile"]["name"] == "Maya Rao"
    old = api("applications")
    profile = {
        **original["profile"],
        "schools": "Example University | 2027",
        "employment": "Developer at Example",
        "certificates": "Software testing | 2026",
        "skill_groups": "Languages: Java, Python\nDatabases: MySQL, PostgreSQL",
        "projects": [
            {"name": "Shop", "contribution": "Built React UI.\nAdded CSS."},
            {
                "name": "Chat",
                "contribution": "Wrote server.\nUsed PostgreSQL and Python.",
            },
        ],
    }
    p.route(
        "**/api/v1/profile",
        lambda route: route.fulfill(json={**original, "profile": profile}),
    )
    p.goto(base + "/#applications")

    def add(title):
        click("Add job")
        p.locator("[name=company]").fill("Test employer")
        p.locator("[name=title]").fill(title)
        p.locator("[name=url]").fill("https://example.org/shared32")
        p.locator("[name=description]").fill("Python and PostgreSQL required")
        click("Save job")

    add("Backend")
    p.locator("dialog").get_by_text("Job saved", exact=True).wait_for()
    click("Close panel")
    p.once("dialog", lambda d: d.dismiss())
    with p.expect_event("dialog") as warning:
        add("Analyst")
    assert "separate application" in warning.value.message
    expect(p.locator("[name=title]")).to_have_value("Analyst")
    assert len(api("applications")) == len(old) + 1
    p.once("dialog", lambda d: d.accept())
    click("Save job")
    p.locator("dialog").get_by_text("Job saved", exact=True).wait_for()
    rows = api("applications")
    assert len(rows) == len(old) + 2
    p.goto(base + "/#resume/" + str(rows[0]["id"]))
    p.reload()
    expect(p.locator("#experience")).to_have_value(profile["employment"])
    assert (
        "Example University" in p.locator("#education").input_value()
        and "Software testing" in p.locator("#education").input_value()
    )
    click("Visual draft")
    click("Check job fit")
    click("Apply suggested order")
    projects = "Chat — Wrote server.\nUsed PostgreSQL and Python.\n\nShop — Built React UI.\nAdded CSS."
    expect(p.locator("#projects")).to_have_value(projects)
    expect(p.locator("#skills")).to_have_value(
        "Languages: Python, Java\nDatabases: PostgreSQL, MySQL"
    )
    p.route(
        "**/api/v1/resumes",
        lambda route: route.fulfill(status=503, json={"detail": "Temporary outage"}),
    )
    click("Save version")
    p.get_by_text("Temporary outage").wait_for()
    expect(p.locator("#projects")).to_have_value(projects)
    p.unroute("**/api/v1/resumes")
    click("Save version")
    p.get_by_text("Saved snapshot", exact=False).wait_for()
    assert api("resumes")[0]["body"]["projects"] == projects
    p.route("**/api/v1/discover?*", lambda route: route.fulfill(json={"jobs": [None]}))
    click("Discover")
    p.get_by_text("Retry page").wait_for()
    click("System status")
    p.get_by_text("Workspace data", exact=True).wait_for()
    print(
        "Shared-URL cancellation and save, Studio history, sorting, failed save, retry and page isolation passed"
    )
    browser.close()
