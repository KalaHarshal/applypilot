"""Exercise tailoring against a disposable seeded demo and local API."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

base = "http://127.0.0.1:3000"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME_BIN"))
    p = browser.new_page(viewport={"width":1280,"height":960}, reduced_motion="reduce")
    p.set_default_timeout(6500)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    assert p.request.get(base + "/api/v1/health").json()["mode"] == "demo"
    profile = p.request.get(base + "/api/v1/profile").json()
    p.goto(base + "/#resume")
    p.get_by_text("Paste a job description", exact=True).click()
    p.get_by_label("Job title", exact=True).fill("Cloud developer")
    p.get_by_label("Employer", exact=True).fill("Example Systems")
    p.get_by_label("Job description", exact=True).fill("Required skills: React and Kubernetes.")
    p.get_by_text("Save role and analyze", exact=True).click()
    coach = p.locator(".coach")
    gap = coach.get_by_role("button",name="Kubernetes",exact=True)
    gap.click()
    numbers = coach.locator(".scorePair b")
    before = numbers.last.inner_text()
    assert before == numbers.first.inner_text()
    action = coach.get_by_label("What did you build or change?")
    action.fill("Created a local test.")
    coach.get_by_text("Draft a bullet").click()
    expect(coach.get_by_role("alert")).to_contain_text("Mention the technology")
    action.fill("Created a Kubernetes deployment for local testing.")
    coach.get_by_text("Draft a bullet").click()
    confirm = coach.get_by_text("Confirm and add to this copy")
    confirm.wait_for()
    expect(numbers.last).to_have_text(before)
    coach.evaluate("el=>el.scrollIntoView({block:'center'})")
    if os.getenv("COACH_PREVIEW"):
        p.screenshot(path=os.environ["COACH_PREVIEW"])
    confirm.click()
    expect(numbers.last).to_have_text("100%")
    expect(numbers.first).to_have_text(before)
    assert p.request.get(base + "/api/v1/profile").json() == profile
    p.locator("#studioSteps").get_by_text("Export",exact=False).click()
    download = p.get_by_text("Download .tex", exact=True)
    assert download.is_disabled()
    p.get_by_text("I reviewed the skills", exact=False).click()
    with p.expect_download() as exported:
        download.click()
    assert "Kubernetes deployment" in Path(exported.value.path()).read_text()
    p.once("dialog", lambda dialog: dialog.dismiss())
    p.get_by_role("combobox", name="Target application").select_option("")
    expect(numbers.last).to_have_text("100%")
    p.locator("#studioSteps").get_by_text("Match",exact=False).click()
    coach.get_by_text("Undo last coach edit").click()
    assert download.is_disabled()
    expect(numbers.last).to_have_text(before)
    gap.click()
    p.set_viewport_size({"width": 360,"height": 780})
    assert p.evaluate("document.documentElement.scrollWidth") == 360
    assert not errors, errors
    browser.close()
    print("Paste, evidence validation, confirmation, live score, undo, profile isolation and mobile passed")
