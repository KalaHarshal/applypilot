# ApplyPilot

[Try the public demo](https://applypilot-two-iota.vercel.app) · [Resume Studio](https://applypilot-two-iota.vercel.app/#resume) · [Setup and upgrade notes](RELEASES.md)

ApplyPilot keeps a job posting, the résumé tailored to it and the next follow-up together. The full workspace runs locally with Docker. The public demo runs entirely in the browser with fictional applications.

## Try it in two minutes

1. Open the demo and choose **Add job**. Paste a sample description such as “Build a React dashboard with TypeScript and Jest.”
2. Save the job, change its stage and add a follow-up. Reload to see the saved application.
3. Choose **Tailor in Resume Studio**. Compare the sample skills with the posting, edit the project evidence and download the LaTeX draft.
4. Choose **Reset demo** to restore the sample board.

The demo checks exact terms from a small skills list. Its percentage measures keyword coverage. It cannot predict hiring outcomes. Use fictional details on shared devices. The board persists in local storage and draft edits last until you leave the page.

## Run the full workspace

Use Node.js 24 and Docker with Compose. For a fresh installation, run these commands from a terminal.

```sh
git clone https://github.com/KalaHarshal/applypilot.git
cd applypilot
npm run setup
npm run doctor
```

Open [the local dashboard](http://127.0.0.1:3000). Setup generates a private database password and access key in `.env`. Enter the value of `PILOT_ACCESS_KEY` when prompted. Keep this file private. For an existing workspace, [back up and follow the upgrade instructions](RELEASES.md) before rebuilding.

- **Browser assistant** — Load [apps/extension](apps/extension) as an unpacked extension in Chrome developer mode. Pair from Applications → Chrome extension and choose which permissions to enable. Review captured details and form changes before submitting.
- **Résumé workflow** — Import a profile, choose projects, review changes against the master and export a tailored copy. Run `npm run full` for the optional local LaTeX renderer.
- **Daily work** — Track applications, plan follow-ups and review activity. Use `npm run backup` for a database dump and `npm run stop` to stop the services.

## Architecture

| Component | Responsibility |
| --- | --- |
| [React and TypeScript](apps/web/src) | Dashboard, Kanban board, profile and résumé editing |
| [FastAPI and PostgreSQL](apps/api) | Workspace API, migrations and persistent application records |
| [Worker](apps/api/app/worker.py) | Background processing in the local Docker stack |
| [Chrome assistant](apps/extension) | User-initiated capture and form assistance |
| [Portfolio entry](apps/web/src/portfolio.tsx) | Reuses the board and LaTeX exporter with browser-local sample data |

## Development

```sh
npm --prefix apps/web ci
npm --prefix apps/web test
npm --prefix apps/web run lint
npm --prefix apps/web run build
node --test tests/extension.mjs tests/password.mjs
```

Run `npm --prefix apps/web run build:demo` to generate the static demo in `apps/web/dist`. The repository-root [Vercel configuration](vercel.json) selects this build. It requires no environment secrets. The personal API, worker, extension pairing and PDF renderer stay local.

## History

The original project was distributed as ZIP releases. The first four code commits import M44, M44.1, M44.2 and M45 in order, omitting old screenshots and personal identifiers. Commit dates reflect the import. Later commits cover the portfolio build, regression tests and documentation.
