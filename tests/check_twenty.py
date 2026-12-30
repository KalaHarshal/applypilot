"""Run against a disposable demo workspace. Chrome APIs are simulated."""

import os
from pathlib import Path
from playwright.sync_api import sync_playwright

base = "http://127.0.0.1:3000"
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.getenv("CHROME_BIN"))
    p = b.new_page(viewport={"width": 1440, "height": 992}, reduced_motion="reduce")
    p.set_default_timeout(7000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    assert p.request.get(base + "/api/v1/health").json()["mode"] == "demo"
    p.goto(base)
    p.locator(".pick").first.wait_for()
    p.wait_for_timeout(450)
    if os.getenv("CHROME_BIN"):
        p.screenshot(path="/tmp/overview20.png")
    p.get_by_label("Edit daily target").click()
    p.get_by_label("Daily target", exact=True).fill("5")
    p.get_by_text("Save target", exact=True).click()
    p.reload()
    p.get_by_text("/ 5", exact=True).wait_for()
    p.set_viewport_size({"width": 375, "height": 815})
    assert p.evaluate("document.documentElement.scrollWidth") <= 375
    p.locator(".pick").first.click()
    p.get_by_text("Match details", exact=True).wait_for()
    p.get_by_text("Full job description", exact=True).wait_for()
    p.set_viewport_size({"width": 1240, "height": 980})
    source = b.new_page()
    source.set_content(
        "<p>Example Studio · Skills React · Education · Projects · hello@example.org</p>"
    )
    pdf = source.pdf()
    source.close()
    p.goto(base + "/#resume/1/latex")
    p.reload()
    p.locator("#studioSteps").get_by_text("Checks",exact=False).click()
    p.locator(".qualityCheck summary").click()
    meter = p.get_by_label("Resume quality", exact=True)
    p.locator("#studioSteps").get_by_text("Edit",exact=False).click()
    p.get_by_label("Skills on this copy").fill("")
    empty = int(meter.get_attribute("value"))
    p.get_by_label("Skills on this copy").fill("Web: React")
    assert int(meter.get_attribute("value")) == empty + 15
    p.locator("#studioSteps").get_by_text("Checks",exact=False).click()
    p.get_by_text("Compare master and edited copy").click()
    p.locator("#studioSteps").get_by_text("Edit",exact=False).click()
    p.get_by_label("Skills on this copy").fill("React, Python")
    p.locator("#studioSteps").get_by_text("Checks",exact=False).click()
    p.locator(".addedLine").first.wait_for()
    p.get_by_text("Check final PDF ·", exact=False).first.click()
    p.get_by_label("Check final PDF", exact=True).set_input_files(
        {"name": "one.pdf", "mimeType": "application/pdf", "buffer": pdf}
    )
    p.get_by_text("one.pdf · 1 page", exact=True).wait_for()
    print("Verified daily target persistence, mobile, job detail, diff and PDF.")
    p.route(
        base + "/extension/*",
        lambda route: route.fulfill(
            path=Path("apps/extension") / route.request.url.split("/")[-1]
        ),
    )
    p.add_init_script("""Object.assign(window.chrome||={},{
      storage:{local:{get:async()=>({token:"demo"})},session:{get:async()=>({})}},
      runtime:{sendMessage:async m=>m.type==="status"?{mode:"demo"}:{values:{email:"example@example.org"}}},
      tabs:{query:async()=>[{id:1}],onUpdated:{addListener:()=>{}},onActivated:{addListener:()=>{}}},
      scripting:{executeScript:async({func,args})=>[{result:args?await window.frames[0].eval("("+func.toString()+")")(...args):{company:"Example Studio",title:"Developer"}}]}
    })""")
    p.goto(base + "/extension/popup.html")
    p.get_by_text("Connected · demo", exact=False).wait_for()
    p.evaluate(
        "()=>{const f=document.createElement('iframe');f.src='/practice20.html';document.body.append(f)}"
    )
    form = p.frame_locator("iframe")
    form.get_by_label("Email").wait_for()
    p.locator("#assist").click()
    allow = True
    p.on("dialog", lambda d: d.accept() if allow else d.dismiss())
    form.locator("body").evaluate(
        """body=>body.insertAdjacentHTML("beforeend",'<label>Consent<input type="checkbox" required></label>')"""
    )
    p.locator("#scan").click()
    p.locator("#reportRows").get_by_text("Choices or consent · 1").wait_for()
    p.locator("#apply").click()
    p.get_by_text("1 distinct steps filled", exact=False).wait_for()
    assert form.get_by_label("Email").input_value() == "example@example.org"
    form.get_by_text("Continue").click()
    p.locator("#scan").click()
    box = p.locator("#choices input").first
    answer = p.locator("#choices textarea").first
    answer.fill("a" * 351)
    assert box.is_disabled()
    answer.fill("Interested in ")
    p.get_by_text("Insert role and company").first.click()
    assert "Developer at Example Studio" in answer.input_value()
    assert not box.is_checked()
    box.check()
    p.locator("#apply").click()
    p.get_by_text("2 distinct steps filled", exact=False).wait_for()
    assert "Developer at Example Studio" in form.locator("textarea").first.input_value()
    p.locator("#undo").click()
    p.get_by_text("Restored 1 fields", exact=False).wait_for()
    p.locator("#scan").click()
    assert "Developer" in answer.input_value()
    p.locator("#restart").click()
    p.locator("#scan").click()
    assert answer.input_value() == ""
    assert p.locator("#upload").is_visible()
    p.locator("#resumeFile").set_input_files(
        {"name": "demo.pdf", "mimeType": "application/pdf", "buffer": pdf}
    )
    assert form.locator("input[type=file]").evaluate("e=>e.files.length") == 0
    allow = False
    with p.expect_event("dialog") as prompt:
        p.locator("#attach").click()
    assert "demo.pdf" in prompt.value.message
    assert form.locator("input[type=file]").evaluate("e=>e.files.length") == 0
    allow = True
    p.locator("#attach").click()
    p.get_by_text("PDF attached.", exact=False).wait_for()
    assert form.locator("input[type=file]").evaluate("e=>e.files[0].name") == "demo.pdf"
    assert not errors, errors
    print(
        "Passed two-step panel, application-specific text, limits, undo, reset and PDF cancel/attach."
    )
    b.close()
