import { useUnsavedGuard } from "../useUnsavedGuard";
import { Studio } from "./Studio";
import { Analyzer } from "../discover/Match";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { X, ExternalLink, ShieldCheck, Plus } from "lucide-react";
import { api } from "../profile";
import {
  lane,
  stages,
  stamp,
  type Stage,
  type Card,
  type Detail,
} from "./data";

export function Panel({
  children,
  close,
  title,
}: {
  children: ReactNode;
  close: () => void;
  title: string;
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
      <div className="row between panelHead">
        <h2>{title}</h2>
        <button type="button" aria-label="Close panel" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function Connect() {
  const [edu, setEdu] = useState(false);
  const [qa, setQA] = useState(false);
  const [matching, match] = useState(false);
  const [allow, setAllow] = useState(false);
  const cache = useQueryClient();
  const status = useQuery({
    queryKey: ["connection"],
    queryFn: () =>
      api<{
        paired: boolean;
        autofill: boolean;
        matching: boolean;
        education: boolean;
        answers: boolean;
      }>("connection"),
    refetchInterval: 3000,
  });
  const change = useMutation({
    mutationFn: (action: "generate" | "revoke") =>
      api<{ code: string }>(
        "connection?action=" +
          action +
          "&autofill=" +
          allow +
          "&matching=" +
          matching +
          "&education=" +
          edu +
          "&answers=" +
          qa,
        {},
      ),
    onSuccess: () => cache.invalidateQueries({ queryKey: ["connection"] }),
  });
  return (
    <>
      <p className="row">
        <ShieldCheck />
        {status.error
          ? "Connection unavailable"
          : status.data?.paired
            ? "Connected · capture" +
              (status.data.autofill ? " + autofill" : "") +
              (status.data.matching ? " + matching" : "") +
              (status.data.education ? " + education" : "") +
              (status.data.answers ? " + answers" : "")
            : status.isPending
              ? "Checking connection…"
              : "No paired browser"}
      </p>
      <ol>
        <li>
          Open <strong>chrome://extensions</strong> and turn on Developer mode.
        </li>
        <li>
          Choose Load unpacked and select <strong>apps/extension</strong>.
        </li>
        <li>
          Choose permissions below before generating a five-minute code. Open
          the job in Chrome and click the ApplyPilot toolbar icon to enter the
          code.
        </li>
      </ol>
      <p>
        Pairing replaces your previous connection. Enable autofill only on a
        trusted browser.
      </p>
      <label className="approval">
        <input
          type="checkbox"
          checked={allow}
          onChange={(e) => {
            setAllow(e.target.checked);
            change.reset();
          }}
        />{" "}
        Allow autofill access to names, email, phone, city and profile links
      </label>
      <label className="approval">
        <input
          type="checkbox"
          checked={matching}
          onChange={(e) => {
            match(e.target.checked);
            change.reset();
          }}
        />
        Allow job matching with my skills and relevant project names
      </label>
      <label className="approval">
        <input
          type="checkbox"
          checked={edu}
          onChange={(e) => {
            setEdu(e.target.checked);
            change.reset();
          }}
        />
        Share education, grades, experience duration, LeetCode, availability and
        notice period
      </label>
      <label className="approval">
        <input
          type="checkbox"
          checked={qa}
          onChange={(e) => {
            setQA(e.target.checked);
            change.reset();
          }}
        />
        Share saved screening answers for individual review
      </label>
      <p>
        Without permissions you can save jobs only. For matching and contact
        autofill, select the first two checkboxes. Re-pair after changing
        permissions.
      </p>
      {change.data?.code && (
        <output className="paircode">{change.data.code}</output>
      )}
      <div className="row wrap">
        <button
          className="primary"
          disabled={change.isPending}
          onClick={() => change.mutate("generate")}
        >
          Generate code
        </button>
        <button
          disabled={change.isPending}
          onClick={() => change.mutate("revoke")}
        >
          Revoke access
        </button>
      </div>
      {change.error && <p role="alert">{change.error.message}</p>}
    </>
  );
}

export function NewJob({
  onSave,
}: {
  onSave: (id: number, duplicate: boolean) => void;
}) {
  const create = useMutation({
    mutationFn: async (job: FormData) => {
      type Saved = { id: number; duplicate: boolean };
      const data = Object.fromEntries(job);
      const result = await api<
        Saved | { shared: { company: string; title: string } }
      >("applications?review_shared=true", data);
      if (!("shared" in result)) return result;
      const { title, company } = result.shared;
      if (
        !window.confirm(
          "This link is also used by " +
            title +
            " at " +
            company +
            ". Save this role as a separate application?",
        )
      )
        return null;
      return api<Saved>("applications", data);
    },
    onSuccess: (r) => {
      if (r) onSave(r.id, r.duplicate);
    },
  });
  return (
    <form
      className="fields"
      onSubmit={(e) => {
        e.preventDefault();
        create.mutate(new FormData(e.currentTarget));
      }}
    >
      <label>
        Job title *
        <input
          required
          name="title"
          maxLength={180}
          placeholder="Full Stack Developer"
        />
      </label>
      <label>
        Company *<input required name="company" maxLength={150} />
      </label>
      <label>
        Location
        <input name="location" maxLength={180} placeholder="Pune · Hybrid" />
      </label>
      <label>
        Posting URL
        <input name="url" type="url" maxLength={2000} placeholder="https://…" />
      </label>
      <label>
        Job description
        <textarea
          rows={9}
          maxLength={40000}
          name="description"
          placeholder="Paste the original listing here"
        />
      </label>
      {create.error && <p role="alert">{create.error.message}</p>}
      <button disabled={create.isPending} className="primary">
        <Plus />
        Save job
      </button>
    </form>
  );
}

export function Details({
  row,
  save,
  busy,
  error,
}: {
  row: Card;
  save: (c: Card) => void;
  busy: boolean;
  error: string;
}) {
  const [draft, setDraft] = useState(row);
  const info = useQuery({
    queryKey: ["details", row.id],
    queryFn: () => api<Detail>("applications/" + row.id),
  });
  const dirty =
    draft.stage !== row.stage ||
    draft.notes !== row.notes ||
    draft.follow_up !== row.follow_up;
  const guard = useUnsavedGuard(dirty);
  const terminal = lane(draft.stage) === "Closed";
  return (
    <>
      <h3>{row.title}</h3>
      <p>
        {[row.company, row.location, row.source].filter(Boolean).join(" · ")}
      </p>
      {row.url && (
        <a
          className="link row"
          href={row.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          Original posting <ExternalLink />
        </a>
      )}
      <p>
        Saved {stamp(row.created_at)}
        {row.applied_at && (
          <>
            <br />
            First application stage {stamp(row.applied_at)}
          </>
        )}
      </p>
      <a
        target="_blank"
        rel="noopener"
        className="link"
        href={"#resume/" + row.id}
      >
        Tailor in Resume Studio ↗
      </a>
      {import.meta.env.MODE !== "portfolio" && (
        <>
          <p>
            <a
              className="link"
              href={"#planner/" + row.id}
              target="_blank"
              rel="noopener"
            >
              Schedule or add contact ↗
            </a>
          </p>
          <Studio
            card={row}
            unsaved={
              draft.stage !== row.stage ||
              draft.notes !== row.notes ||
              draft.follow_up !== row.follow_up
            }
            onRecord={() =>
              setDraft({
                ...row,
                stage: ["Preparing", "Saved"].includes(row.stage)
                  ? "Applied"
                  : row.stage,
                version: row.version + 1,
              })
            }
          />
        </>
      )}
      <form
        ref={guard}
        className="fields"
        onSubmit={(e) => {
          e.preventDefault();
          save(draft);
        }}
      >
        <label>
          Application stage
          <select
            value={draft.stage}
            onChange={(e) =>
              setDraft({ ...draft, stage: e.target.value as Stage })
            }
          >
            {stages.map((stage) => (
              <option key={stage}>{stage}</option>
            ))}
          </select>
        </label>
        {terminal ? (
          <p>Closing this application clears its follow-up.</p>
        ) : (
          <label>
            Follow-up date
            <input
              type="date"
              value={draft.follow_up ?? ""}
              onChange={(e) =>
                setDraft({ ...draft, follow_up: e.target.value || null })
              }
            />
          </label>
        )}
        <label>
          Private notes
          <textarea
            maxLength={10000}
            rows={4}
            value={draft.notes}
            onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          Save changes
        </button>
      </form>
      {info.data ? (
        <>
          <details>
            <summary>Job description</summary>
            <p className="jd">
              {info.data.description || "No description saved."}
            </p>
          </details>
          {import.meta.env.MODE !== "portfolio" && info.data.description && (
            <Analyzer description={info.data.description} />
          )}
          <h3>Activity</h3>
          {info.data.events.map((event, i) => (
            <div className="event" key={i}>
              {event.summary}
              <div>{stamp(event.at)}</div>
            </div>
          ))}
        </>
      ) : info.error ? (
        <button onClick={() => info.refetch()}>Retry loading details</button>
      ) : (
        <p>Loading activity…</p>
      )}
    </>
  );
}
