import { quality } from "./quality";
import { useMutation } from "@tanstack/react-query";
import { type Draft } from "./overleaf";
import { type Profile } from "./profile";
import { percent } from "./discover/Match";
import "./preflight.css";

type Report = {
  pages: number[];
  warnings: string[];
  text: string;
  coverage: number | null;
  missing: string[];
  skills: string[];
};
function DocumentCheck({ target }: { target: number | null }) {
  const check = useMutation({
    mutationFn: async (file: File): Promise<Report> => {
      if (file.size > 5242880) throw Error("Choose a PDF up to 5 MB.");
      const response = await fetch(
        "/api/v1/resume/audit" + (target ? "?target=" + target : ""),
        {
          method: "PUT",
          body: file,
          headers: { "Content-Type": "application/pdf", "X-ApplyPilot": "1" },
        },
      );
      if (!response.ok)
        throw Error((await response.json()).detail || "Unable to read PDF");
      return response.json();
    },
    gcTime: 0,
  });
  const data = check.data;
  return (
    <details className="finalCheck">
      <summary>Check final PDF · one page and ATS readability</summary>
      <p>
        Choose your exported PDF, including one compiled on Overleaf. Your local
        server checks the text layer and page count. It does not save this file
        or predict employer screening results.
      </p>
      <input
        aria-label="Check final PDF"
        type="file"
        accept=".pdf"
        disabled={check.isPending}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) check.mutate(file);
          e.target.value = "";
        }}
      />
      {check.isPending && <p role="status">Reading document…</p>}
      {check.error && <p role="alert">{check.error.message}</p>}
      {data && (
        <div className="checkResult">
          <b>
            {check.variables?.name} · {data.pages.length}{" "}
            {data.pages.length === 1 ? "page" : "pages"}
          </b>
          {target && <p>PDF skill coverage · {percent(data.coverage)}</p>}
          {data.missing.length > 0 && (
            <p>Missing from the PDF · {data.missing.join(", ")}</p>
          )}
          {data.warnings.length ? (
            <ul>
              {data.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          ) : (
            <p>Basic text checks passed. Check the reading order below.</p>
          )}
          <p>Recognized skills · {data.skills.join(", ") || "None detected"}</p>
          <details>
            <summary>Inspect extracted text</summary>
            <pre>{data.text || "No text found."}</pre>
          </details>
          <button className="link" onClick={() => check.reset()}>
            Clear results
          </button>
        </div>
      )}
    </details>
  );
}
function rows(d: Draft) {
  return [
    ...d.groups.split("\n"),
    ...d.projects.flatMap((p, i) => [
      i + 1 + ". " + p.name + " · " + (p.stack || ""),
      ...p.contribution.split("\n"),
    ]),
  ]
    .map((s) => s.trim())
    .filter(Boolean);
}
export function Preflight({
  copy,
  profile,
  target,
}: {
  copy: Draft;
  profile: Profile;
  target: number | null;
}) {
  const master = rows({
    version: copy.version,
    groups: profile.skill_groups || profile.skills.join(", "),
    projects: (profile.projects || []).filter(
      (p) => !p.status || p.status === "Completed",
    ),
  });
  const edited = rows(copy);
  const { checks, score, repeated, long } = quality(copy, profile);
  return (
    <section className="preflight">
      <details className="qualityCheck">
        <summary>Resume quality · {score}/100</summary>
        <meter aria-label="Resume quality" min={0} max={100} value={score} />
        <p>
          These checks cover the reviewed copy and your profile. They measure
          completeness and readability. Employers may use different criteria.
        </p>
        {checks.map(([weight, passed, label]) => (
          <div key={label}>
            <span>
              {passed ? "✓" : "○"} {label}
            </span>
            <strong>
              {passed ? weight : 0}/{weight}
            </strong>
          </div>
        ))}
        <small>
          Use only details you can verify. Check the exported PDF separately.
        </small>
      </details>
      <details>
        <summary>Compare master and edited copy</summary>
        <p>
          Review skills, project order and bullet changes. The master stays
          unchanged.
        </p>
        {JSON.stringify(master) === JSON.stringify(edited) ? (
          <p>No changes to skills or projects yet.</p>
        ) : (
          <div className="draftPair">
            {[master, edited].map((lines, i) => {
              const remaining = [...(i ? master : edited)];
              return (
                <div key={i}>
                  <b>{i ? "Edited copy" : "Master"}</b>
                  {lines.map((line, k) => {
                    const index = remaining.indexOf(line);
                    if (index >= 0) {
                      remaining.splice(index, 1);
                      return null;
                    }
                    return (
                      <div
                        className={
                          index < 0 ? (i ? "addedLine" : "removedLine") : ""
                        }
                        key={k}
                      >
                        {index < 0 ? (i ? "+ " : "− ") : ""}
                        {line}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}
      </details>
      {repeated > 0 && (
        <p>Remove {repeated} repeated project bullet(s) to save space.</p>
      )}
      {long > 0 && (
        <p>
          {long} bullet(s) exceed 180 characters. Keep one action and its
          verified outcome per line.
        </p>
      )}
      <DocumentCheck target={target} />
    </section>
  );
}
