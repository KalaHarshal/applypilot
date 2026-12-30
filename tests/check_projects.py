"""Consent, staged imports and responsive editor checks with a demo profile."""
import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROME_BIN"))
    p=browser.new_page(viewport={"width":1280,"height":920})
    p.set_default_timeout(6000)
    base="http://127.0.0.1:3000/"
    calls=[]
    def listing(route):
        calls.append(route.request.post_data_json)
        route.fulfill(json={"items":[{"name":"Example-App","language":"TypeScript"},{"name":"Campus-Planner"}],"more":False})
    p.route("**/api/v1/github/repositories", listing)
    p.goto(base+"#profile")
    p.get_by_label("GitHub URL",exact=True).fill("https://github.com/example")
    p.locator(".repoPicker summary").click()
    fetch=p.get_by_text("Fetch public projects",exact=True)
    assert fetch.is_disabled() and not calls
    p.get_by_label("Allow this lookup",exact=False).check()
    fetch.click()
    p.locator(".repoList label").first.wait_for()
    assert calls==[{"owner":"example","page":1,"confirmed":True}]
    assert p.locator(".repoList input").last.is_disabled()
    p.locator(".repoList input").first.check()
    p.get_by_text("Add selected to draft",exact=False).click()
    assert p.get_by_label("Project name",exact=True).last.input_value()=="Example-App"
    assert p.get_by_label("My contribution",exact=True).last.input_value()==""
    p.locator(".repoPicker input[type=file]").set_input_files({"name":"list.json","mimeType":"application/json","buffer":b'{"owner":"example","items":[{"name":"Example2","private":true}]}'})
    expect(p.locator(".repoList")).to_contain_text("Private")
    assert len(calls)==1
    p.set_viewport_size({"width":360,"height":800})
    assert p.evaluate("document.documentElement.scrollWidth")==360
    p=browser.new_page(viewport={"width":1280,"height":920})
    p.goto(base+"#resume")
    expect(p.get_by_label("Skills on this copy")).to_be_visible()
    expect(p.locator(".paperArea")).to_be_hidden()
    p.get_by_role("button",name="Visual draft",exact=True).click()
    expect(p.locator(".paperArea")).to_be_visible()
    expect(p.locator(".personal")).to_be_hidden()
    p.get_by_role("button",name="LaTeX copy",exact=True).click()
    for name in ("Edit","Checks","Export"):
        p.locator("#studioSteps").get_by_text(name,exact=False).click()
        if os.getenv("STUDIO_SHOT"):
            p.screenshot(path="../studio-"+name+".png")
        p.set_viewport_size({"width":320,"height":800})
        assert p.evaluate("document.documentElement.scrollWidth")==320,name
        p.set_viewport_size({"width":1280,"height":920})
    browser.close()
    print("Permission, local list, duplicate detection, staged projects and editor separation passed")
