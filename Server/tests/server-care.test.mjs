// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// The server looking after itself: what other players see is read from one small row per player, faults leave a trace,
// writes are counted, names and group words are checked, a person's moderation decisions are honoured, and a deleted
// account leaves nothing behind. The real API on an in-memory D1.
import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryD1 } from "../dev/d1-sqlite.mjs";
import { ensureSchema } from "../functions/_lib/migrate.mjs";
import { onRequest, hash, memberHash, STALE_COPY_SLACK } from "../functions/api/endgame/[[path]].js";
import * as Social from "../functions/_lib/social-api.mjs";
import { loadSummaries, summarize, patternOf } from "../functions/_lib/summaries.mjs";
import { weekStart, weeklyScores, WEEK_SECS } from "../functions/_lib/social.mjs";
import { LIMITS, SAVES_PER_HOUR, limit } from "../functions/_lib/limits.mjs";
import { refused, wordHash } from "../functions/_lib/word-filter.mjs";
import { chosenName, publicName } from "../functions/_lib/names.mjs";
import { logPain, listPain, deletePain } from "../functions/_lib/pain-api.mjs";
import { putNutrition } from "../functions/_lib/nutrition-api.mjs";
import { BadRequest, TooMany } from "../functions/_lib/errors.mjs";
import { main as moderate, decisionSql, findAccountSql } from "../../scripts/moderate.mjs";

const NOW = Date.now(), EPOCH = Math.floor(NOW / 1000), HOUR = 3600_000;
async function freshDb() { const DB = memoryD1(); assert.equal((await ensureSchema(DB)).ok, true); return DB; }
let n = 0;
async function call(DB, who, path, method = "GET", body) {
  const init = { method, headers: { ...(who ? { Authorization: "Bearer " + who.token } : {}), ...(body !== undefined ? { "Content-Type": "application/json" } : {}) } };
  if (body !== undefined) init.body = JSON.stringify(body);
  const r = await onRequest({ env: { DB }, params: { path: path.split("?")[0].split("/") }, request: new Request("https://endgamefitness.app/api/endgame/" + path, init) });
  return { status: r.status, body: await r.json() };
}
async function member(DB, name, { ageDays = 0, m = "m" + ++n } = {}) {
  const token = "tok" + ++n;
  DB.raw.prepare("INSERT OR IGNORE INTO users(id,email,name) VALUES(?,?,?)").run(m, "p" + n + "@example.test", name);
  DB.raw.prepare("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)").run("s" + n, m, await hash(token), EPOCH + 99999);
  const who = { token, name, m }, me = await call(DB, who, "me");
  Object.assign(who, { id: me.body.user.id, code: me.body.user.friend_code, user: me.body.user });
  if (ageDays) DB.raw.prepare("UPDATE ef_accounts SET created_at=? WHERE id=?").run(EPOCH - ageDays * 86400, who.id);
  return who;
}
async function befriend(DB, a, b) {
  await call(DB, a, "friends", "POST", { code: b.code });
  assert.equal((await call(DB, b, "friends/respond", "POST", { id: a.id, accept: true })).status, 200);
}
const stateFor = (who, sessions, extra = {}) => ({ version: 1, selected: who.id, rivals: [], players: [{ id: who.id, name: "P", goal: "balanced", equipment: "gym", days: 3, minutes: 45, unit: "kg", sessions, claimed: [], ...extra }] });
async function save(DB, who, sessions, extra, more = {}) {
  const cur = await call(DB, who, "state");
  return call(DB, who, "state", "PUT", { state: stateFor(who, sessions, extra), revision: cur.body.revision || 0, ...more });
}
const THIS_WEEK_AT = (msAgo) => Math.max(weekStart(EPOCH) * 1000, NOW - msAgo);
const workout = (id, sets, { finished = THIS_WEEK_AT(HOUR), name = "Leg day", ex = "bsquat" } = {}) => ({ id, name, day: new Date(finished).toISOString().slice(0, 10), started: finished - HOUR, finished,
  exercises: [{ id: ex, sets: sets.map(([weight, reps]) => ({ weight, reps, rir: 2, done: true })) }] });
/** Counts the statements that read a whole save, so a test can say how many saves were unpacked. */
function countUnpacks(DB) {
  const real = DB.prepare; let unpacks = 0;
  DB.prepare = (sql) => { if (/SELECT user_id,data,revision,write_id,rows_write FROM ef_state WHERE user_id IN/.test(sql)) unpacks++; return real(sql); };
  return { get n() { return unpacks; }, stop: () => { DB.prepare = real; } };
}
const quiet = async (fn) => { const real = console.error, lines = []; console.error = (...a) => lines.push(a.join(" ")); try { await fn(lines); } finally { console.error = real; } return lines; };

