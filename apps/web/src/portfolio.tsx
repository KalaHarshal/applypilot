import { createRoot } from "react-dom/client";
import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Plane, RotateCcw, Download } from "lucide-react";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/manrope";
import "@fontsource-variable/fraunces/wght-italic.css";
import "./style.css";
import "./polish.css";
import "./workspace.css";
import { Board } from "./tracker/Board";
import "./flight.css";
import "./portfolio.css";
import { jobs, match, storageKey } from "./sample";
import { visualTex } from "./overleaf";

const client = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
const rows = jobs();
function Studio() {
  const [id, select] = useState(
    Number(location.hash.split("/")[1]) || rows[0].id,
  );
  const role = rows.find((r) => r.id === id) ?? rows[0];
  const [description, edit] = useState(role.description);
  const [skills, setSkills] = useState(
    "TypeScript, React, CSS, Node.js, Python, Git",
  );
  const [projects, setProjects] = useState(
    "Built a React dashboard for tracking community requests and added filters using TypeScript.",
  );
  const { found, required, missing } = match(
    description,
    skills + " " + projects,
  );
  function download() {
    const tex = visualTex<"skills" | "projects">({
      name: "Alex Morgan",
      headline: role.title,
      contact: "alex@example.com",
      order: ["skills", "projects"],
      skills,
      projects,
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([tex], { type: "text/plain" }));
    link.download = "ApplyPilot-Sample.tex";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <div className="tracker">
      <h1>Resume Studio</h1>
      <p>
        Edit the sample draft to see how it fits a role. Draft edits last until
        you leave this page.
      </p>
      <div className="demoGrid">
        <section className="fields">
          <label>
            Target application
            <select
              value={role.id}
              onChange={(e) => {
                const next = Number(e.target.value);
                select(next);
                edit(rows.find((r) => r.id === next)?.description ?? "");
                history.replaceState(null, "", "#resume/" + next);
              }}
            >
              {rows.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.company} · {r.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Job description
            <textarea
              rows={4}
              value={description}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <label>
            Skills
            <textarea
              rows={2}
              value={skills}
              onChange={(e) => setSkills(e.target.value)}
            />
          </label>
          <label>
            Project evidence
            <textarea
              rows={5}
              value={projects}
              onChange={(e) => setProjects(e.target.value)}
            />
          </label>
        </section>
        <div>
          <section aria-live="polite">
            <strong>
              {required.length
                ? Math.round((100 * found.length) / required.length) +
                  "% coverage"
                : "No recognized skills yet"}
            </strong>
            <p>
              Matched {found.length} of {required.length} skills from a limited
              keyword list. This demo uses exact words.
            </p>
            <b>In your draft</b>
            <p>{found.join(" · ") || "—"}</p>
            <b>Missing from draft</b>
            <p>{missing.join(" · ") || "—"}</p>
            Only add skills you can demonstrate.
          </section>
          <section className="paperDemo">
            <h2>Alex Morgan</h2>
            {role.title} · alex@example.com
            <hr />
            <b>Skills</b>
            <p>{skills}</p>
            <b>Projects</b>
            <p>{projects}</p>
            <button className="primary" onClick={download}>
              <Download />
              Download .tex
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
function Portfolio() {
  const studio = location.hash.startsWith("#resume");
  return (
    <div className="portfolio">
      <div className="demoNav">
        <strong>
          <Plane /> ApplyPilot
        </strong>
        <a aria-current={!studio ? "page" : undefined} href="#applications">
          Applications
        </a>
        <a aria-current={studio ? "page" : undefined} href="#resume">
          Resume Studio
        </a>
        <a
          href="https://github.com/KalaHarshal/applypilot"
          target="_blank"
          rel="noreferrer"
        >
          GitHub ↗
        </a>
      </div>
      <div className="demoNote">
        <span>
          Interactive demo · Sample jobs and changes stay in this browser. Use
          fictional details.
        </span>
        <button
          onClick={() => {
            if (confirm("Reset demo jobs and discard draft changes?")) {
              localStorage.removeItem(storageKey);
              location.reload();
            }
          }}
        >
          <RotateCcw />
          Reset demo
        </button>
      </div>
      {studio ? <Studio /> : <Board />}
    </div>
  );
}
window.addEventListener("hashchange", () => location.reload());
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <Portfolio />
  </QueryClientProvider>,
);
