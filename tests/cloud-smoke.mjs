// Explicit opt-in. Exercises the configured private store with an ephemeral identity.
import handler from "../api/account.mjs";
import { randomBytes } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";

if (process.env.APPLYPILOT_STORE_TEST !== "1")
  throw Error("Requires APPLYPILOT_STORE_TEST=1");
const username = "qa-" + randomBytes(12).toString("hex"),
  password = randomBytes(32).toString("hex");
let cookie = "",
  revision;
async function call(action, more = {}) {
  let status, body;
  await handler(
    {
      method: "POST",
      headers: {
        cookie,
        host: "qa.test",
        origin: "https://qa.test",
        "content-type": "application/json",
        "x-applypilot": "1",
      },
      body: { username, action, ...more },
    },
    {
      setHeader(k, v) {
        if (k === "Set-Cookie") cookie = v.split(";")[0];
      },
      status(n) {
        status = n;
        return this;
      },
      json(data) {
        body = data;
      },
    },
  );
  if (status !== 200) throw Error(action + " failed with " + status);
  if (body.revision) revision = body.revision;
  console.log("Verified " + action);
  return body;
}
await call("signup", { password });
try {
  await pause(1500);
  await call("save", {
    revision,
    space: { version: 1, profile: { name: "Test" }, jobs: [] },
  });
  await pause(1500);
  await call("logout");
  await pause(1500);
  await call("login", { password });
  const current = await call("session");
  if (current.space?.profile.name !== "Test") throw Error("Data mismatch");
} finally {
  await pause(1600);
  if (!cookie) await call("login", { password });
  await call("delete", { revision, password });
}
