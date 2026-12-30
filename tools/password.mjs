import { readFileSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";

export function checkWorkspace(config) {
  const mode = config.services.app.environment.WORKSPACE;
  const password = config.services.db.environment.POSTGRES_PASSWORD;
  if (mode === "personal" && (!password || password === "localdemo")) {
    throw Error(
      "Personal mode needs a unique database password. Back up the current workspace and run npm run secure-db before setup.",
    );
  }
}

// Only replace the shipped default. Never echo a password or pass it in argv.
export function rotateDefault(config, run, compose) {
  const pending = ".env.pending";
  if (
    !existsSync(".env") ||
    config.services.app.environment.WORKSPACE !== "personal" ||
    config.services.db.environment.POSTGRES_PASSWORD !== "localdemo" ||
    config.volumes.data.name !== "applypilot-personal-postgres"
  )
    throw Error(
      "This command is only for an existing personal workspace using the demo password.",
    );
  if (
    ["WORKSPACE", "POSTGRES_PASSWORD", "PILOT_DATABASE"].some((key) =>
      Object.hasOwn(process.env, key),
    )
  )
    throw Error(
      "Clear workspace overrides from your shell and use the existing .env.",
    );
  const source = readFileSync(".env", "utf8");
  const lines =
    source.match(/^[ \t]*(?:export[ \t]+)?POSTGRES_PASSWORD[ \t]*=.*$/gm) ?? [];
  if (
    lines.length !== 1 ||
    !/^\s*POSTGRES_PASSWORD\s*=\s*localdemo\s*$/.test(lines[0])
  )
    throw Error("Expected one plain default password entry in .env.");
  if (existsSync(pending))
    throw Error(
      "An earlier rotation left .env.pending. Follow the recovery notes in README.md before retrying.",
    );
  run(["volume", "inspect", "applypilot-personal-postgres"], {
    stdio: "ignore",
  });
  run([...compose, "up", "-d", "--wait", "db"]);
  const db = [
    ...compose,
    "exec",
    "-T",
    "db",
    "psql",
    "-X",
    "-w",
    "-v",
    "ON_ERROR_STOP=1",
    "-U",
    "pilot",
    "-d",
    "pilot",
  ];
  run([...db, "-c", "SELECT 1"], { stdio: "ignore" });
  run([...compose, "stop", "app", "worker"]);
  const password = randomBytes(24).toString("hex");
  writeFileSync(
    pending,
    source.replace(lines[0], "POSTGRES_PASSWORD=" + password),
    { flag: "wx", mode: 0o600 },
  );
  try {
    run(db, {
      input: "\\password pilot\n" + password + "\n" + password + "\n",
      stdio: ["pipe", "ignore", "ignore"],
    });
    renameSync(pending, ".env");
  } catch {
    throw Error(
      "Rotation interrupted. Preserve .env and .env.pending. Read the recovery section before starting services.",
    );
  }
  console.log(
    "Personal password updated. Run npm run setup to recreate services.",
  );
}
