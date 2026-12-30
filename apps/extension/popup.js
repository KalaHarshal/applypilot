import { extract } from "./extract.js";
const pair = document.querySelector("#pair"),
  capture = document.querySelector("#capture"),
  message = document.querySelector("#message");
let refreshTimer,
  edited = false;
let currentPage = "",
  currentKey = "",
  loadId = 0;
const readDraft = () => Object.fromEntries(new FormData(capture));
function remember() {
  if (currentKey)
    return chrome.storage.session.set({
      [currentKey]: { ...readDraft(), _page: currentPage },
    });
}
function display(result) {
  let truncated = false;
  for (const field of capture.querySelectorAll("input,textarea")) {
    const value = String(result[field.name] || "");
    truncated ||= value.length > field.maxLength;
    field.value =
      field.name === "url" && value.length > 2000
        ? ""
        : value.slice(0, field.maxLength);
  }
  return truncated ? " Some data was shortened." : "";
}
async function loadJob(force = false) {
  clearTimeout(refreshTimer);
  edited = false;
  const id = ++loadId;
  clearPreview();
  resetMatch();
  currentKey = "";
  capture.reset();
  get("bodyStatus").textContent = "";
  get("board").href = "http://127.0.0.1:3000/#applications";
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || id !== loadId) return;
  currentPage = tab.url || "";
  const key = "job:" + tab.id;
  const stored = await chrome.storage.session.get([key, "pinned"]);
  if (id !== loadId) return;
  const pinned = Boolean(stored.pinned);
  currentKey = pinned ? "pinned" : key;
  get("pin").textContent = pinned ? "Unpin job" : "Pin job";
  get("read").disabled = pinned;
  get("readBody").disabled = pinned;
  const saved = stored[currentKey];
  if (
    saved &&
    !force &&
    (pinned || !tab.url || !saved._page || saved._page === tab.url)
  ) {
    edited = !pinned;
    display(saved);
    get("hint").textContent = pinned
      ? "Pinned across tabs. Unpin to return to this tab’s draft."
      : "Restored this tab’s draft. Read this page to replace it.";
    if (pinned || saved.description?.trim()) return;
  }
  try {
    if (tab.url && !/^https?:/.test(tab.url)) throw Error();
    get("hint").textContent = "Reading the job page…";
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extract,
    });
    if (id !== loadId) return;
    if (!result) throw Error();
    if (edited && saved) {
      for (const name of ["title", "company", "location", "url"])
        if (saved[name]?.trim()) result[name] = saved[name];
    }
    const shortened = display(result);
    if (!result.description || result.method.includes("Possibly incomplete"))
      get("bodyStatus").textContent =
        "Expand …more, select the job text, then click Read description.";
    if (edited && saved && result.description) await remember();
    get("hint").textContent =
      result.method +
      " · " +
      (result.description?.length || 0) +
      " characters." +
      shortened;
  } catch {
    if (id === loadId)
      get("hint").textContent =
        "Click the extension icon on this tab to grant access, then read again or paste the description.";
  }
}
async function show(notice = "") {
  const { token } = await chrome.storage.local.get("token");
  document.querySelector("nav").hidden = !token;
  pair.hidden = Boolean(token);
  switchTab(false);
  message.textContent = notice;
  get("permissionHelp").hidden = Boolean(token);
  get("permissionSummary").textContent =
    "Generate a one-time code for this browser.";
  capture.hidden = !token;
  get("connection").textContent = token
    ? "Checking workspace…"
    : "Pair with ApplyPilot";
  if (!token) {
    resetSession();
    ++loadId;
    resetMatch();
    capture.reset();
    currentKey = "";
    return;
  }
  await loadJob();
  try {
    const status = await chrome.runtime.sendMessage({
      type: "status",
      data: {},
    });
    if (status.error) {
      if (!(await chrome.storage.local.get("token")).token)
        return show(status.error);
      throw Error(status.error);
    }
    const missing = [];
    if (status.matching === false) missing.push("skill matching");
    if (status.autofill === false) missing.push("profile autofill");
    if (missing.length) {
      get("permissionSummary").textContent =
        "To enable " +
        missing.join(" and ") +
        ", select these permissions, generate a new code and use Change workspace.";
      get("permissionHelp").hidden = false;
    }
    get("connection").textContent =
      "Connected · " +
      status.mode +
      (status.matching ? " · Match" : "") +
      (status.autofill ? " · Fill" : "") +
      (status.education ? " · Education" : "") +
      (status.answers ? " · Answers" : "");
  } catch (err) {
    get("connection").textContent =
      err.message || "Offline · Start ApplyPilot and retry.";
  }
}
for (const form of [pair, capture])
  form.onsubmit = async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (form === pair) {
      data.code = data.code.replace(/\s+/g, "").toLowerCase();
      if (!/^[a-f0-9]{12}$/.test(data.code)) {
        message.textContent =
          "Enter the 12-character code from pairing settings.";
        return;
      }
    }
    const context = loadId;
    const button = event.submitter || form.querySelector("button");
    button.disabled = true;
    message.textContent = "Connecting…";
    try {
      const result = await chrome.runtime.sendMessage({
        type: form.id,
        data,
      });
      if (result.error) {
        if (form !== pair && !(await chrome.storage.local.get("token")).token)
          await show(result.error);
        else message.textContent = result.error;
        return;
      }
      if (form === capture && context !== loadId) return;
      if (result.paired) {
        pair.reset();
        message.textContent = "Connected.";
        await show();
      } else {
        message.textContent = result.duplicate
          ? "Already saved. Existing card unchanged."
          : "Saved to Applications.";
        document.querySelector("#board").href =
          "http://127.0.0.1:3000/#applications/" + result.id;
        if (button.id === "tailor" || button.id === "studio") {
          if (
            result.duplicate &&
            !confirm(
              "This job is already saved. Review the description on the existing card?",
            )
          )
            return;
          await chrome.tabs.create({
            url:
              button.id === "studio"
                ? "http://127.0.0.1:3000/#applications/" + result.id + "/studio"
                : "http://127.0.0.1:3000/#resume/" + result.id + "/latex",
          });
        }
      }
    } catch {
      message.textContent = "Connection interrupted. Retry this save.";
    } finally {
      button.disabled = false;
    }
  };
