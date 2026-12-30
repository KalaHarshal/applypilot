import { expect, it } from "vitest";
import { demand, refine, empty } from "./demand";
const item = {
  options: ["React", "Vue"],
  profile: ["React"],
  resume: [],
  quote: "React or Vue",
  group: "Required",
};
const job = {
  id: 1,
  title: "Frontend Intern",
  company: "Example",
  url: "https://example.org/a",
  location: "Pune · Hybrid",
  items: [item, item],
  score: 70,
  saved: null,
  first_seen: "2026-12-01T10:00:00Z",
  published: null,
};
it("counts alternatives only once per unique posting", () => {
  expect(demand([job, { ...job, id: 2, url: job.url + "#role" }])).toEqual({
    total: 1,
    rows: [
      { name: "React", known: true, count: 1 },
      { name: "Vue", known: false, count: 1 },
    ],
  });
});
it("does not collapse postings without URLs", () =>
  expect(
    demand([
      { ...job, url: "" },
      { ...job, url: "", id: 2 },
    ]).total,
  ).toBe(2));
it("supports old searches and compound filters", () => {
  expect(refine(job, {})).toBe(true);
  expect(
    refine(job, {
      ...empty,
      city: "pUne",
      mode: "Hybrid",
      skill: "React",
      minimum: 70,
      exclude: "Lead, Senior",
    }),
  ).toBe(true);
  for (const q of [
    { exclude: "lead, intern" },
    { city: "Mumbai" },
    { mode: "Remote" },
    { skill: "React Native" },
    { minimum: 71 },
  ])
    expect(refine(job, q)).toBe(false);
  expect(refine({ ...job, saved: 4 }, { hide_saved: true })).toBe(false);
});
it("uses first seen only when publication is missing", () => {
  const now = Date.parse("2026-12-03T10:00:00Z");
  expect(refine(job, { days: 3 }, now)).toBe(true);
  expect(
    refine({ ...job, published: "2026-10-30T00:00:00Z" }, { days: 3 }, now),
  ).toBe(false);
});
it("matches alternate city spellings without loosening unrelated filters", () => {
  expect(
    refine({ ...job, location: "Bangalore, Karnataka" }, { city: "Bengaluru" }),
  ).toBe(true);
  expect(
    refine(
      { ...job, location: "Gurugram" },
      { city: "Gurgaon", mode: "Hybrid" },
    ),
  ).toBe(false);
});

it("separates India internships, fresher roles and ambiguous locations", () => {
  expect(
    refine(job, {
      india: true,
      stage: "Internship",
      eligibility: "Needs review",
    }),
  ).toBe(true);
  expect(
    refine({ ...job, location: "Indianapolis, IN" }, { india: true }),
  ).toBe(false);
  expect(refine({ ...job, location: "Remote" }, { india: true })).toBe(false);
  expect(
    refine(
      { ...job, title: "Graduate Engineer Trainee" },
      { stage: "Fresher" },
    ),
  ).toBe(true);
  expect(
    refine({ ...job, title: "Senior Software Engineer" }, { stage: "Fresher" }),
  ).toBe(false);
  expect(
    refine({ ...job, title: "Internal Tools" }, { stage: "Internship" }),
  ).toBe(false);
});
it("keeps unknown checks separate from explicit matches", () => {
  const batch = {
    field: "grad_year",
    actual: 2027,
    value: 2027,
    quote: "2027 batch",
    result: "Meets",
  };
  expect(
    refine({ ...job, checks: [batch] }, { eligibility: "Detected checks met" }),
  ).toBe(true);
  expect(
    refine(
      { ...job, checks: [batch, { ...batch, result: "Unknown" }] },
      { eligibility: "Detected checks met" },
    ),
  ).toBe(false);
  expect(
    refine(
      { ...job, checks: [batch, { ...batch, result: "Conflict" }] },
      { eligibility: "Conflict" },
    ),
  ).toBe(true);
});
it("counts distinct roles sharing one application page", () => {
  expect(
    demand([
      { ...job, fingerprint: "one" },
      { ...job, id: 2, title: "Backend Intern", fingerprint: "two" },
    ]).total,
  ).toBe(2);
});
