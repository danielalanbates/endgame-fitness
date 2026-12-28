// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// Workouts as rows (8.13.0): each finished workout of a save is its own ef_workouts row, the save keeps the rest, and the
// app gets back exactly the save it sent. Saves from before the change, and saves written by an older build after it,
// are read whole and lose nothing. The real API on an in-memory D1.
import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryD1 } from "../dev/d1-sqlite.mjs";
import { ensureSchema } from "../functions/_lib/migrate.mjs";
import { onRequest, hash } from "../functions/api/endgame/[[path]].js";
import { splitState, joinState, packState, unpackState } from "../functions/_lib/state-store.mjs";
import { loadSummaries } from "../functions/_lib/summaries.mjs";
import { weekStart } from "../functions/_lib/social.mjs";
import { validateState } from "../functions/_lib/endgame-engine.mjs";
/** The save as the server keeps it once checked (it fills in defaults such as `plan`). */
const checked = (s) => { const v = validateState(structuredClone(s)); delete v.players[0].raidRewards; return v; };

const NOW = Date.now(), EPOCH = Math.floor(NOW / 1000), HOUR = 3600_000;
async function freshDb() { const DB = memoryD1(); assert.equal((await ensureSchema(DB)).ok, true); return DB; }
let n = 0;
async function call(DB, who, path, method = "GET", body) {
  const init = { method, headers: { Authorization: "Bearer " + who.token, ...(body !== undefined ? { "Content-Type": "application/json" } : {}) } };
  if (body !== undefined) init.body = JSON.stringify(body);
  const r = await onRequest({ env: { DB }, params: { path: path.split("/") }, request: new Request("https://endgamefitness.app/api/endgame/" + path, init) });
  return { status: r.status, body: await r.json() };
}
async function member(DB, name) {
  const token = "wrtok" + ++n, m = "wr" + n;
  DB.raw.prepare("INSERT OR IGNORE INTO users(id,email,name) VALUES(?,?,?)").run(m, "wr" + n + "@example.test", name);
  DB.raw.prepare("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)").run("wrs" + n, m, await hash(token), EPOCH + 99999);
  const who = { token, name }, me = await call(DB, who, "me");
  return Object.assign(who, { id: me.body.user.id, code: me.body.user.friend_code });
}
const THIS_WEEK_AT = (msAgo) => Math.max(weekStart(EPOCH) * 1000, NOW - msAgo);
const workout = (id, kg, finished = THIS_WEEK_AT(HOUR)) => ({ id, name: "Leg day", day: new Date(finished).toISOString().slice(0, 10), started: finished - HOUR, finished,
  exercises: [{ id: "bsquat", sets: [{ weight: kg, reps: 5, rir: 2, done: true }, { weight: kg, reps: 5, rir: 1, done: true }] }] });
const stateFor = (who, sessions, port) => ({ version: 1, selected: who.id, rivals: [], players: [{ id: who.id, name: "P", goal: "balanced", equipment: "gym", days: 3, minutes: 45, unit: "kg", sessions, claimed: [], ...(port ? { port } : {}) }] });
async function save(DB, who, sessions, port) {
  const cur = await call(DB, who, "state");
  return call(DB, who, "state", "PUT", { state: stateFor(who, sessions, port), revision: cur.body.revision || 0 });
}
/** The save as the app reads it, without the raid rewards the server adds on every read. */
async function read(DB, who) { const s = (await call(DB, who, "state")).body.state; if (s) delete s.players[0].raidRewards; return s; }
const rowsOf = (DB, who) => DB.raw.prepare("SELECT id,ord FROM ef_workouts WHERE user_id=? ORDER BY ord").all(who.id).map(r => r.id);
/** Counts the workouts each save writes, from the rows the statements carry. */
function countWrites(DB) {
  const seen = [], real = DB.prepare.bind(DB);
  DB.prepare = (sql) => {
    const st = real(sql);
    if (!/INSERT INTO ef_workouts/.test(sql)) return st;
    const bind = st.bind.bind(st);
    st.bind = (...args) => { seen.push(...JSON.parse(args[1]).map(r => r.id)); return bind(...args); };
    return st;
  };
  return seen;
}

test("a save comes back exactly as sent, with its workouts kept as rows and out of the save itself", async () => {
  const DB = await freshDb(), a = await member(DB, "Ada");
  const port = { profile: { name: "Ada" }, sessionsMeta: { w1: { checkin: { pre: { energy: 4 } } }, w3: { timed: [{ name: "Plank", seconds: 60 }] }, gone: { note: "not a saved workout" } }, updatedAt: 5 };
  const sessions = [workout("w1", 100), workout("w2", 105), workout("w3", 110)];
  assert.equal((await save(DB, a, sessions, port)).status, 200);
  assert.deepEqual(await read(DB, a), checked(stateFor(a, sessions, port)), "the app reads back the save it sent");
  assert.deepEqual(rowsOf(DB, a), ["w1", "w2", "w3"]);
  const kept = await unpackState(DB.raw.prepare("SELECT data FROM ef_state WHERE user_id=?").get(a.id).data);
  assert.deepEqual(kept.players[0].sessions, [], "no workout left in the save itself");
  assert.deepEqual(kept.players[0].port.sessionsMeta, { gone: { note: "not a saved workout" } }, "a note for no saved workout stays in the save");
});

