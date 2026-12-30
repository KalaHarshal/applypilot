import { fit } from "./fit";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Bookmark } from "lucide-react";
import { api } from "../profile";
import { Explanation, percent } from "./Match";
import { type Job } from "./models";
export function Vacancy({ job }: { job: Job }) {
  const cache = useQueryClient();
  const detail = useQuery({
    queryKey: ["description", job.id, job.preview, job.revision],
    queryFn: () => api<{ description: string }>("discover/" + job.id),
    staleTime: 0,
  });
  const save = useMutation({
    mutationFn: () => api<{ id: number }>("discover/" + job.id + "/save", {}),
    onSuccess: () =>
      Promise.all(
        ["applications", "discover"].map((key) =>
          cache.invalidateQueries({ queryKey: [key] }),
        ),
      ),
  });
  const match = fit(job);
  const saved = job.saved ?? save.data?.id;
  return (
    <>
      <h3>{job.title}</h3>
      <p>
        {job.company} · {job.location || "Location unspecified"}
      </p>
      <div className="row wrap">
        {saved ? (
          <a
            className="link"
            href={"/#applications/" + saved}
            onClick={(e) => {
              e.preventDefault();
              window.location.hash = "applications/" + saved;
              window.location.reload();
            }}
          >
            Open saved card <ArrowUpRight />
          </a>
        ) : (
          <button
            className="primary"
            disabled={job.closed || save.isPending}
            onClick={() => save.mutate()}
          >
            <Bookmark />
            Save to board
          </button>
        )}
        {job.url && (
          <a
            className="link row"
            target="_blank"
            rel="noopener noreferrer"
            href={job.url}
          >
            {job.token.startsWith("remotive:")
              ? "View on Remotive"
              : "Original posting"}{" "}
            <ArrowUpRight />
          </a>
        )}
      </div>
      <section className="fit41">
        <b>
          {match.total
            ? match.covered +
              " of " +
              match.total +
              " required skill groups on your resume"
            : "No required skill groups detected"}
        </b>
        <p>
          {match.eligibility} · {job.checks.length} detected checks
        </p>
        {match.profileOnly.length > 0 && (
          <p>
            In your profile only · {match.profileOnly.join(", ")}. Review your
            project evidence before adding these.
          </p>
        )}
        {match.gaps.length > 0 && (
          <p>Missing from both · {match.gaps.join(", ")}</p>
        )}
        <small>
          One alternative per group is enough. Verify the posting before
          applying.
        </small>
      </section>
      {save.error && <p role="alert">{save.error.message}</p>}
      <details>
        <summary>Full job description</summary>
        <p className="jd">
          {detail.error
            ? "Unable to load posting"
            : detail.data?.description || "No text available yet"}
        </p>
      </details>
      <Explanation data={job} listing={job.id} />
    </>
  );
}
export function Comparison({ jobs }: { jobs: Job[] }) {
  const [ids, set] = useState(() => jobs.slice(0, 2).map((j) => j.id));
  const chosen = ids
    .map((id) => jobs.find((j) => j.id === id))
    .filter((j): j is Job => !!j);
  if (chosen.length !== 2) return <p>Results have changed. Reopen Compare.</p>;
  const summary = (j: Job, kind: string) =>
    j.items
      .filter((i) =>
        kind === "gap"
          ? !i.profile.length && !i.resume.length
          : i.profile.length && !i.resume.length,
      )
      .map((i) => i.options.join(" or "))
      .join(", ") || "None detected";
  const categories: [string, (job: Job) => string][] = [
    ["Location", (j) => j.location || "Unspecified"],
    ["Profile coverage", (j) => percent(j.score)],
    ["Resume coverage", (j) => percent(j.resume_score)],
    ["Missing evidence", (j) => summary(j, "gap")],
    ["In profile only", (j) => summary(j, "profile")],
    [
      "Eligibility",
      (j) =>
        j.checks.map((c) => c.result + " · " + c.quote).join(" · ") ||
        "Review listing",
    ],
  ];
  return (
    <div className="compare">
      <p>Choose two of the filtered roles to compare.</p>
      {chosen.map((j, index) => (
        <label key={index}>
          Role {index + 1}
          <select
            value={j.id}
            onChange={(e) =>
              set(
                ids.map((id, n) => (index === n ? Number(e.target.value) : id)),
              )
            }
          >
            {jobs.map((option) => (
              <option
                key={option.id}
                value={option.id}
                disabled={ids[1 - index] === option.id}
              >
                {option.company} · {option.title}
              </option>
            ))}
          </select>
        </label>
      ))}
      <div className="pair">
        {chosen.map((j) => (
          <strong key={j.id}>
            {j.company}
            <br />
            {j.title}
          </strong>
        ))}
      </div>
      {categories.map(([title, read]) => (
        <section key={title}>
          <h4>{title}</h4>
          <div className="pair">
            {chosen.map((j) => (
              <div key={j.id}>{read(j)}</div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
