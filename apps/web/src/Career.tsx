import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { api, type Career, type Project } from "./profile";
import "./career.css";

const groups = [
  [
    "Education and grades",
    [
      ["college", "College"],
      ["university", "University"],
      ["degree", "Degree"],
      ["branch", "Branch"],
      ["tenth", "Class X (%)", 100],
      ["twelfth", "Class XII (%)", 100],
      ["semesters", "Semester grades"],
      ["backlogs", "Active backlogs", 100],
      ["gaps", "Academic gaps"],
    ],
  ],
  [
    "Roles and availability",
    [
      ["roles", "Preferred roles"],
      ["cities", "Preferred cities"],
      ["availability", "Earliest joining date", "date"],
      ["notice", "Notice period (days)", 720],
      ["stipend", "Monthly stipend (₹)", 10000000],
      ["ctc", "Expected CTC (₹ lakh/year)", 10000],
      ["duration", "Internship duration"],
      ["relocation", "Willing to relocate", ["Undecided", "Yes", "No"]],
      ["ppo", "Pre-placement offer", ["Flexible", "Preferred", "Required"]],
    ],
  ],
  [
    "Private details",
    [
      ["leetcode", "LeetCode URL", "url"],
      ["current_address", "Current address"],
      ["permanent_address", "Permanent address"],
      ["certificates", "Experience certificates · references or links"],
    ],
  ],
] as const;
export function CareerFields({
  value,
  onChange,
}: {
  value: Career;
  onChange: (next: Career) => void;
}) {
  return (
    <section className="career">
      <h3>Placement profile</h3>
      <p>
        Details remain in local history, exports and backups. Education, dates
        and LeetCode can be shared with a separately authorized extension.
        Addresses, salary preferences and certificate references stay out of
        autofill.
      </p>
      {groups.map(([heading, fields]) => (
        <details key={heading}>
          <summary>
            {heading}
            <small>
              {
                fields.filter(([k]) => value[k] != null && value[k] !== "")
                  .length
              }{" "}
              / {fields.length}
            </small>
          </summary>
          <div className="formgrid">
            {fields.map(([key, title, kind]) => {
              const change = (v: string) =>
                onChange({
                  ...value,
                  [key]:
                    typeof kind === "number"
                      ? v === ""
                        ? null
                        : Number(v)
                      : v,
                });
              return (
                <label key={key}>
                  {title}
                  {typeof kind === "object" ? (
                    <select
                      value={value[key] ?? kind[0]}
                      onChange={(e) => change(e.target.value)}
                    >
                      {kind.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      value={value[key] ?? ""}
                      maxLength={500}
                      type={
                        typeof kind === "number" ? "number" : kind || "text"
                      }
                      min={typeof kind === "number" ? 0 : undefined}
                      max={typeof kind === "number" ? kind : undefined}
                      step={
                        ["tenth", "twelfth", "ctc"].includes(key) ? 0.01 : 1
                      }
                      onChange={(e) => change(e.target.value)}
                    />
                  )}
                </label>
              );
            })}
          </div>
        </details>
      ))}
    </section>
  );
}

type Metadata = {
  repo: string;
  description: string;
  languages: string[];
  manifests: string[];
  skills: string[];
};
const notes = [
  ["architecture", "Architecture", 1500],
  ["challenge", "Challenge and solution", 1500],
  ["metrics", "Verified results and supporting data", 1000],
  ["interview", "Interview questions and answers", 2000],
  ["variations", "Alternative bullets · one per line", 3000],
] as const;
export function ProjectDetails({
  project: p,
  patch,
}: {
  project: Project;
  patch: (changes: Partial<Project>) => void;
}) {
  const [selected, choose] = useState<string[]>([]);
  const lookup = useMutation({
    mutationFn: (repo: string) => api<Metadata>("github/project", { repo }),
    onSuccess: () => choose([]),
  });
  const data = lookup.variables === p.repository ? lookup.data : null;
  return (
    <div className="career">
      <div className="formgrid">
        <label>
          Completion status
          <select
            value={p.status ?? "Completed"}
            onChange={(e) =>
              patch({ status: e.target.value as Project["status"] })
            }
          >
            {["Completed", "In progress", "Idea", "Archived"].map((status) => (
              <option key={status}>{status}</option>
            ))}
          </select>
        </label>
        <label>
          Live demo
          <input
            type="url"
            value={p.demo_url ?? ""}
            maxLength={300}
            onChange={(e) => patch({ demo_url: e.target.value })}
          />
        </label>
      </div>
      <label>
        Public GitHub repository
        <input
          placeholder="owner/repository"
          maxLength={200}
          value={p.repository ?? ""}
          onChange={(e) => patch({ repository: e.target.value })}
        />
      </label>
      <button
        className="connect"
        type="button"
        disabled={!p.repository || lookup.isPending}
        onClick={() => lookup.mutate(p.repository!)}
      >
        {lookup.isPending ? "Reading GitHub…" : "Review repository"}
      </button>
      {lookup.error && <p role="alert">{lookup.error.message}</p>}
      {data && (
        <div className="repoReview">
          <b>{data.repo}</b>
          <p>{data.description}</p>
          <p>
            {data.languages.join(" · ")} —{" "}
            {data.manifests.join(", ") || "No supported root manifests"}
          </p>
          <p>
            Confirm only technologies you personally used. Suggestions come from
            the repository as a whole.
          </p>
          <div className="tokens">
            {data.skills.map((skill) => (
              <button
                type="button"
                key={skill}
                aria-pressed={selected.includes(skill)}
                onClick={() =>
                  choose(
                    selected.includes(skill)
                      ? selected.filter((v) => v !== skill)
                      : [...selected, skill],
                  )
                }
              >
                {skill}
              </button>
            ))}
          </div>
          <button
            className="connect"
            type="button"
            disabled={!selected.length}
            onClick={() => {
              patch({
                repository: data.repo,
                stack: [
                  ...new Set([
                    ...(p.stack ?? "")
                      .split(",")
                      .map((v) => v.trim())
                      .filter(Boolean),
                    ...selected,
                  ]),
                ].join(", "),
              });
              lookup.reset();
            }}
          >
            Add approved technologies
          </button>
        </div>
      )}
      <details>
        <summary>Project notes and bullet alternatives</summary>
        {notes.map(([key, title, max]) => (
          <label key={key}>
            {title}
            <textarea
              rows={3}
              maxLength={max}
              value={p[key] ?? ""}
              onChange={(e) => patch({ [key]: e.target.value })}
            />
          </label>
        ))}
      </details>
    </div>
  );
}
