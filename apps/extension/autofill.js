// Serialized into Chrome's isolated world in the main frame. DOM references stay
// in that document and disappear on navigation. No field data goes to storage.
export function operate(action, args = {}) {
  if (
    location.protocol !== "https:" &&
    !["http://127.0.0.1:3000", "http://localhost:3000"].includes(
      location.origin,
    )
  ) {
    return {
      error:
        "This form uses unencrypted HTTP. Open the employer’s HTTPS application link before filling personal information.",
    };
  }
  const state = (globalThis.__pilotForm ??= {
    preview: new Map(),
    undo: new Map(),
  });
  const greenhouse = /(^|\.)greenhouse\.io$/.test(location.hostname);
  const lever = location.hostname === "jobs.lever.co";
  const adapter = greenhouse
    ? "Greenhouse"
    : lever
      ? "Lever"
      : location.hostname === "jobs.ashbyhq.com"
        ? "Ashby"
        : location.hostname.endsWith(".myworkdayjobs.com")
          ? "Workday"
          : "Standard HTML";
  const known = {
    name: "name",
    "full name": "name",
    "applicant name": "name",
    "candidate name": "name",
    "first name": "first_name",
    "given name": "first_name",
    "last name": "last_name",
    "family name": "last_name",
    surname: "last_name",
    "phone number": "phone",
    phone: "phone",
    "mobile number": "phone",
    mobile: "phone",
    tel: "phone",
    email: "email",
    "email address": "email",
    "e mail": "email",
    "e mail address": "email",
    "email id": "email",
    "personal email": "email",
    "contact number": "phone",
    "current city of residence": "city",
    city: "city",
    "current city": "city",
    "address level2": "city",
    linkedin: "linkedin",
    "linkedin profile": "linkedin",
    "linkedin url": "linkedin",
    "linkedin profile url": "linkedin",
    github: "github",
    "github profile": "github",
    "github url": "github",
    "github profile url": "github",
    portfolio: "portfolio",
    "portfolio url": "portfolio",
    "personal website": "portfolio",
  };
  const advanced = {
    college: "college",
    "college name": "college",
    "institute name": "college",
    university: "university",
    "university name": "university",
    degree: "degree",
    "degree name": "degree",
    branch: "branch",
    "field of study": "branch",
    major: "branch",
    "graduation year": "grad_year",
    "year of graduation": "grad_year",
    "passing year": "grad_year",
    "year of passing": "grad_year",
    cgpa: "cgpa",
    "current cgpa": "cgpa",
    "cgpa out of 10": "cgpa",
    "class x percentage": "tenth",
    "10th percentage": "tenth",
    "class xii percentage": "twelfth",
    "12th percentage": "twelfth",
    "joining date": "availability",
    "earliest joining date": "availability",
    "available from": "availability",
    "notice period in days": "notice",
    "notice period days": "notice",
    "years of experience": "experience",
    "total years of experience": "experience",
    leetcode: "leetcode",
    "leetcode url": "leetcode",
    "tell me about yourself": "introduction",
    "introduce yourself": "introduction",
    "describe your most significant project": "highlight",
    "what are your strengths": "strengths",
    "describe your internship experience": "internship",
    "describe a technical challenge you solved": "challenge",
    "why do you want to work here": "interest",
    "why are you interested in this role": "interest",
    "why are you interested in this position": "interest",
    "why do you want to join our company": "company_interest",
    "what makes you a good fit for this role": "fit",
    "what makes you a good fit for this position": "fit",
    "describe a relevant project": "relevant_project",
    "why should we hire you": "motivation",
  };
  const custom = new Set([
    "interest",
    "company_interest",
    "fit",
    "relevant_project",
  ]);
  const answers = new Set([
    ...custom,
    "introduction",
    "highlight",
    "strengths",
    "internship",
    "challenge",
    "motivation",
  ]);
  const adapters = greenhouse
    ? {
        "job application first name": "first_name",
        "job application last name": "last_name",
        "job application email": "email",
        "job application phone": "phone",
      }
    : lever
      ? {
          "urls linkedin": "linkedin",
          "urls github": "github",
          "urls portfolio": "portfolio",
          name: "name",
        }
      : {};
  function labelsFor(el) {
    // Never pull the contents of a nested input or its options into a label.
    const labels = [el.getAttribute("aria-label")];
    const text = (node) => {
      const copy = node.cloneNode(true);
      copy
        .querySelectorAll("input,textarea,select,script,style")
        .forEach((x) => x.remove());
      return copy.textContent;
    };
    for (const node of el.labels || []) labels.push(text(node));
    if (el.hasAttribute("aria-labelledby")) {
      const refs = el
        .getAttribute("aria-labelledby")
        .trim()
        .split(/\s+/)
        .map((id) => document.getElementById(id));
      if (refs.some((n) => !n || n.matches("input,textarea,select")))
        return null;
      labels.push(refs.map(text).join(" "));
    }
    return labels.map((x) => x?.trim()).filter(Boolean);
  }
  function classify(el) {
    if (
      !visible(el) ||
      ![
        "text",
        "url",
        "tel",
        "email",
        "textarea",
        "number",
        "date",
        "select-one",
      ].includes(el.type)
    )
      return;
    const normalize = (s) =>
      s
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .toLowerCase()
        .replace(/\b(linked in|git hub)\b/g, (s) => s.replace(" ", ""))
        .replace(/[^a-z0-9]+/g, " ")
        .replace(/\b(required|optional)\b/g, "")
        .trim();
    const labels = labelsFor(el);
    if (!labels || (el.hasAttribute("aria-labelledby") && !labels.length))
      return;
    const label = labels[0] || "";
    const identity = (s) => known[s] || advanced[s] || s;
    if (
      labels.some((v) => identity(normalize(v)) !== identity(normalize(label)))
    )
      return;
    const all = [label, el.name, el.id, el.placeholder, el.autocomplete].map(
      (v) => normalize(v || ""),
    );
    if (
      /\b(otp|code|verification|confirm|emergency|referral|reference|manager|salary|consent|password|signature|sponsor|other|guardian|parent|bank|passport|legal|recruiter|supervisor|previous|ssn|aadhaar)\b/.test(
        all.join(" "),
      )
    )
      return;
    const advancedKey = Object.hasOwn(advanced, all[0])
      ? advanced[all[0]]
      : null;
    if (advancedKey) {
      const answer = answers.has(advancedKey);
      if (
        all
          .slice(1)
          .some(
            (v) =>
              Object.hasOwn(known, v) ||
              (Object.hasOwn(advanced, v) && advanced[v] !== advancedKey),
          )
      )
        return;
      if (answer && !["textarea", "text"].includes(el.type)) return;
      if (!answer && el.type === "textarea") return;
      if (el.type === "date" && advancedKey !== "availability") return;
      if (el.type === "url" && advancedKey !== "leetcode") return;
      if (["email", "tel"].includes(el.type)) return;
      return {
        key: advancedKey,
        label,
        advanced: true,
        custom: custom.has(advancedKey),
        answer,
        limit: el.maxLength ?? -1,
      };
    }
    if (!["text", "email", "tel", "url"].includes(el.type)) return;
    const keys = all
      .map((s) =>
        Object.hasOwn(known, s)
          ? known[s]
          : Object.hasOwn(adapters, s)
            ? adapters[s]
            : null,
      )
      .filter(Boolean);
    if (!keys.length || new Set(keys).size !== 1) return;
    if (label && !Object.hasOwn(known, all[0])) return;
    const key = keys[0];
    if (
      (el.type === "email" && key !== "email") ||
      (el.type === "tel" && key !== "phone") ||
      (el.type === "url" && !["linkedin", "github", "portfolio"].includes(key))
    )
      return;
    return { key, label: label || all.find(Boolean) };
  }
  function write(el, value) {
    Object.getOwnPropertyDescriptor(
      el instanceof HTMLSelectElement
        ? HTMLSelectElement.prototype
        : el instanceof HTMLTextAreaElement
          ? HTMLTextAreaElement.prototype
          : HTMLInputElement.prototype,
      "value",
    ).set.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function visible(el) {
    return (
      el.isConnected &&
      !el.matches(":disabled,[readonly]") &&
      !el.closest('[hidden],[aria-hidden="true"],[inert]') &&
      el.getClientRects().length &&
      el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
      el.offsetWidth > 4 &&
      el.offsetHeight > 4
    );
  }
  // Never use an unlabeled upload, even if its name or id says "resume".
  function resumeInput() {
    const matches = [];
    for (const el of document.querySelectorAll('input[type="file"]')) {
      if (!visible(el) || el.multiple || el.webkitdirectory) continue;
      const labels = [
        el.getAttribute("aria-label"),
        ...Array.from(el.labels || [], (l) => l.textContent),
      ].filter((s) => s?.trim());
      if (!labels.length || el.hasAttribute("aria-labelledby")) continue;
      const normalized = labels.map((l) =>
        l
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .trim(),
      );
      if (
        !normalized.every((l) =>
          /^(?:(?:upload|attach|choose)\s+)?(?:your\s+)?(?:resume|cv|curriculum vitae)(?:\s*(?:\/|or)\s*(?:cv|resume))?[\s*:()\-]*(?:(?:pdf(?: only)?|required|optional)[\s*:()\-]*)?$/i.test(
            l,
          ),
        )
      )
        continue;
      if (
        el.accept &&
        !el.accept
          .toLowerCase()
          .split(",")
          .some((s) => ["application/pdf", ".pdf", "*/*"].includes(s.trim()))
      )
        continue;
      const action = el.form?.action || location.href;
      if (new URL(action, location.href).origin !== location.origin) continue;
      matches.push({
        el,
        label: labels[0].trim(),
        action,
        form: el.form,
        accept: el.accept,
      });
    }
    return matches.length === 1 && !matches[0].el.files.length
      ? matches[0]
      : null;
  }
  if (action === "attach") {
    const saved = state.upload;
    state.upload = null;
    const field = resumeInput();
    if (
      !saved ||
      !field ||
      args.id !== saved.id ||
      args.site !== location.origin ||
      state.url !== location.href ||
      ["el", "label", "action", "form", "accept"].some(
        (k) => field[k] !== saved[k],
      )
    )
      return { attached: false };
    if (!/\.pdf$/i.test(args.name) || args.data.length > 7000000)
      return { attached: false };
    const raw = atob(args.data);
    if (!raw.startsWith("%PDF-") || raw.length > 5000000)
      return { attached: false };
    const file = new File(
      [Uint8Array.from(raw, (c) => c.charCodeAt(0))],
      args.name,
      { type: "application/pdf" },
    );
    const transfer = new DataTransfer();
    transfer.items.add(file);
    field.el.files = transfer.files;
    field.el.dispatchEvent(new Event("input", { bubbles: true }));
    field.el.dispatchEvent(new Event("change", { bubbles: true }));
    return {
      attached: field.el.isConnected && field.el.files[0]?.name === file.name,
    };
  }
  if (action === "scan") {
    state.upload = null;
    state.preview.clear();
    state.url = location.href;
    for (const el of state.undo.keys())
      if (!el.isConnected) state.undo.delete(el);
    const fields = [];
    const inputs = Array.from(
      document.querySelectorAll("input,textarea,select"),
    ).filter(visible);
    const candidates = inputs
      .map((el) => ({ el, meta: classify(el) }))
      .filter((x) => x.meta);
    const counts = new Map();
    for (const { meta } of candidates)
      counts.set(meta.key, (counts.get(meta.key) || 0) + 1);
    const duplicates = new Set();
    for (const { el, meta } of candidates) {
      if (counts.get(meta.key) !== 1) {
        duplicates.add(el);
        continue;
      }
      const id = crypto.randomUUID();
      state.preview.set(id, {
        el,
        meta,
        old: el.value,
        form: el.form,
        action: el.form?.action,
        type: el.type,
      });
      fields.push({
        ...meta,
        id,
        old: el.value,
        required: el.required || el.getAttribute("aria-required") === "true",
      });
    }
    const upload = resumeInput();
    if (upload) state.upload = { ...upload, id: crypto.randomUUID() };
    const recognized = new Set([...state.preview.values()].map((v) => v.el));
    const reasons = {};
    let manual = 0;
    for (const el of inputs) {
      if (
        recognized.has(el) ||
        el === upload?.el ||
        (!el.required && el.getAttribute("aria-required") !== "true")
      )
        continue;
      const empty =
        el.type === "checkbox"
          ? !el.checked
          : el.type === "radio"
            ? !inputs.some(
                (v) =>
                  v.type === "radio" &&
                  v.form === el.form &&
                  (v === el || (el.name && v.name === el.name)) &&
                  v.checked,
              )
            : !el.value.trim();
      if (!empty && el.validity.valid) continue;
      const reason = duplicates.has(el)
        ? "Duplicate matches"
        : el.type === "file"
          ? "Manual uploads"
          : ["radio", "checkbox", "select-multiple"].includes(el.type)
            ? "Choices or consent"
            : el.type === "password"
              ? "Private fields"
              : "Unrecognized or restricted fields";
      reasons[reason] = (reasons[reason] || 0) + 1;
      manual++;
    }
    return {
      upload: upload ? { label: upload.label, id: state.upload.id } : null,
      manual,
      embedded: Array.from(document.querySelectorAll("iframe")).some(
        (frame) => frame.offsetWidth > 200 && frame.offsetHeight > 120,
      ),
      reasons,
      files: inputs.filter((el) => el.type === "file").length,
      adapter,
      fields,
      site: location.origin,
      required: fields.filter((f) => f.required).length,
    };
  }
  state.upload = null;
  if (action === "undo") {
    let count = 0;
    for (const [el, entry] of state.undo) {
      if (!el.isConnected || el.value !== entry.written) {
        state.undo.delete(el);
        continue;
      }
      const meta = classify(el);
      if (
        entry.url === location.href &&
        meta?.label === entry.label &&
        meta?.key === entry.key
      ) {
        state.undo.delete(el);
        write(el, entry.before);
        count++;
      }
    }

    return { count };
  }
  if (action !== "fill" || args.site !== location.origin)
    throw Error("Page changed. Scan again.");
  const filled = [];
  for (const { id, value: input } of args.selected) {
    let value = input;
    const item = state.preview.get(id);
    if (!item || !value) continue;
    const { el, meta, old } = item;
    if (
      el.value !== old ||
      el.form !== item.form ||
      el.form?.action !== item.action ||
      el.type !== item.type ||
      state.url !== location.href ||
      classify(el)?.key !== meta.key ||
      classify(el)?.label !== meta.label ||
      Array.from(document.querySelectorAll("input,textarea,select")).some(
        (other) => other !== el && classify(other)?.key === meta.key,
      ) ||
      (el.maxLength >= 0 && el.maxLength < value.length)
    )
      continue;
    if (el.type === "select-one") {
      const matches = [...el.options].filter(
        (o) =>
          !o.disabled &&
          !o.closest("optgroup[disabled]") &&
          o.value &&
          o.text.trim().toLowerCase() === value.toLowerCase(),
      );
      if (matches.length !== 1) continue;
      value = matches[0].value;
    }
    if (["number", "date"].includes(el.type)) {
      const probe = el.cloneNode();
      probe.value = value;
      if (!probe.value || !probe.checkValidity()) continue;
    }
    const prior = state.undo.get(el);
    state.undo.set(el, {
      before: prior?.written === old ? prior.before : old,
      written: value,
      url: location.href,
      label: meta.label,
      key: meta.key,
    });
    write(el, value);
    filled.push({ el, value });
  }
  state.preview.clear();
  return new Promise((resolve) =>
    setTimeout(
      () =>
        resolve({
          count: filled.filter(
            (x) => x.el.isConnected && x.el.value === x.value,
          ).length,
        }),
      150,
    ),
  );
}
