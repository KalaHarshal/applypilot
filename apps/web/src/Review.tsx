import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "./profile";
import { percent } from "./discover/Match";
import {
  loadTemplate,
  mergeTemplate,
  type Draft,
  type Template,
} from "./overleaf";

type Analysis = { score: number | null; missing: string[]; long_lines: number };
type Props = { target: number; copy: Draft };
export function Coverage({ target, copy }: Props) {
  const preview = useMutation({
    mutationFn: (value: Draft) =>
      api<Analysis>("personal/preview/" + target, value),
  });
  const result =
    JSON.stringify(preview.variables) === JSON.stringify(copy) && preview.data;
  return (
    <div className="personalProject">
      <button
        className="connect"
        disabled={preview.isPending}
        onClick={() => preview.mutate(copy)}
      >
        Check edited coverage
      </button>
      {preview.error && <p role="alert">{preview.error.message}</p>}
      {result && (
        <div role="status">
          <h3>Edited coverage · {percent(result.score)}</h3>
          <p>
            {result.missing.length
              ? "Missing from this copy · " + result.missing.join(", ")
              : result.score == null
                ? "No recognized requirements."
                : "All detected requirements appear in the copy."}
          </p>
          {result.long_lines > 0 && (
            <p>
              {result.long_lines} long bullets. Check the page fit in your PDF.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
type Suggestion = {
  source: string;
  proposed: string;
  method: string;
  skills: string[];
};
export function Bullets({
  target,
  version,
  index,
  original,
  current,
  change,
}: {
  target: number;
  version: number;
  index: number;
  original: string;
  current: string;
  change: (value: string) => void;
}) {
  const suggest = useMutation({
    mutationFn: (line: number) =>
      api<Suggestion>("personal/rewrite/" + target, {
        version,
        project: index,
        line,
      }),
  });
  const lines = current.split("\n");
  const [undo, setUndo] = useState<{ before: string; after: string }>();
  const s = suggest.data;
  const next = lines
    .map((v, i) => (i === suggest.variables && s ? s.proposed : v))
    .join("\n");
  return (
    <div>
      <div className="row wrap">
        {original.split("\n").map((v, i) =>
          v.trim() && lines[i] === v ? (
            <button
              key={i}
              className="link"
              disabled={suggest.isPending}
              onClick={() => suggest.mutate(i)}
            >
              Suggest bullet {i + 1}
            </button>
          ) : null,
        )}
        {undo?.after === current && (
          <button
            className="link"
            onClick={() => {
              change(undo.before);
              setUndo(undefined);
              suggest.reset();
            }}
          >
            Undo last suggestion
          </button>
        )}
      </div>
      {suggest.isPending && <p>Reviewing original bullet…</p>}
      {suggest.error && <p role="alert">{suggest.error.message}</p>}
      {s &&
        suggest.variables !== undefined &&
        lines[suggest.variables] === s.source && (
          <aside>
            <b>
              {s.method} · {s.skills.join(", ") || "Wording review"}
            </b>
            <p>{s.source}</p>
            {s.source !== s.proposed && (
              <>
                <p>
                  <strong>{s.proposed}</strong>
                </p>
                {next.length > 700 ? (
                  <p>
                    Shorten your other bullets to stay within 700 characters.
                  </p>
                ) : (
                  <button
                    className="connect"
                    onClick={() => {
                      setUndo({ before: current, after: next });
                      change(next);
                      suggest.reset();
                    }}
                  >
                    Accept wording
                  </button>
                )}
              </>
            )}
            <button className="link" onClick={() => suggest.reset()}>
              Keep original
            </button>
          </aside>
        )}
    </div>
  );
}
export function Archive({
  target,
  copy,
  approved,
}: Props & { approved: boolean }) {
  const history = useQuery({
    queryKey: ["archive", target],
    queryFn: () =>
      api<
        { id: number; version: number; created: string; analysis: Analysis }[]
      >("personal/history/" + target),
  });
  const save = useMutation({
    mutationFn: () =>
      api("personal/archive/" + target, { ...copy, confirmed: approved }),
    onSuccess: () => history.refetch(),
  });
  return (
    <div className="personalProject">
      <button
        className="connect"
        disabled={!approved || save.isPending}
        onClick={() => save.mutate()}
      >
        Save A4 copy for this job
      </button>
      {(save.error || history.error) && (
        <p role="alert">{(save.error || history.error)?.message}</p>
      )}
      {history.data?.map((row) => (
        <p key={row.id}>
          <a href={"/api/v1/personal/history/" + target + "/" + row.id}>
            Copy #{row.id} · .tex
          </a>{" "}
          · {new Date(row.created).toLocaleString()} · profile v{row.version} ·{" "}
          {percent(row.analysis.score)}
        </p>
      ))}
    </div>
  );
}
export function Overleaf({
  copy,
  approved,
  reset,
}: {
  copy: Draft;
  approved: boolean;
  reset: () => void;
}) {
  const upload = useMutation({
    mutationFn: async (file: File): Promise<Template> => {
      if (file.size > 5000000) throw Error("Maximum file size is 5 MB.");
      return loadTemplate(file.name, new Uint8Array(await file.arrayBuffer()));
    },
    onSettled: reset,
  });
  function download(t: Template) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([new Uint8Array(mergeTemplate(t, copy)).buffer]),
    );
    link.download = "Tailored-" + t.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  }
  return (
    <details>
      <summary>Use your own Overleaf template</summary>
      <p>
        In a copy of your trusted template, replace the contents under Projects
        and Skills with <code>% APPLYPILOT_PROJECTS</code> and{" "}
        <code>% APPLYPILOT_SKILLS</code> on separate lines. Keep your headings.
        Upload UTF-8 .tex or a ZIP with main.tex at the root.
      </p>
      <p>
        Custom files stay in this tab. Check the merged source and compile in
        Overleaf. Saved copies and local PDFs use the built-in A4 layout.
      </p>
      <input
        aria-label="Overleaf template"
        type="file"
        accept=".zip,.tex"
        disabled={upload.isPending}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            reset();
            upload.mutate(file);
          }
          e.target.value = "";
        }}
      />
      {upload.error && <p role="alert">{upload.error.message}</p>}
      {upload.data && (
        <div className="row wrap">
          <button
            className="connect"
            disabled={!approved}
            onClick={() => download(upload.data)}
          >
            Download merged {upload.data.name}
          </button>
          <button
            className="link"
            onClick={() => {
              upload.reset();
              reset();
            }}
          >
            Remove template
          </button>
        </div>
      )}
    </details>
  );
}
