import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../profile";
export type Match = {
  preset?: string;
  revision?: string;
  weights?: Record<string, number>;
  ignored?: {
    key: string;
    quote: string;
    options?: string[];
    field?: string;
  }[];
  score: number | null;
  resume_score: number | null;
  items: {
    key?: string;
    options: string[];
    group: string;
    quote: string;
    profile: string[];
    resume: string[];
  }[];
  checks: {
    key?: string;
    field: string;
    value: number | number[];
    result: string;
    quote: string;
    actual: number | null;
  }[];
};
export function percent(n: number | null) {
  return n === null ? "Unscored" : n + "%";
}
export function Explanation({
  data,
  listing,
}: {
  data: Match;
  listing?: number;
}) {
  const cache = useQueryClient();
  const change = useMutation({
    mutationFn: ({ action, value }: { action: string; value: string }) =>
      api("discover/" + listing + "/review", {
        revision: data.revision,
        action,
        value,
      }),
    onSuccess: () => cache.invalidateQueries({ queryKey: ["discover"] }),
    onError: () => cache.invalidateQueries({ queryKey: ["discover"] }),
  });
  const weights = data.weights ?? {
    Required: 50,
    Responsibilities: 30,
    Preferred: 20,
  };
  function button(key?: string, restore = false) {
    if (!listing || !key) return null;
    return (
      <button
        type="button"
        className="link"
        disabled={change.isPending}
        onClick={() =>
          change.mutate({ action: restore ? "restore" : "ignore", value: key })
        }
      >
        {restore ? "Restore requirement" : "Dismiss requirement"}
      </button>
    );
  }

  return (
    <section className="evidence">
      <div className="splitScore">
        <div>
          Profile coverage<strong>{percent(data.score)}</strong>
        </div>
        <div>
          Resume coverage<strong>{percent(data.resume_score)}</strong>
        </div>
      </div>
      {listing && (
        <div className="tune26">
          <label>
            Scoring for this role
            <select
              disabled={change.isPending}
              value={data.preset}
              onChange={(e) =>
                change.mutate({ action: "preset", value: e.target.value })
              }
            >
              <option>Balanced</option>
              <option>Core skills</option>
              <option>Day-to-day work</option>
            </select>
          </label>
          <p>
            Changes apply to this listing in Discover and recommendations. Your
            profile and résumé stay unchanged.
          </p>
          {change.error && <p role="alert">{change.error.message}</p>}
          {(!!data.ignored?.length || data.preset !== "Balanced") && (
            <button
              className="link"
              disabled={change.isPending}
              onClick={() => change.mutate({ action: "reset", value: "" })}
            >
              Reset this match
            </button>
          )}
        </div>
      )}
      <h3>How the score works</h3>
      {Object.entries(weights).map(([name, weight]) => {
        const items = data.items.filter((i) => i.group === name);
        const found = items.filter(
          (i) => i.profile.length || i.resume.length,
        ).length;
        return (
          <div className="weight26" key={name}>
            <span>
              {name} · {weight}%
            </span>
            <meter
              min={0}
              max={items.length || 1}
              value={found}
              aria-label={name + " covered"}
            />
            <strong>{items.length ? found + " / " + items.length : "—"}</strong>
          </div>
        );
      })}
      <p>
        Each row counts covered requirements in your profile or approved résumé.
        Empty groups are excluded and the remaining weights rescale to 100%.
        Eligibility affects ranking separately.
      </p>
      {!!data.ignored?.length && (
        <section className="ignored26">
          <h3>Dismissed ({data.ignored.length})</h3>
          {data.ignored.map((i) => (
            <div key={i.key}>
              <strong>{i.options?.join(" or ") ?? i.field}</strong>
              <p>“{i.quote}”</p>
              {button(i.key, true)}
            </div>
          ))}
        </section>
      )}
      <h3>Eligibility</h3>
      {!data.checks.length && (
        <p>No supported conditions detected. Check the full posting.</p>
      )}
      {data.checks.map((c) => (
        <p key={c.field}>
          <b className={c.result === "Conflict" ? "warn" : ""}>{c.result}</b> ·{" "}
          {c.quote}
          <br />
          Your{" "}
          {
            (
              {
                grad_year: "graduation year",
                cgpa: "CGPA",
                backlogs: "active backlogs",
                tenth: "class 10 marks (%)",
                twelfth: "class 12 marks (%)",
                notice: "notice period (days)",
                experience: "years of experience",
              } as Record<string, string>
            )[c.field]
          }{" "}
          · {c.actual ?? "Not entered"}
          <br />
          {button(c.key)}
        </p>
      ))}
      <h3>Requirement evidence</h3>
      {!data.items.length && <p>No recognized skills. No score calculated.</p>}
      {data.items.map((i, k) => (
        <details key={i.key ?? k}>
          <summary>
            <span>{i.options.join(" or ")}</span>{" "}
            <b className={i.resume.length || i.profile.length ? "yes" : "warn"}>
              {i.resume.length
                ? "Resume"
                : i.profile.length
                  ? "Profile only"
                  : "No evidence"}
            </b>
          </summary>
          <p>
            {i.group} · “{i.quote}”
          </p>
          {!!i.profile.length && <p>Manual skills · {i.profile.join(", ")}</p>}
          {!!i.resume.length && (
            <p>Approved resume skills · {i.resume.join(", ")}</p>
          )}
          {button(i.key)}
        </details>
      ))}
      <p>
        Expand a skill to check its source. The rule-based parser can miss
        conditions or include incidental mentions.
      </p>
    </section>
  );
}
export function Analyzer({ description = "" }: { description?: string }) {
  const [text, set] = useState(description);
  const analysis = useMutation({
    mutationFn: () => api<Match>("analyze", { text }),
  });
  return (
    <div className="evidence">
      {!description && (
        <textarea
          placeholder="Paste a job description"
          rows={8}
          maxLength={65000}
          value={text}
          onChange={(e) => {
            set(e.target.value);
            analysis.reset();
          }}
        />
      )}
      <button
        className="primary"
        disabled={!text.trim() || analysis.isPending}
        onClick={() => analysis.mutate()}
      >
        Analyze match
      </button>
      {analysis.error && <p role="alert">{analysis.error.message}</p>}
      {analysis.data && <Explanation data={analysis.data} />}
    </div>
  );
}
