"""Run only on a fresh, disposable personal workspace. Chrome APIs are simulated."""

from playwright.sync_api import sync_playwright
from pathlib import Path
import os

base = "http://127.0.0.1:3000"
api = base + "/api/v1/"
with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=os.getenv("CHROME_BIN"),
        args=["--no-sandbox", "--disable-dev-shm-usage"],
    )
    p = b.new_context(viewport={"width": 1440, "height": 980}, reduced_motion="reduce").new_page()
    p.set_default_timeout(6500)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.goto(base)
    assert p.request.get(api + "profile").status == 401
    p.get_by_label("Personal access key").fill(os.environ["PILOT_ACCESS_KEY"])
    p.get_by_role("button", name="Unlock workspace").click()
    p.get_by_text("My profile", exact=True).first.click()
    assert p.request.get(api + "health").json()["mode"] == "personal"
    assert p.request.get(api + "profile").json() is None
    p.get_by_placeholder("Paste resume text", exact=False).fill("""MAYA RAO
maya@example.org
EDUCATION
Example College | Pune
B.Tech in CSE | 2023 – 2027
12th HSC, GPA: 92%
10th CBSE, GPA: 91%
PROJECTS
Example Map | React
– Created a map with React.
Example Chat | React, Node.js, Docker
– Built a chat tool with React, Node.js and Docker.
SKILLS
Languages: TypeScript
Databases: PostgreSQL""")
    p.get_by_text("Scan resume text").click()
    p.get_by_text("Apply selected fields to draft").click()
    p.get_by_text("Education and grades", exact=False).first.click()
    assert p.get_by_label("Class XII (%)").input_value() == "92"
    assert p.get_by_label("Class X (%)").input_value() == "91"
    p.get_by_label("Active backlogs").fill("0")
    p.get_by_text("Roles and availability", exact=False).first.click()
    p.get_by_label("Preferred roles").fill("Software Engineer Intern")
    p.get_by_label("Preferred cities").fill("Pune, Bengaluru")
    p.locator(".career").first.scroll_into_view_if_needed()
    p.wait_for_timeout(250)

    p.get_by_text("Private details", exact=False).first.click()
    p.get_by_label("Permanent address").fill("private marker")
    p.get_by_text("Project notes and bullet alternatives").first.click()
    p.get_by_label("Challenge and solution").first.fill("Private project notes")
    p.get_by_text("Save profile", exact=True).click()
    p.wait_for_timeout(600)
    data = p.request.get(api + "profile").json()
    assert (
        len(data["profile"]["projects"]) == 2
        and data["profile"]["career"]["backlogs"] == 0
    )
    assert data["profile"]["projects"][0]["challenge"] == "Private project notes"
    h = {"origin": base, "x-applypilot": "1"}
    code = p.request.put(
        api + "connection?action=generate&matching=true&autofill=true", data={}, headers=h
    ).json()["code"]
    # Chromium serves this fixture on localhost. Simulate the extension origin
    # and message bridge, leaving worker fetch, authentication and API real.
    def forward(route):
        response = route.fetch(headers={**route.request.headers,
                                        "origin": "chrome-extension://" + "a" * 32})
        route.fulfill(response=response)

    p.route(api + "extension/**", forward)
    p.add_init_script("""let listener; const tab={id:1};
    const store=()=>{const state={}; return {
      setAccessLevel:()=>{},get:async()=>({...state}),set:async v=>Object.assign(state,v),
      remove:async key=>delete state[key],clear:async()=>Object.keys(state).forEach(k=>delete state[k])
    }};
    window.activate=async id=>{tab.id=id;await window.onTab({windowId:1})};
    Object.assign(window.chrome ||= {},{
      runtime:{getURL:s=>location.origin+"/extension/"+s,
        onMessage:{addListener:f=>listener=f},
        sendMessage:m=>new Promise(resolve=>listener(m,{url:location.href},resolve))},
      storage:{local:store(),session:store()},
 windows:{getCurrent:async()=>({id:1})},tabs:{onActivated:{addListener:f=>window.onTab=f},onUpdated:{addListener:()=>{}},query:async()=>[tab],create:({url})=>window.openedUrl=url},
 scripting:{executeScript:async({func,args})=>[{result:await window.frames[0].eval("("+func.toString()+")")(...(args||[]))}]}})""")

    def serve(route):
        path = Path("apps/extension") / route.request.url.split("/")[-1]
        route.fulfill(path=path)

    p.route("http://127.0.0.1:3000/extension/*", serve)
    p.set_viewport_size(dict(width=390, height=1250))
    p.route(base + "/sample-job.html", lambda r: r.fulfill(
        content_type="text/html", body="""<main><h1>Software Engineer Intern</h1>
        <div class="company-name">Example Studio</div><aside>Other roles</aside>
        <article id="job-details">Required: React, TypeScript, Node.js, PostgreSQL and AWS. Docker preferred.
        Stipend ₹20,000 per month</article><label>Full name<input required></label></main>"""))
    p.goto(base + "/extension/popup.html")
    p.add_script_tag(url=base + "/extension/worker.js")
    p.evaluate("""() => {
        const frame = document.createElement('iframe');
        frame.src = '/sample-job.html';
        document.body.append(frame);
    }""")
    p.frame_locator("iframe").locator("#job-details").wait_for()
    p.locator("input[name=code]").fill(code)
    p.locator("#pair button").click()
    p.get_by_text("Connected · personal", exact=False).wait_for()
    f = p.locator("input[name=title]")
    p.wait_for_function('document.querySelector("input[name=title]").value === "Software Engineer Intern"')
    assert "Other roles" not in p.locator("#capture textarea").input_value()
    f.fill("Software Engineering Intern")
    p.evaluate("activate(2)")
    assert f.input_value() == "Software Engineer Intern"
    p.evaluate("activate(1)")
    assert f.input_value() == "Software Engineering Intern"
    p.locator("#pin").click()
    p.get_by_text("Unpin job", exact=True).wait_for()
    p.evaluate("activate(2)")
    assert f.input_value() == "Software Engineering Intern"
    p.locator("#assist").click()
    p.locator("#scan").click()
    p.locator("#apply").wait_for()
    field = p.frame_locator("iframe").get_by_label("Full name")
    assert field.input_value() == ""
    p.once("dialog", lambda d: d.accept())
    p.locator("#apply").click()
    p.get_by_text("Filled 1 of 1", exact=False).wait_for()
    assert field.input_value() == data["profile"]["name"]
    p.locator("#undo").click()
    p.get_by_text("Restored 1 fields", exact=False).wait_for()
    assert field.input_value() == ""
    p.locator("#job").click()
    p.locator("#check").click()
    p.locator("#tailor").wait_for()
    assert (
        "Example Chat" in p.locator("#match").inner_text()
        and "AWS" in p.locator(".gap").first.inner_text()
    )

    p.locator("#tailor").click()
    p.wait_for_function("!!window.openedUrl")
    p.goto(p.evaluate("window.openedUrl"))
    p.set_viewport_size(dict(width=1440, height=980))
    p.get_by_text("Prioritize relevant skills and projects").click()
    p.locator("#studioSteps").get_by_text("Edit",exact=False).click()
    assert p.locator(".personalProject").first.inner_text().startswith("Example Chat")
    assert p.get_by_text("Download .tex", exact=True).is_disabled()
    project = p.locator(".personalProject").filter(has_text="Example Map").first
    project.get_by_text("Suggest bullet 1").click()
    project.get_by_text("Accept wording").click()
    assert "Built a map" in p.get_by_label("Bullets for Example Map").input_value()
    project.get_by_text("Undo last suggestion").click()
    assert "Created a map" in p.get_by_label("Bullets for Example Map").input_value()
    p.locator("#studioSteps").get_by_text("Checks",exact=False).click()
    p.get_by_text("Check edited coverage").click()
    p.get_by_text("Edited coverage ·", exact=False).wait_for()
    p.locator("#studioSteps").get_by_text("Export",exact=False).click()
    p.get_by_text("Use your own Overleaf template").click()
    p.get_by_label("Overleaf template").set_input_files(
        {
            "name": "main.tex",
            "mimeType": "text/plain",
            "buffer": b"header\n% APPLYPILOT_PROJECTS\n% APPLYPILOT_SKILLS\n",
        }
    )
    merged = p.get_by_text("Download merged main.tex")
    merged.wait_for()
    assert merged.is_disabled()
    p.get_by_text("I reviewed the skills", exact=False).click()
    with p.expect_download() as custom:
        merged.click()
    assert "Example Chat" in Path(custom.value.path()).read_text()
    p.get_by_text("Save A4 copy for this job").click()
    p.get_by_text("Copy #", exact=False).first.wait_for()
    with p.expect_download() as d:
        p.get_by_text("Download .tex", exact=True).click()
    s = Path(d.value.path()).read_text()
    assert (
        s.index("Example Chat") < s.index("Example Map")
        and "AWS" not in s
        and "private marker" not in s
        and "Private project notes" not in s
    )
    assert p.request.get(api + "profile").json() == data
    transfer = p.get_by_role("button", name="Copy reviewed sections to visual draft")
    before = p.locator("#projects").input_value()
    p.once("dialog", lambda d: d.dismiss())
    transfer.click()
    assert p.locator("#projects").input_value() == before
    p.once("dialog", lambda d: d.accept())
    transfer.click()
    with p.expect_download() as tex:
        p.get_by_role("button", name="Download draft .tex").click()
    visual = Path(tex.value.path()).read_text()
    assert visual.index("Example Chat") < visual.index("Example Map")
    assert "Private project notes" not in visual and "private marker" not in visual
    if os.getenv("TEST_TEX_OUTPUT"):
        Path(os.environ["TEST_TEX_OUTPUT"]).write_text(visual)
    assert p.request.get(api + "profile").json() == data
    p.once("dialog", lambda d: d.accept())
    p.get_by_role("button", name="Applications", exact=True).click()
    p.goto(base + "/#applications/1/studio")
    p.reload()
    p.get_by_text("Cover letter · reviewed template").click()
    p.get_by_text("Draft cover letter", exact=True).click()
    assert "Example Studio" in p.get_by_label("Cover letter draft").input_value()
    p.once("dialog", lambda d: d.accept())
    p.get_by_label("Close panel").click()
    p.get_by_role("button", name="Settings", exact=True).click()
    other = p.context.new_page()
    other.goto(base + "/#settings")
    other.get_by_role("button", name="Lock workspace").wait_for()
    p.get_by_role("button", name="Lock workspace").click()
    p.get_by_label("Personal access key").wait_for()
    other.get_by_label("Personal access key").wait_for(timeout=5000)
    assert p.request.get(api + "profile").status == 401
    assert not errors, errors
    print(
        "Passed import, academics, project notes, pair, per-tab restore, pin, worker autofill, undo, check, job capture, tailoring, confirmation, private field exclusion"
    )
