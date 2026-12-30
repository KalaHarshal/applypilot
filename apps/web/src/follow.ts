import { localDay, lane, type Card } from "./tracker/data";
export function waiting(jobs: Card[], replied: Set<number>, now = new Date()) {
  const today = localDay(now);
  return jobs
    .filter((j) => lane(j.stage) !== "Closed" && (j.follow_up || j.applied_at))
    .map((job) => {
      const age = job.applied_at
        ? Math.max(
            0,
            Math.floor((now.getTime() - Date.parse(job.applied_at)) / 86400000),
          )
        : 0;
      const due = !!job.follow_up && job.follow_up <= today;
      const quiet =
        job.stage === "Applied" &&
        !job.follow_up &&
        !replied.has(job.id) &&
        age >= 7;
      return {
        job,
        age,
        due,
        quiet,
        priority: due ? 0 : quiet ? 1 : job.follow_up ? 2 : 3,
      };
    })
    .sort(
      (a, b) =>
        a.priority - b.priority ||
        (a.job.follow_up || "").localeCompare(b.job.follow_up || "") ||
        b.age - a.age,
    );
}
export function draft(job: Card) {
  const request =
    job.stage === "Interview"
      ? "Could you share the next steps and expected timeline for the interview process?"
      : job.stage === "Assessment"
        ? "Could you share any updates on the assessment stage and the next steps?"
        : job.stage === "Offer"
          ? "Could you confirm the next steps and any dates I should keep in mind?"
          : "Could you share any updates on my application or the expected hiring timeline?";
  return (
    "Hello " +
    job.company +
    " team,\n\nI’m following up on the " +
    job.title +
    " position. " +
    request +
    "\n\nThank you for your time."
  );
}
