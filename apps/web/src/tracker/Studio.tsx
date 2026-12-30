import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Copy, FileCheck2, NotebookPen } from "lucide-react";
import { api } from "../profile";
import { lane, stamp, type Card } from "./data";
import "./studio.css";

import { Sources } from "../Evidence";
import type { Project as BaseProject } from "../profile";
type Project = BaseProject & { overlap: string[]; linked: string[] };
type TextPair = { answer: string; bullet: string };
type Submission = TextPair & {
  recorded_at: string;
  profile_version: number | null;
  question: string;
  filename: string;
  checksum: string;
};
type Context = {
  projects: Project[];
  version: number | null;
  model: string;
  record: Submission | null;
};

function readFile(file: File): Promise<string> {
  if (file.size > 5242880 || !file.size)
    return Promise.reject(new Error("Use a nonempty PDF up to 5 MB."));
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(Error("Could not read file."));
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.readAsDataURL(file);
  });
}
function Archive({ record, base }: { record: Submission; base: string }) {
  return (
    <section className="archive">
      <h3>
        <CheckCircle2 /> Submission recorded
      </h3>
      <p>
        {stamp(record.recorded_at)} ·{" "}
        {record.profile_version
          ? "Profile v" + record.profile_version
          : "No profile"}
      </p>
      {record.filename ? (
        <>
          <a href={"/api/v1/" + base + "/resume"} download>
            {record.filename}
          </a>
          <p>SHA-256 · {record.checksum}</p>
        </>
      ) : (
        <p>No PDF attached</p>
      )}
      {record.answer && (
        <>
          <h4>{record.question || "Answer"}</h4>
          <p>{record.answer}</p>
        </>
      )}
      {record.bullet && (
        <>
          <h4>Resume bullet</h4>
          <p>{record.bullet}</p>
        </>
      )}
    </section>
  );
}
function CopyButton({ text }: { text: string }) {
  const [feedback, set] = useState("");
  return (
    <button
      type="button"
      className="link"
      disabled={!text}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          set("Copied");
        } catch {
          set("Select and copy manually");
        }
        setTimeout(() => set(""), 1800);
      }}
    >
      <Copy />
      {feedback || "Copy"}
    </button>
  );
}