document.querySelector("#changeWorkspace").onclick = async () => {
  resetSession();
  await chrome.storage.local.remove("token");
  await chrome.storage.session.clear();
  message.textContent = "";
  await show();
};

import { operate } from "./autofill.js";
const get = (id) => document.getElementById(id);
let preview;
let session;
let scanVersion = 0;
function resetSession() {
  session = null;
  get("steps").textContent = "Preview each step after navigating manually.";
  get("roleContext").textContent = "Current application";
  get("scan").textContent = "Preview fields";
  clearPreview();
}
get("restart").onclick = () => {
  resetSession();
  message.textContent =
    "Form session cleared. Values already on the site are unchanged.";
};
function summarize() {
  get("steps").textContent =
    session.steps.size +
    " distinct steps filled · " +
    session.count +
    " successful writes. Move to the next step yourself, then preview again.";
  get("scan").textContent = "Preview current step";
}
function contextFor(result) {
  const { company, title, url } = readDraft();
  const id = JSON.stringify([result.tabId, result.site, company, title, url]);
  if (session?.id !== id)
    session = {
      id,
      steps: new Set(),
      answers: new Map(),
      count: 0,
      company,
      title,
    };
  get("roleContext").textContent =
    [company, title].filter(Boolean).join(" · ") || "Manual application";
  summarize();
  return session;
}

