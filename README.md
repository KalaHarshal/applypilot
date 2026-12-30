# ApplyPilot · M45

Dashboard 0.45.0 · Chrome assistant 0.11.2 · Database revision 0011

## Upgrading from M44.2 on Windows

1. Keep the old app running while you run `npm run backup` from its folder. Confirm the dump exists. Stop it using `docker compose down` without removing volumes.
2. Extract this project separately and copy the latest working .env next to compose.yaml. Preserve your current password, workspace, access key and database. Do not run password rotation again.
3. Run `npm run setup` or `npm run full` for the local LaTeX service, then `npm run doctor`. Open http://127.0.0.1:3000.
4. Replace files in your installed unpacked extension directory with the contents of apps/extension and reload it in chrome://extensions. Alternatively disable the older copy and Load unpacked from apps/extension. Check 0.11.2, pair again if requested and refresh the job tab.

## LinkedIn job reader

Open the job, wait for the About the job section and click ApplyPilot. The reader looks for the heading, expands a recognized description disclosure and removes tracking parameters on job URLs. Check that the requirements are complete. If LinkedIn changes the layout, expand …more manually, select the description, then use Read description beside the field. It keeps your title and company. Unpin any previous job first. Check required skills before saving. Existing saved cards are not overwritten by a new capture.

## My profile → Project library

Enter your GitHub profile URL, expand Browse projects, allow the lookup and choose Fetch public projects. This sends the username to GitHub on request. Browse the results and load additional pages if needed. No GitHub sign-in or token is needed for public projects. For offline use, Open a local list accepts a JSON file with owner and items containing name, private and archived flags. Only open trusted lists. Keep any personal list outside your source tree. Opening a list does not contact GitHub.

Review forks and archived projects. Select items and add them to your draft. Up to 20 projects fit in a profile. Add your own contributions and verify technologies before saving. Imported items start In progress. Mark only finished work Completed in the project details. A private list entry adds the name to the draft without linking the repository. Rename or remove confidential names before exporting. You can also link GitHub directly to a project already in your profile.

## Resume Studio

Pick a saved job or paste a description. LaTeX copy groups the work into Match (when a role is selected), Edit, Checks and Export. Use Checks for quality, differences and PDF testing. In Export confirm the claims and use your own template if desired. Save or download before navigating away. Visual draft is separate. Use Copy reviewed sections to visual draft to transfer the edited skills and projects. The version comparison button compares two saved visual versions.

Older notes below describe previous releases. Use the M45 labels above.

## M44.2 · Guided résumé tailoring

Update the app and API together using the Windows upgrade instructions below. The database and Chrome assistant 0.11.1 stay compatible.

1. In My profile, import your résumé, confirm your project details and save. Make sure completed projects have their correct status.
2. In Resume Studio choose Paste a job description. Supply the title, employer and description. Save role and analyze creates a Saved application or opens an identical existing posting. You can also open a saved application from the selector or Chrome. Expand Review LaTeX resume if collapsed.
3. Compare skill coverage in the original and current copy. The coach checks recognized job requirements against skills, education, employment, certificates and project text. It uses a weighted keyword match. Formatting, eligibility and interview chances are separate questions. The visual editor stays separate until you transfer your reviewed sections.
4. Select a gap only if you have relevant experience. Pick a completed project included in your draft. Describe your contribution, name the skill and optionally add a verified result. Choose Draft a bullet. The local fallback rephrases conservatively. With an Ollama model configured, your supplied example, project name and relevant skill names go to that model. Review accuracy yourself.
5. Confirm to append the proposed line to this copy, or skip. You can undo the last coach edit while the project text is unchanged. Review every change, confirm the claims, then save the job copy or download the LaTeX. Changes are temporary until saved or exported. Your profile stays untouched.

Developer check: run `python tests/check_coach.py` only on a disposable seeded demo. The test saves a fictional job and checks the downloaded LaTeX, changes to coverage and protection of the master profile.

## M44.1 · Chrome maintenance update

Already on M44? Update just the extension. Keep the running dashboard and database. Replace the files in the unpacked extension folder, click Reload in chrome://extensions and reopen the panel. Keep your existing pairing if the workspace and permissions are correct. If you switch extension folders, disable the old copy and pair the new one.

- A failed code stays visible with instructions. The reader accepts copied codes with spaces and mixed case. The pairing link takes you to the permission choices. Only enter a one-time code in the extension.
- In the open Job match panel, switching listings in the same tab refreshes an untouched draft when Chrome reports a URL change. A pinned job or edited draft stays in place. If a site swaps content without changing the URL, use Read this page after loading.
- Autofill shows the selected count. Clear selection lets you choose fields individually. Preview again after navigation. Use Keep open in side panel for multi-step forms. Review every change and submit manually.
- For local checks run `node --test tests/*.mjs` and, with Playwright and Chromium installed, `python tests/check_panel.py`, `python tests/check_reader.py` and `python tests/check_forms.py`. The panel fixture simulates Chrome events and server responses. The personal integration test runs the worker and calls the local API with a simulated Chrome origin. Run that test only on a disposable blank personal database.

## Windows quick start

Use Docker Desktop in Linux container mode. The helper commands require Node.js 22.12 or newer (24 recommended) and npm. There are no root packages to install. Run commands in the folder with compose.yaml.

### Upgrading the Personal edition

1. In the old folder with the database running, run `npm run backup`. Verify the dump exists and keep it private. Run `docker compose down` without `-v`. Keep the volume.
2. Extract the new project separately. Copy only your existing `.env` into its folder alongside compose.yaml. Keep WORKSPACE and PILOT_DATABASE unchanged.
3. If the existing personal database uses the shipped demo password, run `npm run secure-db` in the new folder before setup. This requires the existing applypilot-personal-postgres volume and a plain default password entry. It stops the app and worker, changes the pilot role password and updates the new folder's .env. Store a private copy of the updated file. The older .env will no longer work. Skip this step for fresh installs, demo mode and custom passwords.
4. Run the setup commands below. Migration 0011 updates existing posting keys. If different roles now share a URL, downgrade to 0010 refuses to merge them. Keep the pre-upgrade dump for rollback.

**Recovery after interrupted password rotation**

If `.env.pending` exists, keep both files private and leave the app and worker stopped. For the standard local database, start only the database with `docker compose up -d --wait db`. Run `docker compose exec db psql -U pilot -d pilot`. At the psql prompt type `\password pilot` and enter the POSTGRES_PASSWORD value from .env.pending twice at the hidden prompts. After success exit with `\q`, replace .env with .env.pending and proceed to setup. If this fails, preserve both files and the volume.

**First setup or upgrade after copying .env**

```powershell
npm run setup
npm run doctor
```

**First personal unlock after this upgrade**

