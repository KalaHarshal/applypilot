import { extract } from "./model";
import { useState } from "react";
import { ArrowRight, Download, Printer } from "lucide-react";
import { visualTex } from "../overleaf";
import {
  fields,
  download,
  match,
  type Space,
  type Resume,
  type Job,
} from "./model";

function GitHub({ add }: { add: (s: string) => void }) {
  const [repos, set] = useState<
    { name: string; description: string; language: string; fork: boolean }[]
  >([]);
  const [status, say] = useState("");
  return (
    <details>
      <summary>Choose projects from GitHub</summary>
      <p>
        Loads public repositories only. Review each description before adding
        it.
      </p>
      <form
        className="actions"
        onSubmit={async (e) => {
          e.preventDefault();
          const user = String(new FormData(e.currentTarget).get("user"))
            .trim()
            .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
            .replace(/\/$/, "");
          if (!/^[\w-]{1,39}$/.test(user))
            return say("Enter a GitHub username.");
          set([]);
          say("Loading…");
          try {
            let all: typeof repos = [];
            for (let page = 1; page <= 10; page++) {
              const res = await fetch(
                "https://api.github.com/users/" +
                  user +
                  "/repos?sort=updated&per_page=100&page=" +
                  page,
                { signal: AbortSignal.timeout(12000) },
              );
              if (!res.ok) throw Error();
              const list = await res.json();
              all = all.concat(list);
              if (list.length < 100) break;
            }
            set(all);
            say(all.length + " public repositories");
          } catch {
            say(
              "Could not load projects. Check the username or try again later.",
            );
          }
        }}
      >
        <input
          required
          name="user"
          placeholder="GitHub username or URL"
          aria-label="GitHub username"
        />
        <button className="outline" disabled={status === "Loading…"}>
          Load projects
        </button>
      </form>
      <p role="status">{status}</p>
      <div className="repos">
        {repos.map((r) => {
          const entry = [
            r.name + (r.fork ? " (fork)" : ""),
            r.language,
            r.description,
          ]
            .filter(Boolean)
            .join(" — ");
          return (
            <button
              key={r.name}
              onClick={() => {
                if (confirm("Add to this draft?\n\n" + entry)) add(entry);
              }}
            >
              {entry}
              <ArrowRight />
            </button>
          );
        })}
      </div>
    </details>
  );
}
const sections = [
  "summary",
  "skills",
  "experience",
  "projects",
  "education",
] as const;
export function Studio({
  space,
  role,
  change,
  go,
}: {
  space: Space;
  role?: Job;
  change: (v: Space) => void;
  go: (id: string) => void;
}) {
  const [paste, setPaste] = useState("");
  const [panel, choose] = useState("Edit");
  const [group, expand] = useState("Basics");
  const draft = role?.draft ?? space.profile;
  const description = role?.description ?? space.target;
  const save = (resume: Resume) =>
    change(
      role
        ? {
            ...space,
            jobs: space.jobs.map((j) =>
              j.id === role.id ? { ...j, draft: resume } : j,
            ),
          }
        : { ...space, profile: resume },
    );
  const { required, found, missing } = match(
    description,
    sections.map((k) => draft[k]).join(" "),
  );
  const ready = !!draft.name.trim() && sections.some((k) => draft[k].trim());
  const input = (k: keyof Resume) => (
    <label key={k}>
      {k === "contact"
        ? "Contact & links"
        : k === "name"
          ? "Full name"
          : k[0].toUpperCase() + k.slice(1)}
      {k === "name" || k === "headline" ? (
        <input
          value={draft[k]}
          onChange={(e) => save({ ...draft, [k]: e.target.value })}
        />
      ) : (
        <textarea
          rows={k === "contact" ? 2 : 4}
          value={draft[k]}
          onChange={(e) => save({ ...draft, [k]: e.target.value })}
        />
      )}
    </label>
  );
  const groups = ["Basics", "Skills", "Experience", "Projects", "Education"];
  return (
    <section className="atelier" data-panel={panel}>
      <div className="spread heading">
        <h1>Resume Studio</h1>
        <div className="actions">
          <button
            className="primary"
            disabled={!ready}
            onClick={() =>
              download(
                "Resume.tex",
                visualTex<(typeof sections)[number]>({
                  ...draft,
                  order: [...sections],
                }),
              )
            }
          >
            <Download />
            LaTeX
          </button>
          <button
            className="outline"
            disabled={!ready}
            onClick={() => window.print()}
          >
            <Printer />
            Print / PDF
          </button>
        </div>
      </div>
      <div className="desk">
        <div className="editBox">
          <div className="target">
            <small>WORKING ON</small>
            <select
              aria-label="Target application"
              value={role?.id || ""}
              onChange={(e) => go(e.target.value)}
            >
              <option value="">Master résumé</option>
              {space.jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.company} · {j.title}
                </option>
              ))}
            </select>
            <small>
              {role
                ? "Separate job copy · Master untouched"
                : "Master copy · Starting point for new roles"}
            </small>
          </div>
          <div className="switcher">
            {["Edit", "Match", "Preview"].map((tab) => (
              <button
                key={tab}
                aria-pressed={panel === tab}
                onClick={() => choose(tab)}
              >
                {tab}
                {tab === "Match" && required.length > 0
                  ? " · " +
                    Math.round((found.length * 100) / required.length) +
                    "%"
                  : ""}
              </button>
            ))}
          </div>
          <div className="editPane" hidden={panel !== "Edit"}>
            <details>
              <summary>Import résumé text</summary>
              <p>
                Paste text from a PDF or document with section headings on
                separate lines. Only empty fields will be filled.
              </p>
              <textarea
                aria-label="Résumé text"
                value={paste}
                rows={6}
                onChange={(e) => setPaste(e.target.value)}
              />
              <button
                className="outline"
                disabled={!paste.trim()}
                onClick={() => {
                  const parts = extract(paste);
                  const available = fields.filter(
                    (k) => parts[k] && !draft[k].trim(),
                  );
                  if (!available.length)
                    return alert(
                      "No empty sections matched. Check the headings or edit the fields below.",
                    );
                  if (
                    confirm(
                      "Fill these fields and review them below? " +
                        available.join(", "),
                    )
                  ) {
                    const next = { ...draft };
                    for (const k of available) next[k] = parts[k]!;
                    save(next);
                    setPaste("");
                  }
                }}
              >
                Fill empty sections
              </button>
            </details>
            {groups.map((title, index) => {
              const k = title.toLowerCase() as keyof Resume;
              return (
                <section className="group" key={title}>
                  <button
                    aria-expanded={title === group}
                    onClick={() => expand(group === title ? "" : title)}
                  >
                    <span>0{index + 1}</span>
                    {title}
                    <span>{group === title ? "−" : "+"}</span>
                  </button>
                  <div className="stack" hidden={group !== title}>
                    {index === 0 ? fields.slice(0, 4).map(input) : input(k)}
                    {k === "projects" && (
                      <GitHub
                        add={(text) =>
                          save({
                            ...draft,
                            projects: [draft.projects, text]
                              .filter(Boolean)
                              .join("\n"),
                          })
                        }
                      />
                    )}
                  </div>
                </section>
              );
            })}
            {role && (
              <button
                onClick={() => {
                  if (confirm("Replace this copy with your master résumé?"))
                    save({ ...space.profile });
                }}
              >
                Copy from master
              </button>
            )}
          </div>
          <div className="editPane stack" hidden={panel !== "Match"}>
            <label>
              Job description
              <textarea
                rows={6}
                value={description}
                placeholder="Paste requirements to see skill coverage"
                onChange={(e) => {
                  const value = e.target.value;
                  change(
                    role
                      ? {
                          ...space,
                          jobs: space.jobs.map((j) =>
                            j.id === role.id ? { ...j, description: value } : j,
                          ),
                        }
                      : { ...space, target: value },
                  );
                }}
              />
            </label>
            {role && <small>Changes here also update the saved posting.</small>}
            <div aria-live="polite">
              <h2>
                {required.length
                  ? Math.round((found.length * 100) / required.length) +
                    "% coverage"
                  : "Skill check"}
              </h2>
              {required.length > 0 && (
                <>
                  <progress max={required.length} value={found.length} />
                  <p>
                    <b>Matched</b>
                    <br />
                    {found.join(", ") || "None yet"}
                  </p>
                  <p>
                    <b>Missing</b>
                    <br />
                    {missing.join(", ") || "All recognized terms are present"}
                  </p>
                </>
              )}
              <small>
                Compares known terms in the posting with your résumé. Only
                include skills you can demonstrate.
              </small>
            </div>
          </div>
        </div>
        <div className="proof">
          <div className="spread">
            <small>LIVE PREVIEW</small>
            <small>
              {
                Object.values(draft)
                  .join(" ")
                  .trim()
                  .split(/\s+/)
                  .filter(Boolean).length
              }{" "}
              words
            </small>
          </div>
          <div className="paper">
            <h2>{draft.name || "Your name"}</h2>
            <b>{draft.headline}</b>
            {!sections.some((k) => draft[k].trim()) && (
              <div className="skeleton" aria-hidden="true">
                {sections.map((k) => (
                  <div key={k}>
                    <h3>{k}</h3>
                    <div />
                    <div />
                  </div>
                ))}
              </div>
            )}
            <p>{draft.contact}</p>
            {sections.map(
              (k) =>
                draft[k].trim() && (
                  <section key={k}>
                    <h3>{k}</h3>
                    <p>{draft[k]}</p>
                  </section>
                ),
            )}
          </div>

          {!ready && (
            <small>Enter your name and one section to enable export.</small>
          )}
        </div>
      </div>
    </section>
  );
}
