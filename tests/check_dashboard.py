"""Run on the seeded demo after building the web client."""
import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME_BIN") or None)
    page = browser.new_page(viewport={"width": 1440, "height": 960}, color_scheme="light")
    page.goto("http://127.0.0.1:3000/#overview")
    for name in ("Saved", "Applied", "Interview", "Offer"):
        link = page.locator(f'.pipeline a[href$="/{name}"]')
        expect(link.locator("b")).not_to_have_text("–")
        count = int(link.locator("b").inner_text())
        link.click()
        expect(page.locator(".lane .tileFrame")).to_have_count(count)
        page.go_back()
    page.get_by_label("Use dark theme").click()
    page.reload()
    expect(page.get_by_label("Use light theme")).to_be_visible()
    page.set_viewport_size({"width": 320, "height": 740})
    expect(page.locator(".pipeline")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth") == 320
    browser.close()
    print("Pipeline counts, filtered board, history, theme persistence and mobile passed")