function clearPreview() {
  scanVersion++;
  preview = null;
  get("resumeFile").value = "";
  get("upload").hidden = true;
  get("manual").textContent = "";
  get("embed").hidden = true;
  get("report").hidden = true;
  get("reportRows").replaceChildren();
  get("site").textContent = "";
  get("selection").hidden = true;
  get("choices").replaceChildren();
  get("apply").hidden = true;
}
function switchTab(fill) {
  clearPreview();
  message.textContent = "";
  capture.hidden = fill;
  get("fill").hidden = !fill;
  get("job").classList.toggle("on", !fill);
  get("assist").classList.toggle("on", fill);
}
get("job").onclick = () => switchTab(false);
get("assist").onclick = () => switchTab(true);
async function run(action, args = {}) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw Error("Open a job or application tab first.");
  if (tab.url && !/^https?:/.test(tab.url))
    throw Error(
      "Open an employer page. Chrome internal pages and PDF viewers cannot be filled.",
    );
  if (["fill", "attach"].includes(action) && preview?.tabId !== tab.id)
    throw Error("Tab changed. Preview again.");
  let frame;
  try {
    [frame] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: operate,
      args: [action, args],
    });
  } catch {
    throw Error(
      "Chrome has not granted page access. Click the ApplyPilot toolbar icon on the application tab and preview again. For an embedded form open the employer’s application link directly.",
    );
  }
  if (frame?.result?.error) throw Error(frame.result.error);
  if (!frame?.result) throw Error("The form changed. Preview again.");
  return { ...frame.result, tabId: tab.id };
}
function listen(id, task) {
  get(id).onclick = async () => {
    const buttons = document.querySelectorAll("nav button,#fill button");
    buttons.forEach((b) => (b.disabled = true));
    message.textContent = "";
    try {
      await task();
    } catch (err) {
      if (!(await chrome.storage.local.get("token")).token) await show();
      message.textContent = err.message;
    } finally {
      buttons.forEach((b) => (b.disabled = false));
    }
  };
}
function updateSelection() {
  const fields = preview?.fields ?? [];
  const selected = fields.filter((f) => f.check.checked).length;
  const available = fields.filter((f) => !f.check.disabled).length;
  get("selection").hidden = !fields.length;
  get("selectedCount").textContent =
    selected + " of " + available + " available fields selected";
  get("apply").textContent = selected
    ? "Fill selected (" + selected + ")"
    : "Fill selected";
  get("apply").hidden = !selected;
}
get("choices").addEventListener("input", updateSelection);
get("clearSelection").onclick = () => {
  for (const field of preview?.fields ?? []) field.check.checked = false;
  updateSelection();
};
listen("scan", async () => {
  clearPreview();
  const context = loadId;
  const sequence = scanVersion;
  const result = await run("scan");
  if (sequence !== scanVersion) return;
  if (result.embedded) {
    get("embed").hidden = false;
    get("embed").textContent =
      "This page contains an embedded frame. If your application is missing, open the employer’s form in its own tab and click ApplyPilot there.";
  }
  const job = contextFor(result);
  const keys = result.fields.filter((f) => !f.custom).map((f) => f.key);

  get("site").textContent =
    result.site +
    " · " +
    result.adapter +
    " · " +
    result.required +
    " required fields recognized";
  get("manual").textContent = [
    result.manual
      ? result.manual + " required controls outside autofill need review."
      : "",
    result.files && !result.upload
      ? "Use the page to manage existing or unsupported file fields."
      : "",
  ]
    .filter(Boolean)
    .join(" ");
  function report(rows) {
    get("report").hidden = !rows.length;
    const list = get("reportRows");
    list.replaceChildren();
    for (const [reason, count] of rows) {
      const row = document.createElement("li");
      row.textContent = reason + " · " + count;
      list.append(row);
    }
  }
  const skipped = Object.entries(result.reasons || {});
  report(skipped);
  if (!result.fields.length && !result.upload)
    throw Error("No unambiguous supported inputs found.");
  const {
    values,
    error,
    restricted = [],
  } = keys.length
    ? await chrome.runtime.sendMessage({ type: "fields", data: { keys } })
    : { values: {} };
  if (error) throw Error(error);
  if (context !== loadId || sequence !== scanVersion)
    throw Error("Page changed. Preview again.");
  const needed = result.fields.filter(
    (f) => f.required && !f.old && !f.custom && !values[f.key],
  );
  const limited = needed.filter((f) => restricted.includes(f.key)).length;
  if (limited) skipped.push(["Permission required", limited]);
  if (needed.length > limited)
    skipped.push(["Missing profile values", needed.length - limited]);
  report(skipped);
  preview = result;
  if (result.upload) {
    get("upload").hidden = false;
    get("destination").textContent = result.upload.label + " · " + result.site;
  }
  for (const f of result.fields) {
    const label = document.createElement("label");
    const check = document.createElement("input");
    check.type = "checkbox";
    check.disabled = !values[f.key] || values[f.key] === f.old;
    check.checked = !f.advanced && !check.disabled && !f.old;
    f.check = check;
    f.value = values[f.key];
    const text = document.createElement("span");
    text.textContent =
      f.label +
      " · " +
      (f.old || "Empty") +
      " → " +
      (f.value ||
        (restricted.includes(f.key)
          ? "Permission needed"
          : "Missing in profile"));
    label.append(check, text);
    get("choices").append(label);
    if (f.required) text.prepend("* ");
    if (f.answer && (f.custom || f.value)) {
      text.textContent =
        (f.required ? "* " : "") +
        f.label +
        (f.old ? " · replaces an existing answer" : " · review answer");
      const editor = document.createElement("textarea"),
        length = document.createElement("small");
      editor.rows = 4;
      const key = JSON.stringify([f.key, f.label]);
      editor.value = job.answers.get(key) ?? f.value ?? "";
      if (f.custom) {
        editor.placeholder = "Write your answer for this application";
        const insert = document.createElement("button");
        insert.textContent = "Insert role and company";
        insert.type = "button";
        insert.onclick = () => {
          editor.setRangeText(
            job.title + " at " + job.company,
            editor.selectionStart,
            editor.selectionEnd,
            "end",
          );
          editor.dispatchEvent(new Event("input"));
          editor.focus();
        };
        if (job.title && job.company) get("choices").append(insert);
      }
      editor.setAttribute("aria-label", f.label);
      const sync = () => {
        f.value = editor.value;
        check.checked = false;
        check.disabled =
          !f.value.trim() ||
          f.old === f.value ||
          (f.limit >= 0 && f.value.length > f.limit);
        length.textContent =
          f.value.length +
          (f.limit >= 0 ? " / " + f.limit : "") +
          " characters · select after editing";
      };
      editor.oninput = () => {
        job.answers.set(key, editor.value);
        sync();
      };
      sync();
      get("choices").append(editor, length);
    }
  }
  updateSelection();
});
listen("attach", async () => {
  const active = preview;
  const file = get("resumeFile").files[0];
  if (!active?.upload) throw Error("Preview this step again.");
  if (
    !file ||
    !file.name.toLowerCase().endsWith(".pdf") ||
    file.size > 5000000 ||
    (await file.slice(0, 5).text()) !== "%PDF-"
  )
    throw Error("Choose a PDF up to 5 MB.");
  if (active !== preview) return;
  if (
    !confirm(
      "Attach " +
        file.name +
        " (" +
        Math.ceil(file.size / 1000) +
        " KB) to " +
        active.upload.label +
        " on " +
        active.site +
        "? This site may upload it immediately. Undo cannot revoke file access.",
    )
  )
    return;
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = () => reject(Error("Could not read the selected file."));
    reader.readAsDataURL(file);
  });
  if (active !== preview) return;
  const result = await run("attach", {
    id: active.upload.id,
    site: active.site,
    name: file.name,
    data,
  });
  if (active !== preview) return;
  clearPreview();
  message.textContent = result.attached
    ? "PDF attached. Check the employer page before submitting."
    : "Attachment could not be verified. Check the site before retrying.";
});
listen("apply", async () => {
  const selected = preview.fields
    .filter((f) => f.check.checked)
    .map(({ id, value }) => ({ id, value }));
  if (!selected.length) throw Error("Select at least one field.");
  if (
    !confirm(
      "Share " +
        selected.length +
        " selected fields with " +
        preview.site +
        "? The site can read them immediately.",
    )
  )
    return;
  const active = preview;
  const result = await run("fill", { selected, site: active.site });
  if (active !== preview) return;
  if (result.count) {
    session.steps.add(
      active.fields
        .map((f) => f.key)
        .sort()
        .join("|"),
    );
    session.count += result.count;
    summarize();
  }
  clearPreview();
  message.textContent =
    "Filled " +
    result.count +
    " of " +
    selected.length +
    ". Review the page before submitting.";
});
listen("undo", async () => {
  const { count } = await run("undo");
  clearPreview();
  message.textContent =
    "Restored " + count + " fields. Later edits were preserved.";
});

