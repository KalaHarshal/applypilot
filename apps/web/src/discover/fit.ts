import type { Match } from "./Match";
import { checkStatus } from "./placement";
import type { Job } from "./models";

export function fit(job: Pick<Job, "title" | "location" | "checks" | "items">) {
  const required = job.items.filter((i) => i.group === "Required");
  const missing = required.filter((i) => !i.resume.length);
  const covered = required.length - missing.length;
  const eligibility = checkStatus(job);
  return {
    eligibility,
    covered,
    total: required.length,
    ready:
      eligibility === "Detected checks met" &&
      required.length > 0 &&
      missing.length === 0,
    ratio: required.length ? covered / required.length : -1,
    profileOnly: missing.filter((i) => i.profile.length).map(label),
    gaps: missing.filter((i) => !i.profile.length).map(label),
  };
}
function label(item: Match["items"][number]) {
  return item.options.join(" or ");
}
