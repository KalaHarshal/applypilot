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
  "Tailwind",
  "Vite",
  "Redux",
  "Kotlin",
  "Swift",
  "Figma",
  "Kafka",
  "Jira",
  "Spring",
  "C#",
  "PHP",
  "Ruby",
  "Rails",
  "Terraform",
  "Jenkins",
  "GCP",
  "Kubernetes",
  "MySQL",
  "Linux",
  "Selenium",
  "PyTorch",
  "TensorFlow",
  "NumPy",
  "Pandas",
  "Excel",
  "Tableau",
  "Power BI",
  "Machine Learning",
  "Data Analysis",
  "SEO",
  "Marketing",
  "Sales",
  "Communication",
  "Leadership",
  "Project Management",
  "Accounting",
  "Salesforce",
  "WordPress",
  "Customer Service",
  "Copywriting",
  "Design",
  "Research",
  "Finance",
  "Recruiting",
  "Troubleshooting",
];
export function match(description: string, resume: string) {
  const normalize = (text: string) =>
    " " +
    text
      .toLowerCase()
      .replace(/\b(react|vue|express|angular)\.?js\b/g, "$1")
      .replace(/\b(node|next)\.?js\b/g, "$1.js")
      .replace(/\bpostgres\b/g, "postgresql")
      .replace(/\btailwindcss\b/g, "tailwind")
      .replace(/\brestful\b/g, "rest")
      .replace(/[^a-z0-9+#.]+|\.(?![a-z])/g, " ")
      .replace(/\s+/g, " ") +
    " ";
  const wanted = normalize(description),
    known = normalize(resume);
  const required = [...new Set(skills)].filter((s) =>
    wanted.includes(" " + s.toLowerCase() + " "),
  );
  const found = required.filter((s) =>
    known.includes(" " + s.toLowerCase() + " "),
  );
  return {
    required,
    found,
    missing: required.filter((s) => !found.includes(s)),
  };
}
export const stages = [
  "Saved",
  "Applied",
  "Interview",
  "Offer",
  "Closed",
] as const;
export type Stage = (typeof stages)[number];
export const blank = {
  name: "",
  headline: "",
  contact: "",
  summary: "",
  skills: "",
  experience: "",
  projects: "",
  education: "",
};
export type Resume = typeof blank;
export const fields = Object.keys(blank) as (keyof Resume)[];
export type Job = {
  id: string;
  title: string;
  company: string;
  location: string;
  url: string;
  description: string;
  notes: string;
  date: string;
  stage: Stage;
  draft?: Resume;
};
export type Space = {
  version: 1;
  profile: Resume;
  jobs: Job[];
  target: string;
};
export const key = "applypilot.workspace.v1";
export const fresh = (): Space => ({
  version: 1,
  profile: { ...blank },
  jobs: [],
  target: "",
});
export function validUrl(url: string) {
  if (!url) return true;
  try {
    return ["https:", "http:"].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}
export function parseSpace(raw: string): Space {
  const data = JSON.parse(raw);
  const resume = (r: Resume) => fields.every((k) => typeof r?.[k] === "string");
  const ids = new Set();
  if (
    data?.version !== 1 ||
    !resume(data.profile) ||
    typeof data.target !== "string" ||
    !Array.isArray(data.jobs) ||
    !data.jobs.every((j: Job) => {
      if (
        !j ||
        ![
          "title",
          "company",
          "date",
          "notes",
          "url",
          "location",
          "description",
          "id",
        ].every((k) => typeof j[k as keyof Job] === "string") ||
        !j.title.trim() ||
        !j.company.trim() ||
        !validUrl(j.url) ||
        !stages.includes(j.stage) ||
        (j.draft !== undefined && !resume(j.draft)) ||
        !/^[a-z0-9-]+$/i.test(j.id) ||
        ids.has(j.id) ||
        (j.date && !/^\d{4}-\d{2}-\d{2}$/.test(j.date))
      )
        return false;
      ids.add(j.id);
      return true;
    })
  )
    throw Error("Invalid ApplyPilot backup");
  return data;
}
export function download(name: string, data: string, type = "text/plain") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
export function day() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
export function calendar(j: Job) {
  const title = ("Follow up · " + j.company + " — " + j.title)
    .replace(/[\r\n]/g, " ")
    .replace(/[\\;,]/g, "\\$&");
  download(
    "follow-up.ics",
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//ApplyPilot//EN",
      "BEGIN:VEVENT",
      "UID:" + j.id + "@applypilot",
      "DTSTAMP:" +
        new Date().toISOString().replace(/[-:]/g, "").split(".")[0] +
        "Z",
      "DTSTART;VALUE=DATE:" + j.date.replaceAll("-", ""),
      "SUMMARY:" + title,
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ].join("\r\n"),
    "text/calendar",
  );
}

// Only fill empty sections. Leave ambiguous headings and contact details for review.
export function extract(text: string): Partial<Resume> {
  const headings: Record<string, keyof Resume> = {
    summary: "summary",
    profile: "summary",
    "professional summary": "summary",
    objective: "summary",
    skills: "skills",
    "technical skills": "skills",
    "key skills": "skills",
    technologies: "skills",
    experience: "experience",
    "work experience": "experience",
    "professional experience": "experience",
    internships: "experience",
    education: "education",
    academics: "education",
    projects: "projects",
    "personal projects": "projects",
    "selected projects": "projects",
  };
  const result: Partial<Resume> = {};
  let field: keyof Resume | undefined;
  for (const line of text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)) {
    const title = line.replace(/:$/, "").toLowerCase();
    if (Object.hasOwn(headings, title)) {
      field = headings[title];
      continue;
    }
    if (
      !field &&
      !result.name &&
      line.length <= 70 &&
      !/[@|]|https?:/.test(line)
    ) {
      result.name = line;
      continue;
    }
    const current = field ?? "contact";
    result[current] = [result[current], line].filter(Boolean).join("\n");
  }
  return result;
}
