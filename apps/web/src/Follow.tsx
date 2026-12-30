import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "./profile";
import { localDay, type Card } from "./tracker/data";
import { waiting, draft } from "./follow";
function FollowCard({ job, practice }: { job: Card; practice: () => void }) {
  const cache = useQueryClient();
  const [date, setDate] = useState(job.follow_up ?? "");
  const [text, write] = useState(() => draft(job));
  const [notice, set] = useState("");
  const update = useMutation({
    mutationFn: (value: string | null) =>
      api("applications/" + job.id, {
        version: job.version,
        stage: job.stage,
        notes: job.notes,
        follow_up: value,
      }),
    onSuccess: async () => {
      await Promise.all(
        ["applications", "details"].map((key) =>
          cache.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
  });
  return (
    <div className="reviewMail">
      <div className="row wrap">
        <label>
          Follow-up date
          <input
            type="date"
            value={date}
            min={localDay()}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <button
          className="connect"
          disabled={
            !date ||
            date < localDay() ||
            date === job.follow_up ||
            update.isPending
          }
          onClick={() => update.mutate(date)}
        >
          Save date
        </button>
        {job.follow_up && (
          <button
            className="link"
            disabled={update.isPending}
            onClick={() => update.mutate(null)}
          >
            Clear date
          </button>
        )}
        <button className="link" onClick={practice}>
          Practice for this job
        </button>
      </div>
      {update.error && <p role="alert">{update.error.message}</p>}
      {job.applied_at && (
        <>
          <label>
            Follow-up draft
            <textarea
              value={text}
              rows={5}
              onChange={(e) => {
                write(e.target.value);
                set("");
              }}
            />
          </label>
          <div className="row wrap">
            <button
              className="link"
              disabled={!text.trim()}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(text);
                  set("Copied");
                } catch {
                  set("Select the text and copy manually.");
                }
              }}
            >
              Copy draft
            </button>
            <small role="status">
              {notice || "Edit before copying. Nothing is sent."}
            </small>
          </div>
        </>
      )}
    </div>
  );
}
export function Follow({
  jobs,
  replied,
  practice,
}: {
  jobs: Card[];
  replied: Set<number>;
  practice: (id: number) => void;
}) {
  const rows = waiting(jobs, replied);
  const [all, show] = useState(false);
  const list = all ? rows : rows.filter((r) => r.priority < 2);
  return (
    <section>
      <h2>Follow-up queue</h2>
      <div className="stats">
        <article>
          Due now<strong>{rows.filter((r) => r.due).length}</strong>
        </article>
        <article>
          Quiet for 7+ days<strong>{rows.filter((r) => r.quiet).length}</strong>
        </article>
        <article>
          Scheduled later
          <strong>{rows.filter((r) => r.priority === 2).length}</strong>
        </article>
      </div>
      <p>
        Quiet applications have stayed at Applied for at least seven days since
        submission, with no logged reply or follow-up date. Check for a
        recruiter timeline before contacting anyone.
      </p>
      <label className="row">
        <input
          type="checkbox"
          checked={all}
          onChange={(e) => show(e.target.checked)}
        />
        Show all active submissions and scheduled cards
      </label>
      {!list.length && <p>No follow-ups in this view.</p>}
      {list.map(({ job, age, quiet }) => (
        <details className="card followCard" key={job.id}>
          <summary>
            {job.company} · {job.title}{" "}
            <small>
              {job.stage} ·{" "}
              {job.follow_up
                ? "Due " + job.follow_up
                : quiet
                  ? "No reply logged"
                  : "No date"}
              {job.applied_at ? " · " + age + "d since applying" : ""}
            </small>
          </summary>
          <FollowCard
            key={job.version}
            job={job}
            practice={() => practice(job.id)}
          />
        </details>
      ))}
    </section>
  );
}
