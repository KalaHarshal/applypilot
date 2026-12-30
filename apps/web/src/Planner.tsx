import { useUnsavedGuard } from "./useUnsavedGuard";
import { Inbox } from "./Inbox";
import { Follow } from "./Follow";
import { Mail, CalendarClock } from "lucide-react";
import { Practice } from "./Practice";
import { Headphones } from "lucide-react";
import { useState } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import {
  CalendarPlus,
  ArrowUpRight,
  Bell,
  CalendarDays,
  BookOpen,
  Users,
  ChartNoAxesColumn,
  Clock3,
  Plus,
} from "lucide-react";
import { api } from "./profile";
import { Panel } from "./tracker/Panels";
import { useBoard, stamp, localDay, type Card } from "./tracker/data";

const kinds = ["Interview", "Reminder", "Contact", "Response"] as const;
type Kind = (typeof kinds)[number] | "Practice";
const tabs = [
  ["Agenda", CalendarDays],
  ["Journal", BookOpen],
  ["Contacts", Users],
  ["Analytics", ChartNoAxesColumn],
  ["Practice", Headphones],
  ["Inbox", Mail],
  ["Follow-ups", CalendarClock],
] as const;
type Entry = {
  id: number;
  version: number;
  kind: Kind;
  title: string;
  application_id: number;
  zone: string;
  status: string;
  starts: string | null;
  delivery: string;
  details: {
    duration: number;
    lead: number;
    email: boolean;
    notes: string;
    questions: string;
    outcome: string;
    role: string;
    phone: string;
    address: string | null;
    location: string;
  };
};
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
function localTime(s: string) {
  const date = new Date(s);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
type Metric = {
  profile: string;
  month: string;
  outcome: string;
  age: number;
  source: string;
  pdf: string;
  interview: boolean;
  response: boolean;
  offer: boolean;
  pending: boolean;
};
function Analytics() {
  const [days, period] = useState("all");
  const [exclude, toggle] = useState(false);
  const [group, by] = useState<
    "source" | "pdf" | "profile" | "month" | "outcome"
  >("source");
  const query = useQuery({
    queryKey: ["metrics", days, exclude],
    queryFn: () =>
      api<Metric[]>(
        "planner/metrics?days=" + days + "&exclude_recent=" + exclude,
      ),
    staleTime: 0,
  });
  const data = query.data ?? [];
  const groups = new Map<string, Metric[]>();
  for (const row of data) {
    const key = row[group];
    const rows = groups.get(key);
    if (rows) rows.push(row);
    else groups.set(key, [row]);
  }
  const interviews = data.filter((x) => x.interview);
  const offers = interviews.filter((x) => x.offer);
  const responses = data.filter((x) => x.response);
  const rate = (a: number, b: number) =>
    b ? Math.round((a * 100) / b) + "%" : "—";
  return (
    <div className="insights">
      <div className="row wrap between">
        <select
          aria-label="Submission window"
          value={days}
          onChange={(e) => period(e.target.value)}
        >
          <option value="all">All submissions</option>
          <option value="30">Last 30 days</option>
          <option value="90">Last 90 days</option>
        </select>
        <label className="row">
          <input
            type="checkbox"
            checked={exclude}
            onChange={(e) => toggle(e.target.checked)}
          />
          Exclude the last 7 days
        </label>
      </div>
      {query.error ? (
        <p role="alert">{query.error.message}</p>
      ) : query.isPending ? (
        <p>Loading…</p>
      ) : !data.length ? (
        <p>No submissions in this period.</p>
      ) : (
        <>
          <div className="stats">
            {[
              ["Response rate", rate(responses.length, data.length)],
              ["Interview rate", rate(interviews.length, data.length)],
              [
                "Offers after interview",
                rate(offers.length, interviews.length),
              ],
            ].map(([label, value]) => (
              <article key={label}>
                {label}
                <strong>{value}</strong>
              </article>
            ))}
          </div>
          <div className="card">
            <h2>Waiting for a reply</h2>
            <p>
              Active applications without a logged reply, grouped by time since
              submission.
            </p>
            {(
              [
                ["0–6 days", 0, 7],
                ["7–13 days", 7, 14],
                ["14–29 days", 14, 30],
                ["30+ days", 30, Infinity],
              ] as const
            ).map(([label, low, high]) => {
              const count = data.filter(
                (m) => m.pending && m.age >= low && m.age < high,
              ).length;
              return (
                <div key={label} className="funnel">
                  <span>{label}</span>
                  <div>
                    <div style={{ width: rate(count, data.length) }} />
                  </div>
                  <b>{count}</b>
                </div>
              );
            })}
            <p>Bar widths use all {data.length} submissions in this period.</p>
          </div>
          <div className="card">
            <h2>Application funnel</h2>
            {(
              [
                ["Submitted", data.length],
                ["Interviewed", interviews.length],
                ["Interviewed with offer", offers.length],
              ] as const
            ).map(([name, n]) => (
              <div className="funnel" key={name}>
                <span>{name}</span>
                <div>
                  <div style={{ width: rate(n, data.length) }} />
                </div>
                <b>{n}</b>
              </div>
            ))}
            <p>
              {data.filter((x) => x.pending).length} active without a recorded
              response · {responses.length} responses logged
            </p>
            <p>
              Counts use first submission dates and recorded stage history. Log
              a response for a personal reply. Skip automatic receipts. Skipped
              stages are never inferred.
            </p>
          </div>
          <div className="card">
            <div className="row between wrap">
              <h2>Breakdown</h2>
              <select
                aria-label="Group results by"
                value={group}
                onChange={(e) => by(e.target.value as typeof group)}
              >
                <option value="source">Job source</option>
                <option value="profile">Profile at submission</option>
                <option value="month">Submission month (UTC)</option>
                <option value="outcome">Current outcome</option>
                <option value="pdf">Submitted PDF hash</option>
              </select>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Group</th>
                  <th>Sent</th>
                  <th>Replies</th>
                  <th>Interviews</th>
                  <th>Offers</th>
                </tr>
              </thead>
              <tbody>
                {Array.from(groups)
                  .sort(([a], [b]) =>
                    group === "month" ? b.localeCompare(a) : a.localeCompare(b),
                  )
                  .map(([key, rows]) => {
                    return (
                      <tr key={key}>
                        <td>{key}</td>
                        <td>{rows.length}</td>
                        {(["response", "interview", "offer"] as const).map(
                          (k) => (
                            <td key={k}>
                              {rows.filter((d) => d[k]).length}{" "}
                              <small>
                                (
                                {rate(
                                  rows.filter((d) => d[k]).length,
                                  rows.length,
                                )}
                                )
                              </small>
                            </td>
                          ),
                        )}
                      </tr>
                    );
                  })}
              </tbody>
            </table>
            <p>
              Percentages use submissions in each row. A single submission can
              have several recorded milestones. Small samples cannot establish
              cause.
              {group === "pdf" &&
                " PDF groups use the first 12 characters of the submitted file’s SHA-256."}
              {group === "profile" &&
                " Versions identify the profile recorded when confirming a submission. The attached document may differ. Missing versions are grouped as Unrecorded."}
              {group === "outcome" &&
                " Active includes all cards outside Accepted, Declined, Rejected and Withdrawn."}
            </p>
          </div>
        </>
      )}
    </div>
  );
}
function Editor({
  jobs,
  row,
  initial,
  close,
  mail,
  job,
}: {
  jobs: Card[];
  row?: Entry;
  initial: Kind;
  close: () => void;
  mail: boolean;
  job: number;
}) {
  const [kind, change] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const guard = useUnsavedGuard(dirty);
  const timed = kind === "Interview" || kind === "Reminder";
  const d = row?.details;
  const cache = useQueryClient();
  const save = useMutation({
    mutationFn: (body: unknown) => api("planner", body),
    onSuccess: () => {
      for (const k of ["planner", "metrics", "application"])
        cache.invalidateQueries({ queryKey: [k] });
      close();
    },
  });
  return (
    <Panel
      title={row ? "Edit " + kind.toLowerCase() : "New entry"}
      close={close}
    >
      <form
        ref={guard}
        onChange={() => setDirty(true)}
        className="fields"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const field = (key: string) => String(form.get(key) ?? "").trim();
          const starts = timed ? new Date(field("starts")).toISOString() : null;
          save.mutate({
            id: row?.id,
            version: row?.version,
            application_id: Number(field("job")),
            kind,
            title: field("title"),
            zone,
            starts,
            status: field("status") || "Open",
            retry: field("retry") === "on",
            details: {
              duration: Number(field("duration")) || 45,
              lead: Number(field("lead")),
              email: field("email") === "on",
              location: field("location"),
              notes: field("notes"),
              questions:
                kind === "Practice" ? d?.questions : field("questions"),
              outcome: kind === "Practice" ? d?.outcome : field("outcome"),
              role: field("role"),
              address: field("address") || null,
              phone: field("phone"),
            },
          });
        }}
      >
        {!row && (
          <label>
            Entry type
            <select
              value={kind}
              onChange={(e) => change(e.target.value as Kind)}
            >
              {kinds.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          Application
          <select
            required
            name="job"
            defaultValue={row?.application_id || job || ""}
          >
            <option value="" disabled>
              Choose a tracked job
            </option>
            {jobs
              .filter((j) => !row || row.application_id === j.id)
              .map((j) => (
                <option key={j.id} value={j.id}>
                  {j.company} · {j.title}
                </option>
              ))}
          </select>
        </label>
        <label>
          {kind === "Contact"
            ? "Contact name"
            : kind === "Interview"
              ? "Round name"
              : "Title"}
          <input
            name="title"
            required
            maxLength={140}
            defaultValue={row?.title}
          />
        </label>
        {timed && (
          <>
            <label>
              Starts · {zone}
              <input
                type="datetime-local"
                name="starts"
                required
                defaultValue={row?.starts ? localTime(row.starts) : ""}
              />
            </label>
            {kind === "Interview" && (
              <>
                <label>
                  Duration in minutes
                  <input
                    name="duration"
                    type="number"
                    min={5}
                    max={480}
                    required
                    defaultValue={d?.duration ?? 45}
                  />
                </label>
                <label>
                  Venue or meeting link
                  <input
                    name="location"
                    maxLength={500}
                    defaultValue={d?.location}
                  />
                </label>
                <label>
                  Questions & preparation
                  <textarea
                    name="questions"
                    rows={4}
                    defaultValue={d?.questions}
                  />
                </label>
                <label>
                  Outcome & next steps
                  <textarea name="outcome" defaultValue={d?.outcome} />
                </label>
              </>
            )}
            <label className="row">
              <input
                type="checkbox"
                name="email"
                disabled={!mail && !d?.email}
                defaultChecked={d?.email}
              />
              Email me a reminder
            </label>
            {mail || d?.email ? (
              <label>
                Minutes before start
                <input
                  name="lead"
                  type="number"
                  min={0}
                  max={10080}
                  defaultValue={d?.lead ?? (kind === "Interview" ? 30 : 0)}
                />
              </label>
            ) : (
              <p>
                Email is off. Configure your personal inbox in .env to enable
                it.
              </p>
            )}
            {row && ["Failed", "Review"].includes(row.delivery) && (
              <label className="row">
                <input type="checkbox" name="retry" />
                Retry delivery after checking my inbox for duplicates
              </label>
            )}
          </>
        )}
        {kind === "Contact" && (
          <>
            <label>
              Role or referral relationship
              <input name="role" defaultValue={d?.role} />
            </label>
            <label>
              Email address
              <input
                type="email"
                name="address"
                defaultValue={d?.address ?? ""}
              />
            </label>
            <label>
              Phone
              <input name="phone" defaultValue={d?.phone} />
            </label>
          </>
        )}
        {kind === "Response" && (
          <p>
            Record a substantive employer reply here. Multiple replies count
            once per application.
          </p>
        )}
        <label>
          Private notes
          <textarea rows={3} name="notes" defaultValue={d?.notes} />
        </label>
        {row && (
          <label>
            Status
            <select name="status" defaultValue={row.status}>
              <option>Open</option>
              <option>Done</option>
              <option>Cancelled</option>
            </select>
          </label>
        )}
        {save.error && <p role="alert">{save.error.message}</p>}
        <button disabled={save.isPending} className="primary">
          Save entry
        </button>
      </form>
    </Panel>
  );
}
export function Planner() {
  const board = useBoard();
  const jobs = board.data ?? [];
  const query = useQuery({
    queryKey: ["planner"],
    queryFn: () => api<{ entries: Entry[]; mail: boolean }>("planner"),
    refetchInterval: 20000,
    staleTime: 0,
  });
  const [tab, setTab] = useState(location.hash === "#practice" ? 4 : 0);
  const [job, pick] = useState(Number(location.hash.split("/")[1]) || 0);
  const [editor, edit] = useState<{ kind: Kind; row?: Entry } | null>(null);
  const [archived, show] = useState(false);
  const items = (query.data?.entries ?? []).filter(
    (x) => !job || x.application_id === job,
  );
  const open = items.filter((x) => x.status === "Open" && x.starts);
  const visible = items.filter(
    (x) =>
      (archived || x.status !== "Cancelled") &&
      (tab === 0
        ? x.starts && (archived || x.status === "Open")
        : tab === 1
          ? x.kind === "Interview" ||
            x.kind === "Response" ||
            x.kind === "Practice"
          : x.kind === "Contact"),
  );
  const follow = jobs
    .filter((j) => j.follow_up && (!job || j.id === job))
    .sort((a, b) => a.follow_up!.localeCompare(b.follow_up!));
  const now = Date.now();
  const due =
    open.filter((x) => Date.parse(x.starts!) <= now).length +
    follow.filter((j) => j.follow_up! <= localDay()).length;
  const label = (id: number) =>
    jobs.find((j) => j.id === id)?.company ?? "Application";
  return (
    <div className="planner">
      <div className="row between wrap">
        <h1>Planner</h1>
        {tab < 4 && (
          <button
            className="primary"
            disabled={!jobs.length}
            onClick={() =>
              edit({
                kind:
                  tab === 2 ? "Contact" : tab === 1 ? "Response" : "Interview",
              })
            }
          >
            <Plus />
            New entry
          </button>
        )}
      </div>
      <div className="planTabs">
        {tabs.map(([name, Icon], i) => (
          <button key={name} aria-pressed={tab === i} onClick={() => setTab(i)}>
            <Icon />
            {name}
          </button>
        ))}
      </div>
      {(board.error || query.error) && (
        <p role="alert">Could not refresh planner. Check your connection.</p>
      )}
      {tab === 5 ? (
        <Inbox jobs={jobs} />
      ) : tab === 6 ? (
        <Follow
          jobs={jobs}
          replied={
            new Set(
              (query.data?.entries ?? [])
                .filter(
                  (e) => e.kind === "Response" && e.status !== "Cancelled",
                )
                .map((e) => e.application_id),
            )
          }
          practice={(id) => {
            pick(id);
            setTab(4);
          }}
        />
      ) : tab === 4 ? (
        <Practice
          jobs={jobs}
          job={job}
          select={pick}
          journal={() => setTab(1)}
        />
      ) : tab === 3 ? (
        <Analytics />
      ) : (
        <>
          <div className="row wrap between">
            <select
              aria-label="Filter application"
              value={job}
              onChange={(e) => pick(Number(e.target.value))}
            >
              <option value={0}>All applications</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.company} · {j.title}
                </option>
              ))}
            </select>
            <label className="row">
              <input
                type="checkbox"
                checked={archived}
                onChange={(e) => show(e.target.checked)}
              />
              Include archived
            </label>
          </div>
          {tab === 0 && (
            <div className="stats">
              {[
                ["Due now", due],
                [
                  "Open interviews",
                  open.filter((x) => x.kind === "Interview").length,
                ],
                ["Board follow-ups", follow.length],
              ].map(([name, n]) => (
                <article key={name}>
                  {name}
                  <strong>{n}</strong>
                </article>
              ))}
            </div>
          )}
          <div className="agenda">
            <section className="card">
              <h2>
                {
                  [
                    "Schedule",
                    "Interview journal & replies",
                    "Recruiters & referrals",
                  ][tab]
                }
              </h2>
              {!visible.length && (
                <p>
                  {!jobs.length
                    ? "Save an application to start planning."
                    : "No matching entries. Use New entry to add one."}
                </p>
              )}
              {visible.map((x) => (
                <article key={x.id} className="planItem">
                  <div className="row between wrap">
                    <span className="tag">{x.kind}</span>
                    <span>
                      {x.status}
                      {x.delivery !== "Off" && " · Email " + x.delivery}
                    </span>
                  </div>
                  <h3>{x.title}</h3>
                  <a
                    className="link"
                    target="_blank"
                    rel="noopener"
                    href={"#applications/" + x.application_id}
                  >
                    {label(x.application_id)} <ArrowUpRight />
                  </a>
                  {x.starts && (
                    <p className="row">
                      <Clock3 />
                      {stamp(x.starts)}{" "}
                      {x.kind === "Interview" &&
                        " · " + x.details.duration + " min"}
                    </p>
                  )}
                  {[
                    x.details.location,
                    x.details.role,
                    x.details.address,
                    x.details.phone,
                    x.details.questions,
                    x.details.outcome,
                    x.details.notes,
                  ]
                    .filter(Boolean)
                    .map((s, i) => (
                      <p key={i}>{s}</p>
                    ))}
                  <div className="row wrap">
                    <button
                      className="link"
                      onClick={() => edit({ kind: x.kind, row: x })}
                    >
                      Edit {x.kind.toLowerCase()}
                    </button>
                    {x.starts && x.status !== "Cancelled" && (
                      <a
                        className="row link"
                        download
                        href={"/api/v1/planner/" + x.id + "/calendar"}
                      >
                        <CalendarPlus />
                        Calendar file
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </section>
            <section className="card">
              <h2>Board follow-ups</h2>
              <p>Open a card to change or clear its date.</p>
              {!follow.length && <p>No follow-ups planned.</p>}
              {follow.map((j) => (
                <a
                  className="boardDate"
                  href={"#applications/" + j.id}
                  target="_blank"
                  rel="noopener"
                  key={j.id}
                >
                  <b>{j.company}</b>
                  <span className={j.follow_up! <= localDay() ? "late" : ""}>
                    {j.follow_up}
                  </span>
                </a>
              ))}
              <p className="row">
                <Bell />
                Self-mail {query.data?.mail ? "configured" : "off"}
              </p>
              <button
                className="link"
                disabled={!jobs.length}
                onClick={() => edit({ kind: "Reminder" })}
              >
                Schedule a reminder
              </button>
            </section>
          </div>
        </>
      )}
      {editor && (
        <Editor
          jobs={jobs}
          initial={editor.kind}
          row={editor.row}
          job={job}
          close={() => edit(null)}
          mail={!!query.data?.mail}
        />
      )}
    </div>
  );
}
