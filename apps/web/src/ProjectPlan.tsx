import { useState } from "react";

export type PlanRow = {
  index: number;
  adds: string[];
  edits: { line: number; source: string; proposed: string }[];
};
type Entry = {
  name: string;
  include: boolean;
  contribution: string;
  stack?: string;
};
export function ProjectPlan<T extends Entry>({
  rows,
  draft,
  apply,
}: {
  rows: PlanRow[];
  draft: T[];
  apply: (next: T[], indices: number[]) => void;
}) {
  const [count, limit] = useState(2);
  const [edits, choose] = useState<string[]>([]);
  const selected = rows.slice(0, count);
  const indices = selected.map((r) => r.index);
  const omitted = draft.filter((p, i) => p.include && !indices.includes(i));
  if (!selected.length) return null;
  function change() {
    const next = draft.map((p, i) => {
      const row = selected.find((r) => r.index === i);
      if (!row) return { ...p, include: false };
      const lines = p.contribution.split("\n");
      for (const e of row.edits) {
        if (edits.includes(i + "-" + e.line) && lines[e.line] === e.source)
          lines[e.line] = e.proposed;
      }
      return { ...p, include: true, contribution: lines.join("\n") };
    });
    apply(next, indices);
    choose([]);
  }
  return (
    <details className="plan27">
      <summary>Review a focused project shortlist</summary>
      <p>
        Based on your saved profile. Each completed project adds evidence for a
        different requirement. Required skills get the most weight.
      </p>
      <label>
        Maximum projects
        <select
          value={count}
          onChange={(e) => {
            limit(Number(e.target.value));
            choose([]);
          }}
        >
          {[1, 2, 3].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      {selected.map(({ index, adds, edits: changes }) => {
        const project = draft[index];
        return (
          <section key={index}>
            <strong>{project.name}</strong>
            <p>Adds evidence for {adds.join(", ")}</p>
            {changes.map((e) => {
              const id = index + "-" + e.line;
              if (project.contribution.split("\n")[e.line] !== e.source)
                return <p key={id}>Keeping your edited line {e.line + 1}.</p>;
              return (
                <div className="proposal27" key={id}>
                  <p>
                    <del>{e.source}</del>
                  </p>
                  <label className="approval">
                    <input
                      type="checkbox"
                      checked={edits.includes(id)}
                      onChange={(ev) =>
                        choose(
                          ev.target.checked
                            ? [...edits, id]
                            : edits.filter((x) => x !== id),
                        )
                      }
                    />
                    <span>{e.proposed}</span>
                  </label>
                </div>
              );
            })}
          </section>
        );
      })}
      {omitted.length > 0 && (
        <p>Omitted from this copy · {omitted.map((p) => p.name).join(", ")}</p>
      )}
      <p>
        Only checked rewrites will be applied. Skills and your master profile
        stay unchanged.
      </p>
      <button type="button" className="connect" onClick={change}>
        Apply shortlist to this copy
      </button>
    </details>
  );
}
