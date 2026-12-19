// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import proxy, { NEW_HOME, UPSTREAM } from "../proxy/worker.mjs";

async function through(url, init, reply = () => new Response("ok")) {
  const seen = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (request, options) => { seen.push({ request, options }); return reply(); };
  try { return { response: await proxy.fetch(new Request(url, init)), seen }; }
  finally { globalThis.fetch = real; }
}

test("app and API requests go upstream with method, cookie, origin and body intact", async () => {
  const { seen } = await through("https://batesai.org/api/endgame/state?x=1", { method: "PUT", body: "{}",
    headers: { Cookie: "batesai_session=abc", Origin: "https://batesai.org", "Content-Type": "application/json" } });
  const { request, options } = seen[0];
  assert.equal(request.url, `https://${UPSTREAM}/api/endgame/state?x=1`);
  assert.equal(request.method, "PUT");
  assert.equal(request.headers.get("Cookie"), "batesai_session=abc");
  assert.equal(request.headers.get("Origin"), "https://batesai.org");
  assert.equal(await request.text(), "{}");
  assert.equal(options.redirect, "manual");
});
test("look-alike paths stay with the website", async () => {
  const { seen } = await through("https://batesai.org/endgamefitness-other");
  assert.equal(seen[0].request.url, "https://batesai.org/endgamefitness-other");
});
test("app pages 301 to the new domain, API still proxies", async () => {
  const app = await through("https://batesai.org/endgamefitness/?a=1");
  assert.equal(app.response.status, 301);
  assert.equal(app.response.headers.get("Location"), `${NEW_HOME}/?a=1`);
  assert.equal(app.seen.length, 0, "no upstream fetch for a redirect");
  const root = await through("https://www.batesai.org/endgamefitness");
  assert.equal(root.response.headers.get("Location"), `${NEW_HOME}/`);
});
test("upstream redirects never leak the pages.dev host", async () => {
  const { response } = await through("https://batesai.org/api/endgame/me", {}, () =>
    new Response(null, { status: 308, headers: { Location: `https://${UPSTREAM}/api/endgame/me` } }));
  assert.equal(response.headers.get("Location"), "/api/endgame/me");
});
test("API on www still proxies to the project", async () => {
  const { seen } = await through("https://www.batesai.org/api/endgame/me");
  assert.equal(seen[0].request.url, `https://${UPSTREAM}/api/endgame/me`);
});
