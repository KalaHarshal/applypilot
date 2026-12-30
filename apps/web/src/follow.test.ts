import { it, expect } from "vitest";
import { waiting, draft } from "./follow";
import type { Card } from "./tracker/data";
import { signals } from "./discover/signals";
const now = new Date("2026-12-22T10:00:00Z");
const row = {
  id: 1,
  company: "Orbit",
  title: "Developer",
  stage: "Applied",
  applied_at: "2026-12-15T10:00:00Z",
  follow_up: null,
} as Card;
it("prioritizes dates and excludes closed applications and logged replies from quiet suggestions", () => {
  const rows = waiting(
    [
      row,
      { ...row, id: 2 },
      { ...row, id: 3, stage: "Rejected" },
      { ...row, id: 4, follow_up: "2026-12-20" },
      { ...row, id: 5, follow_up: "2027-01-02" },
    ],
    new Set([2]),
    now,
  );
  expect(rows.map((r) => r.job.id)).toEqual([4, 1, 5, 2]);
  expect(rows.filter((r) => r.quiet).map((r) => r.job.id)).toEqual([1]);
  expect(draft(row)).toContain("Orbit");
});
it("matches multiple role and city preferences and completed projects only once", () => {
  const items = [
    {
      options: ["React"],
      group: "Required",
      quote: "React",
      profile: [],
      resume: [],
    },
  ];
  expect(
    signals(
      { title: "Full-stack Developer", location: "Bangalore Hybrid", items },
      {
        city: "Pune",
        cities: "Mumbai, Bengaluru",
        work_mode: "Hybrid",
        role: "Data Analyst",
        roles: "Full Stack Developer",
        project_skills: ["React"],
      },
    ),
  ).toEqual(["Target role", "Preferred city", "Hybrid", "Project · React"]);
});
