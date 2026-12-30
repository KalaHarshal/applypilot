import { randomBytes, createHash, timingSafeEqual, scrypt } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);
const random = () => randomBytes(32).toString("base64url");
const digest = (value) => createHash("sha256").update(value).digest("hex");
const ttl = 7 * 86400;
const cookie = "__Host-applypilot";
const limits = new Map();
function allowed(key, max) {
  const now = Date.now();
  if (limits.size > 4000)
    for (const [id, row] of limits) if (row.until <= now) limits.delete(id);
  const row = limits.get(key);
  if (!row || row.until <= now) {
    if (limits.size >= 5000) return false;
    limits.set(key, { until: now + 60000, n: 1 });
    return true;
  }
  return ++row.n <= max;
}
async function hash(password, salt) {
  return (
    await derive(password, salt, 32, {
      N: 131072,
      r: 8,
      p: 1,
      maxmem: 192 * 1024 ** 2,
    })
  ).toString("hex");
}
const equal = (a, b) =>
  timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
const valid = (name) => /^[a-z0-9][a-z0-9_-]{2,31}$/.test(name);
const conflict =
  "Workspace changed elsewhere. Download a backup before refreshing.";
export function accounts(store) {
  return async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const send = (status, body) =>
      res
        .status(status)
        .json(typeof body === "string" ? { error: body } : body);
    const setCookie = (value) =>
      res.setHeader(
        "Set-Cookie",
        cookie +
          "=" +
          value +
          "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=" +
          (value ? ttl : 0),
      );
    if (
      req.method !== "POST" ||
      req.headers["x-applypilot"] !== "1" ||
      req.headers.origin !== "https://" + req.headers.host ||
      !req.headers["content-type"]?.startsWith("application/json")
    )
      return send(403, "Open ApplyPilot in a new tab.");
    try {
      const body = req.body ?? {};
      if (Buffer.byteLength(JSON.stringify(body)) > 2000000)
        return send(
          413,
          "Workspace exceeds the 2 MB account limit. Export a backup.",
        );
      const { action, password, code } = body;
      const auth = ["signup", "login", "recover"].includes(action);
      const session =
        req.headers.cookie
          ?.split(/;\s*/)
          .find((c) => c.startsWith(cookie + "="))
          ?.slice(cookie.length + 1) || "";
      const [handle, token] = session.split(".");
      const username = auth
        ? String(body.username || "")
            .trim()
            .toLowerCase()
        : handle;
      const unauthorized = () => send(401, "Please sign in again.");
      if (!valid(username))
        return auth
          ? send(
              400,
              "Use 3–32 letters, numbers, underscores or hyphens. Start with a letter or number.",
            )
          : unauthorized();
      if (!auth && !token) return unauthorized();
      if (auth) {
        if (
          typeof password !== "string" ||
          password.length < 12 ||
          password.length > 128
        )
          return send(400, "Choose a password of 12–128 characters.");
        const ip =
          req.headers["x-real-ip"] ||
          req.headers["x-forwarded-for"] ||
          "unknown";
        if (!allowed("ip:" + ip, 18) || !allowed("user:" + username, 10))
          return send(429, "Too many attempts. Try again in one minute.");
      }
      const path = "accounts/v1/" + digest(username) + ".json";
      const entry = await store.read(path);
      let account = entry?.value;
      const write = async () => store.write(path, account, entry?.etag);
      const result = () => ({
        username,
        revision: account.revision,
        space: account.space,
      });
      if (auth) {
        const salt = action === "login" && account ? account.salt : random();
        const verifier = await hash(password, salt);
        const mismatch = () =>
          send(401, "Check your username and credentials.");
        let recovery;
        if (action === "signup") {
          if (account)
            return send(
              409,
              "This username is taken. Sign in or choose another.",
            );
          account = { sessions: [], space: null, revision: random() };
        } else if (!account) return mismatch();
        if (action === "login" && !equal(account.verifier, verifier))
          return mismatch();
        if (
          action === "recover" &&
          (typeof code !== "string" ||
            !equal(account.recovery, digest(code.trim())))
        )
          return mismatch();
        if (action !== "login") {
          recovery = random();
          Object.assign(account, {
            salt,
            verifier,
            recovery: digest(recovery),
            sessions: [],
          });
        }
        const secret = random();
        account.sessions = [
          ...account.sessions.filter((s) => s.until > Date.now()).slice(-4),
          { hash: digest(secret), until: Date.now() + ttl * 1000 },
        ];
        await write();
        setCookie(username + "." + secret);
        return send(200, { ...result(), recovery });
      }
      const current = account?.sessions.find(
        (s) => s.until > Date.now() && equal(s.hash, digest(token)),
      );
      if (!current) return unauthorized();
      if (action === "session") return send(200, result());
      if (body.username !== username) return unauthorized();
      if (action === "logout") {
        account.sessions = account.sessions.filter((s) => s !== current);
        await write();
        setCookie("");
        return send(200, { ok: true });
      }
      if (body.revision !== account.revision) return send(409, conflict);
      if (action === "delete") {
        if (
          !allowed("delete:" + username, 5) ||
          typeof password !== "string" ||
          password.length > 128 ||
          !equal(account.verifier, await hash(password, account.salt))
        )
          return send(403, "Check your password or try later.");
        await store.remove(path, entry.etag);
        setCookie("");
        return send(200, { ok: true });
      }
      if (
        action !== "save" ||
        body.space?.version !== 1 ||
        !Array.isArray(body.space.jobs) ||
        typeof body.space.profile?.name !== "string"
      )
        return send(400, "Invalid workspace.");
      account.space = body.space;
      account.revision = random();
      await write();
      return send(200, { revision: account.revision });
    } catch (e) {
      if (e.name === "BlobPreconditionFailedError") return send(409, conflict);
      console.error("Account store error", e.name);
      return send(
        503,
        "Account service temporarily unavailable. Please retry.",
      );
    }
  };
}
