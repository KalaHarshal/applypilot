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
  const jobId = url.searchParams.get("currentJobId");
  if (
    jobId &&
    /^\d+$/.test(jobId) &&
    /(^|\.)linkedin\.com$/.test(url.hostname)
  ) {
    url.pathname = "/jobs/view/" + jobId + "/";
    url.search = "";
    url.hash = "";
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
  function description() {
    return text(
      "#job-details",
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
  const desc =
    selection || body || schema || text("article", "main:not(:has(form))");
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
      clean([job?.hiringOrganization].flat()[0]?.name) ||
      clean(
        document.querySelector('meta[property="og:site_name"]')?.content,
      ).replace(/^(linkedin|indeed|lever|greenhouse|workday)$/i, ""),
    title:
      title ||
      clean(job?.title) ||
      text("main h1", "h1") ||
      document.title.split(" | ")[0],
    location:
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
        ? "Job description"
        : schema
          ? "Structured job posting"
          : desc
            ? "Page text · check for unrelated content"
            : "No description found. Select the job text and read again, or paste it here",
  };
}
