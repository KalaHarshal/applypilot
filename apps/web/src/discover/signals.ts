import { careerStage } from "./placement";
import type { Match } from "./Match";
export type Preferences = {
  experience?: number | null;
  role: string;
  city: string;
  work_mode: string;
  roles?: string;
  cities?: string;
  project_skills?: string[];
};
const normalize = (v: string) =>
  v
    .toLowerCase()
    .trim()
    .replace(/\bbangalore\b/g, "bengaluru")
    .replace(/\bgurgaon\b/g, "gurugram")
    .replace(/\b(full|back|front)[ -](stack|end)\b/g, "$1$2");
const split = (value: string) =>
  value
    .split(/[,;\n]/)
    .map(normalize)
    .filter(Boolean);
export function signals(
  j: Pick<Match, "items"> & {
    title: string;
    location: string;
    checks?: Match["checks"];
  },
  p?: Preferences,
) {
  if (!p) return [];
  const title = normalize(j.title).split(/[^a-z0-9+#]+/);
  const reasons: string[] = [];
  const role = split([p.role, p.roles].join(",")).find((r) => {
    const terms = r.split(/[^a-z0-9+#]+/).filter((t) => t.length > 1);
    return (
      terms.length > 0 &&
      terms.filter((t) => title.includes(t)).length >=
        Math.ceil(terms.length * 0.6)
    );
  });
  if (role) reasons.push("Target role");
  const place = " " + normalize(j.location).replace(/[^a-z0-9]+/g, " ") + " ";
  if (
    split([p.city, p.cities].join(",")).some((c) =>
      place.includes(" " + c + " "),
    )
  )
    reasons.push("Preferred city");
  if (
    p.work_mode &&
    p.work_mode !== "Flexible" &&
    (j.location + " " + j.title)
      .toLowerCase()
      .replace(/on[ -]?site/g, "on-site")
      .includes(p.work_mode.toLowerCase())
  )
    reasons.push(p.work_mode);
  const overlap = j.items
    .flatMap((x) => x.options)
    .filter((x) => p.project_skills?.includes(x));
  if (overlap.length)
    reasons.push("Project · " + [...new Set(overlap)].slice(0, 2).join(", "));
  if (j.checks?.some((c) => c.field === "grad_year" && c.result === "Meets"))
    reasons.push("Matching batch");
  if (
    p.experience != null &&
    p.experience <= 1 &&
    careerStage(j) &&
    !j.checks?.some((c) => c.field === "experience" && c.result === "Conflict")
  )
    reasons.push("Early career");
  return reasons;
}