// ---------------------------------------------------------------- one row per player
test("a board, a feed and a friends list read one row per player, worked out once per save", async () => {
  const DB = await freshDb(), me = await member(DB, "Me"), friend = await member(DB, "Fay Friend");
  await befriend(DB, me, friend);
  await call(DB, friend, "social/profile", "PUT", { bodyweightKg: 80, sex: "f" });
  const sessions = [workout("old", [[90, 5]], { finished: NOW - 20 * 24 * HOUR }), workout("w1", [[100, 5], [100, 5]])];
  assert.equal((await save(DB, friend, sessions)).status, 200);
  assert.equal((await save(DB, me, [workout("mine", [[60, 5]])])).status, 200);
  const count = countUnpacks(DB);
  const first = (await call(DB, me, "social/leaderboard?scope=friends&metric=relVolume")).body;
  assert.equal(count.n, 1, "the first reader works the rows out (one read for both saves)");
  const expected = weeklyScores(stateFor(friend, sessions).players[0], { bodyweightKg: 80, sex: "f" }, EPOCH, patternOf);
  const row = first.entries.find(e => e.id === friend.id);
  assert.equal(row.value, expected.relVolume, "the row holds the same score the whole save gives");
  assert.equal(row.name, "Fay");
  const again = (await call(DB, me, "social/leaderboard?scope=friends&metric=relVolume")).body;
  const feed = (await call(DB, me, "social/feed")).body.events, list = (await call(DB, me, "social")).body.friends;
  assert.equal(count.n, 1, "the second board, the feed and the friends list unpack nothing");
  assert.deepEqual(again.entries, first.entries);
  assert.deepEqual(feed.filter(e => e.user === friend.id).map(e => [e.title, e.sets, e.name]), [["Leg day", 2, "Fay"]], "the feed keeps recent workouts only, under today's name");
  assert.equal(list[0].sessions, 2); assert.equal(list[0].sets, 3); assert.equal(list[0].weeklySets, 2); assert.equal(list[0].weeklyDays, 1);
  // A new save, a new bodyweight and a new name each show at once.
  assert.equal((await save(DB, friend, [...sessions, workout("w2", [[100, 5]], { finished: THIS_WEEK_AT(HOUR / 2) })])).status, 200);
  assert.equal((await call(DB, me, "social")).body.friends[0].weeklySets, 3); assert.equal(count.n, 2, "one more unpack for the one save that changed");
  await call(DB, friend, "social/profile", "PUT", { bodyweightKg: 100, sex: "f" });
  const lighter = (await call(DB, me, "social/leaderboard?scope=friends&metric=relVolume")).body.entries.find(e => e.id === friend.id);
  assert.ok(lighter.value < row.value * 1.5 && lighter.value !== row.value, "a new bodyweight is a new score");
  await call(DB, friend, "social/name", "PUT", { name: "Faye" });
  const before = count.n;
  assert.equal((await call(DB, me, "social/feed")).body.events.find(e => e.user === friend.id).name, "Faye");
  assert.equal(count.n, before, "a name is read with the row, not stored in it");
  count.stop();
});

test("a row from last week counts nothing this week, and a workout dated ahead counts once its time has come", async () => {
  const DB = await freshDb(), a = await member(DB, "Ann");
  const ahead = NOW + 2 * HOUR;
  await save(DB, a, [workout("done", [[100, 5]]), workout("ahead", [[100, 5]], { finished: ahead })]);
  const now = await loadSummaries(DB, [a.id], EPOCH);
  assert.equal(now.get(a.id).scores.sets, 1, "the workout that has not happened yet is left out");
  const count = countUnpacks(DB);
  assert.equal((await loadSummaries(DB, [a.id], EPOCH + 60)).get(a.id).scores.sets, 1); assert.equal(count.n, 0);
  const later = Math.floor(ahead / 1000) + 60;
  if (weekStart(later) === weekStart(EPOCH)) assert.equal((await loadSummaries(DB, [a.id], later)).get(a.id).scores.sets, 2, "and counted once its time has passed");
  else assert.equal((await loadSummaries(DB, [a.id], later)).get(a.id).life.sessions, 2);
  assert.equal(count.n, 1, "that took one fresh look at the save");
  const nextWeek = weekStart(later) + WEEK_SECS + 3600, week = (await loadSummaries(DB, [a.id], nextWeek)).get(a.id);
  assert.deepEqual([week.scores.sets, week.scores.relVolume, week.weeklySets, week.scores.week], [0, 0, 0, weekStart(nextWeek)]);
  assert.equal(week.life.sessions, 2, "lifetime totals do not reset with the week");
  assert.equal(count.n, 1, "and a new week alone unpacks nothing");
  count.stop();
  assert.deepEqual(summarize("x", null, { bodyweightKg: null, sex: "m" }, EPOCH).v.life, { xp: 0, level: 1, sessions: 0, sets: 0 });
});

