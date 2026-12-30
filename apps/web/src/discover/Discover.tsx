import { fit } from "./fit";
import { checkStatus, careerStage } from "./placement";
import { useFeed, uniqueRoles } from "./feed";
import { rankJobs } from "../today";
import { signals } from "./signals";
import { Insights } from "./Insights";
import { empty, refine, demand } from "./demand";
import { useState, useMemo, useDeferredValue } from "react";
import {
  ArrowUpRight,
  Bell,
  Columns2,
  Search,
  RefreshCw,
  Plus,
  Building2,
  FileSearch,
} from "lucide-react";
import { Panel } from "../tracker/Panels";
import { Analyzer, percent } from "./Match";
import { conflict, alerts, matches, Searches } from "./Searches";
import { Watchlist } from "./Watchlist";
import { Vacancy, Comparison } from "./Vacancy";
import "./discover.css";
export type { Job, Feed } from "./models";
const date = (value: string) =>
  new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
export function Discover({
  profile,
  initial,
}: {
  initial: number | null;
  profile: () => void;
}) {
  const feed = useFeed();
  const [panel, show] = useState<
    "searches" | "watch" | "analysis" | "compare" | number | null
  >(initial);
  const [search, set] = useState("");
  const [source, select] = useState("");
  const [sort, order] = useState("Recommended");
  const [filter, choose] = useState("All open");
  const jobs = feed.data?.jobs ?? [];
  const boards = feed.data?.boards ?? [];
  const selected = feed.data?.all.find((j) => j.id === panel);
  const [after, onlyNew] = useState<number | null>(null);
  const rules = feed.data?.rules ?? [];
  const [options, update] = useState(empty);
  const [position, move] = useState({ filters: "", page: 0 });
  const [group, groupBy] = useState("All roles");
  const [perPage, resize] = useState(24);
  const filters = JSON.stringify([
    source,
    search,
    sort,
    filter,
    options,
    after,
    group,
    perPage,
  ]);

  const term = useDeferredValue(search);
  const unread = useMemo(
    () =>
      new Set(
        rules.flatMap((r) =>
          alerts(r, feed.data?.all ?? jobs).map((j) => j.id),
        ),
      ).size,
    [rules, jobs, feed.data],
  );
  const preferences = feed.data?.preferences;
  const { stats, visible } = useMemo(() => {
    const pool = source
      ? uniqueRoles((feed.data?.all ?? []).filter((j) => j.token === source))
      : jobs;
    const subset = pool.filter(
      (j) =>
        matches(j, {
          source,
          search: term,
          filter,
          ...options,
          group,
          skill: "",
        }) &&
        (after === null || (j.id > after && !j.saved && !j.closed)),
    );
    const stats = demand(subset);
    const visible = subset.filter((j) => refine(j, { skill: options.skill }));
    return { stats, visible: rankJobs(visible, preferences, sort) };
  }, [
    jobs,
    source,
    term,
    filter,
    options,
    sort,
    after,
    preferences,
    group,
    feed.data,
  ]);
  const pages = Math.max(1, Math.ceil(visible.length / perPage));
  const page =
    filters === position.filters ? Math.min(pages - 1, position.page) : 0;
  function jump(next: number) {
    move({ filters, page: next });
    document.getElementById("results26")?.focus();
  }

  return (
    <div className="discovery">
      <div className="row between wrap">
        <h1>Discover jobs</h1>
        <button className="connect" onClick={() => show("searches")}>
          <Bell />
          Saved searches {unread > 0 && " · " + unread + " new"}
        </button>
        <div className="row wrap">
          <button
            className="connect"
            disabled={visible.length < 2}
            onClick={() => show("compare")}
          >
            <Columns2 />
            Compare
          </button>
          <button className="connect" onClick={() => show("analysis")}>
            <FileSearch />
            Analyze text
          </button>
          <button className="primary" onClick={() => show("watch")}>
            <Building2 />
            Watchlist
          </button>
        </div>
      </div>
      <p>
        {sort === "Newest"
          ? "Sorted by publication date, or first seen if unavailable."
          : sort === "Resume fit"
            ? "Ranks by the share of required skill groups found in your resume. Passing checks break ties. Conflicts come last."
            : sort === "Recommended"
              ? "Each profile signal adds 10 points. Covering all detected required skills in your resume and passing the detected checks adds another 10. Conflicts come last. Coverage stays separate."
              : "Ranked by your skills, with detected eligibility conflicts last."}{" "}
        <button className="link" onClick={profile}>
          Update resume & profile <ArrowUpRight />
        </button>
      </p>
      {after !== null && (
        <button className="link" onClick={() => onlyNew(null)}>
          New matches only · Show all results
        </button>
      )}
      <div className="row wrap placement29">
        <strong>India</strong>
        {["Internship", "Fresher"].map((stage) => {
          const active = options.india && options.stage === stage;
          return (
            <button
              key={stage}
              className="connect"
              aria-pressed={active}
              onClick={() =>
                update({
                  ...options,
                  india: !active,
                  stage: active ? "" : stage,
                })
              }
            >
              {stage === "Internship"
                ? "Internships in India"
                : "Fresher roles in India"}
            </button>
          );
        })}
      </div>
      <div className="filters">
        <label>
          <Search />
          <input
            type="search"
            maxLength={300}
            aria-label="Search vacancies"
            placeholder="Role, skill, company or city"
            value={search}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <select
          aria-label="Employer"
          value={source}
          onChange={(e) => {
            select(e.target.value);
            if (group === "Grouped listings") groupBy("All roles");
          }}
        >
          <option value="">All sources</option>
          {boards
            .filter((b) => b.enabled)
            .map((b) => (
              <option key={b.token} value={b.token}>
                {b.company}
              </option>
            ))}
        </select>
        <select
          aria-label="Filter"
          value={filter}
          onChange={(e) => choose(e.target.value)}
        >
          {[
            "All open",
            "Unsaved",
            "Internships",
            "No known conflicts",
            "70% or higher",
            "Required skills and checks met",
            "Possibly closed",
          ].map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
        <select
          aria-label="Order"
          value={sort}
          onChange={(e) => order(e.target.value)}
        >
          <option>Recommended</option>
          <option>Best match</option>
          <option>Resume fit</option>
          <option>Newest</option>
        </select>
      </div>
      {filter === "Required skills and checks met" && (
        <p role="status">
          Shows open roles with at least one detected required skill group and
          one eligibility check. Every required group must appear in your resume
          and every check must pass. Review the original posting for other
          requirements.
        </p>
      )}
      <div className="row wrap roleTools">
        <label>
          Show{" "}
          <select value={group} onChange={(e) => groupBy(e.target.value)}>
            <option>All roles</option>
            <option>Reviewed</option>
            <option>Profile-only skills</option>
            {!source && <option>Grouped listings</option>}
          </select>
        </label>
        <label>
          Per page{" "}
          <select
            value={perPage}
            onChange={(e) => resize(Number(e.target.value))}
          >
            {[12, 24, 48].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        {!source && feed.data && feed.data.all.length > jobs.length && (
          <small>
            {feed.data.all.length - jobs.length} duplicate listings grouped
          </small>
        )}
      </div>
      <Insights
        value={options}
        update={update}
        stats={stats}
        reset={() => {
          set("");
          select("");
          choose("All open");
          order("Recommended");
          onlyNew(null);
          groupBy("All roles");
        }}
      />
      {boards.some((b) => b.enabled && b.error) && (
        <p role="alert">
          A source failed to refresh. Cached jobs are still visible. Check
          Watchlist for details.
        </p>
      )}
      <div className="row between results">
        <strong>
          <span id="results26" tabIndex={-1} aria-live="polite">
            {visible.length} {visible.length === 1 ? "role" : "roles"}
            {feed.hasNextPage && !feed.error ? " · Loading more listings…" : ""}
          </span>
        </strong>
        <button className="link" onClick={() => feed.refetch()}>
          <RefreshCw />
          Reload results
        </button>
      </div>
      {feed.checkFailed && !feed.error && (
        <p role="status">
          Couldn’t check for updates. Use Reload results to refresh now.
        </p>
      )}
      {feed.error && feed.data && (
        <p role="alert">
          Some results could not be refreshed. Showing cached listings.{" "}
          <button
            className="link"
            onClick={() =>
              feed.isFetchNextPageError ? feed.fetchNextPage() : feed.refetch()
            }
          >
            Retry
          </button>
        </p>
      )}
      {feed.isPending ? (
        <p>Loading opportunities…</p>
      ) : feed.error && !feed.data ? (
        <p role="alert">{feed.error.message}</p>
      ) : visible.length === 0 ? (
        <section className="card">
          <h2>
            {jobs.length ? "No matching roles" : "Choose your first employer"}
          </h2>
          <p>Adjust the filters or add a company board.</p>
          <button className="primary" onClick={() => show("watch")}>
            <Plus />
            Manage watchlist
          </button>
        </section>
      ) : (
        <div className="vacancies">
          {visible.slice(page * perPage, (page + 1) * perPage).map((j) => {
            const match = fit(j);
            const missing = j.items.filter(
              (i) => !i.profile.length && !i.resume.length,
            );
            return (
              <button className="vacancy" key={j.id} onClick={() => show(j.id)}>
                <span className="row between">
                  <span className="company">
                    <b className={"logo tint" + (j.company.charCodeAt(0) % 5)}>
                      {j.company[0]}
                    </b>
                    {j.company}
                    {j.token.startsWith("remotive:") ? " · Remotive" : ""}
                  </span>
                  <span className="coverage">{percent(j.score)}</span>
                </span>
                <strong>{j.title}</strong>
                {(j.copies ?? 0) > 1 && (
                  <small>
                    {j.copies} listings · grouped by role, company and link
                  </small>
                )}
                <span>{j.location || "Location unspecified"}</span>
                {sort === "Resume fit" && (
                  <small>
                    {match.total
                      ? "Required groups on resume · " +
                        match.covered +
                        "/" +
                        match.total
                      : "No required groups detected"}
                  </small>
                )}
                {(careerStage(j) ||
                  options.eligibility ||
                  sort === "Resume fit") && (
                  <small>
                    {[careerStage(j), checkStatus(j)]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                )}
                <span className="tokens">
                  {j.items.slice(0, 4).map((i, k) => (
                    <span
                      className={
                        i.profile.length || i.resume.length ? "known" : ""
                      }
                      key={k}
                    >
                      {i.options.join(" / ")}
                    </span>
                  ))}
                </span>
                <span className={conflict(j) ? "warn" : ""}>
                  {j.closed
                    ? "Possibly closed"
                    : conflict(j)
                      ? "Eligibility conflict"
                      : j.items.length
                        ? missing.length +
                          (missing.length === 1 ? " gap · " : " gaps · ") +
                          j.items.length +
                          (j.items.length === 1
                            ? " requirement"
                            : " requirements")
                        : "Review posting"}
                </span>
                {sort === "Recommended" && (
                  <small>
                    {[
                      ...signals(j, preferences),
                      match.ready ? "Required skills and checks met" : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                )}
                <span className="row between footerLabel">
                  {j.token === "demo"
                    ? "Sample vacancy"
                    : (j.published ? "Published " : "First seen ") +
                      date(j.published || j.first_seen)}
                  {j.saved ? <b>Saved ✓</b> : <ArrowUpRight />}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {pages > 1 && (
        <div
          role="navigation"
          aria-label="Job pages"
          className="row wrap pager26"
        >
          <button
            className="connect"
            disabled={!page}
            onClick={() => jump(page - 1)}
          >
            Previous
          </button>
          <span aria-live="polite">
            Page {page + 1} of {pages}
          </span>
          <button
            className="connect"
            disabled={page + 1 >= pages}
            onClick={() => jump(page + 1)}
          >
            Next page
          </button>
        </div>
      )}
      {panel !== null && (
        <Panel
          title={
            panel === "searches"
              ? "Saved searches & alerts"
              : panel === "compare"
                ? "Compare roles"
                : panel === "watch"
                  ? "Company watchlist"
                  : panel === "analysis"
                    ? "Analyze a job"
                    : "Match details"
          }
          close={() => show(null)}
        >
          {panel === "searches" ? (
            <Searches
              current={{ search, source, filter, sort, group, ...options }}
              rules={rules}
              jobs={feed.data?.all ?? jobs}
              apply={(c, n) => {
                const {
                  search,
                  source,
                  filter,
                  sort,
                  group,
                  name: _,
                  ...next
                } = c;
                update({ ...empty, ...next });
                groupBy(group ?? "All roles");
                set(search);
                select(source);
                choose(filter);
                order(sort);
                onlyNew(n);
                show(null);
              }}
            />
          ) : panel === "compare" ? (
            <Comparison jobs={visible} />
          ) : panel === "watch" ? (
            <Watchlist boards={boards} />
          ) : panel === "analysis" ? (
            <Analyzer />
          ) : selected ? (
            <Vacancy job={selected} />
          ) : (
            <p>
              {feed.hasNextPage || feed.isPending
                ? "Loading listing…"
                : "Listing unavailable"}
            </p>
          )}
        </Panel>
      )}
    </div>
  );
}
