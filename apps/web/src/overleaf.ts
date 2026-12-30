import { unzipSync, zipSync, strToU8 } from "fflate";
export type Draft = {
  version: number;
  groups: string;
  projects: { name: string; stack?: string; contribution: string }[];
};
export type Template = {
  name: string;
  source: string;
  files?: Record<string, Uint8Array>;
};
const projects = /^[ \t]*% APPLYPILOT_PROJECTS[ \t]*\r?$/gm;
const skills = /^[ \t]*% APPLYPILOT_SKILLS[ \t]*\r?$/gm;
export function loadTemplate(name: string, data: Uint8Array): Template {
  if (data.length > 5000000 || !/[.](zip|tex)$/i.test(name))
    throw Error("Choose a .tex or .zip up to 5 MB.");
  let files: Template["files"];
  if (/\.zip$/i.test(name)) {
    let budget = 12000000;
    const seen = new Set<string>();
    files = unzipSync(data, {
      filter: (entry) => {
        const path = entry.name.toLowerCase();
        if (
          seen.has(path) ||
          seen.size >= 100 ||
          (budget -= entry.originalSize) < 0 ||
          /[\\:\x00-\x1f]|^\/|(^|\/)\.\.?($|\/)/.test(path) ||
          ["constructor", "__proto__", "prototype"].includes(path)
        )
          throw Error(
            "Use a ZIP with safe unique paths, up to 100 files and 12 MB expanded.",
          );
        seen.add(path);
        return true;
      },
    });
    if (!files["main.tex"]) throw Error("Place main.tex at the ZIP root.");
    data = files["main.tex"];
  }
  const source = new TextDecoder("utf-8", { fatal: true }).decode(data);
  if (
    source.match(projects)?.length !== 1 ||
    source.match(skills)?.length !== 1
  )
    throw Error("Add both marker comments exactly once, each on its own line.");
  return { name, source, files };
}
function escapeTex(text: string) {
  const special: Record<string, string> = {
    "\\": "\\textbackslash{}",
    "~": "\\textasciitilde{}",
    "^": "\\textasciicircum{}",
  };
  return text
    .trim()
    .replace(/₹/g, "INR ")
    .replace(/[\\{}$%&#_^~]/g, (ch) => special[ch] ?? "\\" + ch);
}
export function mergeTemplate(template: Template, draft: Draft) {
  const rows = draft.projects
    .map((p) =>
      [
        "\\noindent\\textbf{" +
          escapeTex(p.name) +
          "} " +
          (p.stack ? "\\textit{" + escapeTex(p.stack) + "}" : "") +
          "\\par",
        ...p.contribution
          .split(/\r?\n/)
          .filter((x) => x.trim())
          .map((x) => "\\noindent\\textbullet{} " + escapeTex(x) + "\\par"),
      ].join("\n"),
    )
    .join("\n\\smallskip\n");
  const tags = draft.groups
    .split(/\r?\n/)
    .filter((x) => x.trim())
    .map((x) => "\\noindent " + escapeTex(x) + "\\par")
    .join("\n");
  const main = strToU8(
    template.source.replace(projects, () => rows).replace(skills, () => tags),
  );
  return template.files
    ? zipSync({ ...template.files, "main.tex": main })
    : main;
}

export function visualTex<K extends string>(
  body: Record<K | "name" | "contact" | "headline", string> & { order: K[] },
) {
  const lines = (text: string) =>
    text
      .split(/\r?\n/)
      .map((line) => (line.trim() ? escapeTex(line) + "\\par" : "\\smallskip"))
      .join("\n");
  return [
    "\\documentclass[10pt,a4paper]{article}",
    "\\usepackage[margin=16mm]{geometry}",
    "\\usepackage[T1]{fontenc}",
    "\\usepackage{lmodern}",
    "\\pagestyle{empty}",
    "\\setlength{\\parindent}{0pt}",
    "\\setlength{\\parskip}{3pt}",
    "\\begin{document}",
    "\\raggedright",
    "{\\LARGE\\bfseries " + escapeTex(body.name) + "\\par}",
    "{\\large " + escapeTex(body.headline) + "\\par}",
    lines(body.contact),
    ...body.order
      .filter((k) => body[k].trim())
      .map(
        (k) =>
          "\\section*{" +
          escapeTex(k[0].toUpperCase() + k.slice(1)) +
          "}\n" +
          lines(body[k]),
      ),
    "\\end{document}",
  ].join("\n");
}

export function projectBlocks(projects: Draft["projects"]) {
  return projects
    .map(
      (p) =>
        [p.name, p.stack?.trim()].filter(Boolean).join(" · ") +
        " — " +
        p.contribution.trim().replace(/\r?\n(?:[ \t]*\r?\n)+/g, "\n"),
    )
    .join("\n\n");
}
