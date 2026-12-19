// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// The AI log import parses pasted training logs into reviewable rows: it never writes, never trusts
// client-supplied summaries (the model only sees the pasted text), and answers 503 without the AI binding.
import test from "node:test";
import assert from "node:assert/strict";
import { memoryD1 } from "../dev/d1-sqlite.mjs";
import { readFileSync } from "node:fs";
import { onRequest, hash, validateImportRows } from "../functions/api/endgame/[[path]].js";

function db() {
  const DB = memoryD1();
  for (const file of ["0001_endgame.sql", "0002_batesai_membership.sql", "0003_guilds.sql", "0004_weekly_raids.sql", "0005_social.sql", "0006_gym_party.sql"])
    DB.raw.exec(readFileSync(new URL("../migrations/" + file, import.meta.url), "utf8"));
  return DB;
}
async function setup() {
  const DB = db(), id = crypto.randomUUID(), membershipUserId = crypto.randomUUID(), token = "test-import-token";
  DB.raw.prepare("INSERT INTO users(id,email,name) VALUES(?,?,?)").run(membershipUserId, "test@example.com", "Test Member");
  DB.raw.prepare("INSERT INTO ef_accounts(id,facebook_id,display_name,friend_code,created_at) VALUES(?,?,?,?,?)")
    .run(id, `batesai:${membershipUserId}`, "Test Member", "ABCDEF0123456789", 0);
  DB.raw.prepare("INSERT INTO ef_membership_links(membership_user_id,user_id) VALUES(?,?)").run(membershipUserId, id);
  DB.raw.prepare("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)")
    .run(crypto.randomUUID(), membershipUserId, await hash(token), Math.floor(Date.now() / 1000) + 1000);
  return { DB, id, token };
}
async function request(env, path, method = "GET", body, extra = {}) {
  return onRequest({
    env,
    params: { path: path.split("?")[0].split("/") },
    request: new Request("https://batesai.org/api/endgame/" + path, {
      method,
      headers: { ...(body ? { "Content-Type": "application/json", Origin: "https://batesai.org" } : {}), ...extra },
      body: body ? JSON.stringify(body) : undefined,
    }),
  });
}
const auth = (token) => ({ Authorization: "Bearer " + token });
const MODEL_JSON = JSON.stringify({ sessions: [{ date: "2026-11-02", name: "Push day", exercises: [{ name: "Bench Press", sets: [{ reps: 8, weight: 135, unit: "lb", rir: 2 }, { reps: 8, weight: 135, unit: "lb", rir: 1 }] }, { name: "Push-ups", sets: [{ reps: 15, weight: null, unit: null, rir: null }] }] }] });
const ai = (captured) => ({ run: async (model, opts) => { captured.model = model; captured.opts = opts; return { response: MODEL_JSON }; } });

test("log-import rejects anonymous users", async () => {
  const { DB } = await setup();
  assert.equal((await request({ DB }, "log-import", "POST", { text: "Bench 3x8 @ 135" })).status, 401);
});

test("log-import validates the paste", async () => {
  const { DB, token } = await setup();
  const captured = {};
  assert.equal((await request({ DB, AI: ai(captured) }, "log-import", "POST", { text: "   " }, auth(token))).status, 400);
  assert.equal((await request({ DB, AI: ai(captured) }, "log-import", "POST", { text: "x".repeat(12001) }, auth(token))).status, 400);
  assert.equal(captured.model, undefined, "no model call for an invalid paste");
});

test("log-import is 503 without the AI binding", async () => {
  const { DB, token } = await setup();
  const r = await request({ DB }, "log-import", "POST", { text: "Bench 3x8 @ 135" }, auth(token));
  assert.equal(r.status, 503);
  assert.match((await r.json()).error, /not configured/);
});

test("log-import parses with Granite and returns validated rows, read-only", async () => {
  const { DB, id, token } = await setup();
  const captured = {};
  const before = DB.raw.prepare("SELECT data,revision FROM ef_state WHERE user_id=?").get(id);
  const r = await request({ DB, AI: ai(captured) }, "log-import", "POST", { text: "Nov 2 push day: bench 2x8 135, pushups x15" }, auth(token));
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.deepEqual(body.sessions, [{ date: "2026-11-02", name: "Push day", exercises: [
    { name: "Bench Press", sets: [{ reps: 8, weight: 135, unit: "lb", rir: 2 }, { reps: 8, weight: 135, unit: "lb", rir: 1 }] },
    { name: "Push-ups", sets: [{ reps: 15, weight: null, unit: null, rir: null }] }] }]);
  assert.equal(captured.model, "@cf/ibm-granite/granite-4.0-h-micro");
  const system = captured.opts.messages[0];
  assert.equal(system.role, "system");
  assert.match(system.content, /workout-log parser/);
  assert.match(system.content, /Today is \d{4}-\d{2}-\d{2}/);
  // Read-only: the parse changed nothing in the account's saved state.
  assert.deepEqual(DB.raw.prepare("SELECT data,revision FROM ef_state WHERE user_id=?").get(id), before);
});

test("log-import rate-limits at 10 an hour", async () => {
  const { DB, token } = await setup();
  const captured = {};
  const env = { DB, AI: ai(captured) };
  for (let i = 0; i < 10; i++)
    assert.equal((await request(env, "log-import", "POST", { text: "Bench 3x8" }, auth(token))).status, 200);
  assert.equal((await request(env, "log-import", "POST", { text: "one too many" }, auth(token))).status, 429);
});

test("log-import reports a model failure instead of inventing rows", async () => {
  const { DB, token } = await setup();
  const env = { DB, AI: { run: async () => { throw Error("boom"); } } };
  const r = await request(env, "log-import", "POST", { text: "Bench 3x8" }, auth(token));
  assert.equal(r.status, 502);
  assert.match((await r.json()).error, /could not be read/);
});

test("log-import answers 422 when the model returns no usable sets", async () => {
  const { DB, token } = await setup();
  const env = { DB, AI: { run: async () => ({ response: JSON.stringify({ sessions: [{ date: "2026-11-02", exercises: [] }] }) }) } };
  const r = await request(env, "log-import", "POST", { text: "went for a walk" }, auth(token));
  assert.equal(r.status, 422);
});

test("validateImportRows drops bad rows and never repairs them", () => {
  const today = "2026-12-19";
  assert.deepEqual(validateImportRows("not json", today), []);
  assert.deepEqual(validateImportRows("```json\n" + MODEL_JSON + "\n```", today)[0].date, "2026-11-02", "fenced JSON still parses");
  const rows = validateImportRows(JSON.stringify({ sessions: [
    { date: "2030-01-01", exercises: [{ name: "Future Lift", sets: [{ reps: 5 }] }] },
    { date: "not-a-date", exercises: [{ name: "Bad Date", sets: [{ reps: 5 }] }] },
    { date: "2026-11-03", exercises: [
      { name: "", sets: [{ reps: 5 }] },
      { name: "Zero Reps", sets: [{ reps: 0 }] },
      { name: "Huge", sets: [{ reps: 5, weight: 99999 }] },
      { name: "Good Lift", sets: [{ reps: 8, weight: 100.25, unit: "lb", rir: 2 }, { reps: "bad" }] },
    ] },
  ] }), today);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].date, "2026-11-03");
  assert.deepEqual(rows[0].exercises.map(e => e.name), ["Good Lift"]);
  assert.deepEqual(rows[0].exercises[0].sets, [{ reps: 8, weight: 100.3, unit: "lb", rir: 2 }]);
});