// ---------------------------------------------------------------- a deleted account stays deleted, on the server too
test("a copy from before the account was deleted is refused by the server, whatever app sends it", async () => {
  const DB = await freshDb(), first = await member(DB, "Dee");
  assert.equal((await save(DB, first, [workout("w", [[50, 5]])], { port: { updatedAt: NOW - 30 * 24 * HOUR } })).status, 200);
  assert.equal((await call(DB, first, "account", "DELETE", { confirm: "DELETE" })).status, 200);
  const back = await member(DB, "Dee", { m: first.m });
  assert.notEqual(back.id, first.id); assert.ok(back.user.replaced_at > 0);
  const oldCopy = await save(DB, back, [workout("w", [[50, 5]])], { port: { updatedAt: NOW - 30 * 24 * HOUR } });
  assert.equal(oldCopy.status, 400); assert.equal(oldCopy.body.code, "replaced"); assert.match(oldCopy.body.error, /deleted and started again/);
  assert.equal((await call(DB, back, "state")).body.state, null, "nothing of the old copy reached the new account");
  assert.equal((await save(DB, back, [], {})).status, 400, "a copy with no date on its answers is an old one too");
  const slack = await save(DB, back, [], { port: { updatedAt: (back.user.replaced_at - STALE_COPY_SLACK + 60) * 1000 } });
  assert.equal(slack.status, 200, "answers written in the hour around the deletion are not held against a clock that runs slow");
  // The app that knows about the deletion says so, and is believed: it dropped the old copy itself.
  const told = await save(DB, back, [workout("new", [[40, 5]])], { port: { updatedAt: 1 } }, { replaced: back.user.replaced_at });
  assert.equal(told.status, 200);
  assert.equal((await save(DB, back, [], { port: { updatedAt: 1 } }, { replaced: back.user.replaced_at + 1 })).status, 400, "the wrong deletion time is no proof");
  const fresh = await member(DB, "Never Deleted");
  assert.equal((await save(DB, fresh, [], {})).status, 200, "an account that replaced nothing is never asked");
});

// ---------------------------------------------------------------- faults leave a trace
test("a fault on the server is logged with a reference and never shown in its own words", async () => {
  const DB = await freshDb(), a = await member(DB, "Ada");
  const real = DB.prepare;
  DB.prepare = (sql) => { if (/FROM ef_blocks b JOIN/.test(sql)) throw Error("Invalid column secret_thing in D1"); return real(sql); };
  let r;
  const lines = await quiet(async () => { r = await call(DB, a, "social/blocks"); });
  DB.prepare = real;
  assert.equal(r.status, 500, "a fault of ours is a 500 even when its message happens to say Invalid");
  assert.match(r.body.ref, /^[0-9a-f]{8}$/); assert.doesNotMatch(JSON.stringify(r.body), /secret_thing/);
  const line = lines.find(l => l.includes(r.body.ref));
  assert.ok(line, "the log has the same reference"); assert.match(line, /"path":"social\/blocks"/); assert.match(line, /secret_thing/);
  assert.doesNotMatch(line, new RegExp(a.id), "and no account id");
  const bad = await call(DB, a, "social/name", "PUT", { name: "x" });
  assert.equal(bad.status, 400); assert.match(bad.body.error, /2 to 24 characters/); assert.equal("ref" in bad.body, false);
  const body = await onRequest({ env: { DB }, params: { path: ["social", "name"] }, request: new Request("https://endgamefitness.app/api/endgame/social/name", { method: "PUT", headers: { Authorization: "Bearer " + a.token, "Content-Type": "application/json" }, body: "{not json" }) });
  assert.equal(body.status, 400); assert.equal((await body.json()).error, "Invalid request body");
  assert.ok(new BadRequest("x") instanceof Error && new TooMany("x").status === 429);
});

