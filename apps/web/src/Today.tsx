import { fit } from "./discover/fit";
import { useEffect, useState, useMemo } from "react";
import { useFeed } from "./discover/feed";
import { ArrowUpRight, SlidersHorizontal } from "lucide-react";

import { useBoard } from "./tracker/data";
import { activity, picks } from "./today";

import { signals } from "./discover/signals";
import { percent } from "./discover/Match";
import "./today.css";
export function initial(key: string) {
  try {
    const n = Number(localStorage.getItem(key));
    if (Number.isInteger(n) && n >= 1 && n <= 50) return n;
  } catch {}
  return 3;
}
export function Today({
  mode,
  go,
  open,
}: {
  mode: string;
  go: (n: number) => void;
  open: (id: number) => void;
}) {
  const key = "applypilot.daily." + mode;
  const [goal, save] = useState(() => initial(key));
  const [edit, toggle] = useState(false);
  const [temp, temporary] = useState(false);
  const [now, refresh] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => refresh(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);
  const board = useBoard();
  const feed = useFeed();
  const data = feed.data;
  const jobs = useMemo(
    () => (data ? picks(data.jobs, data.preferences) : []),
    [data],
  );
  const days = activity(board.data || [], now);
  const total = days.reduce((sum, x) => sum + x.count, 0);
  const activeDays = days.filter((d) => d.count > 0).length;
  const count = days[6].count;
  const max = Math.max(...days.map((d) => d.count), goal);
  return (
    <section className="todayGrid">
      <article className="daily">
        <div className="row between">
          <b>Daily applications</b>
          <button
            aria-label="Edit daily target"
            aria-expanded={edit}
            onClick={() => toggle(!edit)}
          >
            <SlidersHorizontal size={18} />
            Target
          </button>
        </div>
        {edit && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const value = Number(new FormData(e.currentTarget).get("goal"));
              if (!Number.isInteger(value) || value < 1 || value > 50) return;
              save(value);
              try {
                localStorage.setItem(key, String(value));
              } catch {
                temporary(true);
              }
              toggle(false);
            }}
          >
            <label>
              Daily target
              <input
                name="goal"
                type="number"
                min="1"
                max="50"
                required
                defaultValue={goal}
              />
            </label>
            <button>Save target</button>
          </form>
        )}
        {temp && (
          <small>Storage unavailable. Target applies to this visit.</small>
        )}
        {!board.data ? (
          <p>{board.error ? "Activity unavailable" : "Checking board…"}</p>
        ) : (
          <>
            <div className="goalNumber">
              {count}
              <span> / {goal}</span>
              <small>
                {count >= goal ? "Goal reached" : goal - count + " to go"}
              </small>
            </div>
            <div className="week" aria-label="Applications over seven days">
              {days.map((d) => (
                <div
                  key={d.key}
                  title={d.key + " · " + d.count + " applications"}
                >
                  <b>{d.count}</b>
                  <div>
                    <i style={{ height: (d.count / max) * 100 + "%" }} />
                  </div>
                  <small>{d.label}</small>
                </div>
              ))}
            </div>
            <button className="weekLink" onClick={() => go(4)}>
              {total} in 7 days · {activeDays} active{" "}
              {activeDays === 1 ? "day" : "days"} <ArrowUpRight size={17} />
            </button>
          </>
        )}
      </article>
      <article className="picks">
        <div className="row between">
          <h2>Roles to review</h2>
          <button className="link" onClick={() => go(5)}>
            Discover all <ArrowUpRight size={16} />
          </button>
        </div>
        {jobs.map((job) => (
          <button key={job.id} className="pick" onClick={() => open(job.id)}>
            <span className="monogram">{job.company.slice(0, 1)}</span>
            <span>
              <strong>{job.title}</strong>
              <span>
                {job.company} · {job.location || "Check location"}
              </span>
              <small>
                {job.token === "demo"
                  ? "Sample · "
                  : job.token.startsWith("remotive:")
                    ? "Remotive · "
                    : ""}
                {[
                  ...signals(job, data?.preferences),
                  fit(job).ready ? "Required skills and checks met" : "",
                ]
                  .filter(Boolean)
                  .join(" · ") || "Review requirements"}
              </small>
            </span>
            <b>{percent(job.score)}</b>
          </button>
        ))}
        {!jobs.length && (
          <p>
            {feed.error
              ? "Could not load recommendations. Open Discover to retry."
              : !data
                ? "Checking active listings…"
                : !data.boards.some((b) => b.enabled)
                  ? "Follow an employer or the Remotive software feed in Discover to get started."
                  : "No unsaved openings without a known conflict. Check all listings in Discover."}
          </p>
        )}
        <small className="pickNote">
          Ranked by skills and preferences. Verify eligibility in the posting.
        </small>
      </article>
    </section>
  );
}
