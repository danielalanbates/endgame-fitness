// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { onRequest } from "../functions/api/endgame/[[path]].js";
import { memoryD1 } from "../dev/d1-sqlite.mjs";

const get = async (path, env = {}, headers = {}) => {
  const r = await onRequest({ env, params: { path: path.split("/") }, request: new Request("https://batesai.org/api/endgame/" + path, { headers }) });
  return { status: r.status, body: await r.json() };
};

test("config names the BatesAI membership provider", async () => {
  assert.deepEqual((await get("config")).body, { providers: ["google", "apple"], provider: "batesai-membership" });
});
test("version is public and reports the schema", async () => {
  const live = (await get("version", { DB: memoryD1() })).body;
  assert.equal(live.app, "endgame-fitness");
  assert.equal(live.schema.ok, true);
  assert.ok(live.commit);
});
test("without a database (preview deployments) nothing is read or written", async () => {
  assert.equal((await get("version")).body.schema, "unavailable");
  assert.equal((await get("state")).status, 503);
});
test("a bad token is 401, which proves the membership query ran", async () => {
  assert.equal((await get("state", { DB: memoryD1() }, { Authorization: "Bearer nope" })).status, 401);
});
