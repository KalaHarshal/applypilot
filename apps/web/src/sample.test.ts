import { afterEach, expect, it, vi } from "vitest";
import { jobs, request, match } from "./sample";
afterEach(() => {
  vi.unstubAllGlobals();
});
it("distinguishes Java from JavaScript and SQL from PostgreSQL", () => {
  expect(
    match(
      "Java, SQL, React and Node.js.",
      "JavaScript PostgreSQL React Node.js",
    ),
  ).toEqual({
    required: ["React", "SQL", "Node.js", "Java"],
    found: ["React", "Node.js"],
    missing: ["SQL", "Java"],
  });
});
it("persists edits, rejects stale versions and blocks non-web links", () => {
  let data = "";
  vi.stubGlobal("localStorage", {
    getItem: () => data,
    setItem: (_: string, s: string) => {
      data = s;
    },
  });
  const job = {
    title: "Intern",
    company: "Sample",
    url: "",
    location: "",
    description: "React",
  };
  expect(() =>
    request("applications", { ...job, url: "file:///local" }),
  ).toThrow();
  request("applications", job);
  expect(request("applications", job)).toMatchObject({ duplicate: true });
  const path = "applications/" + jobs()[0].id;
  request(path, { stage: "Applied", version: 1 });
  expect(() => request(path, { stage: "Offer", version: 1 })).toThrow();
  expect(jobs()[0].stage).toBe("Applied");
});
