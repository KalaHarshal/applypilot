"""Local demo only. GitHub fixtures exercise the editor without any external traffic."""

import os

from playwright.sync_api import sync_playwright

base = "http://127.0.0.1:3000/"
repo = "example/campus-planner"
first = {
    "sha": "ba21b4e" + "0" * 33,
    "author": "demo-student",
    "title": "Build the weekly schedule editor",
    "date": "2026-11-20T10:00:00Z",
}
files = [
    "src/components/ScheduleEditor.tsx",
    "src/hooks/useSchedule.ts",
    "api/routes/schedules.py",
    "tests/test_schedules.py",
    "README.md",
]
headers = {"Origin": base[:-1], "X-ApplyPilot": "1"}

with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv("CHROME_BIN"),
        args=["--no-sandbox", "--disable-dev-shm-usage"],
    )
    page = browser.new_page(
        viewport={"width": 1440, "height": 1040}, reduced_motion="reduce"
    )
    page.set_default_timeout(6000)
    assert page.request.get(base + "api/v1/health").json()["mode"] == "demo"
    profile = page.request.get(base + "api/v1/profile").json()
    assert profile["profile"]["name"] == "Maya Rao"
    assert not profile["profile"]["projects"][0].get("evidence"), (
        "Use a fresh demo database"
    )
    page.route(
        "**/api/v1/github/commits",
        lambda r: r.fulfill(json={"repo": repo, "commits": [first]}),
    )
    page.route(
        "**/api/v1/github/inspect",
        lambda r: r.fulfill(
            json={
                **first,
                "repo": repo,
                "paths": files,
                "tags": ["Python", "Pytest", "React"],
            }
        ),
    )
    page.goto(base)

    def click(t):
        page.get_by_text(t, exact=True).first.click()

    click("My profile")
    click("Link GitHub evidence")
    page.get_by_label("Public repository").fill(repo)
    click("Browse commits")
    click(first["title"])
    panel = page.locator("dialog")
    action = panel.get_by_text("Link to project")
    assert action.is_disabled()
    for path in [files[0], files[2]]:
        panel.get_by_text(path, exact=True).click()
    for skill in ["Python", "React"]:
        panel.get_by_text(skill, exact=True).click()
    assert action.is_disabled()
    panel.locator(".approval input").check()
    page.wait_for_timeout(300)
    if os.getenv("CHROME_BIN"):
        page.screenshot(path="/tmp/evidence6.png")
    page.set_viewport_size({"width": 375, "height": 812})
    assert panel.evaluate("el=>el.scrollWidth<=el.clientWidth")
    action.click()
    click("Save profile")
    page.get_by_text("Edit profile", exact=True).first.wait_for()
    page.reload()
    click("More")
    page.get_by_role("button", name="My profile", exact=True).click()
    assert (
        page.locator(".sourceBox a").first.get_attribute("href").endswith(first["sha"])
    )
    assert page.evaluate("document.documentElement.scrollWidth") == 375
    job = next(
        x
        for x in page.request.get(base + "api/v1/discover").json()["jobs"]
        if x["company"] == "Canopy"
    )
    card = page.request.put(
        base + "api/v1/discover/" + str(job["id"]) + "/save", headers=headers, data={}
    ).json()
    context = page.request.get(
        base + "api/v1/applications/" + str(card["id"]) + "/assistant"
    ).json()
    assert context["projects"][0]["linked"] == ["Python", "React"]
    page.set_viewport_size({"width": 1440, "height": 1040})
    page.goto(base + "#resume/" + str(card["id"]))
    page.reload()
    click("Visual draft")
    click("Check job fit")
    page.locator(".proof summary").click()
    assert page.locator(".proof .sourceBox").is_visible()
    if os.getenv("CHROME_BIN"):
        page.screenshot(path="/tmp/fit6.png")
    print(
        "Evidence selection, ownership gate, mobile layout, profile persistence, ranking and resume review passed."
    )
