import { createRoot } from "react-dom/client";
import { useEffect, useState, useRef, type ReactNode } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  CalendarDays,
  Columns3,
  FileText,
  Plus,
  Search,
  Settings2,
  X,
  List,
  Bookmark,
  Download,
  Compass,
} from "lucide-react";
import {
  day,
  calendar,
  download,
  fresh,
  key,
  parseSpace,
  validUrl,
  stages,
  match,
  type Job,
  type Space,
  type Stage,
} from "./model";
import { Studio } from "./studio";
import "./style.css";
import { Home } from "./home";
import { Auth, hydrate, request, useSave, type Account } from "./account";
import "./design.css";

const empty = (): Job => ({
  id: crypto.randomUUID(),
  title: "",
  company: "",
  location: "",
  url: "",
  description: "",
  notes: "",
  date: "",
  stage: "Saved",
});
function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="spread">
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function Editor({
  job,
  existing,
  onSave,
  onDelete,
  close,
}: {
  job: Job;
  existing: boolean;
  onSave: (j: Job, studio: boolean) => void;
  onDelete: () => void;
  close: () => void;
}) {
  const [error, warn] = useState("");
  const dirty = useRef(false);
  return (
    <Modal
      title={existing ? "Edit application" : "Add job"}
      close={() => {
        if (!dirty.current || confirm("Discard changes?")) close();
      }}
    >
      <form
        className="stack"
        onChange={() => (dirty.current = true)}
        onSubmit={(e) => {
          e.preventDefault();
          const form = Object.fromEntries(
            [...new FormData(e.currentTarget)].map(([k, v]) => [
              k,
              String(v).trim(),
            ]),
          );
          if (!form.title || !form.company)
            return warn("Enter the role and company.");
          if (!validUrl(form.url))
            return warn("Enter a link starting with https:// or http://.");
          onSave(
            { ...job, ...form },
            (e.nativeEvent as SubmitEvent).submitter?.id === "tailor",
          );
        }}
      >
        <div className="pair">
          <label>
            Job title
            <input
              required
              name="title"
              maxLength={160}
              defaultValue={job.title}
            />
          </label>
          <label>
            Company
            <input
              required
              name="company"
              maxLength={120}
              defaultValue={job.company}
            />
          </label>
        </div>
        <div className="pair">
          <label>
            Location
            <input name="location" defaultValue={job.location} />
          </label>
          <label>
            Posting URL
            <input name="url" type="url" defaultValue={job.url} />
          </label>
        </div>
        <label>
          Job description
          <textarea
            name="description"
            rows={6}
            placeholder="Paste the listing to compare it with your résumé"
            defaultValue={job.description}
          />
        </label>
        <div className="pair">
          <label>
            Stage
            <select name="stage" defaultValue={job.stage}>
              {stages.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Follow-up
            <input type="date" name="date" defaultValue={job.date} />
          </label>
        </div>
        <label>
          Notes
          <textarea name="notes" rows={2} defaultValue={job.notes} />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button className="primary">
            {existing ? "Save changes" : "Save job"}
          </button>
          <button id="tailor">
            Save & tailor <ArrowRight />
          </button>
          {existing && (
            <button type="button" className="danger" onClick={onDelete}>
              Delete
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}
function Discover({ save }: { save: (job: Job) => void }) {
  const [data, results] = useState<Job[]>([]),
    [status, report] = useState(""),
    [filter, search] = useState("");
  return (
    <>
      <h1>Find openings</h1>
      <p>
        Search a company’s public Greenhouse board. Enter the board name from
        its careers URL, such as <b>stripe</b>.
      </p>
      <form
        className="actions"
        onSubmit={async (e) => {
          e.preventDefault();
          const company = String(new FormData(e.currentTarget).get("board"))
            .trim()
            .toLowerCase();
          report("Looking up roles…");
          results([]);
          search("");
          try {
            const response = await fetch(
              "https://boards-api.greenhouse.io/v1/boards/" +
                encodeURIComponent(company) +
                "/jobs?content=true",
              { signal: AbortSignal.timeout(15000) },
            );
            if (!response.ok) throw Error();
            const { jobs } = await response.json();
            const decoder = document.createElement("textarea");
            results(
              jobs.map(
                (item: {
                  title: string;
                  absolute_url: string;
                  location?: { name: string };
                  content: string;
                }) => {
                  decoder.innerHTML = item.content;
                  const text = decoder.value
                    .replace(/<\/(?:p|li|div)>|<br[^>]*>/gi, "\n")
                    .replace(/<[^>]+>/g, "");
                  decoder.innerHTML = text;
                  return {
                    ...empty(),
                    title: item.title,
                    company,
                    url: item.absolute_url,
                    description: decoder.value.trim(),
                    location: item.location?.name || "",
                  };
                },
              ),
            );
            report(jobs.length + " openings");
          } catch {
            report(
              "Board unavailable. Check the name or paste a posting using Add job.",
            );
          }
        }}
      >
        <input
          required
          name="board"
          aria-label="Greenhouse board"
          pattern="[a-zA-Z0-9_\-]+"
          placeholder="Company board name"
        />
        <button className="primary" disabled={status.includes("…")}>
          Load roles
        </button>
      </form>
      <p role="status">{status}</p>
      {data.length > 0 && (
        <input
          className="filter"
          aria-label="Filter openings"
          placeholder="Filter by role or location"
          value={filter}
          onChange={(e) => search(e.target.value)}
        />
      )}
      {data
        .filter((j) =>
          (j.title + " " + j.location)
            .toLowerCase()
            .includes(filter.toLowerCase()),
        )
        .map((j) => (
          <div className="line" key={j.id}>
            <div>
              <b>{j.title}</b>
              <p>{j.location}</p>
            </div>
            <button onClick={() => save(j)}>
              <Bookmark />
              Review
            </button>
          </div>
        ))}
    </>
  );
}
function App({ account, exit }: { account: Account | null; exit: () => void }) {
  const sync = useSave(account);
  const [err, fail] = useState("");
  const [busy, wait] = useState(false);
  const [guest, hasGuest] = useState(false);
  useEffect(() => {
    try {
      hasGuest(!!localStorage.getItem(key));
    } catch {}
  }, []);
  async function end(remove = false) {
    if (!account) return;
    if (
      sync.status !== "Saved" &&
      !confirm("Changes have not synced. Leave anyway?")
    )
      return;
    const password = remove
      ? prompt(
          "Delete the account and all cloud data permanently? Enter your password to confirm.",
        )
      : undefined;
    if (remove && !password) return;
    wait(true);
    try {
      await request(remove ? "delete" : "logout", {
        username: account.username,
        password,
        revision: sync.revision.current,
      });
      exit();
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  const [space, update] = useState<Space>(() => {
    try {
      return (
        account?.space ??
        parseSpace(localStorage.getItem(key) || JSON.stringify(fresh()))
      );
    } catch {
      return fresh();
    }
  });
  const [warning, notify] = useState(""),
    [editing, edit] = useState<Job>(),
    [settings, configure] = useState(false);
  const [route, view] = useState(location.hash),
    [query, search] = useState(""),
    [list, toggle] = useState(false),
    [closed, archive] = useState(false);
  const last = useRef<string | null>(null);
  useEffect(() => {
    try {
      last.current = account ? null : localStorage.getItem(key);
      if (last.current) parseSpace(last.current);
    } catch {
      notify("Storage unavailable or damaged. Export a backup before leaving.");
      last.current = "invalid";
    }
    const nav = () => {
      view(location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", nav);
    return () => window.removeEventListener("hashchange", nav);
  }, []);
  function change(next: Space) {
    update(next);
    if (account) {
      sync.queue(next);
      return;
    }
    try {
      if (last.current !== localStorage.getItem(key)) throw Error();
      const data = JSON.stringify(next);
      localStorage.setItem(key, data);
      last.current = data;
      notify("");
    } catch {
      notify(
        "Changes are in memory only. Another tab changed this workspace or storage is full. Download a backup before reloading.",
      );
    }
  }
  const { jobs, profile } = space;
  const put = (j: Job) =>
    change({ ...space, jobs: jobs.map((old) => (old.id === j.id ? j : old)) });
  const go = (id: string) => {
    location.hash = "resume/" + id;
  };
  const upcoming = jobs
    .filter((j) => j.stage !== "Closed" && j.date)
    .sort((a, b) => a.date.localeCompare(b.date));
  const today = day(),
    due = upcoming.filter((j) => j.date <= today).length;
  const page = route.split("/")[0];
  const role = jobs.find((j) => j.id === route.split("/")[1]);
  const visible = jobs.filter(
    (j) =>
      (j.stage === "Closed") === closed &&
      (j.title + " " + j.company + " " + j.location + " " + j.notes)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  function card(j: Job) {
    const resume = j.draft ?? profile;
    const { found, required } = match(
      j.description,
      Object.values(resume).join(" "),
    );
    return (
      <article
        key={j.id}
        draggable
        onDragStart={(e) =>
          e.dataTransfer.setData("application/x-applypilot", j.id)
        }
      >
        <button className="role" onClick={() => edit(j)}>
          <span>{j.company.slice(0, 1).toUpperCase()}</span>
          <div>
            <b>{j.title}</b>
            <small>{[j.company, j.location].filter(Boolean).join(" · ")}</small>
          </div>
        </button>
        <div className="actions">
          {j.date && (
            <button
              className={j.date <= today ? "danger" : ""}
              onClick={() => calendar(j)}
            >
              <CalendarDays />
              {j.date}
            </button>
          )}
          {j.url && (
            <a href={j.url} rel="noreferrer" target="_blank">
              Posting <ArrowUpRight />
            </a>
          )}
        </div>
        <div className="spread">
          <select
            aria-label={"Stage for " + j.title}
            value={j.stage}
            onChange={(e) => put({ ...j, stage: e.target.value as Stage })}
          >
            {stages.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <button className="accent" onClick={() => go(j.id)}>
            {required.length
              ? found.length + "/" + required.length + " skills"
              : "Tailor"}{" "}
            <ArrowRight />
          </button>
        </div>
      </article>
    );
  }
  return (
    <>
      <header>
        <div className="frame">
          <a className="brand" href="#home">
            <svg viewBox="0 0 36 34" aria-hidden="true">
              <path
                fill="currentColor"
                d="M1 27 18 2h8L10 27zm14 0 11-17 9 17h-9l-2-5-3 5z"
              />
            </svg>
            ApplyPilot
          </a>
          <nav>
            {[
              ["applications", "Applications"],
              ["discover", "Discover"],
              ["resume", "Resume Studio"],
              ["follow", "Follow-ups"],
            ].map(([id, label]) => (
              <a
                key={id}
                href={"#" + id}
                aria-current={
                  (page || "#applications") === "#" + id ? "page" : undefined
                }
              >
                {label}
                {id === "follow" && due > 0 && <i>{due}</i>}
              </a>
            ))}
          </nav>
          {!account ? (
            <a className="accountLink" href="#login">
              Sign in
            </a>
          ) : (
            <button className="accountLink" onClick={() => configure(true)}>
              {account.username.slice(0, 12)}
            </button>
          )}
          <button
            className="settings"
            aria-label="Workspace settings"
            onClick={() => configure(true)}
          >
            <Settings2 />
          </button>
          <button className="primary" onClick={() => edit(empty())}>
            <Plus />
            Add job
          </button>
        </div>
      </header>
      <main className="frame">
        {account && sync.status !== "Saved" && sync.status !== "Saving…" && (
          <p role="alert">
            {sync.status} <button onClick={sync.flush}>Retry</button> ·{" "}
            <button onClick={() => configure(true)}>Backup</button>
          </p>
        )}
        {warning && (
          <p role="alert">
            {warning} <button onClick={() => configure(true)}>Backups</button>
          </p>
        )}
        {page === "#resume" ? (
          <Studio
            key={role?.id || "master"}
            space={space}
            role={role}
            change={change}
            go={go}
          />
        ) : page === "#discover" ? (
          <Discover save={edit} />
        ) : page === "#follow" ? (
          <>
            <h1>Follow-ups</h1>
            <p>
              Open a role to edit its date. Download a calendar event to set a
              reminder.
            </p>
            {!upcoming.length && (
              <button
                className="outline"
                onClick={() => (location.hash = "applications")}
              >
                Choose an application <ArrowRight />
              </button>
            )}
            {upcoming.map((j) => (
              <div className="line" key={j.id}>
                <button onClick={() => edit(j)}>
                  <span className={j.date <= today ? "danger" : ""}>
                    {j.date}
                  </span>
                  {j.company} · {j.title}
                </button>
                <button onClick={() => calendar(j)}>
                  <Download />
                  Calendar
                </button>
              </div>
            ))}
          </>
        ) : (
          <>
            <div className="spread heading">
              <h1>Applications</h1>
              {jobs.length > 0 && (
                <div className="actions">
                  <button aria-pressed={!closed} onClick={() => archive(false)}>
                    Active {jobs.filter((j) => j.stage !== "Closed").length}
                  </button>
                  <button aria-pressed={closed} onClick={() => archive(true)}>
                    Closed {jobs.filter((j) => j.stage === "Closed").length}
                  </button>
                </div>
              )}
            </div>
            {!jobs.length ? (
              <section className="welcome">
                <div>
                  <div className="eyebrow">GET STARTED</div>
                  <h2>
                    Which role is
                    <br />
                    <em>next?</em>
                  </h2>
                  <p>
                    Save a posting, check how your résumé fits and pick a date
                    to follow up.
                  </p>
                  <button className="primary" onClick={() => edit(empty())}>
                    Add your first job <ArrowRight />
                  </button>
                </div>
                <div className="shortcuts">
                  <a href="#discover">
                    <Compass />
                    <span>
                      Explore open roles
                      <small>Search a company’s job board</small>
                    </span>
                    <ArrowUpRight />
                  </a>
                  <a href="#resume">
                    <FileText />
                    <span>
                      Build your résumé
                      <small>Create a master copy for every role</small>
                    </span>
                    <ArrowUpRight />
                  </a>
                  <button onClick={() => configure(true)}>
                    <Download />
                    <span>
                      Restore a workspace
                      <small>Load an ApplyPilot backup</small>
                    </span>
                    <ArrowUpRight />
                  </button>
                </div>
              </section>
            ) : (
              <>
                <div className="spread tools">
                  <label>
                    <Search />
                    <input
                      type="search"
                      value={query}
                      placeholder="Search jobs, companies or notes"
                      onChange={(e) => search(e.target.value)}
                    />
                  </label>
                  {!closed && (
                    <button onClick={() => toggle(!list)}>
                      {list ? (
                        <>
                          <Columns3 />
                          Board
                        </>
                      ) : (
                        <>
                          <List />
                          List
                        </>
                      )}
                    </button>
                  )}
                </div>
                {!visible.length && <p>No matching applications.</p>}
                {list || closed ? (
                  <section className="list">{visible.map(card)}</section>
                ) : (
                  <div className="lanes">
                    {stages.slice(0, -1).map((s) => {
                      const group = visible.filter((j) => j.stage === s);
                      return (
                        <section
                          key={s}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            const j = jobs.find(
                              (r) =>
                                r.id ===
                                e.dataTransfer.getData(
                                  "application/x-applypilot",
                                ),
                            );
                            if (j) put({ ...j, stage: s });
                          }}
                        >
                          <h3>
                            {s} <span>{group.length}</span>
                            <button
                              aria-label={"Add to " + s}
                              onClick={() => edit({ ...empty(), stage: s })}
                            >
                              <Plus />
                            </button>
                          </h3>
                          {group.map(card)}
                          {!group.length && (
                            <button
                              className="slot"
                              onClick={() => edit({ ...empty(), stage: s })}
                            >
                              + Add job
                            </button>
                          )}
                        </section>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </>
        )}
        <footer>
          {account ? sync.status : "Browser storage only"} ·{" "}
          <button onClick={() => configure(true)}>Manage data</button>
        </footer>
      </main>
      {editing && (
        <Editor
          job={editing}
          existing={jobs.some((j) => j.id === editing.id)}
          close={() => edit(undefined)}
          onDelete={() => {
            if (confirm("Delete this job and its résumé copy?")) {
              change({
                ...space,
                jobs: jobs.filter((j) => j.id !== editing.id),
              });
              edit(undefined);
            }
          }}
          onSave={(j, studio) => {
            if (
              jobs.some(
                (r) =>
                  r.id !== j.id &&
                  r.title.toLowerCase() === j.title.toLowerCase() &&
                  r.company.toLowerCase() === j.company.toLowerCase(),
              ) &&
              !confirm("A similar job exists. Save anyway?")
            )
              return;
            change({
              ...space,
              jobs: jobs.some((r) => r.id === j.id)
                ? jobs.map((r) => (r.id === j.id ? j : r))
                : [j, ...jobs],
            });
            search("");
            archive(j.stage === "Closed");
            edit(undefined);
            if (studio) go(j.id);
            else location.hash = "applications";
          }}
        />
      )}
      {settings && (
        <Modal title="Workspace settings" close={() => configure(false)}>
          <div className="stack">
            {account ? (
              <>
                <div className="spread">
                  <b>
                    @{account.username} · {sync.status}
                  </b>
                  <button
                    className="outline"
                    disabled={busy}
                    onClick={() => end()}
                  >
                    Sign out
                  </button>
                </div>
                {err && <p role="alert">{err}</p>}
                {guest && (
                  <button
                    className="outline"
                    onClick={() => {
                      try {
                        const data = parseSpace(localStorage.getItem(key)!);
                        if (
                          confirm(
                            "Replace your account workspace with this browser’s guest workspace? The guest copy will remain on this device.",
                          )
                        )
                          change(data);
                      } catch {
                        alert("Unable to read guest data.");
                      }
                    }}
                  >
                    Import guest workspace
                  </button>
                )}
                <small>
                  Cloud workspace limit · 2 MB. Keep backups private.
                </small>
              </>
            ) : (
              <>
                <p>
                  Your jobs and drafts stay in this browser profile. Sign up for
                  a separate cloud workspace and import guest data from
                  settings.
                </p>
                <div className="actions">
                  <a className="primary" href="#signup">
                    Sign up
                  </a>
                  <a href="#login">Sign in</a>
                </div>
              </>
            )}
            <button
              className="outline"
              onClick={() =>
                download(
                  "ApplyPilot-" + day() + ".json",
                  JSON.stringify(space),
                  "application/json",
                )
              }
            >
              <Download />
              Download backup
            </button>
            <label>
              Restore a JSON backup
              <input
                type="file"
                accept=".json"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  try {
                    if (file.size > 5000000) throw Error();
                    const data = parseSpace(await file.text());
                    if (
                      confirm(
                        "Replace this workspace with " +
                          data.jobs.length +
                          " jobs and the saved résumé?",
                      )
                    ) {
                      change(data);
                      configure(false);
                      location.hash = "applications";
                    }
                  } catch {
                    alert("Choose a valid ApplyPilot backup under 5 MB.");
                  }
                }}
              />
            </label>
            <button
              className="danger"
              onClick={() => {
                if (
                  confirm(
                    "Permanently clear all jobs and résumés in this workspace?",
                  )
                ) {
                  change(fresh());
                  location.hash = "applications";
                  configure(false);
                }
              }}
            >
              Clear this workspace
            </button>
            {account && (
              <button
                disabled={busy}
                className="danger"
                onClick={() => end(true)}
              >
                Delete account
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}

function Root() {
  const [account, set] = useState<Account | null>(null);
  const [pending, check] = useState(true);
  const [offline, unavailable] = useState(false);
  const [route, view] = useState(location.hash);
  useEffect(() => {
    const nav = () => {
      view(location.hash);
      window.scrollTo(0, 0);
    };
    const restore = (e: PageTransitionEvent) => {
      if (e.persisted) location.reload();
    };
    window.addEventListener("hashchange", nav);
    window.addEventListener("pageshow", restore);
    request("session")
      .then((data) => {
        if (data) set(hydrate(data));
      })
      .catch(() => unavailable(true))
      .finally(() => check(false));
    return () => {
      window.removeEventListener("hashchange", nav);
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  function enter(user: Account | null) {
    set(user);
    unavailable(false);
    location.hash = user ? "applications" : "home";
  }
  const home = !route || route === "#home";
  if (home && !account) return <Home signed={false} />;
  if (pending) return <p className="loading">Opening workspace…</p>;
  if (!account && ["#signup", "#login", "#recover"].includes(route))
    return <Auth key={route} mode={route} enter={enter} />;
  return (
    <>
      {offline && (
        <div role="alert" className="offline">
          Account unavailable. Using this browser’s guest workspace.{" "}
          <button onClick={() => location.reload()}>Reconnect</button>
        </div>
      )}
      {home && <Home signed />}
      <div hidden={home}>
        <App
          key={account?.username ?? ""}
          account={account}
          exit={() => enter(null)}
        />
      </div>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Root />);
