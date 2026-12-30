import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { accounts } from "../server/accounts.mjs";
test("account lifecycle and session isolation", async () => {
  const db = new Map();
  const service = accounts({
    read: (k) => structuredClone(db.get(k)),
    write(k, value, etag) {
      assert.equal(db.get(k)?.etag, etag);
      db.set(k, { value, etag: randomUUID() });
    },
    remove: (k) => db.delete(k),
  });
  const username = "test-user",
    password = randomUUID(),
    headers = {
      host: "workspace.test",
      origin: "https://workspace.test",
      "x-applypilot": "1",
      "content-type": "application/json",
    };
  async function call(
    action,
    cookie = "",
    values = {},
    origin = headers.origin,
  ) {
    let status, body, issued;
    await service(
      {
        method: "POST",
        headers: { ...headers, cookie, origin },
        body: { action, username, ...values },
      },
      {
        setHeader(k, v) {
          if (k === "Set-Cookie") {
            assert.match(v, /Secure; HttpOnly; SameSite=Strict/);
            issued = v.split(";")[0];
          }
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
    return { status, body, issued };
  }
  assert.equal(
    (await call("signup", "", { password }, "https://other.test")).status,
    403,
  );
  const a = await call("signup", "", { password });
  assert.equal(a.status, 200);
  assert.equal((await call("signup", "", { password })).status, 409);
  assert.equal(
    (await call("login", "", { password: randomUUID() })).status,
    401,
  );
  const second = await call("signup", "", { username: "other", password });
  const save = {
    revision: a.body.revision,
    space: { version: 1, jobs: [], profile: { name: "Candidate" } },
  };
  assert.equal((await call("save", second.issued, save)).status, 401);
  assert.equal((await call("save", a.issued, save)).status, 200);
  assert.equal((await call("save", a.issued, save)).status, 409);
  assert.equal((await call("session", second.issued)).body.space, null);
  const reset = await call("recover", "", { password, code: a.body.recovery });
  assert.equal(reset.status, 200);
  assert.equal(
    (await call("recover", "", { password, code: a.body.recovery })).status,
    401,
  );
  assert.equal((await call("session", a.issued)).status, 401);
  assert.equal((await call("logout", reset.issued)).status, 200);
  assert.equal((await call("session", reset.issued)).status, 401);
  const login = await call("login", "", { password });
  assert.deepEqual(login.body.space, save.space);
  assert.equal(
    (
      await call("delete", login.issued, {
        password,
        revision: login.body.revision,
      })
    ).status,
    200,
  );
  assert.equal(db.size, 1);
});