Setup adds a random `PILOT_ACCESS_KEY` to your existing .env if missing. Open [ApplyPilot](http://127.0.0.1:3000) and enter only the value after the equals sign. Never share that key, the .env or your database dump. Keep a private copy of your updated .env. The access key is separate from your database password. Use the same address each time because localhost and 127.0.0.1 have separate cookies and preferences.

Setup preserves existing configuration values. Without one it creates a personal configuration with a random password, unless it detects a prior personal volume. In that case recover the previous .env. A demo workspace remains separate. Plain docker compose without an .env still defaults to demo.

Open [ApplyPilot](http://127.0.0.1:3000). A successful setup container exits. Allow time for the worker's first heartbeat. Use `npm start` for lightweight startup, `npm run stop` to stop services and `npm run backup` to write a private timestamped PostgreSQL archive to the current folder. The doctor checks Docker, configuration, services, port availability on failure, database, worker, pairing, PDF mode and optional Ollama. It does not test an employer's form.

## M44 · Dashboard and Chrome repairs

M41 users can keep the existing database at revision 0011. Use the upgrade steps above. This release skips M42 and M43. Earlier sections below are historical release notes.

The overview links straight to each board column. Saved includes Preparing and Applied includes Assessment. The header theme button overrides your system theme locally. The bottom menu on narrow screens opens the rest of the workspace.

### Connect Chrome 0.11.1

1. Visit chrome://extensions and enable Developer mode. Replace the contents of your current unpacked folder with apps/extension and click Reload, or disable the old copy and use Load unpacked on the new apps/extension folder. Confirm version 0.11.1. Pin the toolbar icon.
2. Open Applications → Chrome extension. Enable matching and autofill as needed before generating a new code. The default allows saving jobs only. Enable additional permissions only for fields you want to use.
3. On the job tab, click the toolbar icon and enter the code. Use Change workspace to replace an older pairing. Use Keep open in side panel for a persistent view. If Chrome blocks access after changing tabs, click the toolbar icon on the new tab.
4. Paste the sample URLs into the address bar to open them directly. Try [the sample job](http://127.0.0.1:3000/sample-job.html). Review the extracted text, run the match and pin the job before moving to [the sample form](http://127.0.0.1:3000/sample-form.html). Use Autofill → Preview fields. Confirm only the intended fields and try Undo. Preview again on each new form step. ApplyPilot never clicks Submit.
5. On dynamic boards, wait for the role to load and use Read this page. To override extraction, select the description first. Unpin to switch roles. For embedded forms open the original employer link directly. External forms require HTTPS. Custom controls and cross-origin frames can still require manual entry.
6. For connection problems run `npm run doctor` and check that http://127.0.0.1:3000 opens ApplyPilot. Check Chrome's site access to the local app. Generate a fresh code for expired or revoked connections. Never post tokens, pairing codes or .env contents in bug reports.

## M39–M41 · Forms, job fit and application outcomes

Database revision 0011 stays the same. For M38 upgrades keep your current .env and personal volume. Rebuild the app and update the Chrome extension to get the new form report.

### Chrome assistant 0.10.0

In chrome://extensions enable Developer mode. Reload ApplyPilot after updating the unpacked folder in place. For a new location use Load unpacked on apps/extension or the extracted standalone folder containing manifest.json. Disable older copies. If the extension ID changes, pair it again from Settings → Pair Chrome.

Open a form and select Autofill → Preview fields. Required fields to review groups visible unfinished controls by reason. Counts distinguish duplicate matches, manual uploads, private fields, choices, restricted or unrecognized controls and missing profile permissions or values. The report excludes skipped values. A supported resume upload has a separate confirmation. Controls are counted individually, so one radio question can appear more than once. Preview again after changing steps. Check any answer text, file fields, embedded forms and custom widgets yourself.

The extension now recognizes additional contact labels and aria-labelledby text. Conflicting labels, changed form destinations and ambiguous mappings are skipped. Confirm selected writes and submit the form yourself. Test with sample-form.html on the local dashboard before using real details.

### Discover

Choose Resume fit in Order to prioritize required groups covered by your resume. Alternatives count once. Detected conflicts come last, and passing checks break coverage ties. Job details separate skills in your profile only from those missing in both places. Recommended sorting adds 10 ranking points for complete required resume coverage together with passing checks. The coverage percentage remains independent.

The Required skills and checks met filter requires at least one active required group and one active eligibility check. Replayed searches and alerts use the same rule. Missing or uncertain checks stay outside this filter. Review ignored items and original employer requirements. Fit uses the resume evidence saved with your profile, so unsaved visual and LaTeX edits will not affect it.

### Studio and Planner

Expand Resume quality in LaTeX review. The seven weighted checks cover contact details, education or employment, named skills, technology stacks, contribution length, repeated bullets and long lines. They update as you edit. This project-oriented rubric cannot predict ATS decisions, factual accuracy or interviews.

Open Planner → Analytics → Breakdown. Compare logged replies, interviews and offers by submission month (UTC), current outcome, source, recorded profile version or PDF identifier. Each percentage uses the row's submission count. Profile versions identify the profile at confirmation and may differ from the submitted PDF. Unrecorded versions stay separate. An active card may already have an offer. These counts cannot attribute hiring decisions to edits or scores.

## M36–M38 · Resume exports, personal access and settings

Chrome assistant 0.9.1 and database revision 0011 are unchanged from M35.

### Resume Studio

1. In Resume Studio select the target application before editing. Expand Review LaTeX resume and check skills, project order and claims.
2. Tick the review checkbox. Choose Copy reviewed sections to visual draft and confirm. This replaces only skills and projects. It leaves contact details, education, experience, the master profile and saved versions alone. Save a version to keep the result.
3. Download draft .tex exports the current visual content and section order in a standalone A4 layout. Use pdfLaTeX with geometry and Latin Modern, or upload it to Overleaf. Check the output for pagination, special characters and long URLs. Page count depends on content.
4. To retain your own design, use the original Overleaf template merger in LaTeX review. The copy operation is one-way and manual. Visual edits do not change the template or the structured review.

### Personal access

The personal dashboard uses an HttpOnly session cookie for up to 12 hours. Restarting the app clears server sessions. Save edits before locking. Settings → Lock workspace ends this browser session and signals other tabs on the same origin. Chrome pairing is separate. Disconnect it in Applications → Chrome extension. A browser lock does not encrypt the database, backups or downloaded files.

Use `npm run setup` for personal mode. A manually started personal server requires PILOT_ACCESS_KEY to contain 48 random lowercase hexadecimal characters. Missing or invalid keys keep personal data locked. To replace a generated key, remove just its line in .env and run setup again. Use one API process. Session state is in memory. Demo data, the health endpoint and the session status endpoint remain accessible without login. Local scripts need the key as a Bearer credential for protected routes. The doctor and optional Gmail helper use it locally. Never expose port 3000 publicly.

### Settings

Open the gear in the header to check profile, skills, projects, visual resume and Chrome pairing. Change your daily application target (1–50), start page or initial LaTeX panel state. Preferences stay in this browser for this workspace mode. Explicit links take priority. System status and data controls remain available separately.

### Verification

Run `node --test tests/password.mjs tests/extension.mjs` for setup and extension tests. Run tests/check_settings.py only against a disposable seeded demo. tests/check_personal.py writes personal-workspace fixtures and requires a **fresh disposable** server with a matching PILOT_ACCESS_KEY in the test environment. It simulates Chrome APIs. Never run these tests on your real database.

## M33–M35 · Discover and mobile navigation

This update keeps database revision 0011 and Chrome assistant 0.9.1. If you already upgraded to M32, keep your current .env and skip password rotation. For older versions follow the upgrade steps above.

- **M33** separates saved searches, job details, comparisons, watchlists and shared data types from the main Discover view. From apps/web run `npm ci`, `npm run lint`, `npm test` and `npm run build` to reproduce the dashboard checks. CI now checks ESLint and Prettier.
- **M34** puts Home, Jobs, Board and Planner at the bottom on narrow screens. Tap More for Resume Studio, My profile, Version history and System status. Escape or tapping outside closes the menu.
- **M35** checks for listing, profile, saved job, search and board changes every minute while the feed is active. Unchanged results stay cached. A changed feed refreshes all loaded pages. Reload results still forces a refresh. The check reads PostgreSQL row metadata, so database work still scales with row count. The first visit still downloads all pages for local filtering and ranking.

The browser regression test in tests/check_refresh.py uses a disposable demo workspace and a simulated two-page feed to check request counts, layout, Escape and history. The API lifecycle test verifies a real PostgreSQL change after saving a role.

## M30–M32 · Resume Studio and application reliability

- Studio imports additional profile details into new visual drafts and keeps project bullets together during sorting. Separate projects with a blank line. Review older drafts manually, especially any previously mixed bullets. Visual drafts and Overleaf source remain separate.
- Application identity combines the normalized link, company and title. Manual entry prompts before adding another role at the same link. Discovery, skill counts and the Chrome assistant use role identity. Earlier unsaved roles need to be added again.
- Personal setup rejects the demo password. Invalid null characters are rejected before database writes. A failed page can be retried while navigation remains available. Failed Studio saves keep the draft open.
- In Chrome use Load unpacked on apps/extension or the extracted standalone folder containing manifest.json. Reload if replacing an existing installation at the same path. Review edits before applying.
- Verified locally with API and web tests, Chromium journeys, PostgreSQL migration and backup restore. The password test used a temporary PostgreSQL role and a simulated Docker command runner. Docker Desktop and an installed Chrome extension still need a local check.

## M27 · Review a project shortlist

1. Save a role with a job description from Discover or the Chrome panel. Open its application card and choose Tailor in Resume Studio. Expand Review LaTeX resume.
2. Open Review a focused project shortlist. Choose a maximum of one to three projects. ApplyPilot considers completed projects from your saved profile. It selects the project adding the most uncovered weighted requirements at each step. Alternatives such as React or Vue count once. The shortlist appears only when there is matching evidence.
3. Read the new evidence and omitted projects. Tick individual rewrites you approve. The shortlist uses local wording rules. It skips changed lines, checks recognized technologies and numbers, and leaves your skills alone. The separate per-bullet tool can use a configured local model.
4. Apply the shortlist to this copy. Undo is available until you change the project draft. Review skills separately, check edited coverage, verify the facts and approve the final copy before export. Save or download before leaving the editor. The master stays unchanged.

## M28 · Chrome assistant 0.9.0

Open chrome://extensions with Developer mode enabled. Replace the contents of your existing unpacked folder and click Reload, or choose Load unpacked on apps/extension. The standalone ZIP contains the same files. Keep one installation. Pair a new installation from Applications → Chrome extension. This update adds no new extension permissions.

Use the [practice form](http://127.0.0.1:3000/practice20.html) with sample data. Preview the contact step, move to step two yourself, then preview again. Autofill reports required controls outside its supported fields. The count is a hint and can include groups of controls. Check the entire employer form.

After filling text, preview again and choose a reviewed PDF up to 5 MB. Confirm the filename, field and site. The panel passes the file to the page only after confirmation. A site may upload it immediately. Undo cannot retract a shared document. Verify the attachment on the employer page before you submit. No automatic submission is performed.

Attachment assistance requires a single visible, empty, clearly labeled résumé or CV file input that accepts PDF in the main document. Ambiguous labels, iframe uploads, custom drop zones, cross-origin form destinations and prefilled inputs require manual handling. The checks validate the extension, size and PDF header only. Use trusted PDFs.

## M29 · India placement search

Use Discover → Watchlist to review and enable a board. The new [Drivetrain](https://jobs.lever.co/drivetrain) and [Universal Electronics](https://jobs.lever.co/uei) presets use public Lever board identifiers. You control which boards sync. Listings vary over time. The demo uses synthetic examples and a personal workspace starts with no boards selected.

Choose Internships in India or Fresher roles in India. More filters lets you change career stage, geography and eligibility independently. Save searches to reuse these filters. The location check uses common India location keywords. Worldwide remote listings without an India location remain outside that filter. Career stage uses title cues and parsed zero-to-two-year experience ranges. These rules can miss roles or misclassify them.

A missing condition or missing profile value warrants review. Detected checks met covers only conditions ApplyPilot could parse. Read the original employer requirements. A matching graduation year and an early-career role for a profile with up to one year of experience can add recommendation points. This leaves skill coverage unchanged.

### Release checks

The production build, 94 API tests and 22 web tests passed. Chromium checks used sample forms, disposable PostgreSQL databases and simulated Chrome extension APIs. No employer received a file or application. Live board sync, an installed desktop Chrome extension and Docker Compose still require local verification. The Pillow advisory recorded in M23 remains a dependency follow-up.

## M24 · Review your match

Open Discover and choose a role. Under How the score works you can inspect the counts for each category. Expand a skill to read the original sentence. Dismiss a mistaken skill or eligibility condition, restore it individually, or reset the whole review. An ignored eligibility warning no longer lowers recommendation priority. Always check the employer’s actual criteria.

| Scoring preset | Required | Responsibilities | Preferred |
| --- | ---: | ---: | ---: |
| Balanced | 50% | 30% | 20% |
| Core skills | 70% | 20% | 10% |
| Day-to-day work | 35% | 50% | 15% |

The app rescales weights when a category is empty. A review stays with its source listing and changes Discover, comparisons and recommendations. It does not edit a résumé, change an application, or affect the separate paste-in analyzer or Chrome assistant. A changed source payload or new matcher version clears old decisions to prevent applying them to different evidence. Concurrent edits to the same review trigger a refresh.

## M25 · Discovery and board updates

- Show reviewed roles, grouped listings or roles with profile skills missing from the approved résumé. Save these filters with a search to use them again.
- Matching application URLs are grouped after removing known tracking parameters. Job IDs in URLs are preserved. When there is no URL, exact normalized posting content is used. A live listing takes priority over a closed one. Select a specific source to see its own copy. Different application links may still represent the same job.
- Choose 12, 24 or 48 roles per page. The browser progressively loads the whole feed for cross-page ranking, demand and alerts. Counts and order can change while loading. The API returns up to 100 listings by default. Use the returned next value as the before parameter until next is null. The maximum limit is 250.
- A source is claimed for up to 15 minutes while the worker fetches it outside the database transaction. Pausing a board cancels its pending write. An interrupted worker can leave a claim until it expires. Existing feed schedules remain in effect.

## M26 · Dashboard navigation

Use browser Back and Forward between dashboard sections. The profile, history and system pages can be bookmarked at /#profile, /#history and /#status. Browser navigation checks unsaved drafts. Mobile navigation provides visible labels. Keyboard users can skip directly to the main content. Unsaved filter choices and open detail panels are temporary. Save a search if you want to return to it.

**Release checks** covered a production build, 92 API tests, 20 web tests, Chromium workflows, migration of a seeded M23 database, rollback and restore into a separate database. Docker Compose and live employer services were unavailable for end-to-end verification. Test data was isolated from personal workspaces.

## M21–M23 release notes

**M21 · Reliability.** Full mode includes the renderer’s eligibility dependency. Long job titles and locations are shortened to fit. If a listing fails validation, valid listings can still be imported. The board warning shows how many rows were skipped and that scan cannot count existing jobs as missing. Worker tasks recover independently. Compose restarts long-running services unless deliberately stopped. Dropping Preparing or Assessment into its existing lane preserves the stage. Profile, application notes and planner edits ask before discarding changes.

**M22 · Matching and PDF output.** The matcher recognizes C and .NET, normalizes résumé aliases and filters common false positives, negated skills and employer history. Review source text because these are keyword heuristics. The assistant preserves project fragments such as REST API without claiming first-person authorship. Text exports for PDF use INR for ₹. Unsupported characters such as Devanagari trigger a named error. For multilingual documents, download the source and use a matching font and engine in Overleaf. Existing saved submissions and tailored snapshots remain unchanged.

**M23 · Data controls.** Open System status → Workspace data. Download a private NDJSON file with one table record per line, including base64 PDF data. This excludes extension pairing secrets and worker heartbeat data. Restore an older profile as a new revision or select a record to delete. Read the consequences and type the exact confirmation. The current revision is protected. Deleting a submission PDF preserves its answers. Deleting an application removes its planner entries, events, submission and tailored copies. Independent Studio drafts, inbox messages and discovery listings remain.

Erasing the workspace clears personal records, saved searches, watches and extension pairings. Close other tabs first. Demo setup recreates example data. Exports, external mail, local configuration, browser copies and backup archives remain separate. Files are unencrypted. Keep them on encrypted storage and remove obsolete copies yourself. Never expose the dashboard beyond loopback.

### Backup and recovery

For an in-place update with the current database running, `npm run upgrade` writes a timestamped archive before running setup. When moving folders follow the Windows steps above. Use a trusted PostgreSQL dump for recovery. With the database container running and Python 3 installed, replace the example filename and use a new recovery database name on each test.

```powershell
python tools/workspace.py restore applypilot-123456789.dump --database recovery_check
```

This checks the revision and application count in a separate database. The active database stays unchanged. An NDJSON export is intended for inspection and portability. Use the PostgreSQL dump for a complete restore.

### Verification and known limitations

The local release checks used disposable PostgreSQL databases, Chromium, a production web build and an isolated pdfLaTeX service with the Dockerfile's Python file set. Docker itself was unavailable. CI includes a full Compose PDF smoke test. The local npm audit found zero advisories. Python dependency scanning reported Pillow 13.0.0 (CVE-2026-137940) with no listed fix. CI warns on this advisory and fails on a listed fix or other findings. Recheck dependency scans before future upgrades.

## M18 · Chrome 0.8.0 and multi-step forms

Open chrome://extensions and enable Developer mode. If you replaced the existing unpacked folder in place, reload it. Otherwise choose Load unpacked and select apps/extension or the extracted standalone folder containing manifest.json. Keep one installation. Pair the new installation from Applications → Chrome extension. Choose only the permissions you need.

1. Try the [local two-step practice form](http://127.0.0.1:3000/practice20.html) with sample data. Enable contact sharing for the first step. Use the extension icon to grant access to the tab. In Job match, review or enter the role and employer first.
2. Open Autofill → Preview fields. Review each value, the destination and the asterisks marking recognized required fields. Fill selected and confirm. Click Continue on the page manually, then choose Preview current step. Reopen the extension on a new origin if needed.
3. On the second step, compose a short answer and optionally insert the reviewed role and company at your cursor. Supported prompts include interest in this role, interest in joining the company, fit for a position and a relevant project. These additional answers are written by you and never saved to the profile. Edits clear selection. Over-limit answers are disabled. Confirm the selected fields again. Nothing clicks Next or Submit for you.
4. The open panel keeps draft answers in memory for the current tab, origin and job context. Reset form session before applying to another role on the same site. Reset clears the panel draft and counters. It leaves the employer form unchanged. Undo applies only to still-matching visible controls in the same document at the same URL, preserving later edits. Navigation may discard undo data.

Step counts represent distinct sets of recognized fields filled during the session. Write counts include repeated fills. Neither counter confirms submission. Custom widgets, unsupported file inputs, embedded frames and unsupported questions still require manual entry. See M28 for reviewed PDF attachments.

## M19 · Resume review

In Resume Studio open Review LaTeX resume. Compare master and edited copy highlights changed skill groups, project ordering and contributions side by side. Duplicate and lengthy bullet checks suggest places to shorten. Review the wording before exporting.

Choose Check final PDF to inspect the actual compiled PDF from Overleaf or a local export. Use an unlocked PDF up to 5 MB and 12 pages. This works in lightweight mode. The local API reads it in a bounded subprocess and does not save it. Check page count, visible email, section names, encoding, extracted text and the selected job’s skill coverage. Skill matching checks up to 65,000 characters. This is a text extraction check without OCR. Verify the appearance and links in your PDF viewer. Employers use different parsing systems.

## M20 · Overview

Choose Target to set a daily goal from 1 to 50. The initial goal is three applications. It is saved in this browser separately for demo and personal workspaces. Seven-day activity uses the first recorded application date in local time, including manually recorded submissions and imported dates. Later stage moves do not add an extra application. The chart links to your board.

Roles to review shows up to three distinct, open, unsaved jobs with no detected eligibility conflict. It uses the same skill and preference ranking as Discover. Click a suggestion for its match details. Follow an employer or the Remotive software feed under Discover → Watchlist if the list is empty.

## M15 · Discover remote software roles

1. Save the target role, work mode and city in My profile. In Placement profile, enter other roles and cities as comma-separated lists. Set the status of each project accurately.
2. Choose Discover → Watchlist → Use Remotive feed → Follow and sync. The preset selects the entire software development category. No employer token, API key or public deployment is needed. Keep Docker running for automatic refreshes.
3. Review geographic restrictions on each listing. Remote roles may require residence or authorization in another country. The [Remotive public feed](https://github.com/remotive-com/remote-jobs-api) is delayed by 24 hours. Refreshes are limited to once per six hours. A failed or empty refresh keeps the previous results. Use View on Remotive to verify the original post.
4. Recommended starts with skill coverage. Each of four signals can add 10 ranking points once. They are role overlap, preferred city, work mode and a requested skill in completed project text. The score displayed on the card remains skill coverage. Eligibility conflicts sort last, and publication or discovery date breaks ties. Inspect the full job description before applying.

## M16 · Review application emails

Open Planner → Inbox and paste a subject and relevant excerpt. Try “Orbit · Interview invitation” in the demo workspace. Remove sensitive data first. Confirm the employer, role, message date and proposed stage against the original email. Multiple matches require a manual choice. The optional personal reply checkbox updates response analytics. Leave it clear for automated receipts.

Confirm update writes to the board and timeline. Rejection clears follow-ups and cancels open timed activities. Earlier stages cannot overwrite a later one here. Correct the board manually if needed. A new submission may use the email date as a proxy for the application date. Pasted messages use import time.

Only the subject, date, source, matched phrase, candidate IDs, suggestion and deduplication data are stored while awaiting review. The excerpt is discarded. Accepting or dismissing removes the subject, phrase and candidates from the queue record. Backups may include earlier data. The queue shows the oldest 100 pending items.

### Optional Gmail desktop companion on Windows

Manual paste works without Google access. The optional Python helper uses the Gmail read-only OAuth scope. That permission can read the entire mailbox. The helper limits its query to the ApplyPilot label, excludes sent mail and drafts, and requests the subject via headers, date and short snippet. It sends only the message ID, subject, timestamp and snippet to the local API. It does not change Gmail, send mail or store OAuth tokens on disk.

1. Start the personal workspace. Create a Gmail label named ApplyPilot and apply it to hiring emails. Use a Gmail filter if you want automatic labeling.
2. Follow the [Google Gmail Python quickstart](https://developers.google.com/workspace/gmail/api/quickstart/python) to enable the Gmail API, configure consent and add yourself as a test user if required. Create a Desktop app OAuth client. Keep the downloaded JSON outside the repository, for example at the path below. Use Python 3.11 or newer.
3. Run these commands from the folder containing compose.yaml. Sign in using your own browser and review the permission request.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r tools\gmail-requirements.txt
.\.venv\Scripts\python.exe tools\gmail_sync.py "$HOME\ApplyPilotPrivate\client_secret.json" --watch
```

Omit --watch for one scan. Watch mode checks every 15 minutes while this terminal is running. Each scan looks at up to 50 labeled messages from the last 30 days. Remove the label from processed messages to make room for older ones. Review suggestions in Planner → Inbox. Ctrl+C stops the companion. To remove authorization, revoke access in your Google account. The Chrome extension requires no new permissions.

## M17 · Follow-ups and interview practice

- Planner → Follow-ups puts due dates first, then submitted applications currently at Applied for which seven days have elapsed since submission, with no recorded reply or date. Show all to set a date on a recent submission. Dates appear in the agenda. No messages are sent. Draft edits stay in the tab and may reset after saving a date. Copy any edits you need before changing cards.
- Planner → Analytics breaks down active submissions without logged responses into four age bands. Counts use the existing submission window and recent-submission filter. A scheduled interview alone does not count as an explicitly recorded reply.
- Choose Practice for this job or Planner → Practice → Job description. The timed three-question round uses recognized requirements, the profile, a completed project when available and an evidence gap. General questions are used where no skills are recognized. Review your answers and save them to the journal.

## M12 · Placement eligibility and project ranking

Save your profile and check the job in Discover or the side panel. Inspect the posting before relying on detected requirements. The parser recognizes examples like “Batch 2026–2027”, “60% in 10th and 12th”, “No active backlogs”, “0–2 years experience” and “Join within 30 days”. Blank values are unknown. The first supported condition per field wins. Complex alternatives and exceptions may be missed. Eligibility stays separate from weighted skill coverage.

In Resume Studio open the A4 review for a saved job. Completed projects receive one point per exact requested skill and 0.35 per shared theme. Optional embedding ranking adds twice the positive cosine similarity. Ties preserve profile order. Related themes never add skills automatically.

Optional local models use the existing Ollama connection. Set OLLAMA_EMBED_MODEL to an installed embedding model and OLLAMA_MODEL to an installed text model in .env, then run npm run setup. Leave either blank to use local rules. Embedding requests include up to 8,000 job characters and completed project stacks and contributions. Bullet requests include the project name, selected original line and relevant skill names. Use models you trust. Failed requests fall back to rules.

## M13 · Review and save a LaTeX copy

1. In the side panel check a job, save it and open the LaTeX review. Prioritize skills and projects or change them manually. Compare any suggestion with your original line. Accept, keep the original or undo the last accepted change. Checks for invented numbers and technologies can miss changes in meaning. Verify ownership, scope and outcomes yourself.
2. Check edited coverage against the saved posting. This scans the built-in copy, including education, work, certificates, project stacks, bullets and skill groups. A long-bullet warning is a heuristic. Inspect the actual layout before submitting.
3. Confirm your edits. Save A4 copy for this job keeps the built-in .tex, profile version, posting text and analysis in PostgreSQL. The newest 50 copies are listed. Deleting the underlying posting removes its copies. The master profile stays unchanged. Download before switching jobs if you want to keep an unsaved draft.
4. To keep your own Overleaf layout, see docs/Overleaf-example.tex. In a duplicate of your source replace only the contents of your Projects and Skills sections with the following two separate comment lines under their respective headings, outside any list environments.

```tex
% APPLYPILOT_PROJECTS
% APPLYPILOT_SKILLS
```

Open Use your own Overleaf template, choose a trusted UTF-8 .tex or a ZIP containing main.tex at the root, review and confirm, then download the merged file. Limit 5 MB input, 100 entries and 12 MB expanded. The browser inserts plain LaTeX paragraphs and retains other source and assets. Custom files stay in memory and never go to the renderer or version archive. Compile the merged file in Overleaf and review the PDF. Check all other sections manually as they may differ from the built-in coverage preview.

## M14 · Reviewed placement autofill

Save your placement details and six reusable responses in My profile → Screening answer library. Reload or install Chrome assistant 0.8.0 and generate a fresh code in Applications → Chrome extension. Choose matching, contact autofill, education and screening permissions independently. Existing pairings receive no new grants. Pairing again replaces previous permissions.

Try [placement practice](http://127.0.0.1:3000/practice14.html) with sample data. Open Autofill → Preview fields. New education and screening fields begin unchecked. Review the destination, edit answers as needed, select each field and confirm. The site can read values as soon as they are filled. Undo only affects unchanged fields in the same document. Submission stays manual. Use exact visible labels and standard HTML controls. Embedded frames, custom dropdowns, file uploads, consent, salary and signature fields require manual attention. Saved answers remain in profile revisions and backups.

## M9 · Installation and PDF generation

The main image skips TeX Live. The standard resume editor still exports PDF. Overleaf mode creates .tex files in lightweight mode. Upload the file to Overleaf and select pdfLaTeX. To compile Overleaf copies locally, run `npm run full` instead of `npm start`. This adds a separate renderer and the first full build downloads the larger TeX packages. No database or email credentials are passed to the renderer. Its only network is internal to Docker. To switch back run `npm run stop` followed by `npm start`.

With an existing .env, the equivalent commands without Node are `docker compose up --build -d` and `docker compose -f compose.yaml -f compose.full.yaml up --build -d`. If developing directly, a working pdflatex on PATH is detected automatically.

## M10 · Job side panel

1. Open chrome://extensions in Chrome 116 or newer and enable Developer mode. Load unpacked from apps/extension, or reload the existing entry if its path is unchanged. Only install one copy. Approve the new side panel permission.
2. Under Applications → Chrome extension enable matching, optionally enable autofill and generate a code. Open the extension and enter the code. An existing paired workspace may need Change workspace and a new code.
3. Try [the local sample](http://127.0.0.1:3000/sample-job.html). Click the toolbar icon or Alt+Shift+J. Verify the selected text, structured job data or visible text. Use Read this page after navigating. On a new site click the extension icon to grant active-tab access. Some pages require manual entry.
4. Check required skills to see recognized matches, gaps, eligibility flags, pay and deadline text when detected, and an existing stage if the normalized URL matches a tracked job. These are suggestions. Verify the original listing. No job is saved until you request it.
5. Edits stay in browser session storage for each tab. Pin job carries a draft across tabs and windows. Unpin restores the tab draft. Unpinned drafts expire on tab close. Do not put passwords or secrets in a draft. A browser restart clears session drafts.
6. Save to open the LaTeX review or Application Studio. The latter supports project-based answers and a cover-letter template with placeholders to finish manually. Copy edits before closing. Mark Applied only after manual submission. Autofill remains limited to approved contact fields. Preview again when you change tabs or navigate.

## M11 · Master profile and projects

Under My profile, upload your original single-column resume and review the suggested fields. The importer recognizes locations, dates and Class X and XII percentages in the supported template. It merges the placement fields and adds new projects by name, retaining existing contributions and linked evidence. Review the grouping carefully. The library holds 20 projects.

Education, grade history, preferences, contact details, addresses and certificate references are optional. The Placement profile section stays out of LaTeX. Selected education and availability fields can be shared with the separate M14 permission. Private entries remain in local profile history, unencrypted exports and backups. Avoid storing unnecessary personal data.

Add a project and record its contribution, stack, status, architecture, challenges, results, alternative bullets and practice questions. Mark it Completed when ready. Only completed projects appear in resume suggestions and application drafting. Review repository looks up a public GitHub repository, language data and supported root package.json, requirements.txt and pubspec.yaml files. It never runs the repository. Approve relevant technologies manually. Use Link GitHub evidence separately to identify your own commits. Click Save profile before leaving.

## Release checks

Run the existing API and web test suites. With Playwright and Chromium installed, tests/check_personal.py uses a disposable blank personal database on port 3000. It exercises the real dashboard, panel, API and PostgreSQL with simulated Chrome APIs. Run tests/check_forms.py for synthetic form testing. Verify the installed extension independently on sites you use. Native Chrome integration, third-party websites and the Docker image builds were not tested here.

## M8 · Manage your application queue

[Repository review and test steps](docs/Repository-review.md) · [Board](docs/previews/m8-board.png) · [CSV preview](docs/previews/m8-import.png) · [Mobile](docs/previews/m8-mobile.png)

1. Under Discover → Watchlist choose Razorpay, Groww or Meesho. Check the board, then choose Follow and sync. The worker refreshes followed boards every six hours while running. The city filter recognizes Bangalore and Bengaluru, plus Gurgaon and Gurugram.
2. In Applications star a role and toggle Shortlist. Filter by stage or source, search your notes and sort by your next follow-up. Stars are personal and independent of your skill match.
3. Choose Select for a group of up to 100 cards. Review the action before confirming. Closing cards clears follow-ups and cancels outstanding scheduled activities. If a card has changed, refresh and reselect the group. Marking Applied does not submit a form.
4. Choose CSV → Get template or try [the fictional example](docs/sample-applications.csv) in a demo. Use comma-separated UTF-8, up to 500 records and 2 MB per file. Supply Company and Title or Role. Use YYYY-MM-DD dates. Extra columns are ignored. Missing application dates stay unknown and are omitted from date-based metrics.
5. Review the rows and import only the applications you want. Duplicate checks use normalized URLs together with company and title when present. Without a URL, matching depends on company, title, location and description together. Differences can produce separate cards. Existing records are never merged or overwritten.
6. Export up to 5,000 cards from the current view or all applications. Notes and job descriptions require explicit selection. Review URLs before sharing. Formula-like cells receive a leading apostrophe. CSV omits event history, files, profile versions and planner details. Use the database backup for recovery.

### M8 verification

50 API tests, 11 web tests and the extension worker test passed. The production dashboard ran against FastAPI and PostgreSQL 16. Chromium exercised import review, duplicate and invalid rows, shortlisting, bulk stage changes, filtered export, mobile layout and employer preset selection. Existing tour, discovery, practice, project evidence and synthetic form checks also passed. Run tests/check_release.py, tests/check_evidence.py and tests/check_board.py in that order against a disposable demo. Docker Compose runtime, live SMTP, local model generation and native extension installation remain unverified.

## M7 walkthrough

1. Choose Start demo tour on Overview. The sample workspace uses fictional data. Navigation steps take you through the actual editor, job feed, application board, resume editor and planner. Save edits before navigating. The tour can be restarted or ended at any time. Saving a profile returns you to Overview.
2. In a personal workspace, Continue setup opens the first incomplete step. Progress reflects your target role and projects, enabled employer boards, tracked jobs, saved resume versions and planner entries. The checklist reads your local data.
3. In Discover choose Skill demand. Select React to see three matching sample roles, then choose More filters, Hybrid and Pune to narrow the sample to Canopy. Save the search, reset filters and rerun it. Filters include work mode, location, publication age, minimum match, comma-separated exclusions, skill and tracked status. Older saved searches still work.
4. Skill demand shows the distribution across the current filtered sample before applying the selected skill. A skill is counted once per listing, including alternatives. URL fragments are ignored for counting. Listings without URLs are keyed by listing ID. Gaps are based on profile and approved resume skills. The sample only represents imported jobs. Work mode uses explicit title or location labels, age falls back to first seen, and exclusions match the title, employer or location. Rendering starts with 24 cards. Use Show more jobs for larger feeds.
5. In Planner → Practice select a tracked job and choose Project, Behavioral or Coding. Start a 3, 5, 10 or 15 minute round. Answer three prompts and mark the review checklist when finished. Project mode uses your highest-ranked project when available. Answers are plain text. The application does not execute code or use an AI grader.
6. Save to journal records the answers, elapsed time, self-review and points to revisit. Answers stay in the tab until saved. Practice does not send emails, change the application stage or count as a recruiter response. Local backups include saved journals.

## Release verification

The M7 build passed 41 API tests and 10 web tests. The production dashboard ran with FastAPI and PostgreSQL. Chromium exercised both setup modes, filter replay, skill demand, practice review, the journal and GitHub evidence fixtures. Run python tests/check_release.py on a fresh isolated workspace with Python Playwright and Chromium installed. Demo tests modify sample records. The extension worker test and synthetic form tests passed. Docker Compose runtime, live SMTP, real Ollama and native Chrome extension installation were not verified in this release.

[Overview](docs/previews/m7-home.png) · [Skill demand](docs/previews/m7-demand.png) · [Interview practice](docs/previews/m7-practice.png) · [Mobile](docs/previews/m7-mobile.png)

## Connect a public GitHub project

1. Open My profile → Project library. Choose a project or add one. Describe what you personally built, including the technology names. For example, “I built the React schedule editor and tested the Python API with Pytest.”
2. Choose Link GitHub evidence. Enter the public repository URL or owner/repository, then Browse commits. Filter the first page of up to 30 changes by title, author or SHA. For an older change, enter the full 40-character SHA below the list.
3. Open the commit and review its changed files on GitHub. Choose up to eight relevant paths and up to twelve skills recognized in your contribution. Confirm only work you personally contributed. Select Link to project and then **Save profile**. Up to six commits can be linked per project.
4. Open a tracked application → Application studio. The shared skill count determines project order. Linked skills break ties. Review the pinned source links before using any answer. In Resume Studio select the application, then Check job fit → GitHub evidence. The count compares distinct shared skills with skills linked across your current saved projects. It does not change skill coverage or assess hiring probability.
5. To replace evidence, unlink a commit, then select it again and save the profile. If removing a skill from the contribution, unlink the affected commits first. Prior versions keep their original links. Exports of your profile include repository names, hashes, paths and selected skills. Resume PDFs omit these links unless you explicitly include them in the editor.

### Scope and privacy

Only public GitHub.com repositories are supported. No token, OAuth grant, clone or deployment is needed. The API fetches public history and commit metadata on demand from api.github.com. GitHub may return patches in the commit response. The server discards those patches and author emails. Only the repository, commit SHA, selected paths, skill labels and personal confirmation are saved as evidence. Opening an external link takes you directly to GitHub.

Attribution is self-reported. This app does not verify identity or audit code quality. A library listed as a dependency alone adds no evidence. File lists cover the returned commit page and exclude removed files. Responses over 5 MB are rejected. For limited requests, retry later. Saved links remain visible offline, but opening them needs network access. Private, renamed or deleted sources may be inaccessible.

### Verification

The live adapter read public history and changed paths. Automated UI tests use fictional GitHub responses with a real local API and PostgreSQL database. The demo links two out of four shared skills to files. This is a fixture result, not a real-world performance claim.

The API suite includes data minimization, ownership confirmation, ranking, invalid path handling, rate limits and profile history. Run `python tests/check_evidence.py` only against a fresh disposable demo workspace on port 3000 with Playwright Chromium installed. It edits the sample profile and adds a tracked job. The M6 checks also include the web build, web tests, extension worker test and synthetic autofill fixtures. Docker Compose runtime, installed Chrome extension, live SMTP and Ollama were not exercised during this release.

[GitHub evidence picker](docs/previews/evidence.png) · [Job fit review](docs/previews/evidence-fit.png)

## Milestone 5 · Planner

## Try Planner

1. Choose New entry, then Interview. Select a tracked application like Fern Studio. Set a round name, time, duration, venue and preparation questions. The app uses the browser's local zone and stores the instant in PostgreSQL. Check the time after travelling or changing your system zone.
2. Download Calendar file to import a private .ics event. Each file contains company, title, time and venue. Journal notes and questions stay local. This is a one-time export. Reimport or update the calendar manually after a change.
3. Open Journal to edit the outcome and set status to Done. Closing an application cancels open scheduled entries. Complete the round first to keep it in the default journal view. Include archived shows cancelled entries. Reopening an application does not reactivate cancelled reminders.
4. Add contacts and referral details from Contacts. To record a reply, choose Response and a submitted application. Responses are explicit, so a personal reply counts once even if you log several. Cancel erroneous records using Edit. Contacts are never email recipients.
5. Analytics groups by the first application date. Select a 30-day, 90-day or all-time cohort. Exclude recent submissions to give employers time to respond. Stages reached are taken from recorded moves, including corrections. Scheduling an interview alone does not move the application. Offers after interview only counts applications with both stages recorded. PDF groups use a shortened hash of the actual archived file.
6. Board dates are date-only follow-ups. Use Schedule a reminder for a timed action. Mark the entry Done, reschedule it or cancel it in the editor. The board date stays independent.

[Planner preview](docs/previews/planner.png) · [Analytics preview](docs/previews/analytics.png)

## Optional email to yourself

Email is disabled initially. Set PILOT_SMTP_HOST, PILOT_SMTP_PORT (465 by default), PILOT_INBOX and PILOT_SMTP_PASSWORD in .env. Use a dedicated app password for a provider supporting implicit TLS with the inbox as username and sender. Keep .env private and restart with `docker compose up -d`. Configured indicates settings are present, not that sign-in has succeeded.

Opt in per reminder or interview and choose the lead time in minutes. The worker must be running. Late reminders can be sent after restarting. Delivery includes the entry title, date and zone, so keep sensitive information out of titles. Sent means SMTP accepted the message. Failed connections are attempted up to three times, at least five minutes apart. Review means delivery may have occurred. Check your inbox before manually retrying. Changes cannot retract messages already in transit.

## Backup and recovery

With PostgreSQL running, use Python 3.10+ on the host. Choose a new backup filename and a new recovery database name on every run. Only restore a trusted archive. Files contain personal data including resume attachments. Keep them outside the repository in protected storage.

```powershell
python tools/workspace.py backup ../pilot-m5.dump
python tools/workspace.py restore ../pilot-m5.dump --database recovery_check
```

The utility refuses to overwrite files or databases. Restore creates a separate database in the current PostgreSQL instance. It leaves the active database unchanged. Check the displayed revision and application count. With native PostgreSQL add --native to both commands and configure PGUSER, PGHOST and PGPORT.

To switch after verification, stop app and worker with `docker compose stop app worker`. Preserve WORKSPACE, credentials and volume. Set PILOT_DATABASE=recovery_check in .env. Temporarily clear SMTP credentials so old queued reminders cannot send during review. Run `docker compose up --build -d` and check the dashboard. Review pending items before enabling email. To switch back, set PILOT_DATABASE=pilot and recreate the services. For future backups of a restored database pass `--database recovery_check` to backup. An archive does not contain .env or the project source.

## M5 verification

PostgreSQL 16 tests covered a migration from M4, a clean migration cycle, recovery into a fresh database, and comparing all restored records. Chromium covered interview creation, calendar download in India time, contact and response entry, analytics and mobile layouts. The suite used mocked SMTP. Docker Compose runtime, live email delivery, native extension installation and real Ollama inference were not verified in this build.

## Five-minute M4 demo

1. In Discover open Canopy and save the role. In Applications open the saved card and choose Tailor in Resume Studio. The editor opens in a new tab. You can also select a target from the dropdown in Resume Studio.
2. Start with your profile, add a summary and experience, and keep one project per line. Use commas between skills. Check job fit shows recognized skills across the draft and the saved description. Review the gaps. Apply suggested order prioritizes existing skills and lines by overlap. It adds no credentials. This is vocabulary matching and can miss synonyms or mistake optional skills for requirements. Review the job yourself. The optional M3 drafting assistant is separate.
3. Use the arrows to move sections. Empty sections disappear. Name the version and save it. Download its text-based A4 PDF. Inspect line breaks, page count and special characters before applying. The included Vera fonts are intended for Latin text and have limited script coverage. To record the exact file you sent, choose it during submission confirmation.
4. Change the layout and summary, then save again. Compare versions highlights changed text. Edit a copy creates a branch on the next save. Editing never revises a previously saved version. Drafts live in the current tab until saved. Resume versions contain personal data in local PostgreSQL and are separate from profile exports. Use database backups for complete recovery.
5. In Discover choose filters and open Saved searches. Save a search before adding a new employer. In Watchlist choose Ashby and use Linear, or Lever and use Zoox. Run Follow and sync. Only public employer boards are queried. No deployment, API keys or Chrome extension required. New jobs appear when a complete scan succeeds. Lever uses the global API with pages of 100 and rejects feeds reaching 5,000 records. Greenhouse and Ashby use one response per board. Empty or failed scans keep the previous cache.
6. Open Saved searches again to see new matches. View new shows open, untracked matches first imported since saving or marking read. Mark read advances that search through the latest loaded listing. Paused rules catch up when resumed. A closed-only search can be rerun but produces no new-open alerts. Alerts are in Discover, refreshed every minute while open. The worker refreshes enabled boards every six hours while running. Email reminders are planned for M5.
7. Recommended ranks skill coverage with 10 extra points each for recognized target title, city and work mode matches in listing text. Known eligibility conflicts come last. Bonuses only affect ordering. Coverage stays unchanged. Confirm location and eligibility on the original posting.

## M4 verification

PostgreSQL upgrade from 0004 preserved seven demo applications. A separate test database passed upgrade, downgrade and re-upgrade checks. The API tests cover provider pagination, unlisted roles, search state, immutable versions and multi-page PDF text extraction. Browser checks covered tailoring, PDF download, comparison, mobile widths and live Ashby imports through the saved-search interface. The Lever adapter was tested against Zoox. Listings vary. Docker Compose, native Chrome extension installation and a real Ollama model were not run for this release.

See [the editor](docs/previews/resume-editor.png), [version comparison](docs/previews/resume-compare.png) and [live search results](docs/previews/ashby-alerts.png).

## Earlier features and setup

## First run

1. Extract the whole ZIP. From the folder containing compose.yaml run `docker compose up --build -d`. Open http://127.0.0.1:3000. The demo profile includes sample projects only on fresh installs. Existing profiles are kept unchanged.
2. In My profile add your name, optional contact fields and up to 20 projects. Use one verified, first-person contribution for each project. Include recognizable technology names. Save the profile. First and last names are never guessed from the full name.
3. Open chrome://extensions. Enable Developer mode. Load unpacked from the new apps/extension directory. If the old version is installed at a different location remove it first. For the same location use Reload. Confirm version 0.4.0.
4. In Applications → Chrome extension select Allow autofill access and then Generate code. Older pairings retain capture-only access. To re-pair, use Save a job → Change workspace in the extension. Pair the new code within five minutes.
5. Open http://127.0.0.1:3000/sample-form.html. In the popup choose Autofill → Preview fields. Check the website and each proposed value. Existing fields default to unchecked. Use Fill selected. Change a filled value by hand and choose Undo on this page. The changed value should stay untouched. The practice page never submits.
6. In Discover save a role with a description. Open that card under Applications → Application studio. Check the suggested projects and the exact skills found in both your contribution and the job. No overlap means the project is shown in original order with no match claim.
7. Select a project, use Project template for a factual starting point or configure the optional model below. Edit and copy the answer and bullet. Drafts are temporary until recorded. Changing the selected project does not automatically replace your edits. Use the draft button again if needed.
8. Submit manually on the employer site. To record it, keep only the exact text you actually used and optionally choose the PDF you sent. Check the confirmation box and click Confirm submission. A saved or preparing card moves to Applied. Later stages are retained. The record captures the current profile version and confirmation time. It does not verify employer receipt or upload files to an employer.
9. Open the studio again to download the archived file and inspect its SHA-256. There is one immutable record per application. Only use trusted PDFs of up to 5 MB. Files, answers, contact fields and project history are stored locally without encryption. Do not use real information in a public demo. M2 profile imports remain separate from this explicit attachment action.

## Autofill boundaries

- Pair without the checkbox to save jobs only. Enabling the checkbox allows the paired browser to request the supported contact fields for 90 days. Revoke access from the dashboard. Refresh open previews after changes. Previously copied data cannot be recalled.
- Only use this on trusted HTTPS application pages and the local sample. A website can read values as soon as they are filled. Neither Undo nor closing a page retracts data already observed.
- The contact permission handles nine contact keys in ordinary visible HTML inputs, with a small set of Greenhouse and Lever identifiers. It skips duplicate mappings, hidden, disabled and read-only fields, unsupported controls, signatures, passwords and declarations. It does not cross iframes, solve CAPTCHA, upload files, click Submit or fill free-text questions. Review custom forms manually.
- Undo is limited to still-matching inputs in the same document. Navigation and site re-rendering may discard the original nodes. The preview and prior values stay in memory. Never enter sensitive identifiers in contact fields.

## Optional AI drafting

Templates work without any model. To enable question-specific drafting, run a local Ollama server with a downloaded model. Use a model available on your machine that supports JSON. Set OLLAMA_MODEL to its exact tag in .env. For example, if you have installed qwen2.5:3b, set `OLLAMA_MODEL=qwen2.5:3b`. Recreate the app service with `docker compose up --build -d`. Running the API directly requires the same environment variable in the API terminal.

The native API connects to 127.0.0.1:11434. Compose uses host.docker.internal:11434. If Docker cannot reach the host's loopback service, use the direct development setup below or keep templates enabled. Do not expose Ollama publicly. The AI button sends the question, project name, contribution and overlapping skills to that service. Do not use a cloud-backed model if keeping inputs local matters. New detected technologies or numbers outside the contribution are rejected. This cannot catch every fabricated statement. Verify wording and factual accuracy. Leave OLLAMA_MODEL empty to disable AI.

## M3 verification

The test suite covers scoped access, project ranking, version conflicts, confirmation, PDF byte preservation and model output validation with a mocked model. Run `node --test tests/extension.mjs` from the project root. To repeat the DOM tests in a development environment install Python Playwright and its Chromium browser, then run `python tests/check_forms.py`. The test intercepts all browser requests and serves synthetic HTML. It does not contact any employer.

The release was checked against PostgreSQL 16 with M2 demo data and a fresh test database. Chromium exercised the actual dashboard, template, PDF archive/download and the autofill function on fixtures. Popup communication was simulated. Live employer forms, installation in full Chrome, Docker Compose runtime and real Ollama generation were not verified. See docs/previews for dashboard screenshots and the simulated popup.

## Upgrading from M8, M7, M6, M5, M4, M3, M2, M1 or M0

1. Back up the database as described below while the old project is running. Close all open dashboard tabs.
2. Run `docker compose down` in the old project. Do not add -v. Extract this ZIP in a new directory.
3. If you used a .env file, copy it into the new ApplyPilot folder unchanged. Keep the database credentials and workspace mode. Never commit the file.
4. In that folder, run `docker compose up --build -d`. The Compose project and volume names have not changed. Setup runs Alembic up to 0007, adding a shortlist flag that defaults to false. Existing profile versions, cards, pairings and events stay in place.
5. Check `docker compose ps -a`, then open http://127.0.0.1:3000/#discover. Setup should exit successfully. If you changed the path of your unpacked extension, reload it and pair again. Discovery itself works without the extension.

## Try M2 in five minutes

- Open My profile. Use a text PDF of at most 5 MB and 12 pages, or paste plain text and choose Scan resume text. Deselect incorrect skills, choose Apply selected fields to draft, complete your name, graduation year, years of experience and CGPA if applicable, then Save profile. Only your name is required.
- In Discover, open Watchlist. Choose Use Razorpay example, then Follow and sync. Or enter the employer and a public Greenhouse board token. For https://job-boards.greenhouse.io/razorpaysoftwareprivatelimited the token is razorpaysoftwareprivatelimited. A full URL is not a token. Employers and listings change over time.
- Filter by employer, city, skills, internships, missing conflicts or coverage. Best match sorts detected conflicts last and then ranks skill coverage. Newest uses publication time or first seen when publication time is missing. Choose Compare with at least two visible roles. Select two different vacancies to review coverage, location, missing evidence and eligibility.
- Open a role. Check the full description and expand each requirement to see its source. Use Original posting to apply on the employer site. Save to board creates a local card only. Saving again opens the existing card. A tracked snapshot is retained if the source changes.
- Analyze text checks pasted job descriptions. Applications → open a saved card → Analyze match evaluates the original saved description, including jobs captured with the M1 extension.
- Watchlist → Refresh fetches the employer now. Reload results rereads local records. Pause hides a source without deleting cached postings or applications. Pausing Sample vacancies is useful when trying live listings in demo mode.

## What the scores mean

Matching is local, deterministic and vocabulary-based. The app recognizes common aliases and alternatives such as React or Vue. The profile score uses manually entered skills plus approved resume skills. The resume score uses only the approved resume list. A blank evidence set or a vacancy with no detected skills shows Unscored.

Within each group, count detected requirements with at least one matching skill and divide by the number of requirements in the group. Weight required skills 50, responsibilities 30 and preferences 20, dividing by the weights present. Example: one of two required skills, one of one responsibility and zero of one preferred skill give 55%. These values measure coverage only. A one-skill posting may show 100% with very little evidence.

Eligibility uses simple patterns for single graduation years, minimum years of experience and minimum CGPA out of ten. Missing profile data shows Unknown. A detected conflict affects ranking separately. Wording, exceptions, ranges, incidental mentions and unsupported technologies can lead to misclassification. Always read the posting before deciding. Matching uses no model and does not predict hiring probability.

## Operations and privacy

The PDF is parsed by a time-limited local Python process. Linux also applies an address-space limit. Scanned and encrypted documents require pasted text. Use trusted files. The profile importer discards the raw PDF and extracted text. The separate M3 submission archive retains explicitly attached PDFs. Approved skills are part of local profile history and JSON exports. Saving a new selection replaces the current resume skill list. Old profile versions remain.

Each enabled real board is scheduled every six hours from the last successful check. The worker picks one due source every 15 seconds while running. It checks overdue boards on startup and retries failed checks after 30 minutes. The source API host is fixed and redirects are rejected. Only complete, nonempty feeds up to 16 MB are accepted. A listing missing from two successful scans is marked possibly closed. An empty board leaves previous results visible with a warning. Closing a listing never changes your application status.

The dashboard and local database are for one trusted device. They do not require public deployment. Review employer terms before using their feeds. No automatic scraping of job portals is included.

## M2 code map

- apps/api/app/discovery.py handles employer feeds, scheduling, imports and matching endpoints.
- apps/api/app/matching.py contains vocabulary, aliases, rule extraction and scoring.
- apps/api/app/pdf_text.py runs in a short-lived subprocess.
- apps/web/src/discover contains the React search, comparison, match and import views.
- docs/previews includes screenshots captured from the running app. The long-term roadmap is in docs/ApplyPilot-Plan.md.

## Try the board

Open **Applications** in the sidebar. Choose **Add job**, enter a role and employer and optionally paste the posting URL, location and description. Save to open its details. Add a follow-up date and notes. Save changes. Drag to another column or use the stage selector. The stage selector also works on mobile.

- Active contains Saved (including Preparing), Applied (including Assessment), Interview and Offer. Closed holds Accepted, Declined, Rejected and Withdrawn. To reopen, select an active stage in the card.
- Due now includes open cards due today or earlier in your browser's calendar. It updates on the dashboard while running. Closing clears the due date. The activity timeline preserves the change. These are in-app reminders only.
- For matching companies and titles, duplicate URLs ignore common campaign tags, query ordering and trailing slashes. Distinct job IDs and URL fragments are preserved. With no URL the normalized title, company, location and description identify the listing. Use the direct listing URL on multi-job pages.
- The first captured posting is a snapshot. Saving it twice keeps the same card, stage, notes and description. This version has one card per posting. Job details are read-only after capture. Review them first. No automatic job submission, hard delete, or repeat attempts in this release.

## Connect Chrome

1. Start the app. Visit http://127.0.0.1:3000/#applications and select **Chrome extension → Generate code**. Keep the panel open. Codes are single use and expire after five minutes.
2. In Chrome, open chrome://extensions, turn on Developer mode, click Load unpacked, and choose the extracted apps/extension folder containing manifest.json. No extension build or npm command is needed. Pin ApplyPilot.
3. Open http://127.0.0.1:3000/sample-job.html and click the extension. Enter the code and connect. Check title, employer, location, URL and description before choosing Save job. Save again to check duplicate handling. Open board takes you directly to the card.
4. On permitted job pages, open the listing itself. The popup looks for JobPosting structured data, then headings and visible content. Highlighting a passage before opening the extension overrides the description. If extraction is incomplete, edit the preview or use manual entry. Restricted browser pages, embedded frames and some dynamic sites may not work. Remove any private URL parameters before saving.
5. The popup is temporary. Leave it open until confirmation. Reopen and retry after a failed save. The same URL, company and title will not duplicate the card. There is no offline queue. The dashboard refreshes on focus or every 20 seconds.
6. Use Revoke access from the dashboard before changing workspaces or removing the extension. Change workspace in the extension forgets the local credential. One browser per workspace is paired at a time. The scoped token expires in 90 days. A path change to an unpacked extension may require pairing again.

Pairing defaults to capture only. Optional autofill access is described above. The ordinary dashboard is still a single-user local application without a login. Keep the database, exports, job descriptions and notes private. The worker heartbeat is separate from the Chrome extension service worker.

## M44.2 · Guided résumé tailoring

Update the app and API together using the Windows upgrade instructions below. The database and Chrome assistant 0.11.1 stay compatible.

1. In My profile, import your résumé, confirm your project details and save. Make sure completed projects have their correct status.
2. In Resume Studio choose Paste a job description. Supply the title, employer and description. Save role and analyze creates a Saved application or opens an identical existing posting. You can also open a saved application from the selector or Chrome. Expand Review LaTeX resume if collapsed.
3. Compare skill coverage in the original and current copy. The coach checks recognized job requirements against skills, education, employment, certificates and project text. It uses a weighted keyword match. Formatting, eligibility and interview chances are separate questions. The visual editor stays separate until you transfer your reviewed sections.
4. Select a gap only if you have relevant experience. Pick a completed project included in your draft. Describe your contribution, name the skill and optionally add a verified result. Choose Draft a bullet. The local fallback rephrases conservatively. With an Ollama model configured, your supplied example, project name and relevant skill names go to that model. Review accuracy yourself.
5. Confirm to append the proposed line to this copy, or skip. You can undo the last coach edit while the project text is unchanged. Review every change, confirm the claims, then save the job copy or download the LaTeX. Changes are temporary until saved or exported. Your profile stays untouched.

Developer check: run `python tests/check_coach.py` only on a disposable seeded demo. The test saves a fictional job and checks the downloaded LaTeX, changes to coverage and protection of the master profile.

## M44.1 · Chrome maintenance update

Already on M44? Update just the extension. Keep the running dashboard and database. Replace the files in the unpacked extension folder, click Reload in chrome://extensions and reopen the panel. Keep your existing pairing if the workspace and permissions are correct. If you switch extension folders, disable the old copy and pair the new one.

- A failed code stays visible with instructions. The reader accepts copied codes with spaces and mixed case. The pairing link takes you to the permission choices. Only enter a one-time code in the extension.
- In the open Job match panel, switching listings in the same tab refreshes an untouched draft when Chrome reports a URL change. A pinned job or edited draft stays in place. If a site swaps content without changing the URL, use Read this page after loading.
- Autofill shows the selected count. Clear selection lets you choose fields individually. Preview again after navigation. Use Keep open in side panel for multi-step forms. Review every change and submit manually.
- For local checks run `node --test tests/*.mjs` and, with Playwright and Chromium installed, `python tests/check_panel.py`, `python tests/check_reader.py` and `python tests/check_forms.py`. The panel fixture simulates Chrome events and server responses. The personal integration test runs the worker and calls the local API with a simulated Chrome origin. Run that test only on a disposable blank personal database.

## Windows quick start

Use Docker Desktop with Linux containers and Compose v2. Internet is needed for the first build. Extract the entire ZIP. Open PowerShell inside the folder containing compose.yaml.

```powershell
docker compose up --build -d
docker compose ps -a
Start-Process 'http://127.0.0.1:3000'
```

Wait for the app health check. The setup service should exit with code 0 after applying migrations and inserting the demo profile once. PostgreSQL, the dashboard/API and the worker stay running. Open System status to confirm that the worker is online. No API key or hosted database is needed.

1. In demo mode, open My profile, change Target role and save.
2. Check Version history and export JSON for one saved version. Unchanged saves do not create duplicates.
3. Run `docker compose down`, then `docker compose up -d`. Refresh the page and confirm the change survived. Only the latest 20 versions appear in the UI.
4. If the app cannot start, inspect `docker compose logs --tail 80 db setup app worker`. A busy port 3000 must be freed. For a Docker registry DNS error, check Docker Desktop connectivity before rebuilding.

## Personal mode

Close all dashboard tabs between mode changes. Demo and personal use different named database volumes. Your first personal profile starts blank. Run the following once from the project root, before creating a personal database. Keep the generated .env file private and backed up.

```powershell
docker compose down
if (Test-Path .env) { throw 'Existing .env found. Edit WORKSPACE manually and preserve your password.' }
$secret = [guid]::NewGuid().ToString('N')
@("WORKSPACE=personal","POSTGRES_PASSWORD=$secret") | Set-Content -Encoding ascii .env
docker compose up -d
```

To return to the demo, stop Compose, preserve the personal .env outside the project and start with the defaults from .env.example. Restore your original .env before restarting personal mode. PostgreSQL passwords take effect when a volume is first initialized. Keep the same credentials on subsequent starts. Use only URL-safe alphanumeric passwords in this setup.

**Local only.** Personal mode requires an access key. Demo mode has no login. Anyone with access to the computer may be able to read the local profile. Do not expose port 3000 to the network. Data and JSON exports are unencrypted. Old revisions remain until removed from System status. Avoid sensitive identifiers. Do not commit .env, exports or backups. The demo password is intended only for isolated sample data.

**Back up before migrations.** Run these from a trusted local folder with the selected workspace running. Keep the dump outside Git. JSON export is a single profile snapshot, not a complete backup.

```powershell
docker compose exec -T db pg_dump -U pilot -Fc -d pilot -f /tmp/pilot.dump
docker compose cp db:/tmp/pilot.dump ../applypilot-backup.dump
```

Use PostgreSQL pg_restore into a separate empty database to test recovery. Avoid docker compose down -v because it deletes workspace data. Revision 0002 adds tracker tables, 0003 adds discovery, 0004 adds submissions and 0005 adds resume versions and search rules. Revision 0006 adds planner records and 0007 adds the shortlist flag. Downgrading to base drops all tables, so only test rollback on a disposable database.

## Development without Docker

Use Node 24, Python 3.12 and PostgreSQL 16. Create empty databases pilot and pilot_test owned by a local role with permission to create tables. Substitute your own database connection. Use a different database for personal data. Changing WORKSPACE by itself does not change DATABASE_URL outside Compose.

From apps/api in PowerShell:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements-dev.txt
$env:DATABASE_URL='postgresql+psycopg://pilot:YOUR_PASSWORD@127.0.0.1:5432/pilot'
$env:WORKSPACE='demo'
.\.venv\Scripts\python -m app.setup
.\.venv\Scripts\python -m uvicorn app.main:app --reload
```

In a second terminal at apps/api set the same DATABASE_URL and run `.\.venv\Scripts\python -m app.worker`. From apps/web in a third terminal run `npm ci` then `npm run dev`. Visit http://127.0.0.1:3000. Vite proxies /api to port 8000. In Docker the compiled frontend is served by FastAPI on port 3000.

## Verification

- Frontend in apps/web — npm test and npm run build.
- API in apps/api — activate the Python environment, set DATABASE_URL to a dedicated disposable database ending in _test, then run alembic upgrade head, alembic check and python -m pytest -q. Tests clear the application tables. Never point them at real data.
- GitHub Actions configuration includes the application build, test database, migration cycle and Docker smoke test. It runs after push to a repository with Actions enabled.
- Local verification during development used a real PostgreSQL 16 process, Python 3.12, Node 24 and Chromium. 28 API tests, 6 frontend tests and one extension worker test with mocked Chrome APIs passed. Run node --test tests/extension.mjs from the root. Browser checks included a synthetic PDF, matching, comparison, save-to-board and reanalysis. Earlier checks covered board creation, notes, stage changes, restart persistence and extraction from the sample page. Native Chrome extension installation and toolbar integration were not verified in this environment. The test client emits an httpx deprecation warning. The Docker runtime was unavailable during development. The Compose launch and Windows commands still need verification on a Docker host.

## Code map

- apps/web/src — dashboard, editor, original vector landscape and local stylesheet. React, TanStack Query, Motion, Lucide, Manrope and DM Sans via Fontsource. No CDN calls. OS reduced motion preferences are respected.
- apps/api/app — API routes, profile validation, SQLAlchemy models, startup, demo seed and heartbeat. Atomic append-only version IDs prevent silent overwrites. Reload after a conflict.
- apps/api/migrations — Alembic schema. The worker updates its heartbeat every 15 seconds. The UI waits if no heartbeat arrives for 50 seconds.
- Dockerfile and compose.yaml — multi-stage build, loopback-only port and persistent PostgreSQL volume. The shared image recipe runs separate setup, API and worker commands.