// ---------------------------------------------------------------- writes are counted
test("each kind of write has a limit far above ordinary use, and a full window is told plainly", async () => {
  const DB = await freshDb(), a = await member(DB, "Ada"), b = await member(DB, "Bea");
  for (let i = 0; i < LIMITS.name[0]; i++) assert.equal((await call(DB, a, "social/name", "PUT", { name: "Ada " + i })).status, 200);
  const over = await call(DB, a, "social/name", "PUT", { name: "Ada Again" });
  assert.equal(over.status, 429); assert.match(over.body.error, /10 times a day/);
  assert.equal((await call(DB, a, "me")).body.user.public_name, "Ada " + (LIMITS.name[0] - 1), "the refused change changed nothing");
  assert.equal((await call(DB, a, "social/name", "PUT", { name: "x" })).status, 400, "a name that is refused anyway is not counted against the day");
  assert.equal((await call(DB, b, "social/name", "PUT", { name: "Bea B" })).status, 200, "one account's count is its own");
  // Tomorrow the window is new, and the old count is cleared away.
  await limit(DB, a.id, "name", EPOCH + 86400);
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM ef_rate WHERE user_id=? AND kind='name'").get(a.id).n, 1);
  for (let i = 0; i < LIMITS.friend[0]; i++) await limit(DB, a.id, "friend");
  assert.equal((await call(DB, a, "friends", "POST", { code: b.code })).status, 429);
  assert.equal((await call(DB, a, "friends", "POST", { code: "nope" })).status, 400, "a code that is not a code is refused before it is counted");
  for (const [kind, [most, span, message]] of Object.entries(LIMITS)) { assert.ok(most >= 5 && span >= 3600, kind); assert.match(message, /\.$/); assert.doesNotMatch(message, /rate|limit|quota/i, kind); }
  // If the count cannot be kept, the write still goes through.
  const real = DB.prepare;
  DB.prepare = (sql) => { if (/ef_rate/.test(sql)) throw Error("down"); return real(sql); };
  await quiet(async () => { assert.equal((await call(DB, b, "social/profile", "PUT", { bodyweightKg: 70, sex: "f" })).status, 200); });
  DB.prepare = real;
});

test("saves are counted on the save itself: a full hour is told apart from another device's save", async () => {
  const DB = await freshDb(), a = await member(DB, "Ada");
  assert.equal((await save(DB, a, [workout("w1", [[50, 5]])])).status, 200);
  assert.equal((await save(DB, a, [workout("w1", [[50, 5]]), workout("w2", [[50, 5]])])).status, 200);
  const row = () => DB.raw.prepare("SELECT revision,rate_hour,rate_n FROM ef_state WHERE user_id=?").get(a.id);
  assert.deepEqual([row().revision, row().rate_n], [2, 2]);
  assert.equal((await call(DB, a, "state", "PUT", { state: stateFor(a, []), revision: 1 })).status, 409, "an old revision is still another device's save");
  DB.raw.prepare("UPDATE ef_state SET rate_n=? WHERE user_id=?").run(SAVES_PER_HOUR, a.id);
  const full = await save(DB, a, []);
  assert.equal(full.status, 429); assert.match(full.body.error, /kept on this device/);
  assert.equal((await call(DB, a, "state")).body.state.players[0].sessions.length, 2, "and the save it refused changed nothing");
  DB.raw.prepare("UPDATE ef_state SET rate_hour=rate_hour-1 WHERE user_id=?").run(a.id);
  assert.equal((await save(DB, a, [workout("w1", [[50, 5]])])).status, 200, "the next hour starts a new count");
  assert.equal(row().rate_n, 1);
});

// ---------------------------------------------------------------- words other players see
test("a chosen name, a group's name and a group's motto are checked against the refused list", async () => {
  const DB = await freshDb(), a = await member(DB, "Ada"), b = await member(DB, "Bea");
  const allowed = ["Harshit", "Rakshit", "Shital", "Nazir", "Kikelomo", "Pornchai", "Hancock", "Essex", "Atwater", "Cumberbatch", "Dick Van Dyke", "Scott", "Cassandra", "Fukuda", "Therapists United", "Nigeria Strong", "Raccoon City", "Push it real good", "Go to it now"];
  for (const name of allowed) assert.equal(refused(name), false, name);
  for (const name of ["Hitler", "h1tl3r", "H I T L E R", "xXHitlerXx", "Hitlér fan"]) assert.equal(refused(name), true, name);
  assert.throws(() => chosenName("Hitler Fan"), /pick a different name/);
  assert.equal((await call(DB, a, "social/name", "PUT", { name: "Hitler Fan" })).status, 400);
  assert.match(wordHash("anything"), /^[0-9a-z]{6,12}$/);
  // A first name from the sign-in was never checked: a refused one is replaced by the neutral name.
  assert.match(publicName("Hitler Smith", "3f2a-99"), /^Player 3F2A$/);
  assert.equal(publicName("Harshit Patel", "3f2a-99"), "Harshit");
  const group = await call(DB, a, "group/create", "POST", { name: "Hitler Youth", open: true });
  assert.equal(group.status, 400); assert.match(group.body.error, /pick a different name/);
  assert.equal((await call(DB, a, "group/create", "POST", { name: "Iron Club", motto: "heil hitler", open: true })).status, 400);
  assert.equal((await call(DB, a, "group/create", "POST", { name: "Iron Club", motto: "Lift heavy, be kind", open: true })).status, 200);
  // A group named before the list existed is left off the open list, not shown.
  const id = DB.raw.prepare("SELECT id FROM ef_groups").get().id;
  assert.equal((await call(DB, b, "group/status")).body.open.length, 1);
  DB.raw.prepare("UPDATE ef_groups SET motto='for hitler' WHERE id=?").run(id);
  assert.equal((await call(DB, b, "group/status")).body.open.length, 0);
});

