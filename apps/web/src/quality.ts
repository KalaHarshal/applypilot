import type { Draft } from "./overleaf";
import type { Profile } from "./profile";

export function quality(
  copy: Draft,
  profile: Pick<
    Profile,
    "name" | "email" | "schools" | "education" | "employment"
  >,
) {
  const bullets = copy.projects
    .flatMap((p) => p.contribution.split(/\r?\n/))
    .map((s) => s.trim())
    .filter(Boolean);
  const repeated =
    bullets.length -
    new Set(
      bullets.map((s) =>
        s
          .toLowerCase()
          .replace(/[. ]+$/, "")
          .replace(/\s+/g, " "),
      ),
    ).size;
  const long = bullets.filter((s) => s.length > 180).length;
  const hasProjects = copy.projects.length > 0;
  const checks = [
    [
      15,
      Boolean(profile.name.trim() && profile.email?.trim()),
      "Include a name and email",
    ],
    [
      10,
      Boolean(
        profile.schools?.trim() ||
        profile.education?.trim() ||
        profile.employment?.trim(),
      ),
      "Include education or employment",
    ],
    [
      15,
      Boolean(copy.groups.replace(/^[^:\n]+:/gm, "").match(/[\p{L}\p{N}]/u)),
      "List skills beyond category labels",
    ],
    [
      15,
      hasProjects &&
        copy.projects.every((p) => p.name.trim() && p.stack?.trim()),
      "Name each project and its technology stack",
    ],
    [
      25,
      hasProjects &&
        copy.projects.every(
          (p) => p.contribution.trim().split(/\s+/).length >= 5,
        ),
      "Describe each project contribution in at least five words",
    ],
    [10, bullets.length > 0 && !repeated, "Avoid repeated bullet text"],
    [10, bullets.length > 0 && !long, "Keep each bullet within 180 characters"],
  ] as const;
  return {
    checks,
    repeated,
    long,
    score: checks.reduce((n, [weight, passed]) => n + (passed ? weight : 0), 0),
  };
}
