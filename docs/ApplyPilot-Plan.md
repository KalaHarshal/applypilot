# ApplyPilot

**Product and engineering plan · v1.0 · 16 December 2026**  
Personal job search workspace · Windows and Chrome · Single user

**Build the browser-to-board workflow first.** Open a real vacancy, capture the description, see which requirements your work supports, fill the safe fields, and save the exact application and follow-up. A public server, company accounts and a paid AI service are optional.

## 01 · Product decisions

The first user is a final-year developer applying to internships and entry-level roles across career sites, campus notices and referral links. The problem is repeated entry, choosing which experience to show and losing track of what was sent. The main measure of success is useful applications completed with less repetitive work and no unintended submissions.

| Decision | First release | Reason |
|---|---|---|
| Scope | One local profile, multiple target roles | Avoid building account administration before the product works |
| Discovery | Selected employer feeds and user-initiated capture | A useful personal feed can begin with five employers |
| Automation | Preview, select fields, fill, review, submit manually | Keep decisions and declarations with the applicant |
| Matching | Transparent rules with source quotes | Give a useful answer even without a model |
| AI | Optional drafting from approved evidence | Make unsupported claims easy to detect |
| Ownership | Local database, attachments and export | Keep working if a provider or internet connection fails |
| Portfolio | Synthetic demo workspace and measured test results | Share the engineering without sharing personal applications |

**Scope boundary.** No universal job index, mass application bot, background crawling of signed-in sites, automatic email sending to recruiters, employer portal or prediction of hiring probability. Public deployment, multiple users, billing and a mobile app are separate projects.

### How a normal day works

1. Open Today. Review deadlines first, then new vacancies matching saved searches for Pune, remote India or preferred cities.
2. Inspect a vacancy. Confirm mandatory conditions, unresolved eligibility and the original posting date if known. Save or dismiss it.
3. Pick the best projects, approve edits to a one-page resume and open the employer's application page.
4. Preview autofill, leave sensitive questions for manual review and submit on the employer site. Confirm Applied and attach the exact resume.
5. When a recruiter responds, record the round, meeting time and preparation notes. After the interview, save questions and the next action.

## 02 · Delivery roadmap

Estimates are for one developer familiar with React and APIs. Hours include testing and documentation. At 12 hours per week, M0–M3 take roughly 6–9 weeks. Add about 20% for unfamiliar integrations. Each milestone ends in something usable.

| Milestone | Hours | Deliverable and exit test |
|---|---:|---|
| M0 · Foundation | 6–9 | Start on a clean machine, migrate the database, create a synthetic profile and verify data survives restart |
| M1 · Capture and track | 16–22 | Save a real vacancy from Chrome or pasted text. Reopen it from the board, record a follow-up, retry capture without duplicates |
| M2 · Discover and match | 18–26 | Sync one supported employer, compare two jobs against a profile, explain scores and recover from a failed refresh |
| M3 · Assisted applications | 22–32 | Preview and undo autofill on a supported form, save a reviewed bullet and attach a resume snapshot. Run the complete demo without submitting |
| M4 · Resume and discovery | 18–26 | Add Lever and Ashby, filtered alerts, project ranking, editable resume versions and PDF export |
| M5 · Follow-ups and outcomes | 14–22 | Add reminders by email to self, calendar export, interview journal, contacts and basic analytics. Restore a backup on a clean database |
| M6 · Optional integrations | 24–42 | Choose one deep integration first, such as Gmail suggestions or GitHub evidence. Measure benefit before starting another |

**Stop points.** M1 replaces a spreadsheet. M3 is the first portfolio release at 62–89 hours before contingency. M5 is the personal-use release at 94–137 hours. M6 is a budget for one extension of scope, not an estimate for the whole wishlist.

## 03 · Screens and feature inventory

Keep six main destinations in the sidebar. Put imports, contacts and advanced actions inside the relevant screen. The Chrome popup should handle one current page at a time.