export function Studio({
  card,
  onRecord,
  unsaved,
}: {
  card: Card;
  onRecord: () => void;
  unsaved: boolean;
}) {
  const [open, toggle] = useState(
    location.hash === "#applications/" + card.id + "/studio",
  );
  const [letter, setLetter] = useState("");
  const base = "applications/" + card.id;
  const cache = useQueryClient();
  const context = useQuery({
    queryKey: ["assistant", card.id],
    queryFn: () => api<Context>(base + "/assistant"),
    enabled: open,
    staleTime: 0,
  });
  const data = context.data;
  const [index, select] = useState(0);
  const [question, ask] = useState("Describe a project relevant to this role.");
  const [text, write] = useState<TextPair>({ answer: "", bullet: "" });
  const [file, attach] = useState<File>();
  const [confirmed, agree] = useState(false);
  const project = data?.projects[index];
  const draft = useMutation({
    mutationFn: (ai: boolean) =>
      api<TextPair>(base + "/draft", {
        ai,
        question,
        project: index,
        version: data?.version,
      }),
    onSuccess: write,
  });
  const record = useMutation({
    mutationFn: async () => {
      const pdf = file ? await readFile(file) : "";
      return api<Submission>(base + "/confirm", {
        ...text,
        question: text.answer ? question : "",
        confirmed,
        version: card.version,
        profile_version: data?.version,
        pdf,
        filename: file?.name ?? "",
      });
    },
    onSuccess: async (receipt) => {
      cache.setQueryData(["assistant", card.id], { ...data, record: receipt });
      onRecord();
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["applications"] }),
        cache.invalidateQueries({ queryKey: ["details", card.id] }),
      ]);
    },
  });
  const busy = draft.isPending || record.isPending;
  function generate(ai: boolean) {
    if (
      (text.answer || text.bullet) &&
      !window.confirm("Replace the current draft?")
    )
      return;
    draft.mutate(ai);
  }
  return (
    <section className="studio">
      <button
        className="studioToggle"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <NotebookPen /> Application studio <span>{open ? "−" : "+"}</span>
      </button>
      {open && (
        <div className="studioBody">
          {context.error ? (
            <p role="alert">{context.error.message}</p>
          ) : !data ? (
            <p>Loading…</p>
          ) : data.record ? (
            <Archive record={data.record} base={base} />
          ) : (
            <>
              <h3>Project suggestions</h3>
              {project ? (
                <>
                  <label>
                    Ranked by shared skills
                    <select
                      disabled={busy}
                      value={index}
                      onChange={(e) => select(Number(e.target.value))}
                    >
                      {data.projects.map((p, i) => (
                        <option key={i} value={i}>
                          {p.name} · {p.overlap.length} shared
                        </option>
                      ))}
                    </select>
                  </label>
                  <blockquote>{project.contribution}</blockquote>
                  <details>
                    <summary>Cover letter · reviewed template</summary>
                    <p>
                      Use the selected project's contribution. Add a specific
                      reason for choosing this employer and sign your name. Copy
                      before closing.
                    </p>
                    <button
                      type="button"
                      className="connect"
                      onClick={() => {
                        if (
                          letter &&
                          !confirm("Replace this cover letter draft?")
                        )
                          return;
                        setLetter(
                          [
                            "Dear " + card.company + " hiring team,",
                            "I am applying for the " +
                              card.title +
                              " position. [Explain what interests you about the team.]",
                            "My work on " +
                              project.name +
                              " is relevant to this role. " +
                              project.contribution,
                            "I would welcome the opportunity to discuss how I could contribute to your team.",
                            "Best regards,\n[Your name]",
                          ].join("\n\n"),
                        );
                      }}
                    >
                      Draft cover letter
                    </button>
                    {letter && (
                      <>
                        <textarea
                          aria-label="Cover letter draft"
                          rows={11}
                          value={letter}
                          onChange={(e) => setLetter(e.target.value)}
                        />
                        <CopyButton text={letter} />
                      </>
                    )}
                  </details>
                  {project.evidence?.length ? (
                    <>
                      <p>
                        {project.linked.length} of {project.overlap.length}{" "}
                        shared skills have linked files. Links are
                        self-reported.
                      </p>
                      <Sources items={project.evidence} />
                    </>
                  ) : null}
                  <div className="tokens">
                    {project.overlap.length
                      ? project.overlap.map((s) => (
                          <span key={s} className="known">
                            {s}
                          </span>
                        ))
                      : "No shared skills detected. Check relevance."}
                  </div>
                </>
              ) : (
                <p>
                  Add your projects under My profile to enable drafting. You can
                  still record a manual response.
                </p>
              )}
              <label>
                Application question
                <textarea
                  rows={2}
                  disabled={busy}
                  maxLength={800}
                  value={question}
                  onChange={(e) => ask(e.target.value)}
                />
              </label>
              {project && (
                <>
                  <div className="row wrap">
                    <button
                      className="primary"
                      disabled={busy || question.trim().length < 3}
                      onClick={() => generate(false)}
                    >
                      Project template
                    </button>
                    {data.model && (
                      <button
                        className="connect"
                        disabled={busy || question.trim().length < 3}
                        onClick={() => generate(true)}
                      >
                        Draft with AI
                      </button>
                    )}
                  </div>
                  <p>
                    {data.model
                      ? "Local model · " +
                        data.model +
                        ". Only the question and selected project evidence are shared with it."
                      : "Template mode · Configure Ollama for question-specific AI drafts."}{" "}
                    Check all claims before use.
                  </p>
                </>
              )}
              {draft.isPending && <p>Drafting…</p>}
              {draft.error && <p role="alert">{draft.error.message}</p>}
              {(["answer", "bullet"] as const).map((k) => (
                <div className="draftText" key={k}>
                  <label>
                    {k === "answer" ? "Your answer" : "Resume bullet"}
                    <textarea
                      maxLength={k === "answer" ? 5000 : 1200}
                      rows={k === "answer" ? 5 : 3}
                      disabled={busy}
                      value={text[k]}
                      onChange={(e) => write({ ...text, [k]: e.target.value })}
                    />
                  </label>
                  <div className="row between">
                    <span>
                      {text[k].trim().split(/\s+/).filter(Boolean).length} words
                    </span>
                    <CopyButton text={text[k]} />
                  </div>
                </div>
              ))}
              <h3>Record your submission</h3>
              <p>
                Apply directly on the employer site. Keep only the exact text
                you sent above. Unrecorded drafts disappear when you close this
                panel.
              </p>
              <label>
                Submitted PDF · optional, up to 5 MB
                <input
                  type="file"
                  disabled={busy}
                  accept=".pdf"
                  onChange={(e) => attach(e.target.files?.[0])}
                />
              </label>
              <p>
                One permanent local record per card. Files are stored
                unencrypted in PostgreSQL.
              </p>
              <label className="approval">
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={busy}
                  onChange={(e) => agree(e.target.checked)}
                />{" "}
                I applied and reviewed the details above.
              </label>
              {unsaved && (
                <p>Save your stage or notes first, then reopen this card.</p>
              )}
              {lane(card.stage) === "Closed" && (
                <p>Reopen this card before recording a submission.</p>
              )}
              <button
                className="primary"
                disabled={
                  !confirmed || busy || unsaved || lane(card.stage) === "Closed"
                }
                onClick={() => record.mutate()}
              >
                <FileCheck2 />
                Confirm submission
              </button>
              {record.error && <p role="alert">{record.error.message}</p>}
            </>
          )}
        </div>
      )}
    </section>
  );
}
