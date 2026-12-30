import { expect, it } from "vitest";
import { due, lane, localDay, type Card } from "./data";
it("keeps assessment separate from an interview", () => {
  expect(lane("Assessment")).toBe("Applied");
  expect(lane("Preparing")).toBe("Saved");
  expect(lane("Declined")).toBe("Closed");
});
it("uses the local calendar day, including midnight", () => {
  expect(localDay(new Date(2026, 0, 1, 0, 1))).toBe("2026-01-01");
});
it("includes today and overdue but excludes closed roles", () => {
  const row = { stage: "Saved", follow_up: localDay() } as Card;
  expect(due(row)).toBe(true);
  expect(due({ ...row, follow_up: "2000-01-01" })).toBe(true);
  expect(due({ ...row, stage: "Withdrawn" })).toBe(false);
  expect(due({ ...row, follow_up: null })).toBe(false);
});