| Screen | Primary actions | Important state |
|---|---|---|
| Today | Review due tasks, upcoming rounds, new matches, last sync and stalled applications | Offline banner, catch-up summary, link to failed sources |
| Discover | Search title and company, filter, sort, compare, save, dismiss, follow companies | Distinguish published, updated and first seen. Include unknown values in filters by choice |
| Applications | Switch board/list/calendar, search, filter, move stages, undo, export | Side panel holds posting, resume, submitted answers, timeline, recruiter and next action |
| Resume Studio | Compare master and tailored copies, choose projects, review highlighted edits, export | Show evidence per change, page overflow and previous versions |
| Interviews | Plan assessment and interview rounds, attach meeting link, practice questions, record feedback | Keep original time zone and show local time |
| Insights | View application funnel, source performance, recurring requirements, resume versions | Display denominators, cohort dates and insufficient-data warnings |
| Profile and settings | Education, experience, skills, evidence, role preferences, contacts, integrations, backup, demo mode | Separate private data from demonstration fixtures |
| Extension | Capture, match, preview field changes, fill, undo and open dashboard | Show unsupported page, pairing expired, backend unavailable and already saved states |

**Interface details.** Use a compact neutral layout, readable tables, persistent filters and status labels with icons. Provide keyboard stage changes as well as drag-and-drop. Let the job drawer show the original description alongside linked evidence. Use a full page for resume editing. A small screen gets a list view and a full-screen drawer.

### Application lifecycle

Saved → Preparing → Applied → Assessment → Interview → Offer → Accepted or Declined. Rejected and Withdrawn can close any relevant stage. Allow skipped stages, additional rounds, corrected dates and reopening with a reason. Record transitions as events.

- An imported job stays in Discover until saved. Saving creates a tracked card. A feed refresh never creates an application.
- Only user confirmation records submission. A confirmation page or email may suggest it. Store applied time, channel, original posting snapshot, selected resume and approved answer references.
- No response is a derived flag after a configurable interval, initially 10 days. A job disappearing from a feed does not imply rejection.
- A repeated application creates a new attempt linked to the same job. A terminal stage cancels obsolete reminders. Undo appends a correction event.

## 04 · Getting real jobs locally

Start with one verified employer board and manual capture. Add employers through Settings by choosing a provider, entering the board identifier and previewing a sample. A provider is an integration. Each employer board is a separate source.

| Source | Input | Implementation |
|---|---|---|
| Greenhouse | Board token | GET https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true |
| Lever | Site identifier and region | GET https://api.lever.co/v0/postings/{site}?mode=json with provider pagination and regional host where applicable |
| Ashby | Board name | GET https://api.ashbyhq.com/posting-api/job-board/{name}?includeCompensation=true |
| Browser | User opens a permitted page and clicks Capture | Prefer JobPosting structured data, then a supported adapter, then selected text |
| Campus or referral | Paste text, original link and optional deadline | Add PDF extraction, then screenshot OCR if these occur frequently |

