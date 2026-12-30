import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { FileUp } from "lucide-react";
import { api, type Profile } from "../profile";
type Result = { profile: Partial<Profile>; skills: string[]; text: string };
async function parse(file: File | string): Promise<Result> {
  if (typeof file === "string") return api("resume/text", { text: file });
  if (file.size > 5242880) throw Error("Use a file under 5 MB.");
  const res = await fetch("/api/v1/resume/pdf", {
    method: "PUT",
    headers: { "X-ApplyPilot": "1", "Content-Type": "application/pdf" },
    body: file,
  });
  const json = await res.json();
  if (!res.ok) throw Error(json.detail || "Cannot read this document.");
  return json;
}
export function Resume({
  profile,
  set,
}: {
  profile: Profile;
  set: (p: Profile) => void;
}) {
  const [text, write] = useState("");
  const [selected, choose] = useState<string[]>([]);
  const [skip, omit] = useState<string[]>([]);
  const scan = useMutation({
    mutationFn: parse,
    onSuccess: (r) => {
      choose(r.skills);
      omit([]);
      write(r.text);
    },
  });
  return (
    <section className="importer">
      <h3>Import resume</h3>
      <p>
        Import a text PDF or paste your resume. Review detected fields before
        updating your draft. Save profile to keep them.
      </p>
      <div className="row wrap">
        <label className="pickfile">
          <FileUp /> Choose PDF
          <input
            aria-label="Choose PDF"
            type="file"
            accept=".pdf"
            disabled={scan.isPending}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) scan.mutate(file);
              e.target.value = "";
            }}
          />
        </label>
        <span>Up to 5 MB · 12 pages</span>
      </div>
      <textarea
        rows={4}
        placeholder="Paste resume text or review the extracted text here"
        maxLength={65000}
        value={text}
        onChange={(e) => {
          scan.reset();
          write(e.target.value);
        }}
        disabled={scan.isPending}
      />
      <button
        type="button"
        className="link"
        disabled={scan.isPending || !text.trim()}
        onClick={() => scan.mutate(text)}
      >
        {scan.isPending ? "Reading…" : "Scan resume text"}
      </button>
      {scan.error && <p role="alert">{scan.error.message}</p>}
      {scan.data && (
        <>
          <h4>Review imported fields</h4>
          <p>
            Checked fields replace existing values in the draft. Projects are
            added by name. Existing projects and their evidence are kept.
            Uncheck any field to keep your current value.
          </p>
          {Object.entries(scan.data.profile).map(([key, value]) => (
            <label
              key={key}
              className="approval"
              style={{ alignItems: "flex-start", marginBottom: 8 }}
            >
              <input
                type="checkbox"
                checked={!skip.includes(key)}
                onChange={(e) =>
                  omit(
                    e.target.checked
                      ? skip.filter((x) => x !== key)
                      : [...skip, key],
                  )
                }
              />
              <span
                style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}
              >
                <b>{key.replaceAll("_", " ")}</b> ·{" "}
                {key === "career"
                  ? Object.entries(scan.data.profile.career ?? {})
                      .map(([k, v]) => k + " · " + v)
                      .join(", ")
                  : key === "projects"
                    ? scan.data.profile.projects?.map((p) => p.name).join(", ")
                    : Array.isArray(value)
                      ? value.join(", ")
                      : String(value)}
              </span>
            </label>
          ))}
          <h4>Additional matching evidence</h4>
          <p>
            {scan.data.skills.length
              ? "These tags affect job matching. Edit displayed skills separately under Grouped resume skills."
              : "No known skills detected. Edit the text or add skills manually below."}
          </p>
          <div className="tokens">
            {scan.data.skills.map((s) => (
              <button
                type="button"
                aria-pressed={selected.includes(s)}
                key={s}
                onClick={() =>
                  choose(
                    selected.includes(s)
                      ? selected.filter((a) => a !== s)
                      : [...selected, s],
                  )
                }
              >
                {s}
              </button>
            ))}
          </div>
          {(!!selected.length || !!Object.keys(scan.data.profile).length) && (
            <button
              type="button"
              className="primary"
              onClick={() => {
                const updates: Partial<Profile> = Object.fromEntries(
                  Object.entries(scan.data!.profile).filter(
                    ([key]) => !skip.includes(key),
                  ),
                );
                if (updates.projects) {
                  const existing = profile.projects ?? [];
                  const names = new Set(
                    existing.map((x) => x.name.trim().toLowerCase()),
                  );
                  updates.projects = [
                    ...existing,
                    ...updates.projects.filter((x) => {
                      const name = x.name.trim().toLowerCase();
                      if (names.has(name)) return false;
                      names.add(name);
                      return true;
                    }),
                  ];
                  if (updates.projects.length > 20) {
                    alert(
                      "Project limit exceeded. Uncheck projects or make room in your library.",
                    );
                    return;
                  }
                }
                if (updates.career)
                  updates.career = { ...profile.career, ...updates.career };
                set({ ...profile, ...updates, resume_skills: selected });
                scan.reset();
                write("");
              }}
            >
              Apply selected fields to draft
            </button>
          )}
        </>
      )}
      {!!profile.resume_skills?.length && (
        <p>
          Resume selection · {profile.resume_skills.join(", ")}{" "}
          <button
            type="button"
            className="link"
            onClick={() => set({ ...profile, resume_skills: [] })}
          >
            Clear
          </button>
        </p>
      )}
    </section>
  );
}
