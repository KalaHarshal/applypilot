import { localDay, type Card, type Detail } from "./tracker/data";
export const storageKey = "applypilot.portfolio.v1";
type Job = Card & Detail;
const timestamp = () => new Date().toISOString();
function seed(): Job[] {
  return (
    [
      [
        "Orbit Labs",
        "Frontend Developer",
        "Remote",
        "Saved",
        "Build accessible interfaces using React, TypeScript, CSS and Jest.",
      ],
      [
        "Cedar Systems",
        "Backend Engineer",
        "Pune",
        "Saved",
        "Design REST APIs in Python and FastAPI with PostgreSQL, Docker and AWS.",
      ],
      [
        "Fieldnote",
        "Full Stack Intern",
        "Hybrid",
        "Applied",
        "Develop dashboards using React, Node.js, MongoDB and Git.",
      ],
      [
        "Paper Kite",
        "Design Engineer",
        "Remote",
        "Applied",
        "Prototype interfaces in Figma and ship with React, HTML and CSS.",
      ],
      [
        "Copper Cloud",
        "Platform Intern",
        "Bengaluru",
        "Interview",
        "Automate deployments with Python, Docker, Kubernetes and Linux.",
      ],
      [
        "Northstar",
        "Web Developer",
        "Mumbai",
        "Offer",
        "Work with JavaScript, React, SQL and Git.",
      ],
    ] as const
  ).map(([company, title, location, stage, description], i) => ({
    company,
    title,
    location,
    stage,
    description,
    id: i + 1,
    url: "",
    notes: "",
    version: 1,
    source: "Sample",
    starred: i === 0,
    follow_up: i === 4 ? localDay() : null,
    created_at: timestamp(),
    applied_at: stage === "Saved" ? null : timestamp(),
    events: [{ at: timestamp(), summary: "Sample application · " + stage }],
  }));
}
export function jobs(): Job[] {
  const data = localStorage.getItem(storageKey);
  if (data) return JSON.parse(data);
  const initial = seed();
  localStorage.setItem(storageKey, JSON.stringify(initial));
  return initial;
}
type Edit = Pick<Card, "id" | "version">;
export function request(path: string, body?: unknown) {
  const rows = jobs();
  const [route, key] = path.split("?")[0].split("/");
  if (route !== "applications" && route !== "batch")
    throw Error("Use Docker for this action.");
  if (!body) return key ? rows.find((row) => row.id === Number(key)) : rows;
  function save() {
    localStorage.setItem(storageKey, JSON.stringify(rows));
  }
  if (route === "applications" && !key) {
    const { company, title, url, location, description } = body as Record<
      string,
      string
    >;
    if (!company.trim() || !title.trim())
      throw Error("Enter a company and title.");
    if (url && !/^https?:\/\//i.test(url))
      throw Error("Use an HTTP or HTTPS posting link.");
    const duplicate = rows.find(
      (row) =>
        row.company.toLowerCase() === company.trim().toLowerCase() &&
        row.title.toLowerCase() === title.trim().toLowerCase() &&
        row.url === url,
    );
    if (duplicate) return { id: duplicate.id, duplicate: true };
    const shared = url && rows.find((row) => row.url === url);
    if (shared && path.includes("review_shared")) return { shared };
    const id = rows.length + 1;
    rows.unshift({
      id,
      title: title.trim(),
      company: company.trim(),
      url,
      location,
      description,
      notes: "",
      version: 1,
      stage: "Saved",
      starred: false,
      source: "Manual",
      created_at: timestamp(),
      applied_at: null,
      follow_up: null,
      events: [{ at: timestamp(), summary: "Saved job" }],
    });
    save();
    return { id, duplicate: false };
  }
  const edit = body as Partial<Card> & { cards?: Edit[] };
  const items = edit.cards ?? [{ id: Number(key), version: edit.version }];
  for (const item of items) {
    const job = rows.find((r) => r.id === item.id);
    if (!job || job.version !== item.version)
      throw Error("Application changed. Refresh and retry.");
    const previous = job.stage;
    if (edit.stage) job.stage = edit.stage;
    if (edit.starred != null) job.starred = edit.starred;
    if (edit.notes != null) job.notes = edit.notes;
    if (edit.follow_up !== undefined) job.follow_up = edit.follow_up;
    if (
      ["Applied", "Assessment", "Interview", "Offer", "Accepted"].includes(
        job.stage,
      )
    )
      job.applied_at ??= timestamp();
    job.version++;
    job.events.unshift({
      at: timestamp(),
      summary:
        previous === job.stage
          ? "Updated application"
          : previous + " → " + job.stage,
    });
  }
  save();
  return { changed: items.length };
}
const skills = [
  "React",
  "TypeScript",
  "HTML",
  "CSS",
  "Jest",
  "Figma",
  "JavaScript",
  "FastAPI",
  "Python",
  "REST",
  "PostgreSQL",
  "SQL",
  "Git",
  "Docker",
  "Linux",
  "Kubernetes",
  "AWS",
  "Node.js",
  "MongoDB",
  "Java",
  "C++",
  "Flutter",
  "Redis",
  "Next.js",
  "Express",
  "Firebase",
  "Azure",
  "Angular",
  "Vue",
  "Django",
  "GraphQL",
  "Go",
  "Rust",
];
export function match(description: string, resume: string) {
  const tokens = (text: string) =>
    new Set(text.toLowerCase().match(/[a-z0-9]+(?:\.[a-z]+|\+\+)?/g));
  const wanted = tokens(description),
    known = tokens(resume);
  const required = skills.filter((s) => wanted.has(s.toLowerCase()));
  const found = required.filter((s) => known.has(s.toLowerCase()));
  return {
    required,
    found,
    missing: required.filter((s) => !found.includes(s)),
  };
}
