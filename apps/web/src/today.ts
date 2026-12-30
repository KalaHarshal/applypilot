import { fit } from "./discover/fit";
import { localDay, type Card } from "./tracker/data";
import { signals, type Preferences } from "./discover/signals";
import type { Job } from "./discover/Discover";
export function activity(cards: Pick<Card, "applied_at">[], now = new Date()) {
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 6 + index,
      12,
    );
    return {
      key: localDay(date),
      label: date.toLocaleDateString("en", { weekday: "short" }),
      count: 0,
    };
  });
  const counts = new Map(days.map((d) => [d.key, d]));
  for (const card of cards) {
    if (!card.applied_at) continue;
    const date = new Date(card.applied_at);
    if (date > now) continue;
    const day = counts.get(localDay(date));
    if (day) day.count++;
  }
  return days;
}
export function rankJobs(
  jobs: Job[],
  preferences?: Preferences,
  sort = "Recommended",
) {
  return jobs
    .map((job) => {
      const match = fit(job);
      return {
        ratio: match.ratio,
        confirmed: Number(match.eligibility === "Detected checks met"),
        job,
        rank:
          (job.score ?? -1) +
          (sort === "Recommended"
            ? signals(job, preferences).length * 10 + (match.ready ? 10 : 0)
            : 0),
        time: Date.parse(job.published || job.first_seen),
        conflict: Number(job.checks.some((c) => c.result === "Conflict")),
      };
    })
    .sort((a, b) =>
      sort === "Newest"
        ? b.time - a.time
        : a.conflict - b.conflict ||
          (sort === "Resume fit"
            ? b.ratio - a.ratio || b.confirmed - a.confirmed
            : 0) ||
          b.rank - a.rank ||
          b.time - a.time,
    )
    .map((x) => x.job);
}
export function picks(jobs: Job[], preferences?: Preferences) {
  const seen = new Set<string>();
  return rankJobs(
    jobs.filter(
      (j) =>
        !j.saved && !j.closed && !j.checks.some((c) => c.result === "Conflict"),
    ),
    preferences,
  )
    .filter((j) => {
      const key = j.fingerprint || j.url || String(j.id);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 3);
}
