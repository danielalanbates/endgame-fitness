// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import proxy, { UPSTREAM } from "../proxy/worker.mjs";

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
test("upstream redirects never leak the pages.dev host", async () => {
  const { response } = await through("https://batesai.org/endgamefitness", {}, () =>
    new Response(null, { status: 308, headers: { Location: `https://${UPSTREAM}/endgamefitness/` } }));
  assert.equal(response.headers.get("Location"), "/endgamefitness/");
});
test("www serves the same app", async () => {
  const { seen } = await through("https://www.batesai.org/endgamefitness/app.mjs");
  assert.equal(seen[0].request.url, `https://${UPSTREAM}/endgamefitness/app.mjs`);
});
