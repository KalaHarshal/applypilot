<div align="center">

# ApplyPilot

**A local-first job tracker that keeps each posting, tailored résumé and follow-up together.**

[Open ApplyPilot](https://applypilot-two-iota.vercel.app) · [Resume Studio](https://applypilot-two-iota.vercel.app/#resume) · [Architecture](#architecture) · [Quick start](#quick-start)

</div>

## From posting to interview

Use the hosted workspace for everyday tracking. The optional Docker edition adds the Chrome extension, PostgreSQL, automated reminders and local PDF generation.

| Step | What you can do |
| --- | --- |
| **Capture** | Paste a job description or use the Chrome extension to capture a posting. Review the details before saving. |
| **Tailor** | Compare required skills with your profile, select relevant GitHub projects and edit a résumé copy while keeping the master intact. |
| **Apply** | Export LaTeX or compile a PDF locally. Preview autofill suggestions and choose what goes into the form. |
| **Follow up** | Move applications across the Kanban board, record notes and schedule reminders. |

### Start in your browser

1. [Build your master résumé](https://applypilot-two-iota.vercel.app/#resume) from pasted text or enter sections manually. You can also review public GitHub projects before adding them.
2. Save a posting with **Add job**, or search a [Greenhouse board](https://applypilot-two-iota.vercel.app/#discover) by its board name. Use **Save & tailor** to compare recognized skills, edit a separate job copy and export LaTeX or print to PDF.
3. Move applications between stages and export follow-ups to your calendar. Use **Manage data** to download a JSON backup or restore it on another device.

> **Storage** — The hosted app saves jobs and drafts in this browser profile. It has no login or automatic cloud sync. Other people using the same browser profile can access your data. Keep backups private. Clearing site data removes your workspace. The former demo’s sample records are excluded.

## Architecture

The [web app](apps/web/src) and [Chrome extension](apps/extension) share one local [FastAPI service](apps/api). A separate [worker](apps/api/app/worker.py) syncs job feeds and sends scheduled reminders, even when the dashboard is closed.

```mermaid
flowchart TB
    subgraph workspace["Personal workspace · Docker"]
        direction TB
        api["FastAPI"]
        db[("PostgreSQL")]
        worker["Background worker"]
        pdf["LaTeX renderer"]
        api <--> db
        worker <--> db
        api -. Optional PDF export .-> pdf
    end
    web["React + TypeScript"] <-->|HTTP| api
    ext["Chrome extension"] <-->|Paired requests| api
    feeds["Job feeds"] --> worker
    worker -. Email reminders .-> mail["SMTP"]
```

**Hosted workspace** — Vercel serves the [React app](apps/web/src/public/main.tsx). It communicates directly with Greenhouse or GitHub when you request a board or public repository list. Matching and résumé exports run in your browser. The skill percentage measures recognized terms and does not predict hiring decisions.

## Quick start

For a fresh **Docker installation**, start Docker with Compose and install Node.js 24. If you already use ApplyPilot, follow the [backup and upgrade guide](RELEASES.md) first.

```sh
git clone https://github.com/KalaHarshal/applypilot.git
cd applypilot
npm run setup
npm run doctor
```

Open [127.0.0.1:3000](http://127.0.0.1:3000) and enter the `PILOT_ACCESS_KEY` generated in `.env`. Keep this file private.

<details>
<summary><strong>Pair the Chrome extension</strong></summary>

1. Open `chrome://extensions` and enable **Developer mode**.
2. Choose **Load unpacked** and select the [apps/extension](apps/extension) folder.
3. In ApplyPilot, open **Applications → Chrome extension**. Select permissions and generate a pairing code.
4. Enter the code in the extension. Review any suggested field changes before submitting a form.

</details>

<details>
<summary><strong>Run the PDF renderer, back up data or stop services</strong></summary>

| Command | Action |
| --- | --- |
| `npm run full` | Start the workspace with the isolated LaTeX renderer |
| `npm run backup` | Create a PostgreSQL backup |
| `npm run stop` | Stop the local services |
| `npm start` | Restart the standard workspace |

</details>

<details>
<summary><strong>Development, tests and deployment</strong></summary>

Run these commands from the repository root.

```sh
npm --prefix apps/web ci
npm --prefix apps/web test
npm --prefix apps/web run lint
npm --prefix apps/web run build
node --test tests/extension.mjs tests/password.mjs
```

The [CI workflow](.github/workflows/checks.yml) also exercises the API and database. For the hosted version, run `npm --prefix apps/web run build:workspace`. The [Vercel configuration](vercel.json) uses this build and serves `apps/web/dist` without workspace credentials.

</details>

<details>
<summary><strong>Release history</strong></summary>

The first four code commits import the original M44, M44.1, M44.2 and M45 ZIP releases in order, excluding old screenshots and personal identifiers. The commit dates reflect when the releases were imported. See the [release notes](RELEASES.md) for changes and migration instructions.

</details>
