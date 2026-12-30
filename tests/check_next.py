"""Run only on disposable demo data, after building the dashboard."""

import os
from playwright.sync_api import sync_playwright

base = "http://127.0.0.1:3000"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME_BIN"))
    page = browser.new_page(
        viewport={"width": 1440, "height": 950}, reduced_motion="reduce"
    )
    page.set_default_timeout(7500)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    assert page.request.get(base + "/api/v1/health").json()["mode"] == "demo"

    def click(text):
        page.get_by_role("button", name=text, exact=True).click()

    page.goto(base + "/#discover")
    click("Watchlist")
    click("Use Remotive feed")
    assert page.get_by_label("Board token").input_value() == "software-dev"
    page.goto(base + "/#planner")
    page.reload()
    click("Inbox")
    page.get_by_label("Email subject").fill("Orbit · Interview invitation")
    page.get_by_label("Relevant excerpt").fill(
        "Please confirm availability for Backend Developer."
    )
    click("Suggest update")
    page.get_by_text("Orbit · Interview invitation", exact=True).wait_for()
    assert page.get_by_label("Proposed stage").input_value() == "Interview"
    page.get_by_label("Log a personal reply").check()
    page.set_viewport_size({"width": 375, "height": 812})
    assert page.evaluate("document.documentElement.scrollWidth") <= 375
    page.once("dialog", lambda d: d.accept())
    click("Confirm update")
    page.get_by_text("Nothing waiting for review").wait_for()
    page.set_viewport_size({"width": 1440, "height": 950})
    click("Analytics")
    page.get_by_text("Waiting for a reply", exact=True).wait_for()
    for key in ["month", "profile", "outcome", "pdf", "source"]:
        page.get_by_label("Group results by").select_option(key)
        assert "%" in page.locator(".insights tbody").inner_text()
    click("Follow-ups")
    page.get_by_label("Show all active submissions", exact=False).check()
    row = page.locator(".followCard").filter(has_text="Orbit").first
    row.locator("summary").click()
    assert "interview process" in row.get_by_label("Follow-up draft").input_value()
    row.get_by_label("Follow-up date").fill("2031-07-01")
    row.get_by_text("Save date").click()
    row.get_by_text("Due 2031-07-01", exact=False).wait_for()
    row.get_by_text("Practice for this job").click()
    click("Job description")
    click("Start practice")
    page.get_by_text("Question 1 of 3", exact=False).wait_for()
    assert not errors, errors
    print(
        "Passed Remotive preset, inbox proposal, reviewed stage update, mobile width, analytics, scheduling, draft and role practice."
    )
    browser.close()