test("a report keeps the name the reporter saw, and loses it when that account is deleted", async () => {
  const DB = await freshDb(), reporter = await member(DB, "Rae"), target = await member(DB, "Tom Target"), owner = await member(DB, "Gus");
  await call(DB, target, "social/name", "PUT", { name: "Rude Name" });
  await call(DB, reporter, "social/report", "POST", { targetId: target.id, reason: "Inappropriate name or content" });
  await call(DB, target, "social/name", "PUT", { name: "Nice Name" });
  const seen = () => DB.raw.prepare("SELECT seen FROM ef_reports ORDER BY created_at,rowid").all().map(r => r.seen);
  assert.deepEqual(seen(), ["Rude Name"], "the name as it was, not as it is now");
  await call(DB, owner, "group/create", "POST", { name: "The Crew", motto: "we lift", open: true });
  const gid = DB.raw.prepare("SELECT id FROM ef_groups").get().id;
  await call(DB, reporter, "social/report", "POST", { eventId: "group:" + gid, reason: "Spam" });
  assert.equal(seen()[1], "The Crew / we lift");
  await call(DB, target, "account", "DELETE", { confirm: "DELETE" });
  const kept = DB.raw.prepare("SELECT seen,target_member FROM ef_reports WHERE reason='Inappropriate name or content'").get();
  assert.equal(kept.seen, null, "the name goes with the account"); assert.equal(kept.target_member, await memberHash(target.m), "the report still counts if the member comes back");
});

// ---------------------------------------------------------------- a person's decisions
test("a pause hides an account, a clear sets reports and pauses aside, and a held name cannot be changed", async () => {
  const DB = await freshDb(), viewer = await member(DB, "Vi"), t = await member(DB, "Tom"), reporters = [];
  for (let i = 0; i < 3; i++) reporters.push(await member(DB, "R" + i, { ageDays: 30 }));
  const decide = (action, { at = EPOCH, until = null, user = t.id } = {}) => DB.raw.prepare("INSERT INTO ef_moderation(id,user_id,action,until,created_at) VALUES(?,?,?,?,?)").run(crypto.randomUUID(), user, action, until, at);
  const hidden = async (epoch = EPOCH) => (await Social.flaggedIds(DB, epoch)).has(t.id);
  assert.equal(await hidden(), false);
  decide("pause", { at: EPOCH - 100, until: EPOCH + 86400 });
  assert.equal(await hidden(), true, "paused by a person");
  assert.equal((await call(DB, t, "social/profile")).body.quarantined, true, "the account holder is told");
  assert.equal(await hidden(EPOCH + 2 * 86400), false, "a pause ends at its time");
  decide("clear", { at: EPOCH - 50 });
  assert.equal(await hidden(), false, "a clear after the pause lifts it");
  for (const r of reporters) DB.raw.prepare("INSERT INTO ef_reports(id,reporter,target_id,reason,detail,created_at) VALUES(?,?,?,?,'',?)").run(crypto.randomUUID(), r.id, t.id, "Spam", EPOCH - 60);
  assert.equal(await hidden(), false, "reports from before the clear were set aside with it");
  DB.raw.prepare("UPDATE ef_reports SET created_at=?").run(EPOCH - 10);
  assert.equal(await hidden(), true, "three reports made after it count again");
  decide("clear", { at: EPOCH - 5 }); assert.equal(await hidden(), false);
  decide("pause", { at: EPOCH - 1 }); assert.equal(await hidden(EPOCH + 400 * 86400), true, "a pause with no end holds until it is cleared");
  // A held name: the neutral name stays until the hold ends.
  decide("rename", { at: EPOCH - 1, until: EPOCH + 86400, user: viewer.id });
  const held = await call(DB, viewer, "social/name", "PUT", { name: "New Name" });
  assert.equal(held.status, 400); assert.match(held.body.error, /name changes are paused/);
  assert.equal(await Social.nameHeld(DB, viewer.id, EPOCH + 2 * 86400), false);
  decide("clear", { at: EPOCH, user: viewer.id });
  assert.equal((await call(DB, viewer, "social/name", "PUT", { name: "New Name" })).status, 200);
});

