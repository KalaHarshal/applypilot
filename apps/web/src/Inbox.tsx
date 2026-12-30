import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./profile";
import { lane, stamp, type Card } from "./tracker/data";
type Item = {
  id: number;
  subject: string;
  signal: string;
  source: string;
  received: string;
  proposal: string;
  candidates: number[];
};
const stages = ["Applied", "Assessment", "Interview", "Offer", "Rejected"];
function Suggestion({ row, jobs }: { row: Item; jobs: Card[] }) {
  const cache = useQueryClient();
  const options = jobs.filter((j) => lane(j.stage) !== "Closed");
  const matches = options.filter((j) => row.candidates.includes(j.id));
  const [id, pick] = useState(matches.length === 1 ? matches[0].id : 0);
  const [stage, setStage] = useState(row.proposal);
  const [response, log] = useState(false);
  const card = options.find((j) => j.id === id);
  const review = useMutation({
    mutationFn: (action: string) =>
      api(
        "inbox/" + row.id,
        action === "accept"
          ? {
              action,
              target: id,
              version: card?.version,
              stage,
              response,
              confirmed: true,
            }
          : { action },
      ),
    onSuccess: async () => {
      await Promise.all(
        ["inbox", "applications", "planner", "metrics", "details"].map((key) =>
          cache.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
  });
  return (
    <article className="card reviewMail">
      <small>
        {row.source} · {stamp(row.received)}
      </small>
      <h3>{row.subject}</h3>
      <p>
        <b>{row.proposal || "Check manually"}</b> · {row.signal}
      </p>
      {matches.length !== 1 && (
        <p>
          {matches.length
            ? "Multiple applications match."
            : "No unique company match."}{" "}
          Choose a card after checking the original email.
        </p>
      )}
      <label>
        Application
        <select
          value={card?.id ?? 0}
          onChange={(e) => {
            pick(+e.target.value);
            log(false);
          }}
        >
          <option value={0}>Choose application</option>
          {[
            ...matches,
            ...options.filter((j) => !row.candidates.includes(j.id)),
          ].map((j) => (
            <option key={j.id} value={j.id}>
              {j.company} · {j.title} · #{j.id}
            </option>
          ))}
        </select>
      </label>
      <label>
        Proposed stage
        <select value={stage} onChange={(e) => setStage(e.target.value)}>
          <option value="">Choose stage</option>
          {stages.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      {card && (
        <p>
          Current stage · {card.stage}
          {stage === "Rejected"
            ? " · Closing cancels open scheduled activities and clears follow-up."
            : ""}
        </p>
      )}
      <label className="row">
        <input
          type="checkbox"
          checked={response}
          onChange={(e) => log(e.target.checked)}
        />
        Log a personal reply in Analytics
      </label>
      <div className="row wrap">
        <button
          className="primary"
          disabled={!card || !stage || review.isPending}
          onClick={() => {
            if (
              card &&
              confirm(
                "Update " +
                  card.company +
                  " · " +
                  card.title +
                  " from " +
                  card.stage +
                  " to " +
                  stage +
                  "?" +
                  (response ? " Log a personal reply." : "") +
                  (stage === "Rejected"
                    ? " Cancel open activities and clear the follow-up."
                    : ""),
              )
            )
              review.mutate("accept");
          }}
        >
          Confirm update
        </button>
        <button
          className="link"
          disabled={review.isPending}
          onClick={() => review.mutate("dismiss")}
        >
          Dismiss
        </button>
      </div>
      {review.error && <p role="alert">{review.error.message}</p>}
    </article>
  );
}
export function Inbox({ jobs }: { jobs: Card[] }) {
  const query = useQuery({
    queryKey: ["inbox"],
    queryFn: () => api<Item[]>("inbox"),
    refetchInterval: 20000,
    staleTime: 0,
  });
  const [subject, title] = useState("");
  const [snippet, write] = useState("");
  const add = useMutation({
    mutationFn: () =>
      api<{ added: number }>("inbox", { messages: [{ subject, snippet }] }),
    onSuccess: async () => {
      title("");
      write("");
      await query.refetch();
    },
  });
  return (
    <div className="agenda">
      <section>
        <div className="row between">
          <h2>Inbox review · {query.data?.length ?? 0}</h2>
          <button className="link" onClick={() => query.refetch()}>
            Refresh inbox
          </button>
        </div>
        <p>
          Check the sender and date in your mailbox. Suggestions never move a
          card without your confirmation.
        </p>
        {query.error && <p role="alert">{query.error.message}</p>}
        {query.data?.length === 0 && (
          <article className="card">
            <h3>Nothing waiting for review</h3>
            <p>
              Paste a hiring update or start the Gmail companion. Only the
              oldest 100 pending messages appear here.
            </p>
          </article>
        )}
        {query.data?.map((item) => (
          <Suggestion key={item.id} row={item} jobs={jobs} />
        ))}
      </section>
      <section className="card reviewMail">
        <h2>Check an email</h2>
        <label>
          Email subject
          <input
            maxLength={300}
            value={subject}
            disabled={add.isPending}
            onChange={(e) => {
              add.reset();
              title(e.target.value);
            }}
          />
        </label>
        <label>
          Relevant excerpt
          <textarea
            rows={5}
            maxLength={5000}
            value={snippet}
            disabled={add.isPending}
            onChange={(e) => write(e.target.value)}
          />
        </label>
        <button
          className="connect"
          disabled={!subject.trim() || add.isPending}
          onClick={() => add.mutate()}
        >
          Suggest update
        </button>
        {add.data && (
          <p role="status">
            {add.data.added ? "Added to review." : "Already imported."}
          </p>
        )}
        {add.error && <p role="alert">{add.error.message}</p>}
        <p>
          Remove private details before pasting. The queue stores the subject
          and matched phrase until review. A fingerprint prevents repeat
          imports.
        </p>
        <details>
          <summary>Connect Gmail locally</summary>
          <p>
            Create an ApplyPilot label in Gmail and label only hiring emails.
            Run tools/gmail_sync.py with a desktop OAuth client as described in
            the README. The optional helper uses mailbox-wide read access and
            queries up to 50 labeled messages from the last 30 days. Nothing is
            sent or marked as read.
          </p>
        </details>
      </section>
    </div>
  );
}
