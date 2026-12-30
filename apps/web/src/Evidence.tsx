import { useState } from "react";
import { createPortal } from "react-dom";
import { useMutation } from "@tanstack/react-query";
import {
  GitCommitHorizontal,
  FileCode2,
  ArrowUpRight,
  ArrowLeft,
  GitBranch,
  Trash2,
} from "lucide-react";
import { api, type Evidence, type Project } from "./profile";
import { Panel } from "./tracker/Panels";
import "./evidence.css";

type Commit = {
  sha: string;
  title: string;
  author: string;
  date: string | null;
};
type Inspection = Commit & { repo: string; paths: string[]; tags: string[] };
function source(e: Pick<Evidence, "repo" | "sha">, path?: string) {
  const base = "https://github.com/" + e.repo;
  return path
    ? base +
        "/blob/" +
        e.sha +
        "/" +
        path.split("/").map(encodeURIComponent).join("/")
    : base + "/commit/" + e.sha;
}
export function Sources({
  items,
  remove,
}: {
  items: Evidence[];
  remove?: (index: number) => void;
}) {
  return (
    <>
      {items.map((e, i) => (
        <div className="sourceBox" key={e.repo + e.sha}>
          <div className="row between">
            <a
              target="_blank"
              rel="noreferrer"
              href={source(e)}
              className="link"
            >
              <GitCommitHorizontal /> {e.repo} · {e.sha.slice(0, 7)}{" "}
              <ArrowUpRight size={15} />
            </a>
            {remove && (
              <button
                type="button"
                aria-label="Unlink commit"
                onClick={() => remove(i)}
              >
                <Trash2 />
              </button>
            )}
          </div>
          <div className="row wrap">
            {e.tags.map((t) => (
              <span className="skillRef" key={t}>
                {t}
              </span>
            ))}
          </div>
          {e.paths.map((p) => (
            <a key={p} target="_blank" rel="noreferrer" href={source(e, p)}>
              <FileCode2 /> {p}
            </a>
          ))}
        </div>
      ))}
    </>
  );
}
function Review({
  data,
  close,
  attach,
}: {
  data: Inspection;
  close: () => void;
  attach: (e: Evidence) => void;
}) {
  const [paths, setPaths] = useState<string[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [confirmed, confirm] = useState(false);
  const [filter, search] = useState("");
  function toggle(list: string[], item: string) {
    return list.includes(item)
      ? list.filter((s) => s !== item)
      : [...list, item];
  }
  const files = data.paths.filter((p) =>
    p.toLowerCase().includes(filter.trim().toLowerCase()),
  );
  return (
    <>
      <button className="link" type="button" onClick={close}>
        <ArrowLeft />
        Choose another commit
      </button>
      <div className="commitInfo">
        <div className="row between">
          <b>{data.repo}</b>
          <a href={source(data)} target="_blank" rel="noreferrer">
            {data.sha.slice(0, 7)} <ArrowUpRight size={15} />
          </a>
        </div>
        <h3>{data.title}</h3>
        <span>
          {data.author} ·{" "}
          {data.date && new Date(data.date).toLocaleDateString()}
        </span>
      </div>
      <h3>Files I worked on · {paths.length}/8</h3>
      <input
        type="search"
        aria-label="Filter files"
        placeholder="Filter changed paths"
        value={filter}
        onChange={(e) => search(e.target.value)}
      />
      <div className="fileList">
        {files.map((p) => (
          <div key={p}>
            <label>
              <input
                type="checkbox"
                disabled={paths.length >= 8 && !paths.includes(p)}
                checked={paths.includes(p)}
                onChange={() => setPaths(toggle(paths, p))}
              />
              {p}
            </label>
            <a
              aria-label={"View " + p}
              href={source(data, p)}
              target="_blank"
              rel="noreferrer"
            >
              <ArrowUpRight />
            </a>
          </div>
        ))}
        {!files.length && <p>No matching files. Removed files are excluded.</p>}
      </div>
      <h3>Skills demonstrated</h3>
      <p>Choose skills from your contribution that these files support.</p>
      <div className="row wrap">
        {data.tags.map((t) => (
          <button
            type="button"
            className="tagBtn"
            key={t}
            disabled={tags.length >= 12 && !tags.includes(t)}
            aria-pressed={tags.includes(t)}
            onClick={() => setTags(toggle(tags, t))}
          >
            {t}
          </button>
        ))}
      </div>
      {!data.tags.length && (
        <p>Add a recognized skill to your project description first.</p>
      )}
      <label className="approval">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => confirm(e.target.checked)}
        />
        I reviewed this change and personally contributed the work described.
      </label>
      <button
        type="button"
        className="primary"
        disabled={!paths.length || !tags.length || !confirmed}
        onClick={() =>
          attach({
            repo: data.repo,
            sha: data.sha,
            paths,
            tags,
            confirmed: true,
          })
        }
      >
        Link to project
      </button>
    </>
  );
}
export function EvidencePicker({
  project,
  attach,
  close,
}: {
  project: Project;
  attach: (e: Evidence) => void;
  close: () => void;
}) {
  const [repo, setRepo] = useState(project.evidence?.[0]?.repo ?? "");
  const [sha, setSha] = useState("");
  const [filter, search] = useState("");
  const history = useMutation({
    mutationFn: () =>
      api<{ repo: string; commits: Commit[] }>("github/commits", { repo }),
  });
  const inspect = useMutation({
    mutationFn: (hash: string) =>
      api<Inspection>("github/inspect", {
        repo,
        sha: hash,
        contribution: project.contribution,
      }),
  });
  const busy = history.isPending || inspect.isPending;
  const linked = (hash: string) =>
    project.evidence?.some(
      (e) =>
        e.repo.toLowerCase() === history.data?.repo.toLowerCase() &&
        e.sha === hash,
    );
  const visible = history.data?.commits.filter((c) =>
    (c.title + " " + c.author + " " + c.sha)
      .toLowerCase()
      .includes(filter.trim().toLowerCase()),
  );
  return createPortal(
    <Panel title="GitHub evidence" close={close}>
      <div
        className="evidencePick"
        onKeyDown={(e) => {
          if (e.key === "Enter" && e.target instanceof HTMLInputElement)
            e.preventDefault();
        }}
      >
        <div className="projectQuote">
          <b>{project.name}</b>
          <p>{project.contribution}</p>
        </div>
        {inspect.data ? (
          <Review
            data={inspect.data}
            close={() => inspect.reset()}
            attach={attach}
          />
        ) : (
          <>
            <label>
              Public repository
              <input
                placeholder="owner/repository"
                value={repo}
                disabled={busy}
                onChange={(e) => {
                  setRepo(e.target.value);
                  history.reset();
                  inspect.reset();
                  setSha("");
                  search("");
                }}
              />
            </label>
            <p>
              Only the repository and requested commit ID are sent to GitHub.
              Your contribution stays local.
            </p>
            <button
              type="button"
              className="primary"
              disabled={!repo.trim() || busy}
              onClick={() => history.mutate()}
            >
              <GitBranch />
              Browse commits
            </button>
            {busy && <p role="status">Reading GitHub…</p>}
            {(inspect.error || history.error) && (
              <p role="alert">{(inspect.error || history.error)?.message}</p>
            )}
            {history.data && (
              <>
                <h3>Recent commits · {history.data.commits.length}</h3>
                <input
                  type="search"
                  aria-label="Search commits"
                  placeholder="Filter by author, title or SHA"
                  value={filter}
                  onChange={(e) => search(e.target.value)}
                />
                <div className="commitList">
                  {visible?.map((c) => (
                    <button
                      key={c.sha}
                      type="button"
                      disabled={busy || linked(c.sha)}
                      onClick={() => inspect.mutate(c.sha)}
                    >
                      <GitCommitHorizontal />
                      <span>
                        <b>{c.title || "Untitled change"}</b>
                        <span>
                          {c.author} · {c.sha.slice(0, 7)}{" "}
                          {linked(c.sha) && " · Linked"}
                        </span>
                      </span>
                    </button>
                  ))}
                  {!visible?.length && <p>No commits found.</p>}
                </div>
                <label>
                  Or enter a full commit SHA
                  <input
                    value={sha}
                    onChange={(e) =>
                      setSha(e.target.value.trim().toLowerCase())
                    }
                  />
                </label>
                <button
                  type="button"
                  className="link"
                  disabled={busy || linked(sha) || !/^[a-f0-9]{40}$/.test(sha)}
                  onClick={() => inspect.mutate(sha)}
                >
                  Inspect commit
                </button>
              </>
            )}
          </>
        )}
      </div>
    </Panel>,
    document.body,
  );
}

export function ProofChecklist({
  projects,
  matched,
}: {
  projects: Project[];
  matched: string[];
}) {
  const refs = projects.flatMap((project) =>
    (project.evidence ?? []).map((item) => ({ item, name: project.name })),
  );
  const linked = matched.filter((tag) =>
    refs.some((r) => r.item.tags.includes(tag)),
  );
  const uncovered = matched.filter((t) => !linked.includes(t));
  if (!matched.length) return null;
  return (
    <details className="proof">
      <summary>
        GitHub evidence · {linked.length}/{matched.length} shared skills
      </summary>
      <p>
        From your saved profile. These links stay out of the PDF unless you add
        them yourself.
      </p>
      {uncovered.length > 0 && <p>Without links · {uncovered.join(", ")}</p>}
      {refs
        .filter((r) => r.item.tags.some((tag) => matched.includes(tag)))
        .map(({ item, name }, i) => (
          <section key={i}>
            <b>{name}</b>
            <Sources items={[item]} />
          </section>
        ))}
    </details>
  );
}