test("a pause follows a member who deletes the account and comes back", async () => {
  const DB = await freshDb(), t = await member(DB, "Tom");
  DB.raw.prepare("INSERT INTO ef_moderation(id,user_id,action,until,created_at) VALUES('p1',?,'pause',NULL,?)").run(t.id, EPOCH - 10);
  DB.raw.prepare("INSERT INTO ef_moderation(id,user_id,action,until,created_at) VALUES('r1',?,'rename',NULL,?)").run(t.id, EPOCH - 10);
  await call(DB, t, "account", "DELETE", { confirm: "DELETE" });
  assert.deepEqual(DB.raw.prepare("SELECT id,user_id,member FROM ef_moderation").all().map(r => [r.id, r.user_id, r.member]), [["p1", null, await memberHash(t.m)]], "only the pause is kept, under the member's hash");
  const back = await member(DB, "Tom", { m: t.m });
  assert.equal((await Social.flaggedIds(DB, EPOCH)).has(back.id), true);
  assert.deepEqual(DB.raw.prepare("SELECT user_id,member FROM ef_moderation").all().map(r => [r.user_id, r.member]), [[back.id, null]]);
});

test("the moderation command records a decision the API then honours, and refuses anything it cannot check", async () => {
  const DB = await freshDb(), viewer = await member(DB, "Vi"), t = await member(DB, "Tom Target");
  await call(DB, t, "social/name", "PUT", { name: "Rude Name" });
  // The command talks to D1 through wrangler; here the same statements run on the test database.
  const query = async (_db, sql) => (/^SELECT/i.test(sql) ? DB.raw.prepare(sql).all() : (DB.raw.exec(sql), []));
  const said = [], run = (...argv) => moderate(argv, { query, print: (x) => said.push(x) });
  await run("pause", t.id.slice(0, 8), "--days", "14");
  assert.equal((await Social.flaggedIds(DB, EPOCH + 5)).has(t.id), true); assert.equal((await Social.flaggedIds(DB, EPOCH + 15 * 86400)).has(t.id), false);
  await run("rename", t.id);
  assert.match((await call(DB, viewer, "me")).body.user.public_name, /^Vi$/);
  assert.match((await call(DB, t, "me")).body.user.public_name, /^Player [0-9A-F]{4}$/, "other players now see the neutral name");
  assert.equal((await call(DB, t, "social/name", "PUT", { name: "Rude Again" })).status, 400);
  DB.raw.prepare("UPDATE ef_moderation SET created_at=created_at-10").run();
  await run("clear", t.id);
  assert.equal((await Social.flaggedIds(DB, EPOCH + 5)).has(t.id), false); assert.equal((await call(DB, t, "social/name", "PUT", { name: "Tom T" })).status, 200);
  assert.equal((await run("list", t.id)).length, 3); assert.match(said.at(-1), /pause  until \d{4}-\d{2}-\d{2}\n.*rename\n.*clear/s);
  const before = DB.raw.prepare("SELECT count(*) AS n FROM ef_moderation").get().n;
  assert.equal((await run("pause", t.id, "--dry")).length, 1); assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM ef_moderation").get().n, before, "--dry writes nothing");
  await assert.rejects(() => run("pause", "zzzzzzzz"), /account id/); await assert.rejects(() => run("pause", "00000000"), /no account/);
  await assert.rejects(() => run("ban", t.id), /usage/); await assert.rejects(() => run("pause", t.id, "--days", "0"), /whole number/);
  assert.throws(() => decisionSql("pause", "x'; DROP TABLE ef_accounts; --"), /not an account id/); assert.throws(() => findAccountSql("abc' OR 1=1 --"), /account id/);
  for (const sql of [...decisionSql("rename", t.id, { days: 3 }), findAccountSql(t.id)]) assert.doesNotMatch(sql, /\b(users|sessions)\b|ef_state/, "only its own two tables");
});

// ---------------------------------------------------------------- pain entries belong to their account
test("two accounts can use the same pain entry id, and entries stored the old way are still found", async () => {
  const DB = await freshDb(), a = await member(DB, "Ada"), b = await member(DB, "Bea");
  const entry = { id: "same-id-1234", exercise: "Back Squat", severity: 5, timing: "during", at: EPOCH - 60 };
  assert.equal((await logPain(DB, a.id, { event: entry }, EPOCH)).events.length, 1);
  const theirs = await logPain(DB, b.id, { event: { ...entry, severity: 6 } }, EPOCH);
  assert.deepEqual(theirs.events.map(e => [e.id, e.severity]), [["same-id-1234", 6]], "the second account's entry is kept, under the id it sent");
  assert.equal((await logPain(DB, a.id, { event: { ...entry, severity: 9 } }, EPOCH)).events[0].severity, 5, "a repeat on the same account is still ignored");
  // An entry from before ids carried the account: listed under its own id, not doubled by a retry, and deletable.
  DB.raw.prepare("INSERT INTO ef_pain_events(id,user_id,exercise,exercise_key,area,severity,timing,note,occurred_at,created_at) VALUES('old-plain-id',?,'Bench Press','bench press',NULL,4,'during','',?,?)").run(a.id, EPOCH - 120, EPOCH - 120);
  assert.deepEqual((await listPain(DB, a.id, EPOCH)).events.map(e => e.id).sort(), ["old-plain-id", "same-id-1234"]);
  await logPain(DB, a.id, { event: { id: "old-plain-id", exercise: "Bench Press", severity: 4, timing: "during", at: EPOCH - 120 } }, EPOCH);
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM ef_pain_events WHERE user_id=?").get(a.id).n, 2);
  assert.deepEqual((await deletePain(DB, a.id, { id: "old-plain-id" }, EPOCH)).events.map(e => e.id), ["same-id-1234"]);
  assert.deepEqual((await deletePain(DB, a.id, { id: "same-id-1234" }, EPOCH)).events, []);
  assert.equal((await listPain(DB, b.id, EPOCH)).events.length, 1, "deleting yours never touches theirs");
  await assert.rejects(() => logPain(DB, a.id, { event: { ...entry, severity: 99 } }, EPOCH), e => e instanceof BadRequest && /severity/.test(e.message));
});

