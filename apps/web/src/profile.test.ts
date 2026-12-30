import { it, expect } from "vitest";
import { progress, blank, parseSkills } from "./profile";
it("does not count the default preference as work completed", () =>
  expect(progress(blank).done).toBe(0));
it("counts the skills field only once", () =>
  expect(progress({ ...blank, skills: ["Java", "SQL"] }).done).toBe(1));
it("handles commas and whitespace", () =>
  expect(parseSkills(" React, , C++,")).toEqual(["React", "C++"]));
