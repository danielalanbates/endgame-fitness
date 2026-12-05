// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { memoryD1 } from "../dev/d1-sqlite.mjs";
import { readFileSync } from "node:fs";
import { onRequest, hash } from "../functions/api/endgame/[[path]].js";
import * as E from "../../Web/local-app/engine.mjs";
import * as PG from "../../Web/local-app/program-generator.mjs";

function db() {
  const DB = memoryD1();
  for (const file of ["0001_endgame.sql", "0002_batesai_membership.sql", "0003_guilds.sql", "0004_weekly_raids.sql", "0005_social.sql", "0006_gym_party.sql"])
    DB.raw.exec(readFileSync(new URL("../migrations/" + file, import.meta.url), "utf8"));
  return DB;
}
async function setup() {
  const DB = db(), id = crypto.randomUUID(), membershipUserId = crypto.randomUUID(), token = "test-coach-token";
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
const ai = (captured) => ({ run: async (model, opts) => { captured.model = model; captured.opts = opts; return { response: "Add a set to chest this week." }; } });

/** A saved account: one player with a stalled bench in the log and Knee marked as an injury. */
async function savedAccount() {
  const { DB, id, token } = await setup();
  const p = E.newPlayer("Lifter");
  p.id = id; p.unit = "lb";
  for (const weight of [185, 185, 185, 185]) {
    const s = E.startWorkout(p);
    s.exercises[0].id = "web:push:Bench Press";
    s.exercises[0].sets = [{ weight, reps: 5, rir: 2, done: true }];
    E.finishWorkout(p);
  }
  p.port = {
    profile: { name: "Lifter", age: 38, primaryGoals: ["Build Muscle"], availableEquipment: "Full Gym", benchPress5RM: 225, squat5RM: 275, deadlift5RM: 0 },
    programming: PG.normalizeAnswers({ priorities: ["muscle", "strength", "longevity"], age: 38, injuries: ["Knee"], equipment: "Full Gym", daysPerWeek: 4, sessionLength: 60 }),
  };
  const state = { version: 1, players: [p], selected: id, rivals: [] };
  assert.equal((await request({ DB }, "state", "PUT", { revision: 0, state }, auth(token))).status, 200);
  return { DB, id, token };
}

test("coach rejects anonymous users", async () => {
  const { DB } = await setup();
  assert.equal((await request({ DB }, "coach", "POST", { message: "Why has my bench stalled?" })).status, 401);
});

test("coach is 503 without the AI binding, and still returns the summary", async () => {
  const { DB, token } = await savedAccount();
  const r = await request({ DB }, "coach", "POST", { message: "Why has my bench stalled?" }, auth(token));
  assert.equal(r.status, 503);
  const body = await r.json();
  assert.match(body.error, /not configured/);
  assert.match(body.summary, /Bench Press/);
  assert.match(body.summary, /Knee/);
});

test("coach validates the question", async () => {
  const { DB, token } = await savedAccount();
  const captured = {};
  assert.equal((await request({ DB, AI: ai(captured) }, "coach", "POST", { message: "   " }, auth(token))).status, 400);
  assert.equal((await request({ DB, AI: ai(captured) }, "coach", "POST", { message: "x".repeat(1001) }, auth(token))).status, 400);
  assert.equal(captured.model, undefined, "no model call for an invalid question");
});

test("coach asks Granite with the server-built summary and answers read-only", async () => {
  const { DB, id, token } = await savedAccount();
  const captured = {};
  const before = DB.raw.prepare("SELECT data,revision FROM ef_state WHERE user_id=?").get(id);
  const r = await request({ DB, AI: ai(captured) }, "coach", "POST", { message: "Why has my bench stalled?" }, auth(token));
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.reply, "Add a set to chest this week.");
  assert.equal(captured.model, "@cf/ibm-granite/granite-4.0-h-micro");
  const system = captured.opts.messages[0];
  assert.equal(system.role, "system");
  assert.match(system.content, /Recommend only/);
  assert.match(system.content, /Training summary:/);
  assert.match(system.content, /Bench Press/);
  assert.match(system.content, /Injuries \/ areas to avoid loading: Knee/);
  assert.match(system.content, /STALLED/);
  assert.equal(captured.opts.messages.at(-1).content, "Why has my bench stalled?");
  assert.equal(body.summary, system.content.split("Training summary:\n")[1]);
  // Read-only: the chat turn changed nothing in the account's saved state.
  const after = DB.raw.prepare("SELECT data,revision FROM ef_state WHERE user_id=?").get(id);
  assert.equal(after.revision, before.revision);
  assert.equal(after.data, before.data);
});

test("coach rate-limits at 20 turns an hour", async () => {
  const { DB, token } = await savedAccount();
  const captured = {};
  const env = { DB, AI: ai(captured) };
  for (let i = 0; i < 20; i++)
    assert.equal((await request(env, "coach", "POST", { message: "Q" + i }, auth(token))).status, 200);
  assert.equal((await request(env, "coach", "POST", { message: "one too many" }, auth(token))).status, 429);
});

test("coach reports a model failure instead of inventing an answer", async () => {
  const { DB, token } = await savedAccount();
  const env = { DB, AI: { run: async () => { throw Error("boom"); } } };
  const r = await request(env, "coach", "POST", { message: "Hello?" }, auth(token));
  assert.equal(r.status, 502);
  assert.match((await r.json()).error, /could not answer/);
});
