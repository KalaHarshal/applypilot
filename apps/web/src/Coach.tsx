import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, FileSearch, Undo2 } from "lucide-react";
import { api, type Project } from "./profile";
import type { Draft } from "./overleaf";
import { percent } from "./discover/Match";
import "./coach.css";

export function StartReview({
  start,
  canSwitch,
}: {
  start: (id: number) => void;
  canSwitch: () => boolean;
}) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const save = useMutation({
    mutationFn: (data: FormData) =>
      api<{ id: number; duplicate: boolean }>(
        "applications",
        Object.fromEntries(data),
      ),
    onSuccess: (result) => {
      client.invalidateQueries({ queryKey: ["applications"] });
      start(result.id);
      setOpen(false);
    },
  });
  return (
    <section className="startReview">
      <div className="row between wrap">
        <div>
          <strong>Tailor a résumé to a job</strong>
          <p>Start with a posting or choose a saved application below.</p>
        </div>
        <button
          className="connect"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <FileSearch />
          {open ? "Close job entry" : "Paste a job description"}
        </button>
      </div>
      <form
        hidden={!open}
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const data = new FormData(form);
          if (!String(data.get("description")).trim()) {
            form.querySelector("textarea")?.focus();
            return;
          }
          if (!canSwitch()) return;
          save.mutate(data, { onSuccess: () => form.reset() });
        }}
      >
        <fieldset disabled={save.isPending}>
          <div className="jobPair">
            <label>
              Job title
              <input name="title" required maxLength={180} />
            </label>
            <label>
              Employer
              <input name="company" required maxLength={150} />
            </label>
          </div>
          <label>
            Job description
            <textarea name="description" rows={6} required maxLength={40000} />
          </label>
          <p>
            This saves the role to Applications and opens a fresh review from
            your profile. Save your current LaTeX edits before switching.
          </p>
          {save.error && <p role="alert">{save.error.message}</p>}
          <button className="connect" type="submit">
            {save.isPending ? "Saving…" : "Save role and analyze"}{" "}
            <ArrowRight />
          </button>
        </fieldset>
      </form>
    </section>
  );
}

type Result = { score: number | null; missing: string[]; long_lines: number };
type Proposal = { source: string; proposed: string; method: string };
type Entry = Project & { include: boolean };
type Requirement = { options: string[]; quote: string; group: string };

