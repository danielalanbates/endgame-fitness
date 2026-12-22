// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// The account as real devices use it: saves from every address the app is served from, a phone that was away while the
// laptop changed things, a shared tablet, and what strangers can see. The web app runs against the real API and an in-memory D1.
import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryD1 } from "../dev/d1-sqlite.mjs";
import { ensureSchema } from "../functions/_lib/migrate.mjs";
import { publicName } from "../functions/_lib/names.mjs";
import { onRequest, hash, ORIGINS } from "../functions/api/endgame/[[path]].js";
import * as L from "../../Web/local-app/local-game.mjs";

const DB = memoryD1(); assert.ok((await ensureSchema(DB)).ok);
let n = 0;
async function member(name, email = `user${n}@example.test`) {
  const m = "m" + ++n, token = "tok" + n;
  DB.raw.prepare("INSERT INTO users(id,email,name) VALUES(?,?,?)").run(m, email, name);
  DB.raw.prepare("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)").run("s" + n, m, await hash(token), Math.floor(Date.now() / 1000) + 9999);
  return { token, m, user: (await call({ token }, "me")).body.user };
}
async function call(who, path, method = "GET", body, origin = "https://endgamefitness.app") {
  const headers = { Cookie: "batesai_session=" + who.token, ...(method !== "GET" ? { Origin: origin } : {}), ...(body ? { "Content-Type": "application/json" } : {}) };
  const r = await onRequest({ env: { DB }, params: { path: path.split("?")[0].split("/") }, request: new Request("https://endgamefitness.app/api/endgame/" + path, { method, headers, body: body ? JSON.stringify(body) : undefined }) });
  return { status: r.status, body: await r.json() };
}
const mem = () => { const m = new Map(); return { get length() { return m.size; }, key: i => [...m.keys()][i] ?? null, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
/** One device: its own copy of the web app and its own storage. */
async function device(who, id) {
  Object.defineProperty(globalThis, "localStorage", { value: mem(), configurable: true, writable: true });
  const c = await import(`../../Web/local-app/core.mjs?${id}`);
  c.ui.user = who.user; c.ui.online = true;
  return c;
}
function hero(c, name, { age = 30, weight = 180, goal = "Build Muscle" } = {}) {
  const p = L.addPlayer(c.store, { name }), g = L.game(c.store, p.id), t = L.training(c.store, p.id);
  g.onboarded = true; t.answersAt = 1000;
  t.programming = { age, sex: "unspecified", daysPerWeek: 3, sessionLength: 45, equipment: "Full Gym", trainingYears: 1, priorities: ["muscle"] };
  t.profile = { name, age, weight, height: 70, experienceLevel: "Beginner", primaryGoals: [goal], availableEquipment: "Full Gym", healthConditions: [], benchPress5RM: 0, squat5RM: 0, deadlift5RM: 0, initialWeight: weight, unitPreference: "lb" };
  c.store.currentPlayerId = p.id;
  return { p, g, t };
}
const lift = (w, id, iso) => ({ id, date: iso, programName: id, duration: 2700, completed: true, clientRev: 1, updatedAt: iso,
  exercises: [{ id: id + "e", name: "Bench Press", key: "Barbell_Bench_Press", exerciseID: "Barbell_Bench_Press", category: "strength", mechanic: "compound", primaryMuscles: ["chest"], tracking: "weight", sets: [{ id: id + "s", weight: w, reps: 5, rir: 2, completed: true }] }] });
const saved = async who => (await call(who, "state")).body.state.players[0];
let offline = false;
const online = who => { globalThis.fetch = async (u, o = {}) => { if (offline) throw TypeError("Failed to fetch"); const r = await call(who, String(u).replace("/api/endgame/", ""), o.method || "GET", o.body ? JSON.parse(o.body) : undefined); return { ok: r.status < 400, status: r.status, json: async () => r.body }; }; };

test("saves are accepted from every address the app is served from, and from nowhere else", async () => {
  const a = await member("Ada");
  assert.deepEqual([...ORIGINS].sort(), ["https://batesai.org", "https://endgamefitness.app", "https://www.endgamefitness.app"]);
  for (const o of ORIGINS) assert.equal((await call(a, "social/profile", "PUT", { bodyweightKg: 80, sex: "m" }, o)).status, 200, o);
  for (const o of ["https://evil.example", "http://endgamefitness.app", "https://endgamefitness.app.evil.example", "null", ""]) assert.equal((await call(a, "social/profile", "PUT", { bodyweightKg: 80, sex: "m" }, o)).status, 403, o || "(none)");
});

test("a phone that was offline takes the laptop's changes before it uploads its own", async () => {
  const a = await member("Bea"); online(a);
  const phone = await device(a, "phone"), P = hero(phone, "Bea"), laptop = await device(a, "laptop"), Q = hero(laptop, "Bea");
  for (const x of [P, Q]) x.t.sessions.push(lift(95, "edit", "2026-12-14T17:00:00.000Z"), lift(95, "drop", "2026-12-16T17:00:00.000Z"));
  assert.equal(await laptop.saveAnswersToAccount({ edited: false, reason: "workouts" }), true);
  const e = Q.t.sessions.find(s => s.id === "edit"); e.exercises[0].sets[0].weight = 135; e.clientRev = 2; e.updatedAt = "2026-12-18T09:00:00.000Z";
  Q.t.sessions = Q.t.sessions.filter(s => s.id !== "drop"); Q.t.deletedSessions = ["drop"];
  Q.t.weighins = [{ d: "2026-12-18", lb: 148, at: 1766050000000 }]; Q.t.profile.primaryGoals = ["Get Stronger"]; Q.t.programming.daysPerWeek = 5;
  assert.equal(await laptop.saveAnswersToAccount({ edited: true }), true);
  offline = true; P.t.sessions.push(lift(100, "gym", "2026-12-18T18:00:00.000Z"));
  assert.equal(await phone.saveAnswersToAccount({ edited: false, reason: "workouts" }), false); assert.equal(phone.syncPending(), true);
  offline = false; assert.equal(await phone.retryPendingSync(true), true);
  const s = await saved(a), ids = s.sessions.map(x => x.name).sort();
  assert.deepEqual(ids, ["edit", "gym"], "the deleted workout stays deleted and the new one is added");
  assert.equal(s.port.programming.daysPerWeek, 5); assert.deepEqual(s.port.profile.primaryGoals, ["Get Stronger"]); assert.equal(s.port.weighins.length, 1);
  assert.ok(/"weight":(61\.\d+|135)/.test(JSON.stringify(s.sessions.find(x => x.name === "edit"))), "the corrected weight stays (135 lb, or 61 kg)");
  assert.equal(P.t.programming.daysPerWeek, 5, "and the phone has the newer answers too");
});

test("on a shared tablet only the account's own player is saved to the account", async () => {
  const a = await member("Mum"); online(a);
  const tab = await device(a, "tablet"), mum = hero(tab, "Mum", { age: 44, weight: 150 }), son = hero(tab, "Leo", { age: 14, weight: 105 });
  tab.store.membershipLinks[a.user.membership_user_id] = mum.p.id; tab.store.currentPlayerId = mum.p.id;
  mum.t.sessions.push(lift(95, "mum-1", "2026-12-18T17:00:00.000Z")); assert.equal(await tab.saveAnswersToAccount({ edited: false }), true);
  tab.store.currentPlayerId = son.p.id; son.t.sessions.push(lift(45, "leo-1", "2026-12-19T17:00:00.000Z"));
  assert.equal(await tab.saveAnswersToAccount({ edited: true }), false); assert.equal(await tab.syncSocialProfile(), false);
  const s = await saved(a); assert.equal(s.name, "Mum"); assert.equal(s.port.profile.age, 44); assert.deepEqual(s.sessions.map(x => x.name), ["mum-1"]);
  assert.match(tab.statusText(), /this device only\. Your account saves Mum/);
  assert.equal(tab.linkAccountTo(son.p.id), true); assert.equal(tab.isLinked(son.p.id), true, "moving the account is a choice, not a side effect");
});

test("strangers never see an email address, a bodyweight, or a player who turned the public profile off", async () => {
  const me = await member("Viewer"), noName = await member("", "private.person@example.test"), hidden = await member("Hidden"), shown = await member("Shown");
  const iso = new Date(Date.now() - 36e5).toISOString();
  for (const [who, isPublic] of [[noName, true], [hidden, false], [shown, true]]) {
    online(who); const c = await device(who, "d" + who.m), h = hero(c, "P" + who.m); h.g.isPublic = isPublic; h.t.sessions.push(lift(95, "w" + who.m, iso));
    assert.equal(await c.saveAnswersToAccount({ edited: true }), true); await call(who, "social/profile", "PUT", { bodyweightKg: 71.3, sex: "f" });
  }
  const board = (await call(me, "social/leaderboard?scope=public&metric=relVolume")).body, text = JSON.stringify(board);
  assert.doesNotMatch(text, /@/); assert.match(text, /Player [0-9A-Z]{4}/); assert.match(text, /Shown/); assert.doesNotMatch(text, /Hidden/);
  for (const e of board.entries.filter(x => !x.me)) assert.deepEqual(Object.keys(e.scores), ["prs"], "no volume next to the per-bodyweight score");
  assert.match(JSON.stringify((await call(hidden, "social/leaderboard?scope=public&metric=relVolume")).body), /Hidden/, "you still see yourself");
  assert.equal(noName.user.display_name.includes("@"), false);
  assert.equal(publicName("  Ada ", "x"), "Ada"); assert.match(publicName(null, "3f2a-99"), /^Player 3F2A$/);
});

test("deleting the account removes it, and signing in again starts clean", async () => {
  const a = await member("Gone"); online(a);
  const c = await device(a, "gone"), h = hero(c, "Gone"); h.t.sessions.push(lift(95, "g1", "2026-12-18T17:00:00.000Z"));
  await c.saveAnswersToAccount({ edited: true });
  assert.equal((await call(a, "account", "DELETE", { confirm: "nope" })).status, 400);
  assert.equal((await call(a, "account", "DELETE", { confirm: "DELETE" })).status, 200);
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM ef_state WHERE user_id=?").get(a.user.id).n, 0);
  DB.raw.prepare("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)").run("again", a.m, await hash("again"), Math.floor(Date.now() / 1000) + 9999);
  const again = await call({ token: "again" }, "state");
  assert.equal(again.status, 200); assert.equal(again.body.state, null);
});
