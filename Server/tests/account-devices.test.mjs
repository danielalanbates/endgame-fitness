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

test("other players see a first name or the name the player chose, never the whole account name", async () => {
  const me = await member("Viewer Person"), full = await member("Grace Brewster Hopper"), titled = await member("Dr. Alan Turing");
  const iso = new Date(Date.now() - 36e5).toISOString();
  for (const who of [full, titled]) {
    online(who); const c = await device(who, "n" + who.m), h = hero(c, "Local " + who.m); h.t.sessions.push(lift(95, "n" + who.m, iso));
    assert.equal(await c.saveAnswersToAccount({ edited: true }), true);
  }
  assert.equal(full.user.display_name, "Grace Brewster Hopper", "the owner still sees their own account name");
  assert.equal(full.user.public_name, "Grace"); assert.equal(full.user.public_name_custom, null); assert.equal(titled.user.public_name, "Alan");
  const board = async who => JSON.stringify((await call(who, "social/leaderboard?scope=public&metric=relVolume")).body);
  let text = await board(me);
  assert.match(text, /"name":"Grace"/); assert.match(text, /"name":"Alan"/); assert.doesNotMatch(text, /Hopper|Brewster|Turing|Dr\./);
  assert.doesNotMatch(text, /avatar|picture|googleusercontent/i, "no picture on the board");
  // the player picks their own
  const set = await call(full, "social/name", "PUT", { name: "  Amazing   Grace " });
  assert.equal(set.status, 200); assert.equal(set.body.public_name, "Amazing Grace"); assert.equal(set.body.public_name_custom, "Amazing Grace");
  assert.equal((await call(full, "me")).body.user.public_name, "Amazing Grace"); assert.equal((await call(full, "me")).body.user.display_name, "Grace Brewster Hopper");
  text = await board(me); assert.match(text, /"name":"Amazing Grace"/); assert.doesNotMatch(text, /Hopper/);
  // friends, friend requests, groups and the blocked list read the same name
  await call(me, "friends", "POST", { code: full.user.friend_code });
  assert.match(JSON.stringify((await call(full, "social")).body.incoming), /"name":"Viewer"/); assert.doesNotMatch(JSON.stringify((await call(full, "social")).body), /Person/);
  assert.match(JSON.stringify((await call(me, "social")).body.outgoing), /Amazing Grace/);
  await call(me, "social/block", "POST", { targetId: titled.user.id, block: true });
  assert.deepEqual((await call(me, "social/blocks")).body.blocked.map(b => b.name), ["Alan"]);
  const g = await call(full, "group/create", "POST", { name: "Name Test Group", motto: "", emblem: "castle", open: true });
  assert.equal(g.status, 200, JSON.stringify(g.body));
  assert.deepEqual((await call(full, "group/status")).body.group.members.map(m => m.name), ["Amazing Grace"]);
  // rules: length, characters, links, staff-sounding words; an empty name goes back to the first name
  for (const bad of ["A", "x".repeat(25), "grace@example.test", "www.spam.com", "Join http://x.co", "Endgame Staff", "Admin", "end game", "<b>Grace</b>", "!!", "B4tesAI.official"])
    assert.equal((await call(full, "social/name", "PUT", { name: bad })).status, 400, bad);
  assert.equal((await call(full, "me")).body.user.public_name, "Amazing Grace", "a refused name changes nothing");
  for (const good of ["Zoë", "O'Neil", "李雷", "Iron-Liz_77", "J. R."]) assert.equal((await call(full, "social/name", "PUT", { name: good })).body.public_name, good, good);
  const back = await call(full, "social/name", "PUT", { name: "" });
  assert.equal(back.body.public_name, "Grace"); assert.equal(back.body.public_name_custom, null);
  assert.equal((await call(full, "social/name", "PUT", { name: "Nope" }, "https://evil.example")).status, 403, "only from the app's own addresses");
  // helpers
  assert.equal(publicName("Mary Jane Watson", "x"), "Mary"); assert.equal(publicName("Mr Smith", "x"), "Smith"); assert.equal(publicName("  ", "ab12cd"), "Player AB12");
  assert.equal(publicName("someone@example.test", "ab12cd"), "Player AB12"); assert.equal(publicName("Player AB12", "zz"), "Player AB12"); assert.equal(publicName("Ada Lovelace", "x", "Countess"), "Countess");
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

test("a deleted account is never restored: a new one starts empty, and other players' blocks and reports still apply", async () => {
  const bad = await member("Trouble Maker"), reporters = [await member("R One"), await member("R Two"), await member("R Three")], shy = await member("Shy Person");
  // old enough for their reports to count
  for (const r of reporters) DB.raw.prepare("UPDATE ef_accounts SET created_at=? WHERE id=?").run(Math.floor(Date.now() / 1000) - 30 * 86400, r.user.id);
  online(bad); const c = await device(bad, "bad"), h = hero(c, "Trouble"); h.t.sessions.push(lift(95, "b1", new Date(Date.now() - 36e5).toISOString()));
  assert.equal(await c.saveAnswersToAccount({ edited: true }), true);
  await call(bad, "social/name", "PUT", { name: "Trouble" });
  await call(bad, "social/block", "POST", { targetId: reporters[0].user.id, block: true }); // the deleted player's own block list is theirs: it goes
  assert.equal((await call(shy, "social/block", "POST", { targetId: bad.user.id, block: true })).status, 200);
  for (const r of reporters) assert.equal((await call(r, "social/report", "POST", { targetId: bad.user.id, reason: "Harassment or bullying" })).status, 200);
  assert.equal((await call(bad, "social/profile")).body.quarantined, true);
  assert.equal(bad.user.replaced_at, null);

  assert.equal((await call(bad, "account", "DELETE", { confirm: "DELETE" })).status, 200);
  for (const t of ["ef_state", "ef_blocks", "ef_social_profiles"]) assert.equal(DB.raw.prepare(`SELECT count(*) AS n FROM ${t} WHERE ${t === "ef_blocks" ? "blocker=? OR blocked=?" : "user_id=?"}`).get(...(t === "ef_blocks" ? [bad.user.id, bad.user.id] : [bad.user.id])).n, 0, t);
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM ef_accounts WHERE id=?").get(bad.user.id).n, 0);
  const kept = DB.raw.prepare("SELECT member_hash FROM ef_deleted_members").all().map(r => r.member_hash);
  assert.ok(kept.every(k => /^[a-f0-9]{64}$/.test(k)) && !kept.includes(bad.m), "only a one-way hash of the member is kept");
  assert.doesNotMatch(JSON.stringify(DB.raw.prepare("SELECT * FROM ef_deleted_members").all()) + JSON.stringify(DB.raw.prepare("SELECT * FROM ef_carried_blocks").all()), /Trouble|example\.test/);

  // the same member signs in again
  DB.raw.prepare("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)").run("back", bad.m, await hash("back"), Math.floor(Date.now() / 1000) + 9999);
  const back = { token: "back" }, now2 = (await call(back, "me")).body.user;
  assert.notEqual(now2.id, bad.user.id, "a new account, not the old one"); assert.notEqual(now2.friend_code, bad.user.friend_code);
  assert.equal(now2.public_name, "Trouble", "first name of the account again"); assert.equal(now2.public_name_custom, null, "the chosen name went with the old account");
  assert.ok(now2.replaced_at > 0, "devices are told an earlier account was deleted");
  assert.equal((await call(back, "state")).body.state, null); assert.deepEqual((await call(back, "social/blocks")).body.blocked, []);
  assert.deepEqual((await call(back, "social")).body.friends, []);
  // what others did to protect themselves still holds
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM ef_blocks WHERE blocker=? AND blocked=?").get(shy.user.id, now2.id).n, 1, "the block follows them");
  assert.equal((await call(back, "social/profile")).body.quarantined, true, "the reports follow them");
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM ef_carried_blocks").get().n, 0, "handed over once, then cleared");
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM ef_reports WHERE target_member IS NOT NULL").get().n, 0);
  assert.deepEqual((await call(shy, "social/blocks")).body.blocked.map(b => b.id), [now2.id]);
  // a member who never deleted anything is untouched
  assert.equal((await call(shy, "me")).body.user.replaced_at, null);
});

test("a device's copy from before the account was deleted is not uploaded into the new account", async () => {
  const AS = await import("../../Web/local-app/account-sync.mjs");
  const store = { players: [{ id: "old", createdAt: 1_000_000 }, { id: "kid", createdAt: 900_000 }], membershipLinks: { m1: "old" }, accountIds: {} };
  const user = { id: "acct-2", replaced_at: 5000 }; // deleted at second 5000 = 5,000,000 ms
  assert.equal(AS.staleLinkedCopy(store, "m1", { id: "acct-1", replaced_at: null }), false, "nothing was ever deleted");
  assert.equal(AS.staleLinkedCopy(store, "m1", user), true, "made before the delete, on a device that kept no account id");
  assert.equal(AS.staleLinkedCopy({ ...store, players: [{ id: "old", createdAt: 6_000_000 }] }, "m1", user), false, "made after the delete: it is the new account's");
  assert.equal(AS.staleLinkedCopy({ ...store, accountIds: { m1: "acct-1" } }, "m1", user), true, "last saved to the deleted account");
  assert.equal(AS.staleLinkedCopy({ ...store, accountIds: { m1: "acct-2" } }, "m1", user), false, "already saving to the new account, however old the player");
  assert.equal(AS.staleLinkedCopy({ ...store, membershipLinks: {} }, "m1", user), false, "no link, nothing to drop");
  assert.equal(AS.staleLinkedCopy(store, "m2", user), false, "someone else's link is never touched");
  const app = (await import("node:fs")).readFileSync(new URL("../../Web/local-app/app.mjs", import.meta.url), "utf8");
  assert.match(app, /if \(stale\) \{ forgetPlayer\(store\.membershipLinks\[key\], \{ unlink: true \}\)/, "the stale copy is erased before anything is linked or uploaded");
  assert.match(app, /const legacy = stale \? null :/); assert.match(app, /else if \(!stale && store\.currentPlayerId/, "another player on the device is never handed to the new account");
  assert.match(app, /forgetPlayer\(store\.membershipLinks\?\.\[ui\.user\.membership_user_id \|\| ui\.user\.id\], \{ unlink: true \}\);\n    ui\.user = null/, "deleting the account erases its player here");
});
