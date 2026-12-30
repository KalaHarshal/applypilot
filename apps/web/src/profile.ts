/// <reference types="vite/client" />
export type Evidence = {
  repo: string;
  sha: string;
  paths: string[];
  tags: string[];
  confirmed: true;
};
export type Career = Record<string, string | number | null>;
export type Project = {
  repository?: string;
  demo_url?: string;
  architecture?: string;
  challenge?: string;
  metrics?: string;
  interview?: string;
  variations?: string;
  status?: "Completed" | "In progress" | "Idea" | "Archived";
  stack?: string;
  name: string;
  contribution: string;
  evidence?: Evidence[];
};
export interface Profile {
  career?: Career;
  answers?: Record<string, string>;
  schools?: string;
  employment?: string;
  certificates?: string;
  skill_groups?: string;
  name: string;
  first_name?: string;
  last_name?: string;
  city?: string;
  phone?: string;
  github?: string;
  linkedin?: string;
  projects?: Project[];
  email: string | null;
  location: string;
  role: string;
  work_mode: "Flexible" | "Hybrid" | "Remote" | "On-site";
  education: string;
  grad_year?: number | null;
  experience?: number | null;
  cgpa?: number | null;
  resume_skills?: string[];
  skills: string[];
  portfolio: string;
}
export type Snapshot = { profile: Profile; version: number; saved_at: string };
export type Health = {
  database: "online";
  worker: "online" | "waiting";
  heartbeat: string | null;
  mode: "demo" | "personal";
};
export const blank: Profile = {
  name: "",
  email: null,
  location: "",
  role: "",
  work_mode: "Flexible",
  skills: [],
  education: "",
  portfolio: "",
};

export function progress(p: Profile) {
  const fields = {
    "Full name": p.name,
    Email: p.email,
    Location: p.location,
    "Target role": p.role,
    Education: p.education,
    Skills: p.skills.length,
    Portfolio: p.portfolio,
  };
  const missing = Object.entries(fields)
    .filter(([, value]) => !value)
    .map(([label]) => label);
  const total = Object.keys(fields).length;
  return { missing, total, done: total - missing.length };
}
export function parseSkills(raw: string) {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}
export async function api<T>(path: string, body?: unknown): Promise<T> {
  if (import.meta.env.MODE === "portfolio")
    return (await import("./sample")).request(path, body) as T;
  const response = await fetch(
    "/api/v1/" + path,
    body
      ? {
          method: "PUT",
          headers: { "Content-Type": "application/json", "X-ApplyPilot": "1" },
          body: JSON.stringify(body),
        }
      : {},
  );
  if (!response.ok) {
    if (response.status === 401 && path !== "session")
      window.dispatchEvent(new Event("pilot-locked"));
    const { detail } = await response.json().catch(() => ({}));
    if (Array.isArray(detail))
      throw new Error(
        detail.map((e) => e.loc.at(-1) + " — " + e.msg).join(" · "),
      );
    throw new Error(
      detail || "Workspace unavailable. Check the local API and database.",
    );
  }
  return response.json();
}