// ---------------------------------------------------------------- food diary size
test("the food diary's size is kept as rows change, and matches a full count at every step", async () => {
  const DB = await freshDb(), a = await member(DB, "Ada"), b = await member(DB, "Bea");
  const truth = (id) => DB.raw.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(v)),0) AS bytes FROM ef_nutrition_items WHERE user_id=?").get(id);
  const kept = (id) => DB.raw.prepare("SELECT n,bytes FROM ef_nutrition_usage WHERE user_id=?").get(id);
  // An account that already holds rows gets its totals added up once, on its next save.
  DB.raw.prepare("INSERT INTO ef_nutrition_items(user_id,k,v,t,seq) VALUES(?,?,?,?,?)").run(a.id, "log:2026-12-01", JSON.stringify({ x: "old" }), 1, 1);
  assert.equal(kept(a.id), undefined);
  await putNutrition(DB, a.id, { items: [{ k: "settings", v: { goal: "cut" }, t: 10 }, { k: "log:2026-12-02", v: { foods: ["egg", "rice"] }, t: 10 }] }, 1000);
  assert.deepEqual({ ...kept(a.id) }, { ...truth(a.id) }); assert.equal(kept(a.id).n, 3);
  await putNutrition(DB, a.id, { items: [{ k: "settings", v: { goal: "cut", protein: 180, note: "longer than before" }, t: 20 }] }, 2000);
  assert.deepEqual({ ...kept(a.id) }, { ...truth(a.id) }, "a bigger value");
  await putNutrition(DB, a.id, { items: [{ k: "settings", v: 1, t: 30 }, { k: "settings", v: 2, t: 5 }] }, 3000);
  assert.deepEqual({ ...kept(a.id) }, { ...truth(a.id) }, "a smaller value, and an older edit that loses changes nothing");
  DB.raw.prepare("DELETE FROM ef_nutrition_items WHERE user_id=? AND k='log:2026-12-01'").run(a.id);
  assert.deepEqual({ ...kept(a.id) }, { ...truth(a.id) }, "a removed row");
  await putNutrition(DB, b.id, { items: [{ k: "plan", v: { days: 7 }, t: 1 }] }, 1000);
  assert.deepEqual({ ...kept(b.id) }, { ...truth(b.id) }); assert.equal(kept(b.id).n, 1, "each account has its own total");
  // No save adds up the rows again.
  const real = DB.prepare; let sums = 0;
  DB.prepare = (sql) => { if (/SUM\(LENGTH\(v\)\)/.test(sql)) sums++; return real(sql); };
  await putNutrition(DB, a.id, { items: [{ k: "weight:2026-12-03", v: { lb: 180 }, t: 40 }] }, 4000);
  DB.prepare = real; assert.equal(sums, 0);
  // A full diary still refuses what would make it bigger and takes what does not.
  DB.raw.prepare("UPDATE ef_nutrition_usage SET bytes=9000000 WHERE user_id=?").run(a.id);
  await assert.rejects(() => putNutrition(DB, a.id, { items: [{ k: "log:2026-12-09", v: { big: "x".repeat(50) }, t: 50 }] }, 5000), /nutrition storage is full/);
  assert.equal((await putNutrition(DB, a.id, { items: [{ k: "settings", v: 3, t: 60 }] }, 6000)).saved, 1);
});

// ---------------------------------------------------------------- retired features cost nothing
test("an account with no raid reward never reads the raid tables, and old duels are looked for once", async () => {
  const DB = await freshDb(), a = await member(DB, "Ada"), b = await member(DB, "Bea");
  const real = DB.prepare, seen = [];
  DB.prepare = (sql) => { if (/ef_raid_rewards|ef_challenges/.test(sql)) seen.push(sql.replace(/\s+/g, " ").slice(0, 60)); return real(sql); };
  await save(DB, a, [workout("w", [[50, 5]])]); await call(DB, a, "state"); await save(DB, a, []); await save(DB, b, []); await call(DB, b, "state");
  assert.equal(seen.filter(s => /ef_raid_rewards/.test(s)).length, 1, "one look at who holds a reward, for every account and request after it");
  await call(DB, a, "social/xp"); await call(DB, a, "social/xp"); await call(DB, b, "social/xp");
  assert.equal(seen.filter(s => /status IN/.test(s)).length, 1, "one look for a duel still open");
  assert.equal(seen.filter(s => /UPDATE ef_challenges/.test(s)).length, 0, "and nothing is written");
  DB.prepare = real;
});

