import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkWorkspace, rotateDefault } from "../tools/password.mjs";

function config(mode, password) {
  return {
    services: {
      app: { environment: { WORKSPACE: mode } },
      db: { environment: { POSTGRES_PASSWORD: password } },
    },
    volumes: { data: { name: "applypilot-personal-postgres" } },
  };
}
test("only personal workspaces require a unique password", () => {
  checkWorkspace(config("demo", "localdemo"));
  checkWorkspace(config("personal", "custom"));
  for (const value of ["localdemo", "", undefined])
    assert.throws(
      () => checkWorkspace(config("personal", value)),
      /unique database password/,
    );
});
test("interrupted rotation preserves the original and pending credentials", () => {
  const cwd = process.cwd();
  const dir = mkdtempSync(join(tmpdir(), "pilot-"));
  const env = process.env;
  try {
    process.chdir(dir);
    process.env = {};
    const source = "WORKSPACE=personal\r\nPOSTGRES_PASSWORD=localdemo\r\n";
    writeFileSync(".env", source);
    const rotate = () =>
      rotateDefault(
        config("personal", "localdemo"),
        (_, options) => {
          if (options?.input) throw Error("interrupted");
        },
        ["compose"],
      );
    assert.throws(rotate, /Rotation interrupted/);
    assert.equal(readFileSync(".env", "utf8"), source);
    const pending = readFileSync(".env.pending", "utf8");
    assert.match(pending, /POSTGRES_PASSWORD=[a-f0-9]{48}\r\n$/);
    assert.throws(rotate, /earlier rotation/);
    assert.equal(readFileSync(".env.pending", "utf8"), pending);
  } finally {
    process.env = env;
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  }
});

import { prepareAccess } from "../tools/access.mjs";
test("setup preserves the existing .env and provisions one personal key", () => {
  const dir = mkdtempSync(join(tmpdir(), "pilot-access-"));
  const file = join(dir, ".env");
  try {
    const source = "WORKSPACE=personal\r\nPOSTGRES_PASSWORD=custom";
    writeFileSync(file, source);
    prepareAccess(config("demo", "localdemo"), file);
    assert.equal(readFileSync(file, "utf8"), source);
    const personal = config("personal", "custom");
    prepareAccess(personal, file);
    const saved = readFileSync(file, "utf8");
    assert.ok(saved.startsWith(source + "\n"));
    const key = saved.split("PILOT_ACCESS_KEY=")[1].trim();
    assert.match(key, /^[a-f0-9]{48}$/);
    personal.services.app.environment.PILOT_ACCESS_KEY = key;
    prepareAccess(personal, file);
    assert.equal(readFileSync(file, "utf8"), saved);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
