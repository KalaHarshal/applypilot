"""Run without a server. Real panel, worker and injected code, simulated Chrome and API."""
from pathlib import Path
from urllib.parse import urlsplit
import os
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1] / "apps/extension"
base = "http://127.0.0.1:3000"


def serve(route):
    path = urlsplit(route.request.url).path
    if path.startswith("/extension/"):
        route.fulfill(path=root / Path(path).name)
    elif path == "/job":
        route.fulfill(content_type="text/html", body="""
        <h1>Frontend developer</h1><div class="company-name">Example Studio</div>
        <div id="job-details">React developer</div><label>Email<input required></label>""")
    elif path.endswith("/pair"):
        if route.request.post_data_json["code"] == "abcdef012345":
            route.fulfill(json={"token": "fixture"})
        else:
            route.fulfill(status=401, json={"detail": "Invalid or expired code."})
    elif path.endswith("/status"):
        route.fulfill(json={"mode": "demo", "matching": False, "autofill": True})
    elif path.endswith("/fields"):
        route.fulfill(json={"values": {"email": "test@example.com"}})
    else:
        route.abort()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME_BIN"))
    p = browser.new_page(viewport={"width": 390, "height": 650})
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.route("**/*", serve)
    p.add_init_script("""
    if (window.top === window) {
      const memory=()=>{const data={};return {
        get:async()=>({...data}),set:async v=>Object.assign(data,v),
        remove:async key=>delete data[key],clear:async()=>Object.keys(data).forEach(k=>delete data[k]),
        setAccessLevel:()=>{}
      }};
      let listener, updated;
      const tab={id:1,active:true};
      Object.assign(window.chrome||={},{
        storage:{local:memory(),session:memory()},
        runtime:{getURL:s=>location.origin+"/extension/"+s,
          onMessage:{addListener:f=>listener=f},
          sendMessage:m=>new Promise(resolve=>listener(m,{url:location.href},resolve))},
        tabs:{query:async()=>[tab],onActivated:{addListener:()=>{}},onUpdated:{addListener:f=>updated=f}},
        scripting:{executeScript:async({func,args})=>[{result:await frames[0].eval("("+func.toString()+")")(...(args||[]))}]}
      });
      window.navigateTo=title=>{
        frames[0].document.querySelector("h1").textContent=title;
        frames[0].history.pushState({}, "", "/job?role="+title);
        tab.url=frames[0].location.href;
        updated(1,{url:tab.url},tab);
      };
    }""")
    p.goto(base + "/extension/popup.html?toolbar")
    p.add_script_tag(url=base + "/extension/worker.js")
    p.evaluate("""()=>{const f=document.createElement('iframe');f.src='/job';document.body.append(f)}""")
    form = p.frame_locator("iframe")
    form.get_by_label("Email").wait_for()
    code = p.locator("[name=code]")
    connect = p.locator("#pair button")
    code.fill("123")
    connect.click()
    expect(p.locator("#message")).to_contain_text("12-character")
    code.fill("123456789abc")
    connect.click()
    expect(p.locator("#message")).to_contain_text("expired")
    code.fill(" ABCDEF 012345 ")
    connect.click()
    expect(p.locator("#permissionSummary")).to_contain_text("skill matching")
    title = p.locator("[name=title]")
    expect(title).to_have_value("Frontend developer")
    p.evaluate("navigateTo('Second')")
    p.evaluate("navigateTo('Third')")
    expect(title).to_have_value("Third")
    title.fill("My draft")
    p.locator("#jobBody").fill("")
    p.evaluate("frames[0].document.querySelector('#job-details').textContent='Updated requirements'")
    p.locator("#readBody").click()
    expect(p.locator("#jobBody")).to_have_value("Updated requirements")
    expect(title).to_have_value("My draft")
    p.locator("#jobBody").fill("")
    p.locator("#retry").click()
    expect(p.locator("#jobBody")).to_have_value("Updated requirements")
    expect(title).to_have_value("My draft")
    p.evaluate("navigateTo('Fourth')")
    expect(p.locator("#hint")).to_contain_text("edited draft")
    p.wait_for_timeout(700)
    expect(title).to_have_value("My draft")
    p.locator("#assist").click()
    p.locator("#scan").click()
    expect(p.locator("#selectedCount")).to_contain_text("1 of 1")
    p.locator("#clearSelection").click()
    expect(p.locator("#apply")).to_be_hidden()
    p.locator("#choices input").check()
    expect(p.locator("#apply")).to_be_visible()
    p.evaluate("navigateTo('Fifth')")
    expect(p.locator("#apply")).to_be_hidden()
    expect(form.get_by_label("Email")).to_have_value("")
    assert not errors, errors
    browser.close()
    print("Pair errors, permissions, rapid navigation, manual edits and stale preview passed")