// ---------------------------------------------------------------- nothing left behind
test("deleting an account leaves no row with its id in any table", async () => {
  const DB = await freshDb(), a = await member(DB, "Ada Gone", { ageDays: 30 }), b = await member(DB, "Bea", { ageDays: 30 }), c = await member(DB, "Cy", { ageDays: 30 });
  await befriend(DB, a, b); await call(DB, c, "friends", "POST", { code: a.code });
  await call(DB, a, "social/profile", "PUT", { bodyweightKg: 80, sex: "f" }); await call(DB, a, "social/name", "PUT", { name: "Gone Soon" });
  await save(DB, a, [workout("w1", [[100, 5]])]); await save(DB, b, [workout("bw", [[100, 5]])]);
  await call(DB, a, "social/leaderboard?scope=friends&metric=relVolume");
  await call(DB, a, "social/kudos", "POST", { eventId: b.id + ":bw", emoji: "💪" }); await call(DB, b, "social/kudos", "POST", { eventId: a.id + ":w1", emoji: "🔥" });
  await call(DB, a, "social/achievements");
  await call(DB, a, "pain", "POST", { event: { id: "pain-entry-1", exercise: "Back Squat", severity: 5, timing: "during", at: EPOCH - 60 } });
  await call(DB, a, "nutrition", "PUT", { items: [{ k: "settings", v: { goal: "cut" }, t: 10 }] });
  await call(DB, a, "group/create", "POST", { name: "Going Group", open: true }); await call(DB, b, "group/join", "POST", { id: DB.raw.prepare("SELECT id FROM ef_groups").get().id });
  await call(DB, a, "social/block", "POST", { targetId: c.id }); await call(DB, c, "social/block", "POST", { targetId: a.id });
  await call(DB, a, "social/report", "POST", { targetId: c.id, reason: "Spam" }); await call(DB, b, "social/report", "POST", { targetId: a.id, reason: "Spam", detail: "words" });
  await call(DB, a, "coach", "POST", { message: "hello" });
  for (const action of ["pause", "rename", "clear"]) DB.raw.prepare("INSERT INTO ef_moderation(id,user_id,action,until,created_at) VALUES(?,?,?,NULL,?)").run("mod-" + action, a.id, action, EPOCH - (action === "clear" ? 99 : 1));
  DB.raw.prepare("INSERT INTO ef_challenges(id,challenger,opponent,metric,week,status,created_at) VALUES('duel',?,?,'days',?,'done',?)").run(a.id, b.id, weekStart(EPOCH) - WEEK_SECS, EPOCH);
  DB.raw.prepare("INSERT INTO ef_raid_rewards(user_id,owner,week,boss,won) VALUES(?,?,?,?,1)").run(a.id, "solo:" + a.id, weekStart(EPOCH), "ironjaw");
  const tables = DB.raw.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'ef_%'").all().map(r => r.name);
  const holding = (value) => {
    const out = [];
    for (const table of tables) for (const col of DB.raw.prepare(`PRAGMA table_info(${table})`).all().map(r => r.name)) {
      const hits = DB.raw.prepare(`SELECT count(*) AS n FROM ${table} WHERE CAST(${col} AS TEXT) LIKE ?`).get("%" + value + "%").n;
      if (hits) out.push(table + "." + col);
    }
    return out.sort();
  };
  assert.ok(holding(a.id).length >= 14, "the account really was in most tables first: " + holding(a.id).join(", "));
  assert.equal((await call(DB, a, "account", "DELETE", { confirm: "DELETE" })).status, 200);
  assert.deepEqual(holding(a.id), [], "no column of any table still holds the account's id");
  assert.deepEqual(holding(a.m), [], "nor the member's id from the website");
  assert.deepEqual(holding("Gone"), [], "nor either of its names");
  // What is kept on purpose is kept under a one-way hash: the deletion itself, other players' blocks and reports, a pause.
  const gone = await memberHash(a.m);
  assert.deepEqual(holding(gone), ["ef_carried_blocks.member_hash", "ef_deleted_members.member_hash", "ef_moderation.member", "ef_reports.target_member"]);
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM ef_groups").get().n, 1, "the group passes to its other member");
  assert.equal((await call(DB, b, "state")).body.state.players[0].sessions.length, 1, "and nobody else's data is touched");
});
