import { it, expect } from "vitest";
import { activity, picks } from "./today";
import { type Job } from "./discover/Discover";
it("counts local submission dates across a year boundary", () => {
  const now = new Date(2027, 0, 2, 18);
  const rows = activity(
    [
      null,
      new Date(2026, 11, 26),
      new Date(2026, 11, 31),
      new Date(2027, 0, 2, 1),
      new Date(2027, 0, 2, 22),
    ].map((d) => ({ applied_at: d?.toISOString() ?? null })),
    now,
  );
  expect(rows.map((x) => x.count)).toEqual([0, 0, 0, 0, 1, 0, 1]);
});
it("removes saved, closed, conflicted and duplicate opportunities before recommending", () => {
  const job = {
    title: "Frontend intern",
    id: 1,
    location: "Pune",
    first_seen: "2026-12-01",
    score: 80,
    url: "a",
    checks: [],
    items: [],
  } as unknown as Job;
  const rows = [
    job,
    { ...job, id: 2, url: "b", score: 75, location: "Mumbai" },
    { ...job, id: 3, url: "c", saved: 7 },
    { ...job, id: 4, url: "d", closed: true },
    { ...job, id: 5, url: "e", checks: [{ result: "Conflict" }] },
    { ...job, id: 6, url: "a" },
  ] as Job[];
  expect(
    picks(rows, { city: "Mumbai", role: "", work_mode: "" }).map((x) => x.id),
  ).toEqual([2, 1]);
});