**First integration test.** Open the [Razorpay careers board](https://job-boards.greenhouse.io/razorpaysoftwareprivatelimited), confirm the current token, preview results and compare three listings against their original pages. If empty or changed, keep the previous data and test with another board. No live vacancy or continued access is guaranteed. Follow provider terms and rate limits.

### Sync contract

1. Each adapter returns external ID, source, title, employer, plain description, locations, work mode, apply URL, listing URL, timestamps and optional salary with currency and period. Keep unknowns null. Preserve the source time separately from ingestion time.
2. Refresh manually and every six hours while the local worker runs. Use a per-board lock, bounded timeouts, pagination, backoff and provider retry instructions. Record counts, duration and last successful full scan.
3. Upsert by provider, board and external ID. Match browser saves to known listing URLs after stripping tracking parameters while preserving job identifiers. Suggest a merge for similar employer, title and location. Never merge by title alone.
4. Save a new snapshot only when relevant content changes. Recalculate affected matches. Track first seen, last seen and missing counts. A partial response, error or suspicious empty board must not close existing jobs.
5. After two successful complete scans with a listing absent, flag it as possibly closed. Keep history, allow a manual check and reopen when it returns. Notify once per rule and listing.
6. On startup run one overdue refresh per source. A powered-off laptop cannot deliver a live alert. Show stale data with its timestamp and keep manual entry available.

**Saved searches.** Support role synonyms, work mode, city, country restrictions, experience, graduation batch, minimum stipend, salary period, age of listing, match coverage and already-applied exclusions. Remote does not automatically mean eligible in India. Never compare annual CTC directly with monthly stipend.

## 05 · Chrome extension specification

Use Manifest V3, React, TypeScript and a service worker. Start with a single Greenhouse form layout. Maintain capture and autofill support separately. A website can support saving a description without supporting its application form.

| Component | Responsibility |
|---|---|
| Popup | Show current vacancy, matched and missing evidence, Save, Fill preview, Undo and dashboard link |
| Content script | Read the requested page, describe visible controls and perform approved changes |
| Service worker | Validate messages, contact a fixed local API, manage pairing and retry explicit saves |
| Site adapters | Parse listing and form layouts using small independent modules with fixture tests |
| Generic fallback | User-selected text or manual paste when structure is unreliable |

### Autofill policy

1. On a click, inspect visible editable fields, labels, accessible names, input types and autocomplete hints. Skip hidden, disabled, read-only and unsupported embedded controls.
2. Resolve standard fields from confirmed mappings and a dictionary. Begin with full name, first and last name, email, phone, city, portfolio, GitHub and LinkedIn. Never guess a surname or country code.
3. Preview field, current value, proposed value and reason. Default to empty fields with unambiguous mappings. Require explicit approval before overwriting existing text.
4. Leave passwords, payment information, government IDs, demographic questions, salary commitments, work authorization, consent, signatures, uploads and CAPTCHA to the user. Do not click Submit.
5. After applying changes, verify displayed values. Report skipped or reverted controls. Undo restores only fields still equal to the extension's last write on that page. Clear temporary values on navigation.
6. With the backend unavailable, offer Copy description or explicit local save of minimal job data. Retry with the same request ID after reconnecting. Never persist raw application forms.

**Compatibility tests.** Include a simple HTML form, a React-controlled input, a multi-step form, repeated education fields, a prefilled email, an ambiguous label, an unsupported iframe and a re-render. Use synthetic fixtures for automated testing. Check real pages manually without making submissions.

## 06 · Matching, resume and AI

Create a master profile with education, dates, skills, experience, preferred roles and location. Each evidence item records a factual statement, source, project, personal contribution, confirmation state and optional link. Highlight team work that needs ownership confirmation.

### Separate three decisions

- **Eligibility** shows Meets, Conflict or Unknown for each explicit condition. Extract the exact sentence for batch, CGPA, branch, active backlogs, experience or location. A conflict shows prominently even at high skill coverage. Allow corrections.
- **Evidence coverage** measures how much of the vacancy is supported by the profile. Run the same calculation against the selected resume to reveal missing presentation.
- **Personal preference** ranks location, stipend, work mode and deadline separately. A preference must never be presented as an employer requirement.

### Reproducible scoring

Split the description into deduplicated requirements. Normalize aliases such as NodeJS and Node.js. Preserve alternatives such as React OR Vue as one requirement. Do not equate Java with JavaScript. Let the user correct categories and save the original wording.

| Group | Weight | Evidence |
|---|---:|---|
| Required skills | 50 | Explicit required technologies or capabilities |
| Responsibilities | 30 | Relevant work and confirmed project contributions |
| Preferred skills | 20 | Explicit optional requirements |

Each requirement earns 1 for direct confirmed evidence, 0.5 for partial evidence approved by the user and 0 for no supporting evidence. Average within each group. Divide the weighted sum by the weights of groups present and multiply by 100. If no requirements can be extracted, show Unscored. Flag sparse descriptions and display coverage counts.

**Worked example.** Three of four required skills, two of two responsibilities and one of two preferred skills give 37.5 + 30 + 10 = 77.5%. A missing graduation year still shows Unknown. If Docker is confirmed in project notes but absent from the resume, suggest a truthful bullet. If AWS has no evidence, ask for evidence or add a learning task.

### Drafting workflow

1. Import a text-based PDF or paste a resume. Preview parsed sections, correct dates and approve facts. If extraction is empty, request text or opt-in OCR.
2. Rank projects by uncovered requirements they support. Show why each was chosen. For a backend application compare CodeCompass and SmartChat. For Flutter roles consider CiTY. Confirm actual contributions first.
3. Generate a bullet or short answer from the selected facts and job requirements. Return the draft, linked evidence IDs and warnings. Reject unknown IDs and flag any new tools, dates, numbers or claims for review.
4. Show a diff with accept, edit and discard per suggestion. Save reusable answers with role, word limit and last-reviewed date. Filter out private information before any optional external model call.
5. Export a selectable-text PDF using one simple template. Check page breaks, copied text and links. Freeze the file hash and version used for each application. Editing the master must not alter history.

**Model strategy.** First ship aliases and a fact-based template fallback. Add a local model through an optional provider interface for drafts. Use semantic retrieval only if labeled examples show it improves recall. A similar phrase can suggest a link, never confirm a skill. Store rule version, job snapshot, profile revision, model name and review state for reproducibility.

## 07 · Engineering structure

Use a modular FastAPI application, a React dashboard and a separately built Chrome extension. Run PostgreSQL and the application through Docker Compose. A small worker process uses the same Python package and database. Keep the service running on the laptop while reminders or refreshes are needed.

| Layer | Choice | Boundary |
|---|---|---|
| Dashboard | React, Vite, TypeScript, TanStack Query, Tailwind, dnd-kit | Client-side interface. A local personal tool has little need for server rendering |
| Extension | Manifest V3, React, TypeScript | Separate bundle, shares DTOs and field rules, no database credentials |
| API | FastAPI, Pydantic, SQLAlchemy, Alembic | Validation, domain rules, transactions and OpenAPI |
| Storage | PostgreSQL and private local files | Metadata in SQL, immutable resume files by random ID, hashes for integrity |
| Background work | One worker polling a PostgreSQL task table | Lease due rows, retry with backoff, reclaim expired leases after crashes |
| AI | Python rules plus optional local or hosted model adapter | Isolate provider failures and run generation out of the request path |
| Quality | Pytest, Vitest, Playwright, GitHub Actions | Synthetic data only. Live integration checks are manual and optional |

**Why simplify the earlier stack?** One person refreshing a few boards does not need a separate Redis and Celery deployment. Add a queue service if long tasks block scheduled work despite separate worker limits. Add pgvector only if retrieving evidence from a larger collection becomes valuable. Keep a plain text search fallback.

### Repository layout

```text
applypilot/
  apps/
    web/src/
      routes/  features/  components/  api/
    extension/
      manifest.json
      src/popup/  src/background/  src/content/
      src/adapters/  src/autofill/
    api/
      app/
        main.py  worker.py
        core/          config, sessions, logging
        db/            models and transactions
        modules/
          profiles/    jobs/          sources/
          matching/    resumes/       applications/
          reminders/   interviews/    analytics/
        integrations/
          greenhouse/  lever/         ashby/
          models/      mail/          github/
      migrations/  tests/
  packages/
    api-client/        generated TypeScript OpenAPI client
    field-rules/       shared field definitions and mappings
  tests/
    fixtures/  e2e/  evaluation/
  docs/
    architecture/  decisions/  demo/  privacy/
  scripts/
    seed-demo/  backup/  restore/
  .github/workflows/
  compose.yaml  .env.example  README.md
```

**Request path.** Popup → content script → validated job payload → extension service worker → local API → job and snapshot transaction → task for matching → dashboard and popup read the same result. The dashboard never talks directly to PostgreSQL. An extension save succeeds even when the model is unavailable.

**Local setup target.** One documented Compose command starts the dashboard, API, database and worker. The extension build is loaded unpacked from its output folder once. Use one loopback origin for the web UI and API through a proxy. Keep the database on the internal Compose network. Store attachments and database files in persistent volumes. Provide migration, health, backup and demo commands in the future README.

## 08 · Data model

Use UUIDs, timezone-aware timestamps and foreign keys. Scope personal records by profile. Run the portfolio demo against a separate database and attachment directory. Keep immutable snapshots for decisions and historical analytics.

| Tables | Key columns and constraints |
|---|---|
| profiles, profile_revisions | Identity and preferences, immutable approved facts by revision |
| projects, evidence_items | Profile, project, skill, fact, source reference, personal contribution, confirmation |
| companies, sources | Employer, provider, board key, enabled, next run, last successful scan. Unique provider plus board |
| jobs, job_sources | Canonical job, company, title, locations, status. Unique source plus external ID, normalized URL for capture |
| job_snapshots, requirements | Job, content hash, description, captured time. Requirements reference a snapshot and source quote |
| match_runs, match_items | Snapshot, profile revision, optional resume version, rule version, points, matched evidence and rationale |
| resumes, resume_versions, answers | Master, parent version, structured content, file reference, hash, approved drafts |
| applications | Profile, job, attempt number, current stage, applied time, posting snapshot and submitted resume. One open attempt per profile and job |
| application_events | Application, previous stage, new stage, actor, occurred time, correction reference and unique request ID |
| interviews, contacts, reminders | Application, round, time zone, outcome, next action, delivery state and deduplication key |
| watch_rules, sync_runs, tasks | Filters, sync counts, error category, task key, attempts, run time and lease expiry |
| paired_clients, integration_settings | Device label, token digest, expiry and revocation. External secrets stored outside exported records |

**Critical invariants.** Save a stage change and its event in one transaction. Reject stale updates using a row version and offer refresh. Keep job closure separate from the user's application outcome. Index active cards by stage, due reminders by time and snapshots by job. Never cascade-delete submitted history during feed cleanup.

### API contract outline

All paths below are relative to /api/v1. Validate requests with typed schemas, return stable error codes and correlation IDs, and use a generated TypeScript client. Capture and mutation retries must use a stable idempotency key.

| Method and route | Contract |
|---|---|
| POST /pairings/exchange | Exchange an expiring one-use code for a revocable extension session |
| GET, PATCH /profile | Read and confirm profile changes. Create a revision on approval |
| POST /sources/preview, POST /sources | Validate provider and board key, preview, then save explicitly |
| POST /sources/{id}/sync | Queue one refresh and return a task ID |
| GET /jobs | Cursor pagination, filters, sort and freshness fields |
| POST /jobs/capture | Accept source URL, title, company and plain text. Return job ID, snapshot and duplicate state |
| POST /jobs/{id}/match | Analyze a specified revision and optional resume version. Return result or task |
| GET /tasks/{id} | Return pending, running, succeeded or failed, plus retry guidance |
| POST /applications | Create or return the active tracking card for a job |
| POST /applications/{id}/events | Apply a validated transition with expected version and resume reference |
| POST /extension/field-values | Return only approved field keys requested for the active form |
| POST /drafts, POST /resume-versions | Generate a proposal, then save a reviewed version separately |
| POST /reminders, POST /interviews | Schedule a linked action and record the intended time zone |
| GET /insights | Return per-cohort counts and denominators for selected dates |

### Example capture

```json
{
  "url": "https://example.org/careers/123",
  "company": "Example Labs",
  "title": "Backend Intern",
  "description": "Build Node.js APIs. SQL required. Docker preferred.",
  "capture_method": "selected_text"
}
```

A first save returns 201 with the new job and snapshot IDs. A retry returns the same resource. If the description changed, retain both snapshots and show the difference. A probable duplicate returns candidate links for a user decision. Invalid input returns 422 with field guidance.

## 09 · Privacy and reliability

The resume, application answers and recruiter details are private. Treat every job description, attachment, email and model response as untrusted input.

- Bind the web service to loopback. Check Host and Origin, use a local session with CSRF protection for browser writes and a separate scoped token for the extension. Do not depend on CORS alone. Pair through a one-use code shown in the dashboard and support revocation.
- Request activeTab, scripting and restricted access to the local API. Avoid permanent access to all sites. Keep credentials in the privileged extension context. Validate sender, operation and payload. Never accept a page-supplied backend destination.
- Accept known provider IDs for sync. For arbitrary URLs, save a link or capture visible text instead of requesting arbitrary destinations from the server. Render imported descriptions as text. Restrict attachment size, type and parsing time.
- Keep secrets out of Git, logs and fixtures. Use a local secret store for integration credentials. Do not log full prompts, email bodies, phone numbers or resume contents. Use device encryption and a locked OS account.
- Default to local processing. Show what would leave the device before enabling cloud AI. External text cannot trigger tools or state changes. Validate model output against a schema and require review.
- Provide JSON and CSV export, a full backup of database and files, and a separate sanitized demo dataset. Back up weekly and before migrations. Encrypt personal backups and test restoration into an empty environment. Include a deletion option for files, derived evidence and revoked integrations.
- Track last good sync, per-source failures, queue age and missed reminders. Retry temporary failures a bounded number of times. Preserve failed tasks for manual retry. If mail delivery is uncertain, flag it for review before resending.

## 10 · Personal-use upgrades

| Upgrade | Minimum useful implementation | When to add |
|---|---|---|
| Reminders | In-app due list from M1. Later add local notifications, optional email to self, snooze, quiet hours and calendar file export | When deadlines are tracked regularly |
| Recruiter and referral CRM | Link contact, last touch, referral request, promised date and approved follow-up draft | Once multiple conversations overlap |
| Interview preparation | Generate questions from the submitted resume and role. Record answers, actual questions, feedback and next revision date | After the first scheduled round |
| Skill trends | Count unique relevant postings mentioning each skill over a selectable period, then show evidence gaps and a practice task | After collecting a meaningful job sample |
| Offer comparison | Separate fixed, variable, stipend, duration, PPO terms, work days, relocation and recurring expenses. Show unknowns | When comparing offers |
| Gmail | Start with pasted emails. Later opt into read access, suggest a matching application and event, deduplicate by message ID and confirm before changing state | Only if manual tracking becomes a burden |
| GitHub evidence | Select repositories, link relevant files and commits, confirm personal ownership. A dependency alone proves little | After the manual evidence library works |
| Campus notices | PDF or screenshot extraction, batch and branch checks, CGPA, backlogs, deadline and placement contact | If notices are a frequent source |
| Listing review | Highlight unclear employer identity, payment requests and contradictory terms with source excerpts | As a review aid, never a definitive verdict |
| Career assistant | Answer questions over saved records with links, use SQL for counts, limit model access to relevant facts | After enough real history exists |
| Practice mode | Timed coding and HR question sets, optional voice answers and a private journal | After text preparation proves useful |

### Analytics definitions

Use the application submission date for cohorts. Show pending applications separately and let users exclude recent submissions. Use distinct application attempts, not event counts.

- Interview rate = submitted attempts reaching interview divided by submitted attempts. Preserve earlier milestones even if the final stage is rejection.
- Response rate = submissions with a substantive employer response divided by submissions. Exclude automatic receipts. Use an explicit response event.
- Offer rate after interview = interviewed attempts with offers divided by interviewed attempts. Show an empty state for zero denominators.
- Compare source and resume versions with sample sizes. Label small groups as descriptive. Avoid claiming a resume caused a result or inferring a rejection reason from silence.

## 11 · Test plan and release gates

These are proposed targets. Record actual results before using numbers in a resume or portfolio.

| Area | Test | Release gate |
|---|---|---|
| Capture | Replay 20 sanitized listings, including duplicates and missing fields | At least 18 correct title, employer and URL captures on supported fixtures. Every failure offers manual entry |
| Sync | Repeat a complete scan, simulate rate limiting, a failed page, empty results and a reopened job | No duplicate job and no false closure on incomplete sync |
| Matching | Hand-label 20 descriptions, including aliases, alternatives and unknown eligibility | Every score reproducible. Every matched claim links to evidence. Review extraction errors before tuning |
| Autofill | Test at least 50 eligible fields plus sensitive, ambiguous and prefilled controls | At least 95% precision on filled fields, report coverage separately. Zero prohibited changes or submissions |
| Resume | Change the master after submitting a version. Disable the AI provider | Submitted file hash stays unchanged. Manual edits and export continue |
| Tracker | Retry Save, skip stages, reopen, edit in two tabs and reschedule an interview | One active card, traceable history, visible conflict and one due reminder |
| Privacy | Unpaired requests, revoked token, hostile posting text, demo export | Unauthorized writes fail. No personal data appears in demo or logs |
| Recovery | Restart mid-sync and restore a backup to clean storage | Tasks recover, application count matches and submitted files open |

**Measurement protocol.** Time five representative applications manually and five comparable applications with assistance using synthetic forms. Report median time to a reviewed form, fields filled correctly, skipped fields and corrections. Record the layout, sample size and test date. Never submit test entries to real employers.

**Definition of done.** Each milestone includes migration and rollback notes, unit tests for domain rules, fixture tests for external formats, one end-to-end happy path, one failure path, a clean setup check and a short README update. CI runs type checks, lint, Python tests, extension build and a synthetic browser smoke test.

## 12 · First sprint and portfolio handoff

| Order | Task | Completion evidence |
|---|---|---|
| 1 | Create repository, Compose services, health check, migrations and synthetic data | Clean checkout starts and data survives restart |
| 2 | Build profile editor and pasted job capture | A user can fix missing fields and save a snapshot |
| 3 | Add application card, event log and due date | Saved → Applied → Interview survives a refresh |
| 4 | Pair the extension, capture selected text and handle duplicates | Saving twice opens the same card |
| 5 | Add one Greenhouse adapter and refresh status | Verify an employer board manually and replay recorded synthetic fixtures |
| 6 | Implement evidence matching and eligibility | Explain two jobs with different requirements and one unknown condition |
| 7 | Add preview, selective fill, undo and resume attachment | Complete the demo in a clean Chrome profile |
| 8 | Document limitations, run the measurement protocol and record a short demo | Publish only synthetic examples and actual measured results |

### Three-minute interview demo

- **0:00–0:35** Open a permitted listing, capture it, then capture it again to show deduplication. Keep a labeled offline fixture available.
- **0:35–1:10** Explain one matched requirement, one skill missing from the resume and one unknown eligibility condition. Show the source evidence.
- **1:10–1:55** Choose a relevant project, review a bullet and preview safe autofill on a synthetic application form. Show an intentionally skipped field and undo.
- **1:55–2:30** Confirm a simulated submission in demo mode. Open its exact resume and create a follow-up.
- **2:30–3:00** Simulate a source failure and show the preserved job history. Explain why one local service and a worker were sufficient.

### Resume wording after implementation

Choose only the statements supported by the shipped release. Replace placeholders with measured results or remove the numbers.

- Built a Chrome extension and local FastAPI dashboard to capture job postings, prevent duplicate applications and track submitted resume versions.
- Implemented evidence-linked resume matching with separate eligibility checks, auditable scoring and reviewed AI drafts.
- Evaluated selective autofill across [N] eligible fields, achieving [X]% precision at [Y]% coverage on documented test forms.

**Portfolio package.** Include a 90-second recording, architecture overview, local setup guide, supported-site matrix, synthetic fixture data, evaluation results and a short decision record on privacy, retries and scoring. A reviewer should be able to run the demo without credentials, a model download or a live job board.

## 13 · Technical references

Recheck provider documentation and website terms when implementing each adapter. The endpoint patterns are design inputs. This plan does not certify individual employers or form layouts.

- [Greenhouse Job Board API](https://docs.greenhouse.io/job-board.html) — employer-specific public listings and content options.
- [Lever Postings API](https://github.com/lever/postings-api) — public listings, regions and hosted application links.
- [Ashby Job Postings API](https://developers.ashbyhq.com/docs/public-job-posting-api) — board names and optional compensation.
- [Chrome unpacked extension setup](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world) — local installation.
- [Chrome activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab) and [extension network requests](https://developer.chrome.com/docs/extensions/develop/concepts/network-requests) — user-initiated page access and extension host permissions.
