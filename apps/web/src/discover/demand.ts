import { indiaLocation, careerStage, checkStatus } from "./placement";
import type { Match } from "./Match";
export type Options = {
  india: boolean;
  stage: string;
  eligibility: string;
  city: string;
  mode: string;
  days: number;
  minimum: number;
  skill: string;
  exclude: string;
  hide_saved: boolean;
};
export const empty: Options = {
  india: false,
  stage: "",
  eligibility: "",
  city: "",
  mode: "",
  days: 0,
  minimum: 0,
  skill: "",
  exclude: "",
  hide_saved: false,
};
type Listing = Pick<Match, "items" | "score"> & {
  checks?: Match["checks"];
  title: string;
  location: string;
  company: string;
  url: string;
  fingerprint?: string;
  id: number;
  saved: number | null;
  first_seen: string;
  published: string | null;
};
function cityLabel(s: string) {
  return s
    .toLowerCase()
    .trim()
    .replace(/\bbangalore\b/g, "bengaluru")
    .replace(/\bgurgaon\b/g, "gurugram");
}
export function refine(j: Listing, q: Partial<Options>, now = Date.now()) {
  if (q.india && !indiaLocation(j.location)) return false;
  if (q.stage && careerStage(j) !== q.stage) return false;
  if (q.eligibility && checkStatus(j) !== q.eligibility) return false;
  if (q.hide_saved && j.saved) return false;
  if (q.city && !cityLabel(j.location).includes(cityLabel(q.city)))
    return false;
  if (q.exclude) {
    const text = [j.title, j.company, j.location].join(" ").toLowerCase();
    if (
      q.exclude
        .toLowerCase()
        .split(",")
        .some((t) => t.trim() && text.includes(t.trim()))
    )
      return false;
  }
  if (
    q.mode &&
    !new RegExp(
      "\\b" + (q.mode === "On-site" ? "on[- ]?site" : q.mode) + "\\b",
      "i",
    ).test(j.location + " " + j.title)
  )
    return false;
  if (
    q.days &&
    Date.parse(j.published || j.first_seen) < now - q.days * 86400000
  )
    return false;
  if (q.minimum && (j.score ?? -1) < q.minimum) return false;
  return !q.skill || j.items.some((i) => i.options.includes(q.skill!));
}
export function demand(jobs: Listing[]) {
  const seen = new Set<string>();
  const totals = new Map<
    string,
    { name: string; count: number; known: boolean }
  >();
  for (const j of jobs) {
    const key = j.fingerprint || (j.url ? j.url.split("#")[0] : String(j.id));
    if (seen.has(key)) continue;
    seen.add(key);
    const unique = new Set<string>();
    for (const item of j.items)
      for (const name of item.options) {
        if (unique.has(name)) continue;
        unique.add(name);
        const value = totals.get(name) ?? {
          name,
          count: 0,
          known: item.profile.includes(name) || item.resume.includes(name),
        };
        value.count++;
        totals.set(name, value);
      }
  }
  return {
    total: seen.size,
    rows: [...totals.values()].sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name),
    ),
  };
}
export function summary(q: Partial<Options>) {
  return [
    q.india && "India",
    q.stage,
    q.eligibility,
    q.city,
    q.mode,
    q.days && q.days + " days",
    q.minimum && q.minimum + "%+",
    q.skill,
    q.exclude && "Exclude " + q.exclude,
    q.hide_saved && "Unsaved",
  ]
    .filter(Boolean)
    .join(" · ");
}
