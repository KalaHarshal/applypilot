import { expect, it } from "vitest";
import { extract, fresh, match, parseSpace, validUrl } from "./model";
it("starts without demo data", () => {
  expect(fresh().jobs).toEqual([]);
  expect(fresh().profile.name).toBe("");
});
it("keeps language and database names distinct", () => {
  expect(
    match(
      "Java, SQL, React.js, NodeJS, C++",
      "JavaScript, PostgreSQL, React, Node.js",
    ).missing,
  ).toEqual(["SQL", "Java", "C++"]);
});
it("separates résumé fields", () => {
  expect(
    extract(
      "Ada\nada@example.com\nTechnical Skills:\nReact\nWork Experience\nEngineer\nProjects\nApp",
    ),
  ).toEqual({
    name: "Ada",
    contact: "ada@example.com",
    skills: "React",
    experience: "Engineer",
    projects: "App",
  });
});
it("rejects invalid backups and unsafe links", () => {
  expect(() =>
    parseSpace(JSON.stringify({ ...fresh(), jobs: [{}] })),
  ).toThrow();
  expect(validUrl("javascript:alert(1)")).toBe(false);
  expect(validUrl("https://example.org")).toBe(true);
  expect(parseSpace(JSON.stringify(fresh()))).toEqual(fresh());
});
