import { it, expect } from "vitest";
import { pageFor } from "./navigation";
import { uniqueRoles } from "./discover/feed";
import type { Job } from "./discover/Discover";
it("resolves workspace pages and existing extension links", () => {
  expect(
    [
      "",
      "#profile",
      "#history",
      "#status",
      "#applications/1/studio",
      "#discover",
      "#resume/4/latex",
      "#practice",
      "#planner/7",
      "#unknown",
    ].map(pageFor),
  ).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 7, 0]);
});
it("groups canonical links while preserving different openings and preferring active jobs", () => {
  const rows = [
    { id: 3, fingerprint: "x", closed: true },
    { id: 2, fingerprint: "y" },
    { id: 1, fingerprint: "x", closed: false },
  ] as Job[];
  expect(uniqueRoles(rows).map((j) => [j.id, j.copies ?? 1])).toEqual([
    [2, 1],
    [1, 2],
  ]);
  expect(rows[2].copies).toBeUndefined();
});
