// Chrome serializes this function. Keep the reader independent of panel state.
export async function extract() {
  const clean = (value) =>
    typeof value === "string" ? value.replace(/\u0000/g, "").trim() : "";
  const text = (...selectors) => {
    for (const selector of selectors) {
      for (const el of document.querySelectorAll(selector)) {
        if (
          el.closest('[hidden],[aria-hidden="true"]') ||
          !el.getClientRects().length
        )
          continue;
        const value = clean(el.innerText);
        if (value) return value;
      }
    }
    return "";
  };
  const selection = clean(window.getSelection()?.toString());
  const url = new URL(location.href);
  url.username = url.password = "";
  const linked = /(^|\.)linkedin\.com$/.test(url.hostname);
  const jobId =
    url.searchParams.get("currentJobId") ||
    url.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)\/?$/)?.[1];
  if (linked && jobId && /^\d+$/.test(jobId)) {
    url.pathname = "/jobs/view/" + jobId + "/";
    url.search = "";
    url.hash = "";
  }

  // LinkedIn also renders cards without stable classes. Stop at the next
  // section, even if the description and recommendations share a parent.
  const visible = (el) =>
    el.getClientRects().length &&
    !el.closest('[hidden],[aria-hidden="true"],nav,aside,form') &&
    getComputedStyle(el).visibility !== "hidden";
  const about = /^about (?:the|this) (?:job|role)\s*:?$/i;
  const end =
    /^(?:set (?:an? )?alert|job search faster|about the company|similar jobs|more jobs|people also viewed|meet the hiring team|how you match|see how you compare|recommended for you|benefits found in job post)\b/i;
  const tidy = (value) =>
    clean(value)
      .split(/\n+/)
      .map((s) => s.trim())
      .filter((s) => !about.test(s))
      .join("\n")
      .split(
        /\n(?=set (?:an? )?alert|job search faster|about the company|similar jobs|meet the hiring team|more jobs|how you match|see how you compare)/i,
      )[0]
      .replace(/(?:…|\.{3})?\s*(?:(?:see|show) )?(?:more|less)\s*$/i, (m) =>
        /^(?:…|\.{3}|\s*(?:see|show) |\n)/i.test(m) ? "" : m,
      )
      .trim();
  function linkedCard() {
    if (!linked) return null;
    const heading = [
      ...document.querySelectorAll(
        "h1,h2,h3,h4,[role=heading],p,strong,span,div",
      ),
    ].find(
      (el) =>
        el.childElementCount < 3 &&
        el.textContent.length < 45 &&
        about.test(clean(el.textContent)) &&
        visible(el),
    );
    if (!heading) {
      const content = clean(
        document.querySelector("main,[role=main]")?.innerText ||
          document.body.innerText,
      );
      const portion = content.split(
        /(?:^|\n)about (?:the|this) (?:job|role)\s*:?\s*\n/i,
      )[1];
      return portion
        ? {
            body: tidy(portion),
            partial: /(?:…|\.{3})\s*more\s*$/i.test(portion),
          }
        : null;
    }
    let node = heading;
    for (
      let depth = 0;
      node && depth < 7 && node !== document.body;
      depth++, node = node.parentElement
    ) {
      const lines = [];
      let control;
      for (let el = node.nextElementSibling; el; el = el.nextElementSibling) {
        if (!visible(el)) continue;
        const value = clean(el.innerText);
        if (end.test(value) || el.matches("aside,footer,nav,form")) break;
        if (
          el.matches("section,article") &&
          lines.length &&
          el.querySelector("h2,h3,[role=heading]")
        )
          break;
        if (!control)
          control = [
            el,
            ...el.querySelectorAll("button,[role=button],span"),
          ].find(
            (b) =>
              (b.matches("button,[role=button]") ||
                (b.matches("span") &&
                  b.childElementCount === 0 &&
                  /^(?:…|\.{3})\s*more$/i.test(clean(b.innerText)))) &&
              !b.closest("a,form,nav,aside,[role=link],[aria-haspopup]") &&
              visible(b) &&
              /^(?:…|\.{3})?\s*(?:see |show )?more(?: of (?:the )?job description)?$/i.test(
                clean(b.innerText || b.getAttribute("aria-label")),
              ) &&
              b.getAttribute("aria-expanded") !== "true",
          );
        lines.push(value);
      }
      const body = tidy(lines.join("\n"));
      if (body)
        return {
          body,
          control,
          partial: /(?:…|\.{3})\s*more\s*$/i.test(lines.join("\n")),
        };
      if (node.matches("section,article,main")) break;
    }
    return null;
  }
  function linkedMeta() {
    if (!linked) return {};
    const area = document.querySelector(
      ".job-details-jobs-unified-top-card__primary-description-container,.jobs-unified-top-card__primary-description",
    );
    const candidates = document.querySelectorAll("p,div,span");
    for (const el of candidates) {
      if (
        el.childElementCount > 6 ||
        el.textContent.length > 180 ||
        !/[·•]/.test(el.textContent) ||
        !visible(el)
      )
        continue;
      const line = clean(el.innerText);
      if (line.includes("\n")) continue;
      const [name, place] = line.split(/[·•]/).map(clean);
      if (
        !name ||
        !place ||
        /applicants?|ago|reposted|promoted|clicked apply/i.test(place)
      )
        continue;
      if (
        /\((?:remote|hybrid|on.site)\)/i.test(place) ||
        el.querySelector('a[href*="/company/"]')
      )
        return { name, place };
    }
    return {
      place: clean(area?.innerText)
        .split(/[·•\n]/)[0]
        .trim(),
    };
  }
  function structured() {
    const jobs = [];
    function collect(value, depth = 0) {
      if (!value || typeof value !== "object" || depth > 8) return;
      if (Array.isArray(value))
        return value.forEach((x) => collect(x, depth + 1));
      if (
        [value["@type"]]
          .flat()
          .some((t) => typeof t === "string" && /(^|\/)JobPosting$/i.test(t))
      )
        jobs.push(value);
      for (const key of ["@graph", "mainEntity", "itemListElement", "item"])
        collect(value[key], depth + 1);
    }
    for (const tag of document.querySelectorAll(
      'script[type="application/ld+json" i]',
    )) {
      try {
        collect(JSON.parse(tag.textContent));
      } catch {
        continue;
      }
    }
    return (
      jobs.find((j) => j.url === url.href) ??
      (jobs.length === 1 ? jobs[0] : undefined)
    );
  }
  let card;
  function description() {
    card = linkedCard();
    if (card?.body) return card.body;

    return text(
      "#job-details",
      ".show-more-less-html__markup",
      ".jobs-box__html-content",
      '[data-testid="job-details-description"]',
      ".jobs-description__content",
      ".jobs-description-content__text",
      "#jobDescriptionText",
      "[data-automation-id=jobPostingDescription]",
      '[data-testid="job-description"]',
      ".job__description",
      ".posting-description",
      ".job-description",
      ".job_description",
      ".internship_details",
      ".styles_JDC__dang-inner-html__h0K4t",
      "[class*=dang-inner-html]",
      "#content .content",
      ".posting-page .section-wrapper",
      '[itemprop="description"]',
    );
  }
  let job = structured(),
    body = description();
  // Wait briefly for client-rendered boards. Never inspect form values.
  for (let i = 0; !selection && !body && !job?.description && i < 6; i++) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    job = structured();
    body = description();
  }
  if (!selection && card?.control) {
    // Only expand the local disclosure directly inside the description card.
    card.control.click();
    const previous = body;
    for (let i = 0; i < 7; i++) {
      await new Promise((resolve) => setTimeout(resolve, 140));
      const updated = description();
      if (updated.length > previous.length && !card?.control) {
        body = updated;
        break;
      }
      if (updated.length > body.length) body = updated;
    }
  }
  const metadata = linkedMeta();
  const address = [job?.jobLocation].flat()[0]?.address;
  const locationText =
    typeof address === "string"
      ? address
      : [address?.addressLocality, address?.addressRegion]
          .filter(Boolean)
          .join(", ");
  const title = text(
    ".job-details-jobs-unified-top-card__job-title",
    ".jobs-unified-top-card__job-title",
    ".jobsearch-JobInfoHeader-title",
    ".posting-headline h2",
    "[data-automation-id=jobPostingHeader]",
    '[data-testid="job-title"]',
    ".job-details-jobs-unified-top-card__job-title h1",
    ".job-title",
    ".job_header .heading_4_5",
  );
  const company = text(
    '[data-testid="company-name"]',
    ".job-details-jobs-unified-top-card__company-name",
    ".jobs-unified-top-card__company-name",
    "#companyName",
    "[data-testid=inlineHeader-companyName]",
    "[data-automation-id=company]",
    "[itemprop=hiringOrganization]",
    ".company-name",
    ".company_name",
    ".companyName",
  );
  const decoder = document.createElement("textarea");
  decoder.innerHTML = clean(job?.description)
    .replace(/<\/?(?:li|br|p|h[1-6]|div)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/</g, "&lt;");
  const schema = decoder.value
    .replace(/[^\S\n]+/g, " ")
    .replace(/\n\s*\n/g, "\n")
    .trim();
  if (linked && body) body = tidy(body);
  const fullSchema =
    linked &&
    body &&
    schema.length > body.length &&
    schema
      .toLowerCase()
      .replace(/\s+/g, " ")
      .includes(body.toLowerCase().replace(/\s+/g, " ").slice(0, 60));
  const desc =
    selection ||
    (fullSchema ? schema : body) ||
    schema ||
    (linked ? "" : text("article", "main:not(:has(form))"));
  const labeledTitle =
    linked &&
    body.match(/^(?:job title|position)\s*:\s*([^\n]+)/im)?.[1]?.trim();
  const amount = job?.baseSalary?.value;
  const pay =
    amount &&
    [amount.minValue ?? amount.value, amount.maxValue]
      .filter(Boolean)
      .join(" – ");
  const facts = [
    pay &&
      [job.baseSalary.currency, pay, amount.unitText].filter(Boolean).join(" "),
    job?.validThrough && "Deadline " + String(job.validThrough).slice(0, 10),
  ].filter(Boolean);
  return {
    company:
      company ||
      metadata.name ||
      clean([job?.hiringOrganization].flat()[0]?.name) ||
      clean(
        document.querySelector('meta[property="og:site_name"]')?.content,
      ).replace(/^(linkedin|indeed|lever|greenhouse|workday)$/i, ""),
    title:
      labeledTitle ||
      title ||
      clean(job?.title) ||
      text("main h1", "h1") ||
      document.title.split(" | ")[0],
    location:
      metadata.place ||
      locationText ||
      text(
        ".posting-categories .location",
        ".job-location",
        "[data-testid=job-location]",
        "[data-automation-id=locations]",
        ".job-details-jobs-unified-top-card__primary-description-container .tvm__text",
      ),
    url: url.href,
    description: [desc, ...facts].filter(Boolean).join("\n"),
    method: selection
      ? "Selected text"
      : body
        ? (card?.control || card?.partial) && !fullSchema
          ? "Possibly incomplete · expand …more on LinkedIn and read again"
          : linked
            ? "LinkedIn job description"
            : "Job description"
        : schema
          ? "Structured job posting"
          : desc
            ? "Page text · check for unrelated content"
            : "No description found. Select the job text and read again, or paste it here",
  };
}
