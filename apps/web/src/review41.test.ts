import { expect, it } from "vitest";
import { quality } from "./quality";
import { fit } from "./discover/fit";
import { rankJobs } from "./today";
import { matches } from "./discover/Searches";
import type { Job } from "./discover/models";

const group = {
  group: "Required",
  options: ["React", "Vue"],
  profile: ["React"],
  resume: ["Vue"],
  quote: "React or Vue",
};
const check = {
  field: "grad_year",
  value: 2027,
  result: "Meets",
  quote: "2027",
  actual: 2027,
};
const job = {
  title: "Engineer",
  location: "Pune",
  items: [group],
  checks: [check],
  score: 60,
  id: 1,
  first_seen: "2026-12-01",
  company: "Demo",
  closed: false,
} as Job;
const criteria = {
  search: "",
  source: "",
  filter: "Required skills and checks met",
};
it("requires resume evidence for each required group and at least one explicit check", () => {
  expect(matches(job, criteria)).toBe(true);
  for (const patch of [
    { checks: [] },
    { checks: [{ ...check, result: "Unknown" }] },
    { items: [] },
    { items: [{ ...group, resume: [] }] },
    { closed: true },
  ]) {
    expect(matches({ ...job, ...patch }, criteria)).toBe(false);
  }
});
it("distinguishes a profile-only alternative from a missing skill", () => {
  const result = fit({
    ...job,
    items: [
      { ...group, resume: [] },
      { ...group, resume: [], profile: [], options: ["Redis"] },
      { ...group, group: "Preferred" },
    ],
  });
  expect(result).toMatchObject({
    total: 2,
    covered: 0,
    profileOnly: ["React or Vue"],
    gaps: ["Redis"],
  });
});
it("ranks required evidence before overall score and conflicts last", () => {
  const partial = {
    ...job,
    id: 2,
    score: 99,
    items: [group, { ...group, resume: [] }],
  };
  const conflict = {
    ...job,
    id: 3,
    score: 100,
    checks: [{ ...check, result: "Conflict" }],
  };
  expect(
    rankJobs([partial, conflict, job], undefined, "Resume fit").map(
      (x) => x.id,
    ),
  ).toEqual([1, 2, 3]);
  expect(
    rankJobs([partial, conflict, job], undefined, "Best match").map(
      (x) => x.id,
    ),
  ).toEqual([2, 1, 3]);
});
const profile = { name: "Maya", email: "maya@example.org", education: "CSE" };
const project = {
  name: "Portal",
  stack: "React",
  contribution: "Built a searchable course portal.",
};
const copy = { version: 1, groups: "Web: React", projects: [project] };
it("scores only concrete checks and never awards bullet points to an empty draft", () => {
  expect(quality(copy, profile).score).toBe(100);
  expect(
    quality(
      { ...copy, groups: "Web:", projects: [] },
      { name: "", email: null, education: "" },
    ).score,
  ).toBe(0);
  const report = quality(
    {
      ...copy,
      projects: [
        project,
        {
          ...project,
          contribution:
            "built a searchable course portal\n" + "long ".repeat(40),
        },
      ],
    },
    profile,
  );
  expect(report).toMatchObject({ score: 80, repeated: 1, long: 1 });
});
