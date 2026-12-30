"""Run with python tests/check_forms.py after installing playwright and its Chromium."""

import os
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
script = (
    (root / "apps/extension/autofill.js")
    .read_text()
    .replace("export function", "function")
)
fixture = (root / "apps/web/public/sample-form.html").read_text()


def check(browser):
    page = browser.new_page()
    page.route(
        "**/*", lambda route: route.fulfill(body=fixture, content_type="text/html")
    )

    def operate(action, args=None):
        return page.evaluate(
            "([action,args])=>{" + script + ";return operate(action,args)}",
            [action, args or {}],
        )

    page.goto("http://example.org/application")
    assert "HTTPS" in operate("scan")["error"]
    page.goto("https://example.org/accessibility")
    page.set_content("""
      <span id="contact">E-mail address</span><input aria-labelledby="contact" required>
      <label>Salary<input aria-label="Phone" required></label>
      <label>City<input required></label><label>City<input required></label>
      <input type="checkbox" aria-required="true">
      <input type="password" required><input required hidden>
      <input aria-required="true" aria-labelledby="missing" name="name">
      <input required value="PRIVATE_SENTINEL" pattern="[0-9]+">
    """)
    scan = operate("scan")
    assert [f["key"] for f in scan["fields"]] == ["email"], scan
    assert scan["manual"] == 7 and scan["reasons"]["Duplicate matches"] == 2, scan
    assert "PRIVATE_SENTINEL" not in str(scan)
    page.locator("#contact").evaluate("el=>el.textContent='Manager email'")
    assert (
        operate(
            "fill",
            {
                "site": scan["site"],
                "selected": [
                    {"id": scan["fields"][0]["id"], "value": "example@example.org"}
                ],
            },
        )["count"]
        == 0
    )
    total = 0
    for host in ["jobs.lever.co", "job-boards.greenhouse.io", "example.org"]:
        page.goto("https://" + host + "/demo")
        for number in range(2):
            data = operate("scan")
            assert len(data["fields"]) == 9, data
            selected = [
                {"id": f["id"], "value": "Tester"}
                for f in data["fields"]
                if not f["old"]
            ]
            page.get_by_label("Phone").fill("updated")
            result = operate("fill", {"selected": selected, "site": data["site"]})
            assert result["count"] == 7
            total += result["count"]
            page.get_by_label("City").fill("edited")
            assert operate("undo")["count"] == 6
            assert page.get_by_label("City").input_value() == "edited"
            assert page.get_by_label("Phone").input_value() == "updated"
            assert page.get_by_label("Email").input_value() == "existing@example.org"
            assert not page.get_by_label("Signature").input_value()
            assert not page.get_by_label("Expected salary").input_value()
            assert not page.get_by_role("checkbox").is_checked()
            page.reload()
        page.set_content(
            '<input name="job_application[first_name]"><input name="urls[GitHub]">'
        )
        detected = [f["key"] for f in operate("scan")["fields"]]
        assert (
            detected
            == {
                "jobs.lever.co": ["github"],
                "job-boards.greenhouse.io": ["first_name"],
                "example.org": [],
            }[host]
        ), detected
    page.set_content(
        '<input name="email"><input name="email"><input name="city" readonly><input type="password" name="name"><label>Emergency contact<input name="phone"></label><input name="portfolio" style="display:none"><input name="linkedin" disabled>'
    )
    assert not operate("scan")["fields"]
    print(
        f"Verified {total} writes across repeated fixture runs, selective undo and adapter rules."
    )
    page.set_content((root / "apps/web/public/practice14.html").read_text())
    data = operate("scan")
    values = {
        "college": "Example",
        "degree": "B.Tech",
        "grad_year": "2027",
        "notice": "0",
        "availability": "2027-01-01",
        "introduction": "Demo answer",
    }
    assert {f["key"] for f in data["fields"]} == set(values), data
    assert all(f["advanced"] for f in data["fields"])
    selected = [{"id": f["id"], "value": values[f["key"]]} for f in data["fields"]]
    assert operate("fill", {"site": data["site"], "selected": selected})["count"] == 6
    assert page.locator("select").input_value() == "bt"
    assert page.locator("textarea").input_value() == "Demo answer"
    page.locator("textarea").fill("Manual edit")
    assert operate("undo")["count"] == 5
    assert page.locator("textarea").input_value() == "Manual edit"
    print("Verified placement fields, select options, date and reviewed answers.")
    pdf = '<label>Upload résumé<input type="file" required accept=".pdf"></label>'
    for html in [
        pdf + pdf,
        pdf.replace("résumé", "passport"),
        pdf.replace(".pdf", ".docx"),
        pdf.replace("required", "hidden"),
        '<form action="https://other.example/upload">' + pdf + "</form>",
    ]:
        page.set_content(html)
        assert operate("scan")["upload"] is None
    page.set_content(pdf)

    def preview():
        result = operate("scan")
        return {
            "site": result["site"],
            "id": result["upload"]["id"],
            "name": "test.pdf",
            "data": "JVBERi0xLjQK",
        }

    args = preview()
    page.set_content(pdf)
    assert not operate("attach", args)["attached"]
    assert not operate("attach", {**preview(), "data": "bm90cGRm"})["attached"]
    args = preview()
    assert operate("attach", args)["attached"]
    assert not operate("attach", args)["attached"]
    assert operate("scan")["upload"] is None
    print(
        "Verified upload labels, stale previews, destination, file type and overwrite protection."
    )
    page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROME_BIN") or None)
        check(browser)
        browser.close()