test("only a new or changed workout is written again; a removed one goes and a moved one keeps its place", async () => {
  const DB = await freshDb(), a = await member(DB, "Ada");
  await save(DB, a, [workout("w1", 100), workout("w2", 105)]);
  const writes = countWrites(DB);
  await save(DB, a, [workout("w1", 100), workout("w2", 105), workout("w3", 110)]);
  assert.deepEqual(writes, ["w3"], "the two unchanged workouts were not written again");
  writes.length = 0;
  await save(DB, a, [workout("w1", 100), workout("w3", 112)]);
  assert.deepEqual(writes, ["w3"], "w3 changed and moved up a place; w1 is untouched");
  assert.deepEqual(rowsOf(DB, a), ["w1", "w3"], "the deleted workout's row is gone");
  assert.deepEqual((await read(DB, a)).players[0].sessions, [workout("w1", 100), workout("w3", 112)]);
});

test("a save from before 8.13.0 is read whole, and the next save moves its workouts into rows without losing one", async () => {
  const DB = await freshDb(), a = await member(DB, "Ada");
  const old = stateFor(a, [workout("o1", 90), workout("o2", 95)], { sessionsMeta: { o1: { note: "first" } } });
  DB.raw.prepare("INSERT INTO ef_state(user_id,data,revision,updated_at,write_id) VALUES(?,?,7,?,?)").run(a.id, JSON.stringify(old), EPOCH, "before-rows");
  assert.deepEqual(await read(DB, a), old, "read as before");
  const back = (await call(DB, a, "state")).body;
  assert.equal(back.revision, 7);
  const next = stateFor(a, [...old.players[0].sessions, workout("o3", 100)], old.players[0].port);
  assert.equal((await call(DB, a, "state", "PUT", { state: next, revision: 7 })).status, 200);
  assert.deepEqual(await read(DB, a), checked(next));
  assert.deepEqual(rowsOf(DB, a), ["o1", "o2", "o3"]);
});

test("a save written by an older build after the change is read whole; its stale rows are ignored, then tidied", async () => {
  const DB = await freshDb(), a = await member(DB, "Ada");
  await save(DB, a, [workout("w1", 100), workout("w2", 105)]);
  // An older build saves the whole list in ef_state.data and sets a new write_id, but knows nothing of rows_write.
  const full = stateFor(a, [workout("w1", 100), workout("w9", 120)]);
  DB.raw.prepare("UPDATE ef_state SET data=?,revision=revision+1,write_id='older-build' WHERE user_id=?").run(JSON.stringify(full), a.id);
  assert.deepEqual(await read(DB, a), full, "the older build's save wins over the rows it did not know about");
  await save(DB, a, full.players[0].sessions);
  assert.deepEqual(rowsOf(DB, a), ["w1", "w9"], "the next save brings the rows in line");
  assert.deepEqual(await read(DB, a), checked(full));
});

test("a refused save writes no rows", async () => {
  const DB = await freshDb(), a = await member(DB, "Ada");
  await save(DB, a, [workout("w1", 100)]);
  const r = await call(DB, a, "state", "PUT", { state: stateFor(a, [workout("x1", 200)]), revision: 0 });
  assert.equal(r.status, 409, "revision 0 on an account that has a save is another device's save");
  const stale = await call(DB, a, "state", "PUT", { state: stateFor(a, [workout("x2", 200)]), revision: 99 });
  assert.equal(stale.status, 409);
  assert.deepEqual(rowsOf(DB, a), ["w1"], "neither refused save left a row");
  assert.deepEqual((await read(DB, a)).players[0].sessions, [workout("w1", 100)]);
});

test("friends' totals read the same history from rows", async () => {
  const DB = await freshDb(), a = await member(DB, "Ada");
  await save(DB, a, [workout("w1", 100), workout("w2", 105), workout("w3", 110)]);
  const sum = (await loadSummaries(DB, [a.id], EPOCH)).get(a.id);
  assert.equal(sum.life.sessions, 3);
  assert.equal(sum.weeklySets, 6);
});

test("a long history that used to fill the save fits, written in several statements", async () => {
  const DB = await freshDb(), a = await member(DB, "Ada");
  const many = Array.from({ length: 2500 }, (_, i) => workout("h" + i, 60 + (i % 50), NOW - (i + 2) * 86400_000));
  const writes = countWrites(DB);
  assert.equal((await save(DB, a, many)).status, 200);
  assert.equal(writes.length, 2500);
  assert.equal(rowsOf(DB, a).length, 2500);
  const back = await read(DB, a);
  assert.equal(back.players[0].sessions.length, 2500);
  assert.deepEqual(back.players[0].sessions[1234], many[1234]);
});

test("deleting the account removes its workout rows", async () => {
  const DB = await freshDb(), a = await member(DB, "Ada");
  await save(DB, a, [workout("w1", 100)]);
  assert.equal((await call(DB, a, "account", "DELETE", { confirm: "DELETE" })).status, 200);
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM ef_workouts WHERE user_id=?").get(a.id).n, 0);
});

test("split and join are exact, whatever the ids", async () => {
  const s = (id) => ({ ...workout(id, 50), extra: { kept: [1, 2] } });
  const state = { version: 1, selected: "p", rivals: [], players: [{ id: "p", sessions: [s("__proto__"), s("constructor"), s("a")], port: { sessionsMeta: { "__proto__": { x: 1 }, a: null }, other: 1 } }] };
  const copy = structuredClone(state), { blob, rows } = await splitState(state);
  assert.deepEqual(state, copy, "the save it was given is not changed");
  assert.deepEqual(joinState(blob, rows), state);
  assert.deepEqual(blob.players[0].port, { other: 1 }, "an emptied sessionsMeta is dropped from the save, and comes back on join");
  assert.equal(new Set(rows.map(r => r.h)).size, 3);
  const none = { version: 1, players: [], rivals: [] };
  assert.deepEqual((await splitState(none)).blob, none);
  assert.deepEqual(await unpackState(await packState(blob)), blob);
});
