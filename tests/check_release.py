"""Exercise M7 workflows only in an isolated test workspace."""

import os

from playwright.sync_api import sync_playwright

base = "http://127.0.0.1:3000/"
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv("CHROME_BIN"),
        args=["--no-sandbox", "--disable-dev-shm-usage"],
    )
    page = browser.new_page(
        viewport={"width": 1440, "height": 1050},
        reduced_motion="reduce",
        timezone_id="Asia/Kolkata",
    )
    page.set_default_timeout(6500)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def click(text):
        page.get_by_text(text, exact=True).first.click()

    def shot(name):
        page.wait_for_timeout(350)
        if os.getenv("CHROME_BIN"):
            page.screenshot(path="/tmp/" + name + "7.png")

    page.goto(base)
    if page.request.get(base + "api/v1/health").json()["mode"] == "personal":
        click("Continue setup")
        page.get_by_text("Career profile", exact=True).first.wait_for()
        page.get_by_label("End walkthrough").click()
        print("Personal onboarding passed")
    else:
        assert (
            page.request.get(base + "api/v1/profile").json()["profile"]["name"]
            == "Maya Rao"
        )
        page.get_by_text("Start demo tour").wait_for()
        shot("home")
        click("Start demo tour")
        click("Next")
        page.get_by_label("End walkthrough").click()
        click("Skill demand")
        page.locator(".bar7").first.wait_for()
        shot("demand")
        page.locator(".bar7").filter(has_text="React").first.click()
        assert page.locator(".vacancy").count() == 3
        click("More filters")
        page.get_by_label("Work mode").select_option("Hybrid")
        page.get_by_label("Location", exact=True).fill("Pune")
        page.locator(".vacancy").first.wait_for()
        assert page.locator(".vacancy").count() == 1
        page.get_by_text("Saved searches", exact=False).first.click()
        page.get_by_label("Search name").fill("Web internships")
        click("Save search")
        page.get_by_text("Run search", exact=True).first.wait_for()
        page.get_by_label("Close panel").click()
        click("Reset all")
        page.get_by_text("Saved searches", exact=False).first.click()
        click("Run search")
        assert page.locator(".vacancy").count() == 1
        page.set_viewport_size({"width": 375, "height": 812})
        click("Skill demand")
        shot("mobile")
        assert page.evaluate("document.documentElement.scrollWidth") == 375
        page.get_by_role("button", name="Planner", exact=True).click()
        click("Practice")
        click("Coding")
        click("Start practice")
        page.get_by_label("Your answer").fill(
            "Use a hash set and return the first ID that is already present."
        )
        assert page.evaluate("document.documentElement.scrollWidth") == 375
        page.set_viewport_size({"width": 1440, "height": 1050})
        shot("practice")
        click("Next question")
        click("Previous")
        assert "hash set" in page.get_by_label("Your answer").input_value()
        click("End round")
        page.locator(".practice7 input").first.check()
        click("Save to journal")
        page.get_by_text("Coding practice", exact=False).first.wait_for()
        assert "hash set" in page.locator(".agenda").inner_text()
        assert not errors, errors
        print(
            "Tour, demand, filters, saved search replay, mobile and practice journal passed"
        )