const panel = get("match");
let generation = 0;
function resetMatch() {
  generation++;
  panel.hidden = true;
  panel.replaceChildren();
  get("tailor").hidden = true;
}
get("changeWorkspace").addEventListener("click", resetMatch);
get("check").onclick = async () => {
  resetMatch();
  const id = generation;
  const description = capture.elements.namedItem("description").value.trim();
  if (!description) {
    message.textContent =
      "Select a job description on the page or paste one here.";
    return;
  }
  message.textContent = "Checking your saved profile…";
  const add = (text, style) => {
    const item = document.createElement("div");
    item.className = style;
    item.textContent = text;
    panel.append(item);
  };
  try {
    const result = await chrome.runtime.sendMessage({
      type: "check",
      data: {
        description,
        title: readDraft().title,
        company: readDraft().company,
        url: capture.elements.namedItem("url").value.trim(),
      },
    });
    if (id !== generation) return;
    if (result.error) {
      if (!(await chrome.storage.local.get("token")).token) await show();
      throw Error(result.error);
    }
    panel.hidden = false;
    add(
      result.score == null ? "Unscored" : result.score + "% skill coverage",
      "coverage",
    );
    if (result.existing) {
      add("Already tracked · " + result.existing.stage, "matchProject");
      get("board").href =
        "http://127.0.0.1:3000/#applications/" + result.existing.id;
    }
    for (const note of result.facts ?? []) add(note, "note");
    for (const item of result.checks ?? [])
      add(
        item.field.replaceAll("_", " ") + " · " + item.result,
        item.result === "Conflict" ? "gap" : "note",
      );
    if (result.resume_score != null)
      add(result.resume_score + "% approved resume coverage", "note");
    for (const group of ["Required", "Responsibilities", "Preferred"]) {
      const rows = result.items.filter((x) => x.group === group);
      if (!rows.length) continue;
      add(group, "group");
      for (const x of rows) {
        const ok = x.resume.length || x.profile.length;
        add(
          (ok ? "✓ " : "Missing · ") + x.options.join(" or "),
          ok ? "met" : "gap",
        );
      }
    }
    if (!result.items.length)
      add("No recognized requirements. Check the description.", "gap");
    for (const project of result.projects)
      add(
        project.name +
          " · " +
          [...project.hits, ...(project.themes || [])].join(", "),
        "matchProject",
      );
    add(
      "Review suggested changes in your workspace. Your profile stays unchanged.",
      "note",
    );
    get("tailor").hidden = false;
    message.textContent = "";
    get("check").scrollIntoView({ block: "start" });
  } catch (err) {
    message.textContent = err.message;
  }
};

