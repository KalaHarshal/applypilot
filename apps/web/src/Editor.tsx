import { GitHubProjects } from "./RepoPicker";
import { useUnsavedGuard } from "./useUnsavedGuard";
import { CareerFields, ProjectDetails } from "./Career";
import { EvidencePicker, Sources } from "./Evidence";
import { GitBranch } from "lucide-react";
import { Resume } from "./discover/Resume";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { api, parseSkills, type Profile, type Snapshot } from "./profile";

export function Editor({
  profile,
  version,
  close,
}: {
  profile: Profile;
  version: number;
  close: () => void;
}) {
  const cache = useQueryClient();
  // Freeze the base version alongside the initial draft, even after a background refetch.
  const [base] = useState(version);
  const [draft, setDraft] = useState(profile);
  const [skills, setSkills] = useState(profile.skills.join(", "));
  const [original] = useState(profile);
  const guard = useUnsavedGuard(
    JSON.stringify(draft) !== JSON.stringify(original) ||
      skills !== original.skills.join(", "),
    "profile",
  );
  const projects = draft.projects ?? [];
  const [active, pick] = useState<number | null>(null);
  function links(
    i: number,
    evidence: NonNullable<(typeof projects)[number]["evidence"]>,
  ) {
    setDraft({
      ...draft,
      projects: projects.map((item, k) =>
        i === k ? { ...item, evidence } : item,
      ),
    });
  }
  const save = useMutation({
    mutationFn: () =>
      api<Snapshot>("profile", {
        version: base,
        profile: { ...draft, skills: parseSkills(skills) },
      }),
    onSuccess: (row) => {
      cache.setQueryData(["profile"], row);
      for (const key of ["history", "assistant", "discover"])
        void cache.invalidateQueries({ queryKey: [key] });
      close();
    },
  });
  function field(
    key:
      | "first_name"
      | "last_name"
      | "city"
      | "phone"
      | "github"
      | "linkedin"
      | "name"
      | "role"
      | "location"
      | "portfolio"
      | "education"
      | "email",
    label: string,
    maxLength: number,
    type = "text",
  ) {
    return (
      <label>
        {label}
        <input
          type={type}
          maxLength={maxLength}
          required={key === "name"}
          value={draft[key] ?? ""}
          onChange={(e) =>
            setDraft({
              ...draft,
              [key]: key === "email" && !e.target.value ? null : e.target.value,
            })
          }
        />
      </label>
    );
  }
  return (
    <form
      ref={guard}
      className="card"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <h2>Career profile</h2>
      <p>Only your name is required. Each change saves a local version.</p>
      <Resume
        profile={{ ...draft, skills: parseSkills(skills) }}
        set={(p) => {
          setDraft(p);
          setSkills(p.skills.join(", "));
        }}
      />
      <div className="formgrid">
        {field("name", "Full name *", 80)}
        {field("email", "Email", 254, "email")}
        {field("role", "Target role", 100)}
        {field("location", "Location", 100)}
        {field("education", "Education", 140)}
        <label>
          Work preference
          <select
            value={draft.work_mode}
            onChange={(e) =>
              setDraft({
                ...draft,
                work_mode: e.target.value as Profile["work_mode"],
              })
            }
          >
            {["Flexible", "Remote", "Hybrid", "On-site"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        {field("portfolio", "Portfolio URL", 300, "url")}
        <label>
          Skills, separated by commas
          <input value={skills} onChange={(e) => setSkills(e.target.value)} />
        </label>
        {(
          [
            ["grad_year", "Graduation year", 1950, 2100, 1],
            ["cgpa", "CGPA out of 10", 0, 10, 0.01],
            ["experience", "Years of experience", 0, 80, 0.1],
          ] as const
        ).map(([key, title, min, max, step]) => (
          <label key={key}>
            {title}
            <input
              type="number"
              min={min}
              max={max}
              step={step}
              value={draft[key] ?? ""}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  [key]: e.target.value === "" ? null : Number(e.target.value),
                })
              }
            />
          </label>
        ))}
      </div>
      <section className="projects">
        <h3>Autofill details</h3>
        <p>
          Optional. Separate names and city are used exactly as entered. Pair
          the extension with autofill access to use these fields.
        </p>
        <div className="formgrid">
          {field("first_name", "First name", 80)}
          {field("last_name", "Last name", 80)}
          {field("city", "City", 100)}
          {field("phone", "Phone", 32, "tel")}
          {field("github", "GitHub URL", 300, "url")}
          {field("linkedin", "LinkedIn URL", 300, "url")}
        </div>
        <CareerFields
          value={draft.career ?? {}}
          onChange={(career) => setDraft({ ...draft, career })}
        />
        <section className="career">
          <details>
            <summary>
              Screening answer library{" "}
              <small>
                {Object.values(draft.answers ?? {}).filter(Boolean).length} / 6
              </small>
            </summary>
            <p>
              Write reusable answers in your own words. Save only information
              you want to share with employers. Review each answer in the
              extension before filling.
            </p>
            {Object.entries({
              introduction: "Tell me about yourself",
              highlight: "Describe your most significant project",
              strengths: "What are your strengths?",
              internship: "Describe your internship experience",
              challenge: "Describe a technical challenge you solved",
              motivation: "Why should we hire you?",
            }).map(([key, title]) => (
              <label key={key}>
                {title}
                <textarea
                  rows={4}
                  maxLength={2000}
                  value={draft.answers?.[key] ?? ""}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      answers: { ...draft.answers, [key]: e.target.value },
                    })
                  }
                />
                <small>{draft.answers?.[key]?.length ?? 0} / 2000</small>
              </label>
            ))}
          </details>
        </section>
        <h3>Overleaf resume sections</h3>
        <p>
          Separate left and right columns with |. Start each work bullet with a
          dash. Each skill group gets one line. These sections control your
          LaTeX export.
        </p>
        {(
          [
            ["schools", "Education history", 6],
            ["employment", "Experience and achievements", 9],
            ["certificates", "Certifications", 3],
            ["skill_groups", "Grouped resume skills", 5],
          ] as const
        ).map(([key, label, rows]) => (
          <label key={key}>
            {label}
            <textarea
              rows={rows}
              value={draft[key] ?? ""}
              onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
            />
          </label>
        ))}
        <h3>Project library</h3>
        <GitHubProjects
          url={draft.github ?? ""}
          projects={projects}
          add={(added) =>
            setDraft({ ...draft, projects: [...projects, ...added] })
          }
        />
        <p>
          Describe what you personally built. Include the tools you used and
          only results you can verify. Only completed projects are suggested for
          resumes.
        </p>
        {projects.map((project, i) => (
          <div className="project" key={i}>
            <label>
              Project name
              <input
                required
                maxLength={90}
                value={project.name}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    projects: projects.map((item, k) =>
                      k === i ? { ...item, name: e.target.value } : item,
                    ),
                  })
                }
              />
            </label>
            <label>
              Project technologies
              <input
                value={project.stack ?? ""}
                maxLength={500}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    projects: projects.map((item, k) =>
                      k === i ? { ...item, stack: e.target.value } : item,
                    ),
                  })
                }
              />
            </label>
            <label>
              My contribution
              <textarea
                required
                minLength={5}
                maxLength={700}
                rows={3}
                placeholder="I built a React dashboard and tested the API with Pytest."
                value={project.contribution}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    projects: projects.map((item, k) =>
                      k === i
                        ? { ...item, contribution: e.target.value }
                        : item,
                    ),
                  })
                }
              />
            </label>
            <ProjectDetails
              project={project}
              patch={(changes) =>
                setDraft({
                  ...draft,
                  projects: projects.map((p, k) =>
                    k === i ? { ...p, ...changes } : p,
                  ),
                })
              }
            />
            <Sources
              items={project.evidence ?? []}
              remove={(n) =>
                links(
                  i,
                  (project.evidence ?? []).filter((_, k) => k !== n),
                )
              }
            />
            <button
              type="button"
              className="connect"
              disabled={
                !project.name.trim() ||
                project.contribution.trim().length < 5 ||
                (project.evidence?.length ?? 0) >= 6
              }
              onClick={() => pick(i)}
            >
              <GitBranch />
              Link GitHub evidence
            </button>
            {active === i && (
              <EvidencePicker
                project={project}
                close={() => pick(null)}
                attach={(e) => {
                  links(i, [...(project.evidence ?? []), e]);
                  pick(null);
                }}
              />
            )}
            <button
              type="button"
              className="link"
              onClick={() =>
                setDraft({
                  ...draft,
                  projects: projects.filter((_, k) => k !== i),
                })
              }
            >
              Remove project
            </button>
          </div>
        ))}
        <button
          type="button"
          className="connect"
          disabled={projects.length >= 20}
          onClick={() =>
            setDraft({
              ...draft,
              projects: [
                ...projects,
                { name: "", contribution: "", status: "In progress" },
              ],
            })
          }
        >
          + Add project
        </button>
      </section>
      {save.error && <p role="alert">{save.error.message}</p>}
      <div className="row actions">
        <button disabled={save.isPending} className="primary">
          <Save />
          {save.isPending ? "Saving…" : "Save profile"}
        </button>
        <button
          disabled={save.isPending}
          type="button"
          data-leave-profile
          onClick={close}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
