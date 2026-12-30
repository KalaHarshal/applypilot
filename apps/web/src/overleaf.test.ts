import { it, expect } from "vitest";
import { strFromU8, strToU8, zipSync, unzipSync } from "fflate";
import { loadTemplate, mergeTemplate } from "./overleaf";
const file = strToU8(
  "Header\r\n% APPLYPILOT_PROJECTS\r\n% APPLYPILOT_SKILLS\r\nFooter",
);
const draft = {
  version: 1,
  groups: "C# & SQL",
  projects: [{ name: "A_B", contribution: "Improved by 20%\nBuilt a tool" }],
};
it("escapes user content and preserves surrounding text", () => {
  const output = strFromU8(mergeTemplate(loadTemplate("one.tex", file), draft));
  expect(output).toContain("C\\# \\& SQL");
  expect(output).toContain("20\\%");
  expect(output).toMatch(/^Header[^]*Footer$/);
  expect(output).not.toContain("APPLYPILOT");
});
it("preserves companion files without mutating the master", () => {
  const template = loadTemplate(
    "project.zip",
    zipSync({ "main.tex": file, "parts/layout.sty": strToU8("layout") }),
  );
  const result = unzipSync(mergeTemplate(template, draft));
  expect(strFromU8(result["parts/layout.sty"])).toBe("layout");
  expect(template.files!["main.tex"]).toEqual(file);
  expect(strFromU8(result["main.tex"])).toContain("A\\_B");
});
it("rejects duplicate slots, missing slots and unsafe paths", () => {
  for (const bad of ["missing", strFromU8(file) + "\n% APPLYPILOT_SKILLS"])
    expect(() => loadTemplate("one.tex", strToU8(bad))).toThrow();
  expect(() =>
    loadTemplate("one.zip", zipSync({ "main.tex": file, "../outside": file })),
  ).toThrow();
});

import { visualTex, projectBlocks } from "./overleaf";
it("exports visual sections in order and escapes LaTeX commands", () => {
  const source = visualTex<"skills" | "projects">({
    name: "A & B",
    headline: "C#",
    contact: "a_b@example.com",
    order: ["projects", "skills"],
    projects: projectBlocks(draft.projects),
    skills: "50% SQL\n\\input{secret}",
  });
  expect(source.indexOf("Projects")).toBeLessThan(source.indexOf("Skills"));
  expect(source).toContain("50\\% SQL");
  expect(source).toContain("A\\_B");
  expect(source).not.toContain("\\input{secret}");
  expect(source).toContain("C\\#");
});
