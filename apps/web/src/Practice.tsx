import { useUnsavedGuard } from "./useUnsavedGuard";
import { useState, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Timer, Play, Check, BookOpen, RotateCcw } from "lucide-react";
import { api, type Project } from "./profile";
import { type Card } from "./tracker/data";

import type { Match } from "./discover/Match";
type Prompt = { text: string; checks: string[] };
function session(
  job: Card,
  track: string,
  project?: Project,
  requirements: Match["items"] = [],
): Prompt[] {
  const role = job.title + " at " + job.company;
  if (track === "Job description") {
    const matched = requirements.find(
      (x) => x.profile.length || x.resume.length,
    );
    const gap = requirements.find((x) => !x.profile.length && !x.resume.length);
    const focus = matched
      ? [...matched.profile, ...matched.resume][0]
      : requirements[0]?.options.join(" or ");
    const topic = gap?.options.join(" or ");
    return [
      {
        text: focus
          ? "For " +
            role +
            ", how would you design and test a feature using " +
            focus +
            "?"
          : "Which responsibility would you tackle first as " +
            role +
            ", and how would you test your work?",
        checks: [
          "Identify the user goal",
          "Justify one design choice",
          "Describe a repeatable test",
        ],
      },
      {
        text:
          "Using " +
          (project?.name || "an example you can verify") +
          ", explain one engineering trade-off relevant to " +
          job.title +
          ". What did you personally change?",
        checks: [
          "Show your own contribution",
          "Describe a constraint",
          "Explain an outcome without guessing",
        ],
      },
      {
        text: topic
          ? "The listing mentions " +
            topic +
            ". How would you close this evidence gap and demonstrate progress without overstating your experience?"
          : "A release for " +
            job.company +
            " fails after deployment. How do you investigate and recover?",
        checks: topic
          ? [
              "State your current level",
              "Design a small experiment",
              "Define a pass criterion",
            ]
          : [
              "Identify useful signals",
              "Limit the impact",
              "Prevent a recurrence",
            ],
      },
    ];
  }
  if (track === "Coding")
    return [
      {
        text: "Given a list of job IDs, return the first ID that appears twice. What if there is no duplicate?",
        checks: [
          "Explain the order of traversal",
          "Handle empty input and all-unique IDs",
          "Compare time and space costs",
        ],
      },
      {
        text: "Merge overlapping interview intervals. Explain how your code handles two meetings that touch at a boundary.",
        checks: [
          "Define whether endpoints overlap",
          "Sort and merge with a running interval",
          "Test nested and disjoint ranges",
        ],
      },
      {
        text: "Design a cache that evicts the least recently used item. Describe get and put.",
        checks: [
          "Choose a lookup structure",
          "Explain how to maintain recency",
          "Handle updates and capacity limits",
        ],
      },
    ];
  if (track === "Behavioral")
    return [
      {
        text: "Why are you interested in the " + role + " role?",
        checks: [
          "Identify a concrete responsibility",
          "Connect it to one experience",
          "Explain what you hope to learn",
        ],
      },
      {
        text: "Tell me about a time a teammate disagreed with your approach.",
        checks: [
          "Explain the disagreement fairly",
          "Describe what you did personally",
          "Share the result and a lesson",
        ],
      },
      {
        text: "Describe a bug that was difficult to reproduce.",
        checks: [
          "Set the context",
          "Walk through the investigation",
          "Explain the regression test",
        ],
      },
    ];
  return [
    {
      text:
        "Which part of " +
        (project?.name || "your strongest project") +
        " best prepares you for the " +
        role +
        " role?",
      checks: [
        "Define the problem",
        "Separate your work from team contributions",
        "Give a verifiable result",
      ],
    },
    {
      text: "Walk me through a request from the interface to storage and back in that project.",
      checks: [
        "Name component boundaries",
        "Explain validation and failure handling",
        "Identify one bottleneck",
      ],
    },
    {
      text: "How would you validate the design if usage doubled?",
      checks: [
        "Choose a baseline metric",
        "Propose a realistic load test",
        "Explain a trade-off and a rollback plan",
      ],
    },
  ];
}
function clock(seconds: number) {
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
export function Practice({
  jobs,
  job,
  select,
  journal,
}: {
  jobs: Card[];
  job: number;
  select: (id: number) => void;
  journal: () => void;
}) {
  const selected = jobs.find((c) => c.id === job) ?? jobs[0];
  const [track, choose] = useState("Project");
  const [minutes, duration] = useState(3);
  const [questions, start] = useState<Prompt[]>([]);
  const [index, step] = useState(0);
  const [answers, write] = useState(["", "", ""]);
  const [scores, mark] = useState<string[]>([]);
  const [deadline, until] = useState(0);
  const [remaining, left] = useState(0);
  const [review, finish] = useState(false);
  const [target, lock] = useState<Card>();
  const active = questions.length > 0;
  const current = questions[index];
  const cache = useQueryClient();
  const context = useQuery({
    queryKey: ["assistant", selected?.id],
    queryFn: () =>
      api<{ projects: Project[]; requirements: Match["items"] }>(
        "applications/" + selected.id + "/assistant",
      ),
    enabled:
      !!selected &&
      (track === "Project" || track === "Job description") &&
      !active,
  });
  const project = context.data?.projects[0];
  useEffect(() => {
    if (!active || review) return;
    const tick = () => {
      const n = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      left(n);
      if (!n) finish(true);
    };
    tick();
    const id = setInterval(tick, 300);
    return () => clearInterval(id);
  }, [active, review, deadline]);
  useUnsavedGuard(!!active, "practice");
  function reset() {
    start([]);
    step(0);
    write(["", "", ""]);
    mark([]);
    finish(false);
  }
  const save = useMutation({
    mutationFn: () =>
      api("planner", {
        application_id: target!.id,
        kind: "Practice",
        title: track + " practice · " + new Date().toLocaleDateString(),
        zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        status: "Done",
        details: {
          notes: questions
            .map(
              (q, i) =>
                i + 1 + ". " + q.text + "\n" + (answers[i].trim() || "Skipped"),
            )
            .join("\n\n"),
          outcome:
            "Self-review · " +
            scores.length +
            "/9 checks · " +
            clock(minutes * 60 - remaining) +
            " elapsed",
          questions: questions
            .flatMap((q) => q.checks)
            .filter((c) => !scores.includes(c))
            .map((c) => "Revisit · " + c)
            .join("\n"),
        },
      }),
    onSuccess: () => {
      cache.invalidateQueries({ queryKey: ["planner"] });
      reset();
      journal();
    },
  });
  if (!selected) return <p>Save a job to start a practice round.</p>;
  return (
    <div className="practice7">
      <div className="practiceTop row between wrap">
        <div>
          <div className="row">
            <BookOpen />
            Interview practice
          </div>
          <h2>
            {active ? target?.company : "Three questions. One focused round."}
          </h2>
        </div>
        {active && (
          <strong className="row">
            <Timer />
            {clock(remaining)}
          </strong>
        )}
      </div>
      {!active ? (
        <div className="card">
          <label>
            Practice for
            <select
              value={selected.id}
              onChange={(e) => select(Number(e.target.value))}
            >
              {jobs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.company} · {c.title}
                </option>
              ))}
            </select>
          </label>
          <div className="row wrap">
            {["Project", "Behavioral", "Coding", "Job description"].map((t) => (
              <button
                key={t}
                className="connect"
                aria-pressed={t === track}
                onClick={() => choose(t)}
              >
                {t}
              </button>
            ))}
          </div>
          <p>
            {track === "Job description"
              ? context.data?.requirements.length
                ? "Uses requirements from this job and your saved profile."
                : "No recognized skills yet. Uses general role questions."
              : track === "Project"
                ? "Explain a design decision and your contribution" +
                  (project ? " to " + project.name : "") +
                  "."
                : track === "Coding"
                  ? "Write pseudocode and reason about complexity. Code stays as text."
                  : "Practice motivation, teamwork and debugging stories."}
          </p>
          <label>
            Round length
            <select
              value={minutes}
              onChange={(e) => duration(Number(e.target.value))}
            >
              {[3, 5, 10, 15].map((n) => (
                <option value={n} key={n}>
                  {n} minutes
                </option>
              ))}
            </select>
          </label>
          {context.error && track === "Job description" && (
            <p role="alert">{context.error.message}</p>
          )}
          <button
            className="primary"
            disabled={track === "Job description" && !context.data}
            onClick={() => {
              lock(selected);
              start(
                session(selected, track, project, context.data?.requirements),
              );
              left(minutes * 60);
              until(Date.now() + minutes * 60000);
            }}
          >
            <Play />
            Start practice
          </button>
        </div>
      ) : !review ? (
        <div className="card">
          <div className="row">
            Question {index + 1} of 3 · {track}
          </div>
          <h2>{current.text}</h2>
          <label>
            Your answer
            <textarea
              maxLength={2000}
              value={answers[index]}
              onChange={(e) =>
                write(answers.map((a, i) => (i === index ? e.target.value : a)))
              }
              rows={9}
            />
          </label>
          <div className="row wrap between">
            <button disabled={!index} onClick={() => step(index - 1)}>
              Previous
            </button>
            <button className="link" onClick={() => finish(true)}>
              End round
            </button>
            <button
              className="primary"
              onClick={() => (index === 2 ? finish(true) : step(index + 1))}
            >
              {index === 2 ? "Review answers" : "Next question"}
            </button>
          </div>
        </div>
      ) : (
        <div className="card">
          <h2>
            {remaining
              ? "Review your answers"
              : "Time’s up · Review your answers"}
          </h2>
          <p>
            Check points you covered. Your answers and remaining practice goals
            are saved locally when you choose Save to journal.
          </p>
          {questions.map((q, i) => (
            <section key={q.text}>
              <b>
                {i + 1}. {q.text}
              </b>
              <p>{answers[i] || "Skipped"}</p>
              {q.checks.map((c) => (
                <label className="row" key={c}>
                  <input
                    type="checkbox"
                    disabled={!answers[i].trim() || save.isPending}
                    checked={scores.includes(c)}
                    onChange={(e) =>
                      mark(
                        e.target.checked
                          ? [...scores, c]
                          : scores.filter((s) => s !== c),
                      )
                    }
                  />
                  {c}
                </label>
              ))}
            </section>
          ))}
          {save.error && <p role="alert">{save.error.message}</p>}
          <div className="row wrap between">
            <button
              disabled={save.isPending}
              onClick={() => {
                if (confirm("Discard answers and start over?")) reset();
              }}
            >
              <RotateCcw />
              Discard
            </button>
            <button
              className="primary"
              disabled={save.isPending}
              onClick={() => save.mutate()}
            >
              <Check />
              Save to journal
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
