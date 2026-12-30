"""Check browser-local preferences in the disposable demo workspace."""

import os
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:3000/"
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv("CHROME_BIN"),
        args=["--no-sandbox", "--disable-dev-shm-usage"],
    )
    p = browser.new_page(
        viewport={"width": 320, "height": 720}, reduced_motion="reduce"
    )
    p.set_default_timeout(6000)
    assert p.request.get(base + "api/v1/health").json()["mode"] == "demo"
    p.goto(base)
    p.get_by_role("button", name="Settings", exact=True).click()
    expect(p.get_by_role("heading", name="Workspace setup")).to_be_visible()
    p.get_by_label("Daily application target").fill("8")
    p.get_by_label("Start page").select_option("resume")
    p.get_by_label("LaTeX review on opening Studio").select_option("open")
    p.get_by_role("button", name="Save preferences").click()
    expect(p.get_by_text("Saved in this browser.")).to_be_visible()
    assert p.evaluate("document.documentElement.scrollWidth") <= 320
    p.goto(base)
    p.reload()
    expect(p.get_by_role("button", name="LaTeX copy", pressed=True)).to_be_visible()
    p.goto(base + "#overview")
    p.reload()
    p.get_by_text("/ 8", exact=True).wait_for()
    p.get_by_role("button", name="Settings", exact=True).click()
    p.get_by_role("button", name="Pair Chrome").click()
    expect(p.get_by_text("No paired browser", exact=True)).to_be_visible()
    browser.close()
    print(
        "Settings, mobile width, start page, review preference and daily target passed"
    )
