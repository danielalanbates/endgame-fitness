// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { onRequest, hash } from "../functions/api/endgame/[[path]].js";
import { weekStart } from "../functions/_lib/social.mjs";

function db() {
  const raw = new DatabaseSync(":memory:");
  raw.exec("PRAGMA foreign_keys=ON");
  for (const f of ["0001_endgame.sql", "0002_batesai_membership.sql", "0003_guilds.sql", "0004_weekly_raids.sql", "0005_social.sql", "0006_gym_party.sql", "0007_social_moderation.sql", "0008_pain.sql", "0009_nutrition.sql", "0010_groups.sql"])
    raw.exec(readFileSync(new URL("../migrations/" + f, import.meta.url), "utf8"));
  raw.exec("CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT NOT NULL,name TEXT); CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,token_hash TEXT NOT NULL,expires_at INTEGER NOT NULL);");
  const bound = (sql, a) => ({
    first: async () => raw.prepare(sql).get(...a) || null, all: async () => ({ results: raw.prepare(sql).all(...a) }),
    run: async () => ({ meta: { changes: Number(raw.prepare(sql).run(...a).changes) } }) });
  const prepare = (sql) => ({ ...bound(sql, []), bind: (...a) => bound(sql, a) });
  return { raw, prepare, async batch(st) { raw.exec("BEGIN"); try { const o = []; for (const s of st) o.push(await s.run()); raw.exec("COMMIT"); return o; } catch (e) { raw.exec("ROLLBACK"); throw e; } } };
}
let n = 0;
async function member(DB, name) {
  const id = "u" + ++n, m = "m" + n, token = "tok" + n;
  DB.raw.prepare("INSERT INTO users(id,email,name) VALUES(?,?,?)").run(m, name + "@x.test", name);
  DB.raw.prepare("INSERT INTO ef_accounts(id,facebook_id,display_name,friend_code,created_at) VALUES(?,?,?,?,?)").run(id, "batesai:" + m, name, String(n).padStart(16, "0"), 0);
  DB.raw.prepare("INSERT INTO ef_membership_links(membership_user_id,user_id) VALUES(?,?)").run(m, id);
  DB.raw.prepare("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)").run("s" + n, m, await hash(token), Math.floor(Date.now() / 1000) + 9999);
  return { id, token };
}
const call = async (DB, who, path, method = "GET", body) => {
  const r = await onRequest({ env: { DB }, params: { path: path.split("?")[0].split("/") }, request: new Request("https://batesai.org/api/endgame/" + path, {
    method, headers: { Authorization: "Bearer " + who.token, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }) });
  return { status: r.status, body: await r.json() };
};
const friends = (DB, a, b) => DB.raw.prepare("INSERT INTO ef_friendships(requester,recipient,accepted,created_at) VALUES(?,?,1,0)").run(a.id, b.id);
function saveState(DB, who, sessions, unit = "kg") {
  const player = { id: who.id, name: "P", unit, sessions };
  DB.raw.prepare("INSERT OR REPLACE INTO ef_state(user_id,data,revision,updated_at) VALUES(?,?,1,?)").run(who.id, JSON.stringify({ version: 1, players: [player], selected: who.id, rivals: [] }), Math.floor(Date.now() / 1000));
}
const now = Date.now();
const S = (id, sets, ago = 0) => ({ id, name: "Leg day", day: new Date(now - ago).toISOString().slice(0, 10), started: now - ago - 3600000, finished: now - ago,
  exercises: [{ id: "bsquat", sets: sets.map(([weight, reps]) => ({ weight, reps, rir: 2, done: true })) }] });

test("social endpoints reject anonymous users", async () => {
  const DB = db();
  const r = await onRequest({ env: { DB }, params: { path: ["social", "feed"] }, request: new Request("https://batesai.org/api/endgame/social/feed") });
  assert.equal(r.status, 401);
});
test("profile validates bodyweight", async () => {
  const DB = db(), a = await member(DB, "Ada");
  assert.deepEqual((await call(DB, a, "social/profile")).body, { bodyweightKg: null, sex: "m", quarantined: false });
  assert.equal((await call(DB, a, "social/profile", "PUT", { bodyweightKg: 12 })).status, 400);
  assert.equal((await call(DB, a, "social/profile", "PUT", { bodyweightKg: 61.25, sex: "f" })).body.profile.bodyweightKg, 61.3);
  assert.deepEqual((await call(DB, a, "social/profile")).body, { bodyweightKg: 61.3, sex: "f", quarantined: false });
});
test("feed shows friends, hides strangers; kudos rules and toggling", async () => {
  const DB = db(), a = await member(DB, "Ada"), b = await member(DB, "Bea"), c = await member(DB, "Cy");
  friends(DB, a, b);
  saveState(DB, b, [S("w1", [[100, 5]])]);
  saveState(DB, c, [S("w9", [[100, 5]])]);
  const feed = (await call(DB, a, "social/feed")).body.events;
  assert.deepEqual(feed.map((e) => e.id), [b.id + ":w1"]);
  assert.equal((await call(DB, c, "social/kudos", "POST", { eventId: b.id + ":w1", emoji: "💪" })).status, 400); // stranger
  assert.equal((await call(DB, b, "social/kudos", "POST", { eventId: b.id + ":w1", emoji: "💪" })).status, 400); // self
  assert.equal((await call(DB, a, "social/kudos", "POST", { eventId: b.id + ":nope", emoji: "💪" })).status, 400);
  assert.equal((await call(DB, a, "social/kudos", "POST", { eventId: b.id + ":w1", emoji: "<script>" })).status, 400);
  assert.equal((await call(DB, a, "social/kudos", "POST", { eventId: b.id + ":w1", emoji: "🔥" })).status, 200);
  let ev = (await call(DB, a, "social/feed")).body.events[0];
  assert.deepEqual([ev.kudos, ev.myKudos], [{ "🔥": 1 }, "🔥"]);
  await call(DB, a, "social/kudos", "POST", { eventId: b.id + ":w1", emoji: "💪" }); // switch
  ev = (await call(DB, b, "social/feed")).body.events[0];
  assert.deepEqual([ev.kudos, ev.mine], [{ "💪": 1 }, true]);
  assert.equal((await call(DB, a, "social/kudos", "POST", { eventId: b.id + ":w1", emoji: "💪" })).body.removed, true);
});
test("leaderboards are bodyweight-normalized and exclude cheats", async () => {
  const DB = db(), a = await member(DB, "Ada"), b = await member(DB, "Bea"), c = await member(DB, "Cy");
  friends(DB, a, b); friends(DB, a, c);
  await call(DB, a, "social/profile", "PUT", { bodyweightKg: 60 });
  await call(DB, b, "social/profile", "PUT", { bodyweightKg: 120 });
  saveState(DB, a, [S("a1", [[80, 10], [80, 10]])]);
  saveState(DB, b, [S("b1", [[100, 10], [100, 10]])]);
  saveState(DB, c, [S("c1", [[2000, 10]])]); // obvious fake
  const board = (await call(DB, a, "social/leaderboard?scope=friends&metric=relVolume")).body;
  assert.deepEqual(board.entries.map((e) => e.name), ["Ada", "Bea", "Cy"]);
  assert.equal(board.entries[2].value, 0);
  assert.deepEqual(board.entries[2].scores, { prs: 0 }, "others see the score and the records, never why a workout did not count");
  assert.equal((await call(DB, c, "social/leaderboard?scope=friends&metric=relVolume")).body.entries.find((e) => e.me).scores.flagged, 1);
  assert.equal((await call(DB, a, "social/leaderboard?scope=group&metric=dots")).body.inGroup, false);
  assert.equal((await call(DB, a, "social/leaderboard?scope=world")).status, 400);
});
test("public leaderboard ranks everyone, top 50 plus the viewer", async () => {
  const DB = db(), a = await member(DB, "Ada"), b = await member(DB, "Bea");
  saveState(DB, a, [S("a1", [[80, 10]])]);
  saveState(DB, b, [S("b1", [[100, 10]])]);
  const board = (await call(DB, a, "social/leaderboard?scope=public&metric=days")).body;
  assert.equal(board.scope, "public");
  assert.ok(board.entries.some((e) => e.me), "the viewer is on their own public board");
  assert.ok(board.entries.some((e) => e.name === "Bea"), "strangers appear on the public board");
  assert.ok(board.entries.length <= 51, "the public board stays small");
});
test("group leaderboard (raid contributors route removed in 7.60.0)", async () => {
  const DB = db(), a = await member(DB, "Ada"), b = await member(DB, "Bea");
  await call(DB, a, "group/create", "POST", { name: "Dragons", open: true });
  const g = (await call(DB, b, "group/status")).body.open[0];
  await call(DB, b, "group/join", "POST", { id: g.id });
  assert.equal((await call(DB, b, "social/leaderboard?scope=group&metric=days")).body.entries.length, 2);
  assert.equal((await call(DB, b, "raid/contributors")).status, 404);
});
test("duels removed (7.60.0): no new duels, but one already running settles after its week and still pays XP", async () => {
  const DB = db(), a = await member(DB, "Ada"), b = await member(DB, "Bea");
  friends(DB, a, b);
  assert.equal((await call(DB, a, "social/challenges", "POST", { opponentId: b.id, metric: "days" })).status, 404);
  assert.equal((await call(DB, b, "social/challenges/respond", "POST", { id: "x", accept: true })).status, 404);
  const last = weekStart(Date.now() / 1000) - 7 * 86400;
  DB.raw.prepare("INSERT INTO ef_challenges(id,challenger,opponent,metric,week,status,created_at) VALUES('d1',?,?,'days',?,'active',?)").run(a.id, b.id, last, last);
  DB.raw.prepare("INSERT INTO ef_challenges(id,challenger,opponent,metric,week,status,created_at) VALUES('d2',?,?,'days',?,'pending',?)").run(b.id, a.id, last - 7 * 86400, last - 7 * 86400);
  saveState(DB, a, [S("a1", [[50, 5]], (Date.now() / 1000 - last - 86400) * 1000)]);
  const xa = (await call(DB, a, "social/xp")).body, xb = (await call(DB, b, "social/xp")).body;
  assert.equal(xa.challengeXp, 150, "the winner of the running duel still gets +150");
  assert.equal(xb.challengeXp, 25);
  const rows = DB.raw.prepare("SELECT id,status,winner FROM ef_challenges ORDER BY id").all();
  assert.deepEqual(rows.map((r) => [r.id, r.status, r.winner]), [["d1", "done", a.id], ["d2", "declined", null]]);
});
test("achievements persist, quests report weekly progress, account delete cleans social rows", async () => {
  const DB = db(), a = await member(DB, "Ada"), b = await member(DB, "Bea");
  friends(DB, a, b);
  saveState(DB, a, [S("a1", [[60, 5]])]);
  const r = (await call(DB, a, "social/achievements")).body;
  const got = Object.fromEntries(r.achievements.map((x) => [x.id, x.unlocked]));
  assert.equal(got["first-blood"], true);
  assert.equal(got.party, true);
  assert.equal(got.centurion, false);
  assert.equal(r.quests.length, 3);
  DB.raw.exec("DELETE FROM ef_friendships");
  assert.equal((await call(DB, a, "social/achievements")).body.achievements.find((x) => x.id === "party").unlocked, true);
  await call(DB, a, "social/profile", "PUT", { bodyweightKg: 70 });
  assert.equal((await call(DB, a, "account", "DELETE", { confirm: "DELETE" })).status, 200);
  for (const t of ["ef_achievements", "ef_social_profiles"]) assert.equal(DB.raw.prepare(`SELECT count(*) AS n FROM ${t}`).get().n, 0);
});

test("blocks hide both directions across feed, kudos and boards", async () => {
  const DB = db(), a = await member(DB, "Ada"), b = await member(DB, "Bea");
  friends(DB, a, b);
  saveState(DB, a, [S("a1", [[50, 5]])]);
  saveState(DB, b, [S("b1", [[60, 5]])]);
  assert.equal((await call(DB, a, "social/block", "POST", { targetId: a.id })).status, 400); // self
  assert.equal((await call(DB, a, "social/block", "POST", { targetId: "u999" })).status, 400); // unknown
  assert.equal((await call(DB, a, "social/block", "POST", { targetId: b.id })).body.blocked, true);
  assert.deepEqual((await call(DB, a, "social/blocks")).body.blocked.map(x => x.id), [b.id]);
  assert.deepEqual((await call(DB, a, "social/feed")).body.events.map(e => e.id), [a.id + ":a1"]);
  assert.deepEqual((await call(DB, b, "social/feed")).body.events.map(e => e.id), [b.id + ":b1"]);
  assert.equal((await call(DB, a, "social/kudos", "POST", { eventId: b.id + ":b1", emoji: "🔥" })).status, 400);
  assert.deepEqual((await call(DB, a, "social/leaderboard?scope=friends&metric=days")).body.entries.map(e => e.id), [a.id]);
  assert.equal((await call(DB, a, "social/block", "POST", { targetId: b.id, block: false })).body.blocked, false);
  assert.deepEqual((await call(DB, a, "social/blocks")).body.blocked, []);
  assert.equal((await call(DB, a, "social/feed")).body.events.length, 2);
});
test("a blocked player cannot read your stats, ask again, or see you in a group", async () => {
  const DB = db(), a = await member(DB, "Ada"), b = await member(DB, "Bea");
  friends(DB, a, b); saveState(DB, a, [S("a1", [[50, 5]])]);
  assert.equal((await call(DB, b, "social")).body.friends.length, 1);
  await call(DB, a, "social/block", "POST", { targetId: b.id });
  for (const who of [a, b]) assert.deepEqual((await call(DB, who, "social")).body.friends, [], "gone from both friend lists");
  DB.raw.prepare("DELETE FROM ef_friendships").run();
  const code = DB.raw.prepare("SELECT friend_code AS c FROM ef_accounts WHERE id=?").get(a.id).c;
  assert.equal((await call(DB, b, "friends/request", "POST", { code })).status, 404, "a request reads like a wrong code");
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM ef_friendships").get().n, 0);
  await call(DB, a, "group/create", "POST", { name: "Ada's crew", open: true });
  const id = (await call(DB, a, "group/status")).body.group.id;
  await call(DB, b, "group/join", "POST", { id });
  assert.deepEqual((await call(DB, a, "group/status")).body.group.members.map(m => m.name), ["Ada"]);
  assert.deepEqual((await call(DB, b, "group/status")).body.group.members.map(m => m.name), ["Bea"]);
});
test("friends see the level the player sees; a report refuses an oversized post id", async () => {
  const DB = db(), a = await member(DB, "Ada"), b = await member(DB, "Bea");
  friends(DB, a, b); saveState(DB, a, [S("a1", [[50, 5]])]);
  const row = DB.raw.prepare("SELECT data FROM ef_state WHERE user_id=?").get(a.id), d = JSON.parse(row.data);
  d.players[0].port = { progress: { xp: 27157 } }; DB.raw.prepare("UPDATE ef_state SET data=? WHERE user_id=?").run(JSON.stringify(d), a.id);
  const f = (await call(DB, b, "social")).body.friends[0]; assert.equal(f.level, 26); assert.equal(f.xp, 27157); assert.equal(f.sessions, 1);
  assert.equal((await call(DB, b, "social/report", "POST", { eventId: a.id + ":" + "x".repeat(500), reason: "Spam" })).status, 400);
});
test("reports validate, rate-limit, and quarantine at three distinct reporters", async () => {
  const DB = db(), a = await member(DB, "Ada"), b = await member(DB, "Bea"), c = await member(DB, "Cy"), d = await member(DB, "Dee");
  friends(DB, a, b); friends(DB, a, c); friends(DB, a, d);
  saveState(DB, b, [S("b1", [[60, 5]])]);
  assert.equal((await call(DB, a, "social/report", "POST", { targetId: b.id, reason: "Rude" })).status, 400);
  assert.equal((await call(DB, a, "social/report", "POST", { targetId: a.id, reason: "Spam" })).status, 400);
  assert.equal((await call(DB, a, "social/report", "POST", { reason: "Spam" })).status, 400);
  for (const [who, reason] of [[a, "Spam"], [c, "Spam"]]) {
    const r = await call(DB, who, "social/report", "POST", { targetId: b.id, reason });
    assert.equal(r.status, 200); assert.ok(r.body.id);
  }
  assert.ok((await call(DB, a, "social/leaderboard?scope=friends&metric=days")).body.entries.some(e => e.id === b.id));
  await call(DB, d, "social/report", "POST", { targetId: b.id, reason: "Spam" });
  const board = (await call(DB, a, "social/leaderboard?scope=friends&metric=days")).body;
  assert.ok(!board.entries.some(e => e.id === b.id), "quarantined from boards");
  assert.ok(board.quarantined === false);
  assert.deepEqual((await call(DB, a, "social/feed")).body.events.filter(e => e.id.startsWith(b.id + ":")), []);
  assert.equal((await call(DB, b, "social/leaderboard?scope=friends&metric=days")).body.quarantined, true);
  for (let i = 0; i < 19; i++) await call(DB, a, "social/report", "POST", { targetId: c.id, reason: "Spam" });
  assert.equal((await call(DB, a, "social/report", "POST", { targetId: c.id, reason: "Spam" })).status, 400); // 20/day
});
test("a report from a sign-in under a week old does not quarantine until that account ages", async () => {
  const DB = db(), a = await member(DB, "Ada"), b = await member(DB, "Bea"), c = await member(DB, "Cy"), d = await member(DB, "Dee");
  friends(DB, a, b); friends(DB, a, c); friends(DB, a, d);
  saveState(DB, b, [S("b1", [[60, 5]])]);
  const nowSec = Math.floor(Date.now() / 1000);
  DB.raw.prepare("UPDATE ef_accounts SET created_at=? WHERE id=?").run(nowSec, d.id); // brand-new sign-in
  for (const who of [a, c, d]) assert.equal((await call(DB, who, "social/report", "POST", { targetId: b.id, reason: "Spam" })).status, 200);
  let board = (await call(DB, a, "social/leaderboard?scope=friends&metric=days")).body;
  assert.ok(board.entries.some(e => e.id === b.id), "two old reporters and one fresh one do not quarantine");
  DB.raw.prepare("UPDATE ef_accounts SET created_at=? WHERE id=?").run(nowSec - 8 * 86400, d.id);
  board = (await call(DB, a, "social/leaderboard?scope=friends&metric=days")).body;
  assert.ok(!board.entries.some(e => e.id === b.id), "the same three reports quarantine once the third account is a week old");
  assert.equal((await call(DB, b, "social/leaderboard?scope=friends&metric=days")).body.quarantined, true);
});
test("quarantine pauses kudos both ways; only the account itself sees its flag", async () => {
  const DB = db(), a = await member(DB, "Ada"), b = await member(DB, "Bea"), c = await member(DB, "Cy"), d = await member(DB, "Dee");
  friends(DB, a, b); friends(DB, a, c); friends(DB, a, d);
  saveState(DB, a, [S("a1", [[50, 5]])]);
  saveState(DB, b, [S("b1", [[60, 5]])]);
  assert.equal((await call(DB, a, "social/kudos", "POST", { eventId: b.id + ":b1", emoji: "🔥" })).status, 200);
  for (const who of [a, c, d]) assert.equal((await call(DB, who, "social/report", "POST", { targetId: b.id, reason: "Spam" })).status, 200);
  assert.equal((await call(DB, b, "social/profile")).body.quarantined, true);
  assert.equal((await call(DB, a, "social/profile")).body.quarantined, false);
  assert.equal((await call(DB, c, "social/profile")).body.quarantined, false);
  assert.equal((await call(DB, a, "social/kudos", "POST", { eventId: b.id + ":b1", emoji: "🔥" })).status, 400, "no kudos on a quarantined workout");
  assert.equal((await call(DB, b, "social/kudos", "POST", { eventId: a.id + ":a1", emoji: "🔥" })).status, 400, "a quarantined account cannot react");
  assert.ok((await call(DB, b, "social/feed")).body.events.some(e => e.id === b.id + ":b1"), "the account still sees its own workouts");
  assert.ok(!(await call(DB, a, "social/feed")).body.events.some(e => e.id.startsWith(b.id + ":")), "others do not see them");
});
test("years of training still save: the workouts go in their own rows, the save stays small, and it all reads back whole", async () => {
  const DB = db(), a = await member(DB, "Ada"), b = await member(DB, "Bea"); friends(DB, a, b);
  const many = Array.from({ length: 1500 }, (_, i) => ({ ...S("w" + i, Array.from({ length: 6 }, () => [60, 8]), i * 86400000), exercises: Array.from({ length: 8 }, () => ({ id: "bsquat", sets: Array.from({ length: 4 }, () => ({ weight: 60, reps: 8, rir: 2, angle: null, done: true })) })) }));
  const player = { id: a.id, name: "Ada", unit: "kg", goal: "strength", equipment: "gym", days: 3, minutes: 60, created: 1, sessions: many, active: null, plan: null, claimed: [], recovery: 3 };
  const r = await call(DB, a, "state", "PUT", { state: { version: 1, players: [player], selected: a.id, rivals: [] }, revision: 0 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const stored = DB.raw.prepare("SELECT data FROM ef_state WHERE user_id=?").get(a.id).data; assert.ok(stored.length < 10000, String(stored.length)); // workouts as rows (8.13.0)
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM ef_workouts WHERE user_id=?").get(a.id).n, 1500);
  assert.equal((await call(DB, a, "state")).body.state.players[0].sessions.length, 1500);
  assert.equal((await call(DB, b, "social")).body.friends[0].sessions, 1500); assert.ok((await call(DB, b, "social/feed")).body.events.length > 0);
});
