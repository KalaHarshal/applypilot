"""Exercise the JS function as serialized by Chrome against local page fixtures."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

script = (Path(__file__).resolve().parents[1] / "apps/extension/extract.js").read_text()
reader = "(" + script.split("export ", 1)[1] + ")"

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME_BIN") or None)
    page = browser.new_page()
    page.route("**/*", lambda r: r.fulfill(content_type="text/html", body="<main></main>"))
    page.goto("https://www.linkedin.com/jobs/search/?currentJobId=123")
    page.set_content("""<main><h1>Unrelated search results</h1>
        <h2 class="job-details-jobs-unified-top-card__job-title">Platform engineer</h2>
        <div class="job-details-jobs-unified-top-card__company-name">Studio</div>
        <div class="job-description" hidden>Previous role</div>
        <script type="application/ld+json">{</script>
        <script>setTimeout(()=>document.querySelector('main').insertAdjacentHTML(
        'beforeend','<div id="job-details">Python and SQL</div>'),100)</script></main>""")
    result = page.evaluate(reader)
    assert result["description"] == "Python and SQL"
    assert result["company"] == "Studio" and result["title"] == "Platform engineer"
    assert result["url"] == "https://www.linkedin.com/jobs/view/123/"
    page.evaluate("getSelection().selectAllChildren(document.querySelector('h1'))")
    assert page.evaluate(reader)["description"] == "Unrelated search results"
    page.set_content("""<script type="application/ld+json">
        {"@graph":[{"@type":["JobPosting"],"title":"Intern",
        "hiringOrganization":[{"name":"Workshop"}],"description":"<p>React &amp; CSS</p>",
        "jobLocation":[{"address":{"addressLocality":"Pune"}}]}]}</script>""")
    result = page.evaluate(reader)
    assert result["location"] == "Pune" and result["company"] == "Workshop"
    assert result["description"] == "React & CSS"
    page.set_content('<main><form><input value="private">Apply here</form></main>')
    assert not page.evaluate(reader)["description"]
    page.goto("https://www.linkedin.com/jobs/view/4505579287/?alternateChannel=search&tracking=foo")
    page.set_content("""<header><div>College KakshA • India (Remote)</div></header>
      <main><section><h2>About the job</h2><div>
      <p>Job Title: Frontend Developer Intern | HTML | CSS | JavaScript | React.js</p>
      <p>Key Responsibilities:</p><ul><li>Build interfaces</li></ul>
      <p>Requirements:</p><div hidden>React.js and JavaScript</div>
      <button onclick="this.previousElementSibling.hidden=false;this.remove()">... more</button>
      </div></section><section><h2>Set alert for similar jobs</h2>
      <button onclick="window.wrong=true">Show more</button></section></main>""")
    result = page.evaluate(reader)
    assert "React.js and JavaScript" in result["description"], result
    assert "Set alert" not in result["description"] and not page.evaluate("window.wrong")
    assert result["title"].endswith("React.js")
    assert result["company"] == "College KakshA" and result["location"] == "India (Remote)"
    assert result["url"].endswith("/jobs/view/4505579287/")
    page.set_content("""<main><div><p>About the job</p></div>
      <div>Build React interfaces. Requirements:
        <span hidden>HTML5 and CSS3</span><span onclick="this.previousElementSibling.hidden=false;this.remove()">… more</span>
      </div><div>Job search faster with Premium</div></main>""")
    content = page.evaluate(reader)["description"]
    assert "HTML5 and CSS3" in content and "Premium" not in content
    browser.close()
    print("Delayed rendering, selector order, selected text, URL, JSON-LD and form fallback passed")
