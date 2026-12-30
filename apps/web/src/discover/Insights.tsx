import { useState } from "react";
import { ChartNoAxesColumn, SlidersHorizontal, X } from "lucide-react";
import { empty, summary, type Options, type demand } from "./demand";

export function Insights({
  value,
  update,
  stats,
  reset,
}: {
  value: Options;
  update: (q: Options) => void;
  stats: ReturnType<typeof demand>;
  reset: () => void;
}) {
  const [view, open] = useState("");
  const [gaps, only] = useState(false);
  const [limit, show] = useState(8);
  const rows = stats.rows.filter((r) => !gaps || !r.known);
  function set(patch: Partial<Options>) {
    update({ ...value, ...patch });
  }
  return (
    <section className="insights7">
      <div className="row wrap">
        <button
          className="connect"
          aria-expanded={view === "filters"}
          onClick={() => open(view === "filters" ? "" : "filters")}
        >
          <SlidersHorizontal />
          More filters
        </button>
        <button
          className="connect"
          aria-expanded={view === "demand"}
          onClick={() => open(view === "demand" ? "" : "demand")}
        >
          <ChartNoAxesColumn />
          Skill demand
        </button>
        <button
          className="link"
          onClick={() => {
            reset();
            update(empty);
            only(false);
          }}
        >
          Reset all
        </button>
        {summary(value) && (
          <button className="clear7" onClick={() => update(empty)}>
            {summary(value)}
            <X />
          </button>
        )}
      </div>
      {view === "filters" && (
        <div className="card filter7">
          <label>
            Location
            <input
              maxLength={100}
              placeholder="Pune, India…"
              value={value.city}
              onChange={(e) => set({ city: e.target.value })}
            />
          </label>
          <label>
            Work mode
            <select
              value={value.mode}
              onChange={(e) => set({ mode: e.target.value })}
            >
              <option value="">Any mode</option>
              <option>Hybrid</option>
              <option>Remote</option>
              <option>On-site</option>
            </select>
          </label>
          <label>
            Career stage
            <select
              value={value.stage}
              onChange={(e) => set({ stage: e.target.value })}
            >
              <option value="">Any career stage</option>
              <option>Internship</option>
              <option>Fresher</option>
            </select>
          </label>
          <label>
            Eligibility
            <select
              value={value.eligibility}
              onChange={(e) => set({ eligibility: e.target.value })}
            >
              <option value="">All checks</option>
              <option>Detected checks met</option>
              <option>Needs review</option>
              <option>Conflict</option>
            </select>
          </label>
          <label className="row">
            <input
              type="checkbox"
              checked={value.india}
              onChange={(e) => set({ india: e.target.checked })}
            />
            India locations only
          </label>
          <label>
            Posted within
            <select
              value={value.days}
              onChange={(e) => set({ days: Number(e.target.value) })}
            >
              <option value={0}>Any time</option>
              {[1, 3, 7, 14, 30, 90].map((n) => (
                <option value={n} key={n}>
                  {n} {n === 1 ? "day" : "days"}
                </option>
              ))}
            </select>
          </label>
          <label>
            Minimum match · {value.minimum}%
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={value.minimum}
              onChange={(e) => set({ minimum: Number(e.target.value) })}
            />
          </label>
          <label>
            Exclude terms
            <input
              value={value.exclude}
              maxLength={150}
              placeholder="Senior, lead"
              onChange={(e) => set({ exclude: e.target.value })}
            />
          </label>
          <label className="row">
            <input
              type="checkbox"
              checked={value.hide_saved}
              onChange={(e) => set({ hide_saved: e.target.checked })}
            />
            Hide tracked roles
          </label>
          <p>
            India uses location keywords. Career stage uses the title and
            explicit 0–2 year experience ranges. Detected checks cover only
            parsed conditions. Verify the original posting. Work mode uses
            labels in the title or location. Dates fall back to first seen.
            Exclusions match title, employer and location. Save these filters
            under Saved searches.
          </p>
        </div>
      )}
      {view === "demand" && (
        <div className="card trend7">
          <div className="row wrap between">
            <h2>
              Skills across {stats.total}{" "}
              {stats.total === 1 ? "listing" : "listings"}
            </h2>
            <label className="row">
              <input
                type="checkbox"
                checked={gaps}
                onChange={(e) => only(e.target.checked)}
              />
              Only gaps
            </label>
          </div>
          <p>
            Each posting counts once per skill, including alternatives. Select a
            skill to filter jobs. Counts use the other active filters.
          </p>
          {!rows.length && <p>No matching skills detected.</p>}
          {rows.slice(0, limit).map((r) => (
            <button
              className="bar7"
              key={r.name}
              aria-pressed={value.skill === r.name}
              onClick={() =>
                set({ skill: value.skill === r.name ? "" : r.name })
              }
            >
              <b>{r.name}</b>
              <span>
                <i style={{ width: (r.count / stats.total) * 100 + "%" }} />
              </span>
              <strong>{r.count}</strong>
              <em data-gap={!r.known}>{r.known ? "In profile" : "Gap"}</em>
            </button>
          ))}
          {limit < rows.length && (
            <button className="link" onClick={() => show(limit + 12)}>
              More skills
            </button>
          )}
          {value.skill && (
            <p>
              Practice prompt · Describe a situation where you chose{" "}
              {value.skill}, the alternative you considered and how you measured
              success.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
