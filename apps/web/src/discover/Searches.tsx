import { fit } from "./fit";
import { uniqueRoles } from "./feed";
import { refine, summary } from "./demand";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../profile";
import { type Job, type Rule, type Criteria } from "./models";
export const conflict = (job: Job) =>
  job.checks.some((c) => c.result === "Conflict");
export function matches(
  j: Job,
  {
    source,
    search,
    filter,
    group,
    ...options
  }: Omit<Criteria, "name" | "sort">,
) {
  if (
    group === "Reviewed" &&
    !j.ignored?.length &&
    (!j.preset || j.preset === "Balanced")
  )
    return false;
  if (group === "Grouped listings" && (j.copies ?? 1) < 2) return false;
  if (
    group === "Profile-only skills" &&
    !j.items.some((i) => i.profile.length && !i.resume.length)
  )
    return false;
  if (!refine(j, options)) return false;
  if (source && source !== j.token) return false;
  if (filter === "Possibly closed" ? !j.closed : j.closed) return false;
  if (
    (filter === "Required skills and checks met" && !fit(j).ready) ||
    (filter === "Unsaved" && j.saved) ||
    (filter === "Internships" && !/intern|trainee/i.test(j.title)) ||
    (filter === "No known conflicts" && conflict(j)) ||
    (filter === "70% or higher" && (j.score ?? 0) < 70)
  )
    return false;
  const terms = search.trim().toLowerCase();
  if (!terms) return true;
  const index = [
    j.title,
    j.company,
    j.location,
    ...j.items.flatMap((x) => x.options),
  ]
    .join(" ")
    .toLowerCase();
  return terms.split(/\s+/).every((term) => index.includes(term));
}
export function alerts(rule: Rule, jobs: Job[]) {
  const pool = rule.criteria.source
    ? uniqueRoles(jobs.filter((j) => j.token === rule.criteria.source))
    : uniqueRoles(jobs);
  return rule.enabled
    ? pool.filter(
        (j) =>
          j.id > rule.seen &&
          !j.saved &&
          !j.closed &&
          matches(j, rule.criteria),
      )
    : [];
}
export function Searches({
  current,
  rules,
  jobs,
  apply,
}: {
  current: Omit<Criteria, "name">;
  rules: Rule[];
  jobs: Job[];
  apply: (criteria: Criteria, after: number | null) => void;
}) {
  const [name, setName] = useState("");
  const cache = useQueryClient();
  const change = useMutation({
    mutationFn: ({ id, action }: { id?: number; action?: string }) =>
      id
        ? api("searches/" + id, { action, through: jobs[0]?.id ?? 0 })
        : api("searches", { ...current, name: name.trim() }),
    onSuccess: async () => {
      setName("");
      await cache.invalidateQueries({ queryKey: ["discover"] });
    },
  });
  return (
    <div className="sources">
      <p>
        Save the current filters and sort order. In-app alerts count newly
        imported, open roles you haven’t saved. Paused searches catch up when
        resumed.
      </p>
      <p>
        {[
          current.search,
          current.source,
          current.filter,
          current.sort,
          current.group,
          summary(current),
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <form
        className="fields"
        onSubmit={(e) => {
          e.preventDefault();
          change.mutate({});
        }}
      >
        <label>
          Search name
          <input
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button className="primary" disabled={change.isPending || !name.trim()}>
          Save search
        </button>
      </form>
      {change.error && <p role="alert">{change.error.message}</p>}
      {rules.map((r) => {
        const count = alerts(r, jobs).length;
        return (
          <section key={r.id}>
            <h3>{r.criteria.name}</h3>
            <p>
              {[
                r.criteria.search,
                r.criteria.source,
                r.criteria.filter,
                r.criteria.sort,
                r.criteria.group,
                summary(r.criteria),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <div className="row wrap">
              <button className="link" onClick={() => apply(r.criteria, null)}>
                Run search
              </button>
              {count > 0 && (
                <>
                  <button
                    className="link"
                    onClick={() => apply(r.criteria, r.seen)}
                  >
                    View {count} new
                  </button>
                  <button
                    disabled={change.isPending}
                    onClick={() => change.mutate({ id: r.id, action: "read" })}
                  >
                    Mark read
                  </button>
                </>
              )}
              <button
                disabled={change.isPending}
                onClick={() =>
                  change.mutate({
                    id: r.id,
                    action: r.enabled ? "pause" : "resume",
                  })
                }
              >
                {r.enabled ? "Pause" : "Resume"}
              </button>
              <button
                disabled={change.isPending}
                onClick={() => {
                  if (confirm("Remove this saved search?"))
                    change.mutate({ id: r.id, action: "remove" });
                }}
              >
                Remove
              </button>
            </div>
          </section>
        );
      })}
    </div>
  );
}
