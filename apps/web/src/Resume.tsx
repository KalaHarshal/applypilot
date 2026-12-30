import "./studio.css";
import { StartReview } from "./Coach";
import { projectBlocks, visualTex } from "./overleaf";
import { useUnsavedGuard } from "./useUnsavedGuard";
import { Personal } from "./Personal";
import { ProofChecklist } from "./Evidence";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUp,
  ArrowDown,
  Download,
  GitCompare,
  Save,
  ScanSearch,
} from "lucide-react";
import { api, type Profile } from "./profile";
import { useBoard } from "./tracker/data";
import "./resume.css";
import "./studio.css";

const fields = [
  "summary",
  "skills",
  "experience",
  "projects",
  "education",
] as const;
type Section = (typeof fields)[number];
type Body = Record<
  Section | "name" | "headline" | "contact" | "layout",
  string
> & { order: Section[] };
type Draft = {
  label: string;
  parent: number | null;
  target: number | null;
  body: Body;
};
type Version = Draft & { id: number; created: string };
type Advice = {
  matched: string[];
  missing: string[];
  skills: string;
  projects: string;
};
function initial(p: Profile): Draft {
  return {
    label: p.role || "General resume",
    parent: null,
    target: Number(location.hash.split("/")[1]) || null,
    body: {
      name: p.name,
      headline: p.role,
      contact: [
        [p.email, p.phone, p.city || p.location].filter(Boolean).join("  ·  "),
        p.portfolio,
        p.github,
        p.linkedin,
      ]
        .filter(Boolean)
        .join("\n"),
      layout: "Editorial",
      order: [...fields],
      summary: "",
      skills: p.skill_groups?.trim() || p.skills.join(", "),
      experience: p.employment ?? "",
      projects: projectBlocks(
        (p.projects ?? []).filter((x) => !x.status || x.status === "Completed"),
      ),
      education: [
        p.schools?.trim() ||
          [p.education, p.grad_year].filter(Boolean).join(" · "),
        p.certificates?.trim() && "Certifications\n" + p.certificates.trim(),
      ]
        .filter(Boolean)
        .join("\n\n"),
    },
  };
}
function Sheet({ body: b, other }: { body: Body; other?: Body }) {
  return (
    <article className={"sheet " + b.layout}>
      <div
        className={
          other &&
          (other.name !== b.name ||
            other.contact !== b.contact ||
            other.headline !== b.headline)
            ? "heading changed"
            : "heading"
        }
      >
        <strong>{b.name || "Your name"}</strong>
        <div>{b.headline}</div>
        <small>{b.contact}</small>
      </div>
      {b.order.map(
        (k) =>
          b[k].trim() && (
            <section
              key={k}
              className={other && other[k] !== b[k] ? "changed" : ""}
            >
              <h3>{k}</h3>
              {b[k]}
            </section>
          ),
      )}
    </article>
  );
}
function PdfDownload({ id }: { id: number }) {
  const download = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/v1/resumes/" + id + "/pdf");
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.detail || "PDF unavailable");
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "Resume-v" + id + ".pdf";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });
  return (
    <span>
      <button
        type="button"
        className="link row"
        disabled={download.isPending}
        onClick={() => download.mutate()}
      >
        <Download />
        PDF · v{id}
      </button>
      {download.error && <span role="alert">{download.error.message}</span>}
    </span>
  );
}
export function Resume({
  reviewMode,
  profile,
  version,
}: {
  profile: Profile;
  version: number;
  reviewMode?: string;
}) {
  const board = useBoard();
  const client = useQueryClient();
  const history = useQuery({
    queryKey: ["resumes"],
    queryFn: () => api<Version[]>("resumes"),
  });
  const versions = history.data ?? [];
  const [draft, edit] = useState(() => initial(profile));
  const [baseline, setBaseline] = useState(draft);
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline);
  const [latexDirty, setLatexDirty] = useState(false);
  useUnsavedGuard(dirty || latexDirty, "studio");
  const canSwitch = () =>
    !latexDirty ||
    window.confirm(
      "Discard the current LaTeX edits and start from your saved profile?",
    );
  const [visual, setVisual] = useState(
    () =>
      !version ||
      (reviewMode === "closed" && !location.hash.endsWith("/latex")),
  );
  const [reviewId, reviewAgain] = useState(0);
  const [compare, setCompare] = useState(false);
  const [left, selectLeft] = useState(0);
  const [right, selectRight] = useState(0);
  const { body: b, target, parent } = draft;
  const save = useMutation({
    mutationFn: (d: Draft) => api<Version>("resumes", d),
    onSuccess: (v, submitted) => {
      setBaseline({ ...submitted, parent: v.id });
      edit((d) => ({ ...d, parent: v.id }));
      client.invalidateQueries({ queryKey: ["resumes"] });
    },
  });
  const check = useMutation({
    mutationFn: (d: Draft) => api<Advice>("resumes/tailor/" + d.target, d.body),
  });
  const advice = check.variables === draft ? check.data : null;
  function update(patch: Partial<Body>) {
    edit({ ...draft, body: { ...b, ...patch } });
  }
  function move(i: number, offset: number) {
    const order = [...b.order];
    order.splice(i + offset, 0, ...order.splice(i, 1));
    update({ order });
  }
  function load(v?: Version) {
    if (
      !window.confirm(
        "Replace the current editor contents? Unsaved changes will be lost.",
      )
    )
      return;
    if (!canSwitch()) return;
    setVisual(true);
    const restored = v
      ? { body: v.body, parent: v.id, target: v.target, label: v.label }
      : initial(profile);
    edit(restored);
    setBaseline(restored);
    save.reset();
    check.reset();
    setCompare(false);
    window.scrollTo(0, 0);
  }
  function picker(id: number, select: (n: number) => void, label: string) {
    const v = versions.find((x) => x.id === id);
    return (
      <div className="stack">
        <select
          aria-label={label}
          value={v?.id || 0}
          onChange={(e) => select(Number(e.target.value))}
        >
          {versions.map((x) => (
            <option key={x.id} value={x.id}>
              v{x.id} · {x.label}
            </option>
          ))}
        </select>
        {v && (
          <>
            <div className="row between wrap">
              <button className="link" onClick={() => load(v)}>
                Edit a copy
              </button>
              <PdfDownload id={v.id} />
            </div>
            <Sheet
              body={v.body}
              other={
                versions.find((x) => x.id === (id === left ? right : left))
                  ?.body
              }
            />
          </>
        )}
      </div>
    );
  }
  return (
    <div className="resume">
      <div className="row between wrap">
        <h1>Resume Studio</h1>
        {!compare && (
          <div className="editorChoice" role="group" aria-label="Editor">
            <button aria-pressed={!visual} onClick={() => setVisual(false)}>
              LaTeX copy
            </button>
            <button aria-pressed={visual} onClick={() => setVisual(true)}>
              Visual draft
            </button>
          </div>
        )}
        <button
          className="connect"
          disabled={versions.length < 2 && !compare}
          onClick={() => {
            selectLeft(versions[1]?.id);
            selectRight(versions[0]?.id);
            setCompare(!compare);
          }}
        >
          <GitCompare />
          {compare ? "Back to editor" : "Compare versions"}
        </button>
      </div>
      <div hidden={compare} className="jobBar">
        {!!version && (
          <StartReview
            canSwitch={canSwitch}
            start={(id) => {
              edit((current) => ({ ...current, target: id }));
              setVisual(false);
              reviewAgain((n) => n + 1);
            }}
          />
        )}
        <div className="targetPicker">
          <label>
            Target application
            <select
              value={target ?? ""}
              onChange={(e) =>
                canSwitch() &&
                edit({ ...draft, target: Number(e.target.value) || null })
              }
            >
              <option value="">General resume</option>
              {board.data?.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.company} · {j.title}
                </option>
              ))}
            </select>
          </label>
          {board.error && <p role="alert">{board.error.message}</p>}
        </div>
      </div>
      <div hidden={visual || compare}>
        <Personal
          onDirty={setLatexDirty}
          key={version + "-" + target + "-" + reviewId}
          transfer={(skills, projects) => {
            if (
              !confirm(
                "Replace the visual draft’s skills and projects with this reviewed copy? Other sections and saved versions will stay unchanged.",
              )
            )
              return;
            update({ skills, projects });
            setVisual(true);
            requestAnimationFrame(() =>
              document.getElementById("skills")?.focus(),
            );
          }}
          profile={profile}
          version={version}
          target={target}
        />
      </div>
      {history.error && <p role="alert">{history.error.message}</p>}
      {compare ? (
        <>
          <p>
            Highlighted sections have different text. Choose a version to start
            a new draft.
          </p>
          <div className="pair">
            {picker(left, selectLeft, "Left version")}
            {picker(right, selectRight, "Right version")}
          </div>
        </>
      ) : (
        <div hidden={!visual}>
          <p>
            Separate visual draft · Save a version for PDF download. To bring
            across LaTeX edits, use Export in the LaTeX copy.
          </p>
          <div className="desk">
            <div className="stack">
              <div className="card stack">
                {target && (
                  <button
                    className="connect"
                    disabled={check.isPending}
                    onClick={() => check.mutate(draft)}
                  >
                    <ScanSearch />
                    Check job fit
                  </button>
                )}
                {check.error && <p role="alert">{check.error.message}</p>}
                {advice && (
                  <div className="review">
                    <b>Skills in both</b>
                    <p>{advice.matched.join(", ") || "No overlap detected"}</p>
                    <b>Missing from this draft</b>
                    <p>{advice.missing.join(", ") || "None detected"}</p>
                    <ProofChecklist
                      projects={profile.projects ?? []}
                      matched={advice.matched}
                    />
                    {advice.matched.length > 0 && (
                      <>
                        <p>
                          Move whole projects first and sort skills within each
                          group. Separate projects with a blank line. Drafts
                          without separators keep their project order.
                        </p>
                        <button
                          className="link"
                          onClick={() =>
                            update({
                              skills: advice.skills,
                              projects: advice.projects,
                            })
                          }
                        >
                          Apply suggested order
                        </button>
                      </>
                    )}
                  </div>
                )}
                <label>
                  Layout
                  <select
                    value={b.layout}
                    onChange={(e) => update({ layout: e.target.value })}
                  >
                    <option>Editorial</option>
                    <option>Classic</option>
                  </select>
                </label>
                {(["name", "headline"] as const).map((k) => (
                  <label key={k}>
                    {k === "name" ? "Full name" : "Headline"}
                    <input
                      value={b[k]}
                      onChange={(e) => update({ [k]: e.target.value })}
                    />
                  </label>
                ))}
                <label>
                  Contact & links
                  <textarea
                    rows={3}
                    value={b.contact}
                    onChange={(e) => update({ contact: e.target.value })}
                  />
                </label>
                {b.order.map((k, i) => (
                  <div key={k}>
                    <div className="row between">
                      <label htmlFor={k}>{k}</label>
                      <div className="row">
                        {[-1, 1].map((n) => (
                          <button
                            key={n}
                            style={{
                              minWidth: 32,
                              minHeight: 32,
                              justifyContent: "center",
                            }}
                            aria-label={"Move " + k + (n < 0 ? " up" : " down")}
                            disabled={!b.order[i + n]}
                            onClick={() => move(i, n)}
                          >
                            {n < 0 ? <ArrowUp /> : <ArrowDown />}
                          </button>
                        ))}
                      </div>
                    </div>
                    <textarea
                      id={k}
                      rows={k === "projects" ? 6 : 3}
                      value={b[k]}
                      placeholder={
                        k === "projects"
                          ? "Leave a blank line between projects. Keep bullets together."
                          : k === "skills"
                            ? "Separate skills with commas"
                            : "Leave blank to omit"
                      }
                      onChange={(e) => update({ [k]: e.target.value })}
                    />
                  </div>
                ))}
                <button className="link" onClick={() => load()}>
                  Reload from profile
                </button>
              </div>
            </div>
            <div className="stack paperArea">
              <div className="row wrap controls">
                <input
                  value={draft.label}
                  maxLength={100}
                  aria-label="Version name"
                  placeholder="Version name"
                  onChange={(e) => edit({ ...draft, label: e.target.value })}
                />
                <button
                  className="primary"
                  disabled={save.isPending}
                  onClick={() => save.mutate(draft)}
                >
                  <Save />
                  Save version
                </button>
                <button
                  className="connect"
                  onClick={() => {
                    const link = document.createElement("a");
                    link.href = URL.createObjectURL(
                      new Blob([visualTex<Section>(b)], {
                        type: "text/plain;charset=utf-8",
                      }),
                    );
                    link.download = "ApplyPilot-draft.tex";
                    link.click();
                    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
                  }}
                >
                  Download draft .tex
                </button>
              </div>
              {save.error && <p role="alert">{save.error.message}</p>}
              {save.data && (
                <div className="row between">
                  {dirty ? "Unsaved edits · last saved" : "Saved snapshot"}{" "}
                  <PdfDownload id={save.data.id} />
                </div>
              )}
              <details className="archive">
                <summary>Version library · {versions.length}</summary>
                {!versions.length && (
                  <p>Save a version to download a PDF. Save two to compare.</p>
                )}
                {versions.map((v) => (
                  <div key={v.id} className="row wrap between">
                    <button className="link" onClick={() => load(v)}>
                      Edit v{v.id} · {v.label}
                    </button>
                    <PdfDownload id={v.id} />
                    <small>
                      {new Date(v.created).toLocaleString()}{" "}
                      {v.parent && " · from v" + v.parent}
                    </small>
                  </div>
                ))}
              </details>
              <div className="row between">
                <b>Live preview</b>
                <small>
                  {parent ? "Based on v" + parent : "From profile"} · A4 PDF
                </small>
              </div>
              <Sheet body={b} />
              <small>
                PDF pagination and line breaks may vary. Check the download
                before applying.
              </small>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
