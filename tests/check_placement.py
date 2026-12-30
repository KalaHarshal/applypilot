"""Exercise a disposable demo profile without contacting a job board."""

import os
from playwright.sync_api import sync_playwright, expect

base = os.getenv("PILOT_TEST_URL", "http://127.0.0.1:3000")
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv("CHROME_BIN"),
        args=["--no-sandbox", "--disable-dev-shm-usage"],
    )
    p = browser.new_page(
        viewport={"width": 375, "height": 812}, reduced_motion="reduce"
    )
    p.set_default_timeout(6500)
    assert p.request.get(base + "/api/v1/health").json()["mode"] == "demo"
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))

    def click(name):
        p.get_by_role("button", name=name, exact=True).click()

    p.goto(base + "/#discover")
    click("Internships in India")
    expect(p.locator(".vacancy")).to_have_count(2)
    click("More filters")
    p.get_by_role("combobox", name="Eligibility", exact=True).select_option(
        "Needs review"
    )
    expect(p.locator(".vacancy")).to_have_count(2)
    assert p.evaluate("document.documentElement.scrollWidth") <= 375
    click("Reset all")
    p.locator(".vacancy").filter(has_text="Canopy").click()
    expect(p.get_by_text("Match details", exact=True)).to_be_visible()
    click("Save to board")
    link = p.get_by_text("Open saved card", exact=False)
    link.wait_for()
    id = link.get_attribute("href").split("/")[-1]
    profile = p.request.get(base + "/api/v1/profile").json()
    p.goto(base + "/#resume/" + id + "/latex")
    p.reload()
    p.locator(".plan27 summary").click()
    p.get_by_label("Maximum projects").select_option("1")
    p.locator(".proposal27 input").first.check()
    click("Apply shortlist to this copy")
    expect(p.get_by_label("Bullets for Campus Planner")).to_have_value(
        "Built a React schedule editor and tested the Python API with Pytest."
    )
    expect(p.get_by_label("Bullets for Book Exchange")).to_have_count(0)
    assert p.evaluate("document.documentElement.scrollWidth") <= 375
    click("Undo shortlist")
    expect(p.get_by_label("Bullets for Book Exchange")).to_be_visible()
    expect(p.get_by_label("Bullets for Campus Planner")).to_have_value(
        profile["profile"]["projects"][0]["contribution"]
    )
    assert p.request.get(base + "/api/v1/profile").json() == profile
    assert not errors, errors
    print(
        "India filters, project shortlist, selective rewrite, undo, master profile and mobile layout passed"
    )
    browser.close()
