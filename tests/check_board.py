"""Use only with a disposable demo workspace. This creates sample data."""

import csv
import os

from playwright.sync_api import sync_playwright

base = "http://127.0.0.1:3000/"
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv("CHROME_BIN"),
        args=["--no-sandbox", "--disable-dev-shm-usage"],
    )
    p = browser.new_page(
        viewport={"width": 1500, "height": 990}, reduced_motion="reduce"
    )
    p.set_default_timeout(6000)
    assert p.request.get(base + "api/v1/health").json()["mode"] == "demo"
    assert (
        p.request.get(base + "api/v1/profile").json()["profile"]["name"] == "Maya Rao"
    )
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("dialog", lambda d: d.accept())

    def click(text):
        p.get_by_text(text, exact=True).first.click()

    def shot(name):
        p.wait_for_timeout(300)
        if os.getenv("CHROME_BIN"):
            p.screenshot(path="/tmp/" + name + "8.png")

    p.goto(base + "#applications")
    p.locator(".starCard").first.click()
    p.locator(".starCard[aria-pressed=true]").first.wait_for()
    click("Shortlist")
    assert p.locator(".tile").count() == 1
    click("Shortlist")
    click("CSV")
    raw = (
        "Company,Role,Location,URL,Stage,Starred\n"
        "Cedar,Full Stack Intern,Pune,https://example.org/1,Saved,yes\n"
        "Cedar,Full Stack Intern,Pune,https://example.org/1?utm_campaign=ad,Saved,yes\n"
        "Maple,React Developer,Bangalore,https://example.org/2,Preparing,no\n"
        "Harbour,,Mumbai,https://example.org/3,Saved,no\n"
    )
    p.locator(".dropfile input").set_input_files(
        {"name": "internships.csv", "mimeType": "text/csv", "buffer": raw.encode()}
    )
    p.get_by_text("Import selected (2)").wait_for()
    shot("csv")
    click("Import selected (2)")
    p.get_by_text("2 imported", exact=False).wait_for()
    p.get_by_label("Close panel").click()
    p.get_by_label("Filter source").select_option("CSV")
    click("Select")
    click("Select all")
    p.get_by_label("Group action").select_option("Applied")
    click("Apply changes")
    p.get_by_text("2 applications updated").wait_for()
    click("CSV")
    with p.expect_download() as info:
        click("Download CSV")
    with open(info.value.path(), encoding="utf-8-sig", newline="") as stream:
        rows = list(csv.DictReader(stream))
    assert len(rows) == 2 and all(
        r["Stage"] == "Applied" and "Notes" not in r for r in rows
    )
    p.get_by_label("Close panel").click()
    p.get_by_label("Filter source").select_option("")
    shot("board")
    p.set_viewport_size({"width": 375, "height": 815})
    p.reload()
    p.locator(".tile").first.wait_for()
    shot("boardmobile")
    assert p.evaluate("document.documentElement.scrollWidth") == 375
    p.get_by_role("button", name="Discover", exact=True).click()
    click("Watchlist")
    click("Meesho")
    assert p.get_by_label("Provider").input_value() == "lever"
    assert p.get_by_label("Board token").input_value() == "meesho"
    assert not errors, errors
    print(
        "Shortlist, CSV preview, import, group moves, filtered export, mobile layout and employer preset passed."
    )