export function Coach({
  target,
  copy,
  baseline,
  items,
  draft,
  change,
  ai,
}: {
  target: number;
  copy: Draft;
  baseline: Draft;
  items: Requirement[];
  draft: Entry[];
  change: (index: number, text: string) => void;
  ai: boolean;
}) {
  const [gap, choose] = useState("");
  const [project, pick] = useState(-1);
  const [action, describe] = useState("");
  const [outcome, report] = useState("");
  const [undo, remember] = useState<{
    index: number;
    before: string;
    after: string;
  }>();
  const [failure, fail] = useState("");
  const [result, set] = useState<{ key: string; value: Result }>();
  const [original, store] = useState<Result>();
  const key = JSON.stringify(copy);
  const initial = JSON.stringify(baseline);
  const path = "personal/preview/" + target;
  useEffect(() => {
    let active = true;
    api<Result>(path, JSON.parse(initial))
      .then((v) => {
        if (active) store(v);
      })
      .catch(() => {
        if (active) store(undefined);
      });
    return () => {
      active = false;
    };
  }, [initial, path]);
  useEffect(() => {
    let active = true;
    fail("");
    if (key === initial && original) {
      set({ key, value: original });
      return;
    }
    const timer = setTimeout(() => {
      api<Result>(path, JSON.parse(key))
        .then((value) => {
          if (active) set({ key, value });
        })
        .catch((e) => {
          if (active) fail(e.message);
        });
    }, 450);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [key, path, initial, original]);
  const live = result?.key === key ? result.value : undefined;
  const choices = draft
    .map((p, index) => ({ p, index }))
    .filter(({ p }) => p.include && (!p.status || p.status === "Completed"));
  const index = choices.some((c) => c.index === project)
    ? project
    : choices[0]?.index;
  const current = draft[index];
  const suggest = useMutation({
    mutationFn: (input: {
      version: number;
      project: number;
      requirement: string;
      action: string;
      outcome: string;
    }) => api<Proposal>("personal/coach/" + target, input),
  });
  const proposal = suggest.data;
  const next =
    proposal && current
      ? [current.contribution.trim(), proposal.proposed]
          .filter(Boolean)
          .join("\n")
      : "";
  function reset() {
    choose("");
    describe("");
    report("");
    pick(-1);
    suggest.reset();
  }
  const gaps = [...new Set(live?.missing ?? [])];
  const requirement = items.find((r) => r.options.join(" or ") === gap);
  return (
    <section className="coach" aria-label="Résumé coach">
      <div className="coachBand">
        <div>
          <small>RÉSUMÉ COACH</small>
          <h2>How your copy matches</h2>
        </div>
        <div className="scorePair" aria-live="polite">
          <div>
            Original<b>{original ? percent(original.score) : "…"}</b>
          </div>
          <ArrowRight />
          <div>
            Current copy<b>{live ? percent(live.score) : "…"}</b>
          </div>
        </div>
      </div>
      <p>
        Weighted skill coverage in your LaTeX content. This updates as you edit.
        It cannot predict an employer’s ATS decision.
      </p>
      {failure && <p role="alert">{failure}</p>}
      {live && (
        <>
          <progress
            aria-label="Current skill coverage"
            max="100"
            value={live.score ?? 0}
          />
          <p>
            {!items.length
              ? "No recognized requirements. Check the job description."
              : gaps.length
                ? "Choose a missing requirement you have used in a project. Leave the others out."
                : "All detected skill requirements appear in this copy."}
          </p>
          <div className="gapList">
            {gaps.map((name) => (
              <button
                type="button"
                key={name}
                aria-pressed={gap === name}
                onClick={() => {
                  reset();
                  choose(name);
                }}
              >
                {name}
              </button>
            ))}
          </div>
        </>
      )}
      {gap && requirement && (
        <section className="coachPrompt">
          <small>{requirement.group} · FROM THE POSTING</small>
          <blockquote>{requirement.quote}</blockquote>
          {current ? (
            <>
              <label>
                Where did you use {gap}?
                <select
                  value={index}
                  onChange={(e) => {
                    pick(Number(e.target.value));
                    suggest.reset();
                    describe("");
                    report("");
                  }}
                >
                  {choices.map((c) => (
                    <option key={c.index} value={c.index}>
                      {c.p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                What did you build or change?
                <textarea
                  rows={2}
                  placeholder="Use your own words and name the technology."
                  maxLength={500}
                  value={action}
                  onChange={(e) => {
                    describe(e.target.value);
                    suggest.reset();
                  }}
                />
              </label>
              <label>
                What changed as a result? (optional)
                <input
                  maxLength={160}
                  placeholder="Include a number only if you can verify it."
                  value={outcome}
                  onChange={(e) => {
                    report(e.target.value);
                    suggest.reset();
                  }}
                />
              </label>
              <div className="row wrap">
                <button
                  type="button"
                  className="connect"
                  disabled={
                    !live || action.trim().length < 5 || suggest.isPending
                  }
                  onClick={() =>
                    suggest.mutate({
                      version: copy.version,
                      project: index,
                      requirement: gap,
                      action,
                      outcome,
                    })
                  }
                >
                  {suggest.isPending ? "Drafting…" : "Draft a bullet"}
                </button>
                <button type="button" className="link" onClick={reset}>
                  Skip this gap
                </button>
              </div>
              <p>
                {ai
                  ? "Uses your configured Ollama model with a local fallback."
                  : "Local wording suggestions · no model required."}
              </p>
              {suggest.error && <p role="alert">{suggest.error.message}</p>}
              {proposal && suggest.variables?.project === index && (
                <div className="bulletPreview">
                  <small>
                    {proposal.method} · {current.name}
                  </small>
                  {proposal.source !== proposal.proposed && (
                    <p>
                      <del>{proposal.source}</del>
                    </p>
                  )}
                  <p>
                    <strong>{proposal.proposed}</strong>
                  </p>
                  {next.length > 700 ? (
                    <p role="alert">
                      Shorten the project by {next.length - 700} characters to
                      fit this bullet.
                    </p>
                  ) : (
                    <button
                      type="button"
                      className="connect"
                      disabled={!live || !gaps.includes(gap)}
                      onClick={() => {
                        remember({
                          index,
                          before: current.contribution,
                          after: next,
                        });
                        change(index, next);
                        reset();
                      }}
                    >
                      Confirm and add to this copy
                    </button>
                  )}
                </div>
              )}
            </>
          ) : (
            <p>Include a completed project below to add an example.</p>
          )}
        </section>
      )}
      {undo && draft[undo.index]?.contribution === undo.after && (
        <button
          type="button"
          className="link"
          onClick={() => {
            change(undo.index, undo.before);
            remember(undefined);
            reset();
          }}
        >
          <Undo2 /> Undo last coach edit
        </button>
      )}
    </section>
  );
}
