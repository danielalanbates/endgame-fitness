// handoff.test.mjs — cross-domain sign-in handoff (7.86.0).
// The Google dance stays on batesai.org; its callback mints a single-use code and sends the
// browser to GET /api/endgame/handoff on the new domain, which redeems it for that domain's
// own batesai_session cookie. No provider secrets involved.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { memoryD1 } from "../dev/d1-sqlite.mjs";
import { readFileSync } from "node:fs";
import { onRequest, hash } from "../functions/api/endgame/[[path]].js";

function db() {
  const DB = memoryD1();
  for (const file of ["0001_endgame.sql", "0002_batesai_membership.sql", "0003_guilds.sql", "0004_weekly_raids.sql", "0005_social.sql", "0006_gym_party.sql"])
    DB.raw.exec(readFileSync(new URL("../migrations/" + file, import.meta.url), "utf8"));
  DB.raw.exec("CREATE TABLE IF NOT EXISTS auth_handoff_codes(code_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, challenge TEXT NOT NULL, expires_at INTEGER NOT NULL)");
  return DB;
}
const req = (env, qs) => onRequest({
  env, params: { path: ["handoff"] },
  request: new Request("https://endgamefitness.app/api/endgame/handoff" + qs, { method: "GET" }),
});

test("bad codes land back with signin=bad; unknown codes expire loudly", async () => {
  const DB = db();
  let r = await req({ DB }, "?code=nope&to=/");
  assert.equal(r.status, 302);
  assert.match(r.headers.get("Location"), /\?signin=bad$/);
  r = await req({ DB }, "?code=" + "a".repeat(64) + "&to=/");
  assert.match(r.headers.get("Location"), /\?signin=expired$/);
});

test("a code redeems once: cookie set, then spent", async () => {
  const DB = db(), uid = crypto.randomUUID(), code = "b".repeat(64);
  DB.raw.prepare("INSERT INTO users(id,email,name) VALUES(?,?,?)").run(uid, "t@example.com", "T");
  DB.raw.prepare("INSERT INTO auth_handoff_codes(code_hash,user_id,challenge,expires_at) VALUES(?,?,?,?)")
    .run(await hash(code), uid, "", Math.floor(Date.now() / 1000) + 300);
  const r = await req({ DB }, `?code=${code}&to=/`);
  assert.equal(r.status, 302);
  assert.match(r.headers.get("Location"), /signin=ok$/);
  const setCookie = r.headers.get("Set-Cookie");
  assert.match(setCookie, /^batesai_session=[^;]+; Path=\/; Max-Age=\d+; HttpOnly; Secure; SameSite=Lax$/);
  const r2 = await req({ DB }, `?code=${code}&to=/`);
  assert.match(r2.headers.get("Location"), /\?signin=expired$/, "single use");
});
