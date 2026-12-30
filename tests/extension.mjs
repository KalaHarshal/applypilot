// Exercise worker dispatch with the Chrome storage and transport boundaries stubbed.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
test("only the popup can write, and the bearer token stays inside the worker", async () => {
  const state = {};
  let dispatch;
  let revoked = false;
  let override;
  const root = "chrome-extension://" + "a".repeat(32) + "/";
  const chrome = {
    storage: {
      local: {
        setAccessLevel: () => {},
        get: async () => state,
        set: async (v) => Object.assign(state, v),
        remove: async (k) => delete state[k],
      },
    },
    runtime: {
      onMessage: { addListener: (fn) => (dispatch = fn) },
      getURL: (s) => root + s,
    },
  };
  const fetch = async (url, options) => {
    if (override) return override();
    assert.equal(options.method, "POST");
    if (url.endsWith("/status"))
      return new Response("Bad gateway", { status: 502 });
    if (url.endsWith("/fields")) {
      assert.equal(options.headers.Authorization, "Bearer secret");
      return Response.json({ values: { name: "Maya" } });
    }
    if (url.endsWith("/pair")) return Response.json({ token: "secret" });
    assert.equal(url, "http://127.0.0.1:3000/api/v1/extension/capture");
    assert.equal(options.headers.Authorization, "Bearer secret");
    return revoked
      ? Response.json({ detail: "Revoked" }, { status: 401 })
      : Response.json({ id: 1, duplicate: false });
  };
  runInNewContext(
    readFileSync(
      new URL("../apps/extension/worker.js", import.meta.url),
      "utf8",
    ),
    { chrome, fetch, AbortSignal },
  );
  const send = (type, page = "popup.html") =>
    new Promise((resolve) =>
      dispatch({ type, data: {} }, { url: root + page }, resolve),
    );
  assert.equal(
    dispatch({}, { url: "https://example.org" }, () => {}),
    false,
  );
  assert.match((await send("capture")).error, /Pair/);
  const result = await send("pair", "popup.html?toolbar");
  assert.equal(result.paired, true);
  assert.equal(result.token, undefined);
  assert.equal((await send("fields")).values.name, "Maya");
  assert.equal((await send("capture")).id, 1);
  assert.match((await send("status")).error, /HTTP 502.*doctor/);
  override = () => Response.json({ ok: true });
  for (const type of ["status", "capture", "check", "fields", "pair"]) {
    assert.match((await send(type)).error, /Unexpected response/);
  }
  override = () => {
    throw Object.assign(new Error(), { name: "TimeoutError" });
  };
  assert.match((await send("status")).error, /doctor/);
  override = () => Response.json({ detail: "Expired code" }, { status: 401 });
  assert.equal((await send("pair")).error, "Expired code");
  assert.equal(state.token, "secret");
  override = undefined;
  revoked = true;
  assert.equal((await send("capture")).error, "Revoked");
  assert.equal(state.token, undefined);
});
