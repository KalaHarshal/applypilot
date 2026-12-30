import { appendFileSync, readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

export function prepareAccess(config, file = ".env") {
  const env = config.services.app.environment;
  if (env.WORKSPACE !== "personal") return;
  if (env.PILOT_ACCESS_KEY) {
    if (!/^[a-f0-9]{48}$/.test(env.PILOT_ACCESS_KEY))
      throw Error(
        "Invalid PILOT_ACCESS_KEY. Remove that entry and run setup to generate a new key.",
      );
    return;
  }
  if (
    Object.hasOwn(process.env, "PILOT_ACCESS_KEY") ||
    /^\s*(?:export\s+)?PILOT_ACCESS_KEY\s*=/m.test(readFileSync(file, "utf8"))
  )
    throw Error(
      "Remove the empty PILOT_ACCESS_KEY override and run setup again.",
    );
  appendFileSync(
    file,
    "\nPILOT_ACCESS_KEY=" + randomBytes(24).toString("hex") + "\n",
  );
  console.log(
    "A personal access key was added to .env. Use PILOT_ACCESS_KEY to unlock the browser.",
  );
}
