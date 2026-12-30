"""Regression checks for a disposable, freshly seeded demo."""

import os
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:3000/"
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv("CHROME_BIN"),
        args=["--no-sandbox", "--disable-dev-shm-usage"],
    )
    p = browser.new_page(
        viewport={"width": 1440, "height": 900}, reduced_motion="reduce"
    )
    p.set_default_timeout(4500)
    assert p.request.get(base + "api/v1/health").json()["mode"] == "demo"
    notices = []
    writes = []
    allow = False

    def confirm(dialog):
        notices.append(dialog.message)
        if allow:
            dialog.accept()
        else:
            dialog.dismiss()

    def click(name):
        p.get_by_role("button", name=name, exact=True).click()

    p.on("dialog", confirm)
    p.on("request", lambda req: writes.append(req.url) if req.method == "PUT" else None)
    p.goto(base + "#applications")
    cards = p.request.get(base + "api/v1/applications").json()
    for stage, lane in [("Preparing", "Saved"), ("Assessment", "Applied")]:
        card = next(row for row in cards if row["stage"] == stage)
        target = p.locator(f'[data-lane="{lane}"]')
        target.locator(".tile").filter(has_text=stage).first.wait_for()
        target.evaluate(
            """(el,id)=>{const dataTransfer=new DataTransfer();
            dataTransfer.setData('application/x-pilot',id);
            el.dispatchEvent(new DragEvent('drop',{dataTransfer,bubbles:true}))}""",
            str(card["id"]),
        )
    p.locator(".tile").first.click()
    notes = p.get_by_label("Private notes")
    notes.fill("unsaved note")
    click("Close panel")
    expect(notes).to_have_value("unsaved note")
    p.keyboard.press("Escape")
    expect(notes).to_have_value("unsaved note")
    assert len(notices) == 2 and not writes, (notices, writes)
    allow = True
    click("Close panel")
    click("Planner")
    click("New entry")
    title = p.locator('dialog input[name="title"]')
    title.fill("unsaved appointment")
    allow = False
    click("Close panel")
    expect(title).to_have_value("unsaved appointment")
    allow = True
    click("Close panel")
    click("My profile")
    field = p.get_by_label("Full name *", exact=True)
    field.fill("Pending change")
    allow = False
    click("Discover")
    expect(field).to_have_value("Pending change")
    allow = True
    click("System status")
    select = p.locator("fieldset select")
    select.select_option("purge-0-0")
    expect(p.get_by_role("button", name="Erase entire workspace")).to_be_disabled()
    with p.expect_download() as downloaded:
        p.get_by_text("Download private export", exact=False).click()
    assert '"applications"' in downloaded.value.path().read_text()
    assert not writes and len(notices) == 7, (notices, writes)
    print(
        "Board, notes, Escape, planner, profile, export and purge confirmation passed"
    )
    browser.close()
