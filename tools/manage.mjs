import { prepareAccess } from "./access.mjs";
import { checkWorkspace, rotateDefault } from "./password.mjs";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  existsSync,
  writeFileSync,
  openSync,
  closeSync,
  unlinkSync,
} from "node:fs";
import { createServer } from "node:net";
function run(args, options = {}) {
  const result = spawnSync("docker", args, { stdio: "inherit", ...options });
  if (result.error || result.status !== 0)
    throw Error(
      result.error?.message ||
        "Docker command failed. Check Docker Desktop and the output above.",
    );
  return result.stdout;
}
const all = ["compose", "-f", "compose.yaml", "-f", "compose.full.yaml"];
const compose = ["compose", "-f", "compose.yaml"];
const json = (...args) =>
  run([...compose, ...args], {
    stdio: ["ignore", "pipe", "inherit"],
    encoding: "utf8",
  });
async function doctor() {
  run(["info", "--format", "Docker {{.ServerVersion}}"]);
  run([...compose, "config", "-q"]);
  run([...all, "config", "-q"]);
  run([...all, "ps", "-a"]);
  const { PILOT_ACCESS_KEY: accessKey } = JSON.parse(
    json("config", "--format", "json"),
  ).services.app.environment;
  const results = await Promise.allSettled(
    ["health", "connection", "personal/mode"].map(async (path) => {
      const response = await fetch("http://127.0.0.1:3000/api/v1/" + path, {
        redirect: "error",
        headers:
          accessKey && path !== "health"
            ? { Authorization: "Bearer " + accessKey }
            : {},
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) throw Error(String(response.status));
      return response.json();
    }),
  );
  const [health, extension, mode] = results.map((r) => r.value);
  if (!health?.database) {
    const free = await new Promise((resolve) => {
      const s = createServer();
      s.once("error", () => resolve(false));
      s.listen(3000, "127.0.0.1", () => s.close(() => resolve(true)));
    });
    throw Error(
      free
        ? "Port 3000 is free. Run npm start."
        : "Port 3000 is occupied or ApplyPilot is starting. Check docker compose logs app setup.",
    );
  }
  console.log(
    "Workspace",
    health.mode,
    "Database",
    health.database,
    "Worker",
    health.worker,
  );
  console.log(
    "Extension",
    extension ?? "Unavailable",
    "Local LaTeX PDF",
    mode?.pdf ? "enabled" : "optional · use npm run full",
  );
  const model = JSON.parse(json("config", "--format", "json")).services.app
    .environment.OLLAMA_MODEL;
  console.log("Optional Ollama model", model || "not configured");
  if (model)
    run([
      ...compose,
      "exec",
      "-T",
      "app",
      "python",
      "-c",
      "import json,os,urllib.request; names=[x['name'] for x in json.load(urllib.request.urlopen('http://host.docker.internal:11434/api/tags',timeout=4))['models']]; print('Model installed',any(n==os.environ['OLLAMA_MODEL'] or n==os.environ['OLLAMA_MODEL']+':latest' for n in names))",
    ]);
}
function prepare() {
  const config = JSON.parse(json("config", "--format", "json"));
  checkWorkspace(config);
  prepareAccess(config);
}
try {
  switch (process.argv[2]) {
    case "secure-db":
      rotateDefault(
        JSON.parse(json("config", "--format", "json")),
        run,
        compose,
      );
      process.exit(0);
    case "setup":
      run(["info", "--format", "Docker {{.ServerVersion}}"]);
      if (!existsSync(".env")) {
        const volumes = run(["volume", "ls", "--format", "{{.Name}}"], {
          stdio: ["ignore", "pipe", "inherit"],
          encoding: "utf8",
        });
        if (volumes.split(/\r?\n/).includes("applypilot-personal-postgres"))
          throw Error(
            "Existing personal database detected. Restore your original .env before setup.",
          );
        writeFileSync(
          ".env",
          "WORKSPACE=personal\nPOSTGRES_PASSWORD=" +
            randomBytes(24).toString("hex") +
            "\n",
          { flag: "wx", mode: 0o600 },
        );
      }
      prepare();
      run([...compose, "up", "--build", "-d"]);
      break;
    case "start":
      prepare();
      run([...compose, "up", "-d"]);
      break;
    case "full":
      prepare();
      run([...all, "up", "--build", "-d"]);
      break;
    case "stop":
      run([...all, "stop"]);
      break;
    case "doctor":
      await doctor();
      break;
    case "backup": {
      const name = "applypilot-" + Date.now() + ".dump";
      const fd = openSync(name, "wx", 0o600);
      try {
        run(
          [
            ...compose,
            "exec",
            "-T",
            "db",
            "sh",
            "-c",
            'exec pg_dump -U pilot -Fc --no-owner --no-acl "$POSTGRES_DB"',
          ],
          { stdio: ["ignore", fd, "inherit"] },
        );
      } catch (err) {
        closeSync(fd);
        unlinkSync(name);
        throw err;
      }
      closeSync(fd);
      console.log("Backup saved", name);
      break;
    }
    default:
      throw Error("Unknown command");
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