capture.addEventListener("input", () => {
  edited = true;
  get("bodyStatus").textContent = "";
  clearTimeout(refreshTimer);
  // An in-flight extraction must never replace a manual edit.
  ++loadId;
  resetMatch();
  get("hint").textContent = "Edited draft · Review before saving.";
  remember();
});
get("readBody").onclick = async () => {
  if (currentKey === "pinned" || !currentKey) return;
  const before = readDraft();
  if (
    before.description.trim() &&
    !confirm("Replace only the description with text from this tab?")
  )
    return;
  const id = ++loadId;
  const status = get("bodyStatus");
  status.textContent = "Reading job text…";
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (id !== loadId || currentKey !== "job:" + tab.id) return;
    const [frame] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extract,
    });
    if (id !== loadId) return;
    const result = frame?.result;
    if (!result?.description?.trim()) {
      status.textContent =
        "Select the job text and retry, or paste it below. Your draft is unchanged.";
      return;
    }
    const box = get("jobBody");
    box.value = result.description.slice(0, box.maxLength);
    if (!before.location.trim() && result.location)
      capture.elements.namedItem("location").value = result.location.slice(
        0,
        180,
      );
    box.dispatchEvent(new Event("input", { bubbles: true }));
    status.textContent =
      result.method +
      " · " +
      box.value.length +
      " characters" +
      (result.description.length > box.maxLength ? " · shortened" : "");
  } catch {
    if (id === loadId)
      status.textContent =
        "Click the extension icon on the job tab to grant access, or paste the description.";
  }
};
get("read").onclick = () => {
  if (
    !readDraft().description ||
    confirm("Replace this draft with the current page?")
  ) {
    chrome.storage.session.remove(currentKey).then(() => loadJob(true));
  }
};
get("pin").onclick = async () => {
  if (currentKey === "pinned") await chrome.storage.session.remove("pinned");
  else {
    if (!readDraft().description.trim()) {
      message.textContent = "Add a job description first.";
      return;
    }
    remember();
    await chrome.storage.session.set({ pinned: readDraft() });
  }
  await loadJob();
};
get("retry").onclick = () => show();
if (location.search === "?toolbar") {
  document.body.classList.add("popup");
  if (chrome.sidePanel?.open)
    chrome.windows.getCurrent().then((w) => {
      get("dock").hidden = false;
      get("dock").onclick = async () => {
        try {
          await chrome.sidePanel.open({ windowId: w.id });
          window.close();
        } catch {
          message.textContent =
            "Choose ApplyPilot in Chrome’s side panel menu.";
        }
      };
    });
}
chrome.tabs.onActivated.addListener(async ({ windowId }) => {
  if (!pair.hidden || windowId !== (await chrome.windows.getCurrent()).id)
    return;
  resetSession();
  message.textContent = "";
  await loadJob();
});
chrome.tabs.onUpdated.addListener((id, change, tab) => {
  if (!tab.active || !pair.hidden || !(change.url || change.status)) return;
  if (currentKey !== "job:" + id && currentKey !== "pinned") return;
  if (change.status === "loading" || change.url) clearPreview();
  if (currentKey === "pinned") return;
  clearTimeout(refreshTimer);
  if (change.status === "loading" || change.url) {
    if (!edited && get("fill").hidden) capture.reset();
    ++loadId;
    resetMatch();
    get("hint").textContent = edited
      ? "Page changed. Your edited draft is intact. Use Read this page to replace it."
      : "Page changed. Checking the new listing…";
  }
  // Do not interrupt a form session or discard a manually edited job.
  if (edited || !get("fill").hidden) {
    if (!edited)
      get("hint").textContent =
        "Page changed. Use Read this page to refresh the listing.";
    return;
  }
  if (!change.url && change.status !== "complete") return;
  const generation = loadId;
  refreshTimer = setTimeout(() => {
    if (generation === loadId && !edited && get("fill").hidden) loadJob();
  }, 500);
});
show();
