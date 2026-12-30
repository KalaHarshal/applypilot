import { Coach } from "./Coach";
import { projectBlocks } from "./overleaf";
import { ProjectPlan, type PlanRow } from "./ProjectPlan";
import { Preflight } from "./Preflight";
import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { api, type Profile } from "./profile";
import { useBoard } from "./tracker/data";

import { Archive, Bullets, Coverage, Overleaf } from "./Review";
import { percent } from "./discover/Match";
type Advice = {
  plan: PlanRow[];
  engine: string;
  ai: boolean;
  resume_score: number | null;
  checks: { result: string; quote: string; field: string }[];
  version: number;
  score: number | null;
  groups: string;
  extra: string[];
  order: {
    index: number;
    hits: string[];
    themes: string[];
    similarity: number | null;
  }[];
  items: {
    options: string[];
    group: string;
    quote: string;
    resume: string[];
    profile: string[];
  }[];
};
export function Personal({
  onDirty,
  transfer,
  profile,
  version,
  target,
}: {
  onDirty: (edited: boolean) => void;
  transfer: (skills: string, projects: string) => void;
  profile: Profile;
  version: number;
  target: number | null;
}) {
  const board = useBoard();
  const mode = useQuery({
    queryKey: ["pdf-mode"],
    queryFn: () => api<{ pdf: boolean }>("personal/mode"),
  });
  const job = board.data?.find((x) => x.id === target);
  const steps = target
    ? ["Match", "Edit", "Checks", "Export"]
    : ["Edit", "Checks", "Export"];
  const [step, setStep] = useState(steps[0]);
  function go(name: string) {
    setStep(name);
    document
      .getElementById("studioSteps")
      ?.scrollIntoView({ block: "nearest" });
  }
  const review = useQuery({
    queryKey: ["latex", version, target],
    enabled: !!target && !!version,
    queryFn: () => api<Advice>("personal/suggest/" + target),
    refetchOnWindowFocus: false,
  });
  const advice = review.data?.version === version ? review.data : null;
  const master = profile.skill_groups || profile.skills.join(", ");
  const [groups, edit] = useState(master);
  const [extras, select] = useState<string[]>([]);
  const [ranked, rank] = useState(false);
  const [approved, approve] = useState(false);
  const [draft, update] = useState(
    (profile.projects ?? []).map((p) => ({
      ...p,
      include: !p.status || p.status === "Completed",
    })),
  );
  const [baseline] = useState(() => ({
    version,
    groups: master,
    projects: draft
      .filter((p) => p.include)
      .map(({ name, stack, contribution }) => ({ name, stack, contribution })),
  }));
  const [shortlist, setShortlist] = useState<number[]>([]);
  const [previous, remember] = useState<{
    before: typeof draft;
    after: typeof draft;
    indices: number[];
  }>();
  const baseOrder =
    ranked && advice
      ? advice.order.map((x) => x.index)
      : draft
          .map((_, i) => i)
          .filter((i) => !draft[i].status || draft[i].status === "Completed");
  const order = [
    ...shortlist,
    ...baseOrder.filter((i) => !shortlist.includes(i)),
  ];
  const output = [
    groups,
    extras.length ? "Additional: " + extras.join(", ") : "",
  ]
    .filter(Boolean)
    .join("\n");
  const projects = order
    .filter((i) => draft[i].include)
    .map((i) => {
      const { name, stack, contribution } = draft[i];
      return { name, stack, contribution };
    });
  const copy = { version, groups: output, projects };
  const dirty = JSON.stringify(copy) !== JSON.stringify(baseline);
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);
  const ready =
    approved &&
    (!target || !!advice) &&
    output.length <= 3000 &&
    projects.every((p) => p.contribution.trim().length >= 5);
  const replaceSkills = () =>
    groups === master ||
    groups === advice?.groups ||
    confirm("Replace your edited skills on this copy?");
  const download = useMutation({
    mutationFn: async (kind: string) => {
      const response = await fetch("/api/v1/personal/export/" + kind, {
        method: "PUT",
        headers: { "Content-Type": "application/json", "X-ApplyPilot": "1" },
        body: JSON.stringify({
          version,
          groups: output,
          projects,
          confirmed: approved,
        }),
      });
      if (!response.ok) {
        const err = await response.json();
        throw Error(
          typeof err.detail === "string"
            ? err.detail
            : "Check your project text and skill group lengths.",
        );
      }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await response.blob());
      link.download =
        (job?.company || profile.name).replace(/[^a-z0-9-]/gi, "_") +
        "-Resume." +
        kind;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 2000);
    },
  });
  return (
    <section className="personal">
      {!version ? (
        <p>Import and save your resume in My profile first.</p>
      ) : (
        <>
          <div className="studioIdentity">
            <strong>
              {job ? job.title + " · " + job.company : profile.name}
            </strong>
            <small>{dirty ? "Edited copy" : "From profile"} · A4</small>
          </div>
          <div id="studioSteps" role="group" aria-label="LaTeX steps">
            {steps.map((name, i) => (
              <button
                key={name}
                aria-pressed={step === name}
                onClick={() => go(name)}
              >
                <span>0{i + 1}</span>
                {name}
              </button>
            ))}
          </div>
          {review.isPending && target && <p>Checking job requirements…</p>}
          {(review.error || (review.data && !advice)) && (
            <p role="alert">
              Cannot match this profile. Reload after saving your changes.
            </p>
          )}
          <fieldset
            disabled={download.isPending}
            onChange={() => approve(false)}
          >
            <div hidden={step !== "Match"}>
              {advice && (
                <>
                  {target && (
                    <Coach
                      target={target}
                      baseline={baseline}
                      items={advice.items}
                      copy={copy}
                      draft={draft}
                      ai={advice.ai}
                      change={(index, contribution) => {
                        update((current) =>
                          current.map((p, i) =>
                            i === index ? { ...p, contribution } : p,
                          ),
                        );
                        approve(false);
                        remember(undefined);
                      }}
                    />
                  )}
                  <details>
                    <summary>Profile match and job requirements</summary>
                    <h3>
                      {advice.score == null
                        ? "Unscored"
                        : advice.score + "% skill coverage"}{" "}
                      · saved profile
                    </h3>
                    <p>
                      Approved resume tags · {percent(advice.resume_score)}.
                      Project order uses skill matches and shared themes
                      {advice.engine === "embeddings"
                        ? " plus local embedding similarity"
                        : advice.engine === "fallback"
                          ? " (embedding model unavailable)"
                          : ""}
                      . Ranking does not change coverage.
                    </p>
                    {advice.checks.map((c) => (
                      <p key={c.field}>
                        <b className={c.result === "Conflict" ? "warn" : ""}>
                          {c.result} · {c.field.replace("_", " ")}
                        </b>{" "}
                        · {c.quote}
                      </p>
                    ))}
                    <div className="requirementList">
                      {advice.items.map((x, i) => (
                        <details key={i}>
                          <summary>
                            {x.resume.length || x.profile.length
                              ? "✓ In profile"
                              : "Missing"}{" "}
                            · {x.options.join(" or ")} · {x.group}
                          </summary>
                          <p>{x.quote}</p>
                        </details>
                      ))}
                    </div>
                  </details>
                  <div className="row wrap">
                    <button
                      className="connect"
                      type="button"
                      onClick={() => {
                        if (!replaceSkills()) return;
                        setShortlist([]);
                        remember(undefined);
                        rank(true);
                        edit(advice.groups);
                        approve(false);
                      }}
                    >
                      Prioritize relevant skills and projects
                    </button>
                    <button
                      className="link"
                      onClick={() => {
                        if (!replaceSkills()) return;
                        setShortlist([]);
                        remember(undefined);
                        rank(false);
                        edit(master);
                        select([]);
                        approve(false);
                      }}
                    >
                      Restore original order and skills
                    </button>
                  </div>
                  <ProjectPlan
                    rows={advice.plan}
                    draft={draft}
                    apply={(next, indices) => {
                      remember({
                        before: draft,
                        after: next,
                        indices: shortlist,
                      });
                      update(next);
                      setShortlist(indices);
                      go("Edit");
                      approve(false);
                    }}
                  />
                  {advice.extra.length > 0 && (
                    <>
                      <p>
                        Also found in your approved evidence. Add only skills
                        you can demonstrate.
                      </p>
                      {advice.extra.map((v) => (
                        <label className="approval" key={v}>
                          <input
                            type="checkbox"
                            checked={extras.includes(v)}
                            onChange={(e) =>
                              select(
                                e.target.checked
                                  ? [...extras, v]
                                  : extras.filter((x) => x !== v),
                              )
                            }
                          />
                          {v}
                        </label>
                      ))}
                    </>
                  )}
                </>
              )}
            </div>
            <div hidden={step !== "Edit"}>
              {previous && previous.after === draft && (
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    update(previous.before);
                    setShortlist(previous.indices);
                    remember(undefined);
                    approve(false);
                  }}
                >
                  Undo shortlist
                </button>
              )}
              <label>
                Skills on this copy
                <textarea
                  rows={6}
                  value={groups}
                  maxLength={3000}
                  onChange={(e) => edit(e.target.value)}
                />
              </label>
              {output !== master && (
                <details>
                  <summary>Compare original skills</summary>
                  <p style={{ whiteSpace: "pre-line" }}>{master}</p>
                </details>
              )}
              <h3>Projects · choose and edit</h3>
              {advice && (
                <p>
                  {advice.ai
                    ? "Suggestions use your local Ollama model with a template fallback."
                    : "Suggestions use local wording rules."}{" "}
                  Verify each claim before accepting.
                </p>
              )}
              {order.map((i) => {
                const p = draft[i];
                const item = advice?.order.find((x) => x.index === i);
                const hits = item?.hits ?? [];
                return (
                  <details
                    className="personalProject"
                    key={i}
                    open={order.length <= 2}
                  >
                    <summary>
                      {p.name} · {p.include ? "Included" : "Excluded"}
                    </summary>
                    <label className="approval">
                      <input
                        type="checkbox"
                        checked={p.include}
                        onChange={(e) =>
                          update(
                            draft.map((v, k) =>
                              k === i ? { ...v, include: e.target.checked } : v,
                            ),
                          )
                        }
                      />
                      Include in this copy
                    </label>
                    {hits.length > 0 && <p>Matches {hits.join(", ")}</p>}
                    {item && !!item.themes.length && (
                      <p>Related themes · {item.themes.join(", ")}</p>
                    )}
                    {item?.similarity != null && (
                      <p>Cosine similarity · {item.similarity}</p>
                    )}
                    {p.include && (
                      <>
                        <label>
                          Technologies
                          <input
                            placeholder="Tools you used on this project"
                            aria-label={"Technologies for " + p.name}
                            value={p.stack ?? ""}
                            maxLength={500}
                            onChange={(e) =>
                              update(
                                draft.map((v, k) =>
                                  k === i ? { ...v, stack: e.target.value } : v,
                                ),
                              )
                            }
                          />
                        </label>
                        {p.variations && (
                          <label>
                            Saved bullet alternatives
                            <select
                              value=""
                              onChange={(e) => {
                                const value = e.target.value;
                                if (
                                  value &&
                                  confirm(
                                    "Replace bullets in this copy with this alternative?",
                                  )
                                )
                                  update(
                                    draft.map((v, k) =>
                                      k === i
                                        ? { ...v, contribution: value }
                                        : v,
                                    ),
                                  );
                              }}
                            >
                              <option value="">Choose an alternative</option>
                              {p.variations
                                .split("\n")
                                .filter(
                                  (v) =>
                                    v.trim().length >= 5 && v.length <= 700,
                                )
                                .map((v, k) => (
                                  <option key={k} value={v}>
                                    {v}
                                  </option>
                                ))}
                            </select>
                          </label>
                        )}
                        <label>
                          Contribution · one bullet per line
                          <textarea
                            aria-label={"Bullets for " + p.name}
                            rows={4}
                            maxLength={700}
                            value={p.contribution}
                            onChange={(e) =>
                              update(
                                draft.map((v, k) =>
                                  k === i
                                    ? { ...v, contribution: e.target.value }
                                    : v,
                                ),
                              )
                            }
                          />
                        </label>
                        {p.contribution.split("\n").map((line, n) =>
                          line.trim().length > 180 ? (
                            <small key={n} className="bulletNote">
                              Line {n + 1} · {line.trim().length} characters.
                              Aim for 180 or split this bullet.
                            </small>
                          ) : null,
                        )}
                        {target && advice && (
                          <Bullets
                            target={target}
                            version={version}
                            index={i}
                            original={profile.projects![i].contribution}
                            current={p.contribution}
                            change={(value) => {
                              approve(false);
                              update(
                                draft.map((v, k) =>
                                  k === i ? { ...v, contribution: value } : v,
                                ),
                              );
                            }}
                          />
                        )}
                        {p.contribution !==
                          profile.projects?.[i].contribution && (
                          <details>
                            <summary>Original bullets</summary>
                            {profile.projects?.[i].contribution}
                          </details>
                        )}
                      </>
                    )}
                  </details>
                );
              })}
            </div>
          </fieldset>
          <div hidden={step !== "Checks"}>
            {target && advice && <Coverage target={target} copy={copy} />}
            {output.length > 3000 && (
              <p role="alert">
                Shorten skills to 3000 characters including additions.
              </p>
            )}
            <Preflight profile={profile} target={target} copy={copy} />
          </div>
          <div hidden={step !== "Export"}>
            <h3>Export this copy</h3>
            <p>
              {projects.length} included projects · Your master stays unchanged.
              Choose the template below to keep your own Overleaf layout.
            </p>
            <Overleaf
              copy={copy}
              approved={ready}
              reset={() => approve(false)}
            />
            <label className="approval">
              <input
                type="checkbox"
                checked={approved}
                onChange={(e) => approve(e.target.checked)}
              />
              I reviewed the skills, technologies and project claims for this
              copy.
            </label>
            <div className="row wrap">
              <button
                className="connect"
                disabled={!ready}
                onClick={() => transfer(output, projectBlocks(projects))}
              >
                Copy reviewed sections to visual draft
              </button>
              {!mode.data?.pdf && (
                <p>
                  Lightweight mode · Upload .tex to Overleaf or start full mode
                  with npm run full for local PDF downloads.
                </p>
              )}
              {(mode.data?.pdf ? ["tex", "pdf"] : ["tex"]).map((kind) => (
                <button
                  key={kind}
                  className="primary"
                  disabled={!ready || download.isPending}
                  onClick={() => download.mutate(kind)}
                >
                  {download.isPending && download.variables === kind
                    ? "Preparing…"
                    : "Download ." + kind}
                </button>
              ))}
            </div>
            {target && advice && (
              <Archive copy={copy} target={target} approved={ready} />
            )}
            {download.error && <p role="alert">{download.error.message}</p>}
          </div>
          {step !== "Export" && (
            <div className="stepFoot">
              <small>
                Changes stay in this copy until saved or downloaded.
              </small>
              <button
                className="primary"
                onClick={() => go(steps[steps.indexOf(step) + 1])}
              >
                Next · {steps[steps.indexOf(step) + 1]} →
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
