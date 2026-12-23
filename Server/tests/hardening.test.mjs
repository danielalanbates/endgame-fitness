// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// What other players can learn about you, what one player can do to everyone else's screens, and what a malformed or
// oversized request does. Each test runs the real handler on a fresh in-memory database with every migration applied.
import test from "node:test";
import assert from "node:assert/strict";
import { onRequest, hash, aiLimit, AI_HOURLY, AI_DAILY_CEILING } from "../functions/api/endgame/[[path]].js";
import { memoryD1 } from "../dev/d1-sqlite.mjs";
import { ensureSchema } from "../functions/_lib/migrate.mjs";
import { packState, unpackState } from "../functions/_lib/state-store.mjs";
import { weekStart, auditSessions, MAX_SCORED_SETS, MAX_SCORED_KG, MAX_SCORED_WORKOUTS_PER_DAY, FEED_PER_PERSON } from "../functions/_lib/social.mjs";

const NOW = Date.now(), EPOCH = Math.floor(NOW / 1000), HOUR = 3600_000;
async function freshDb() {
  const DB = memoryD1();
  assert.equal((await ensureSchema(DB)).ok, true);
  return DB;
}
let n = 0;
async function call(DB, who, path, method = "GET", body, raw) {
  const init = { method, headers: { ...(who ? { Authorization: "Bearer " + who.token } : {}), ...(body !== undefined || raw !== undefined ? { "Content-Type": "application/json" } : {}) } };
  if (raw !== undefined) init.body = raw; else if (body !== undefined) init.body = JSON.stringify(body);
  const r = await onRequest({ env: { DB }, params: { path: path.split("?")[0].split("/") }, request: new Request("https://endgamefitness.app/api/endgame/" + path, init) });
  const text = await r.text();
  let parsed = text; try { parsed = JSON.parse(text); } catch {}
  return { status: r.status, body: parsed };
}
/** A signed-in website member; the API makes the ef_ account on the first call. */
async function member(DB, name, { ageDays = 0 } = {}) {
  const m = "m" + ++n, token = "tok" + n;
  DB.raw.prepare("INSERT INTO users(id,email,name) VALUES(?,?,?)").run(m, "p" + n + "@example.test", name);
  DB.raw.prepare("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)").run("s" + n, m, await hash(token), EPOCH + 99999);
  const who = { token, name }, me = await call(DB, who, "me");
  who.id = me.body.user.id; who.code = me.body.user.friend_code;
  if (ageDays) DB.raw.prepare("UPDATE ef_accounts SET created_at=? WHERE id=?").run(EPOCH - ageDays * 86400, who.id);
  return who;
}
async function befriend(DB, a, b) {
  await call(DB, a, "friends", "POST", { code: b.code });
  assert.equal((await call(DB, b, "friends/respond", "POST", { id: a.id, accept: true })).status, 200);
}
const stateFor = (who, sessions, extra = {}) => ({ version: 1, selected: who.id, rivals: [], players: [{ id: who.id, name: "P", goal: "balanced", equipment: "gym", days: 3, minutes: 45, unit: "kg", sessions, claimed: [], ...extra }] });
async function save(DB, who, sessions, extra) {
  const cur = await call(DB, who, "state");
  const r = await call(DB, who, "state", "PUT", { state: stateFor(who, sessions, extra), revision: cur.body.revision || 0 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
}
const workout = (id, sets, { finished = NOW - HOUR, name = "Leg day", ex = "bsquat" } = {}) => ({ id, name, day: new Date(finished).toISOString().slice(0, 10), started: finished - HOUR, finished,
  exercises: [{ id: ex, sets: sets.map(([weight, reps]) => ({ weight, reps, rir: 2, done: true })) }] });

test("a friend's feed never carries the weight they moved, so a board score cannot be turned into their bodyweight", async () => {
  const DB = await freshDb(), me = await member(DB, "Me"), friend = await member(DB, "Friend");
  await befriend(DB, me, friend);
  await call(DB, friend, "social/profile", "PUT", { bodyweightKg: 93.4, sex: "m" });
  await save(DB, friend, [workout("w1", [[100, 5], [100, 5]])]);
  await save(DB, me, [workout("mine", [[60, 5]])]);
  const feed = (await call(DB, me, "social/feed")).body.events;
  const theirs = feed.find(e => e.user === friend.id), mine = feed.find(e => e.user === me.id);
  assert.ok(theirs && mine);
  assert.equal("volumeKg" in theirs, false, "a friend's post has no volume");
  assert.equal(theirs.sets, 2, "it still has its set count");
  assert.equal(mine.volumeKg, 300, "your own post keeps it");
  const row = (await call(DB, me, "social/leaderboard?scope=friends&metric=relVolume")).body.entries.find(e => e.id === friend.id);
  assert.deepEqual(Object.keys(row.scores), ["prs"], "and the board row for them carries the ranked value and records only");
  assert.equal(JSON.stringify(feed).includes("93.4"), false);
});

test("workouts dated ahead of the clock are not shown, and one player cannot fill the feed", async () => {
  const DB = await freshDb(), me = await member(DB, "Me"), loud = await member(DB, "Loud");
  await befriend(DB, me, loud);
  await save(DB, me, [workout("mine", [[60, 5]])]);
  const future = Array.from({ length: 30 }, (_, i) => workout("f" + i, [[50, 5]], { finished: NOW + 365 * 24 * HOUR + i * 1000, name: "Read this" }));
  const many = Array.from({ length: 40 }, (_, i) => workout("r" + i, [[50, 5]], { finished: NOW - (i + 2) * 7 * HOUR }));
  await save(DB, loud, [...future, ...many]);
  const feed = (await call(DB, me, "social/feed")).body.events;
  assert.equal(feed.some(e => e.title === "Read this"), false, "nothing from the future");
  assert.equal(feed.every(e => e.at <= NOW + 600_000), true);
  assert.ok(feed.filter(e => e.user === loud.id).length <= FEED_PER_PERSON, "one player holds at most their share");
  assert.equal(feed[0].user === me.id || feed.some(e => e.user === me.id), true, "your own workout is still there");
});

test("a week's score is bounded: seven days, a set count and a tonnage per workout, workouts per day", async () => {
  const start = weekStart(EPOCH) * 1000, at = h => start + h * HOUR;
  const patternOf = () => "squat";
  // Forty workouts stamped across the week, each claiming a different local day.
  const sessions = Array.from({ length: 40 }, (_, i) => ({ ...workout("d" + i, [[100, 5]], { finished: at(1 + i * 4) }), day: `2026-01-${String(i + 1).padStart(2, "0")}` }));
  const DB = await freshDb(), cheat = await member(DB, "Cheat"), viewer = await member(DB, "Viewer");
  await befriend(DB, viewer, cheat);
  DB.raw.prepare("INSERT INTO ef_state(user_id,data,revision,updated_at) VALUES(?,?,1,?)").run(cheat.id, JSON.stringify(stateFor(cheat, sessions)), EPOCH);
  const board = (await onBoard(DB, viewer, "days")).find(e => e.id === cheat.id);
  assert.ok(board.value <= 7, `a week has seven days, not ${board.value}`);

  const big = { unit: "kg", sessions: [{ ...workout("big", Array.from({ length: 300 }, () => [200, 10]), { finished: NOW - HOUR }) }] };
  const a = auditSessions(big, { patternOf, nowMs: NOW }), kept = a.sessions[0].sets;
  assert.ok(kept.length <= MAX_SCORED_SETS, "sets past the limit do not score");
  assert.ok(kept.reduce((s, t) => s + t.weightKg * t.reps, 0) <= MAX_SCORED_KG, "tonnage past the limit does not score");
  assert.ok(a.flags.some(f => f.reason === "volume"));

  const sameDay = { unit: "kg", sessions: Array.from({ length: 6 }, (_, i) => workout("s" + i, [[100, 5]], { finished: Date.UTC(2026, 5, 10, 6 + i) })) };
  const b = auditSessions(sameDay, { patternOf, nowMs: Date.UTC(2026, 5, 11) });
  assert.equal(b.sessions.filter(s => s.sets.length).length, MAX_SCORED_WORKOUTS_PER_DAY, "later workouts of one day do not score");

  // A heavy weight for a hundred reps is not a twelve-rep set.
  const absurd = auditSessions({ unit: "kg", sessions: [workout("x", [[350, 100]])] }, { patternOf, nowMs: NOW });
  assert.equal(absurd.sessions[0].sets.length, 0);
  // An honest heavy week is untouched.
  const honest = auditSessions({ unit: "kg", sessions: [workout("h", [[180, 5], [180, 5], [180, 5], [140, 12], [140, 12]])] }, { patternOf, bodyweightKg: 90, nowMs: NOW });
  assert.equal(honest.sessions[0].sets.length, 5); assert.equal(honest.flags.length, 0);
});
async function onBoard(DB, who, metric) { return (await call(DB, who, `social/leaderboard?scope=friends&metric=${metric}`)).body.entries; }

test("the level a friend sees is bounded however it was worked out", async () => {
  const DB = await freshDb(), me = await member(DB, "Me"), cheat = await member(DB, "Cheat");
  await befriend(DB, me, cheat);
  await save(DB, cheat, [{ ...workout("w", [[50, 5]]), earnedXP: 9e15 }]);
  const row = (await call(DB, me, "social")).body.friends.find(f => f.id === cheat.id);
  assert.ok(row.xp <= 1e8, `xp ${row.xp}`);
  assert.ok(row.weeklyDays <= 7);
});

test("kudos only reach a workout the feed shows, and a quarantined owner reads like a stranger", async () => {
  const DB = await freshDb(), me = await member(DB, "Me"), friend = await member(DB, "Friend");
  await befriend(DB, me, friend);
  await save(DB, friend, [workout("recent", [[60, 5]]), workout("ancient", [[60, 5]], { finished: NOW - 400 * 24 * HOUR })]);
  assert.equal((await call(DB, me, "social/kudos", "POST", { eventId: friend.id + ":recent", emoji: "💪" })).status, 200);
  assert.equal((await call(DB, me, "social/kudos", "POST", { eventId: friend.id + ":ancient", emoji: "💪" })).status, 400);
  const stranger = await member(DB, "Stranger");
  await save(DB, stranger, [workout("s", [[60, 5]])]);
  const refusal = (await call(DB, me, "social/kudos", "POST", { eventId: stranger.id + ":s", emoji: "💪" })).body.error;
  for (let i = 0; i < 3; i++) { const r = await member(DB, "Reporter" + i, { ageDays: 30 }); await call(DB, r, "social/report", "POST", { targetId: friend.id, reason: "Spam" }); }
  assert.equal((await call(DB, me, "social/kudos", "POST", { eventId: friend.id + ":recent", emoji: "🔥" })).body.error, refusal, "the same words either way");
});

test("the public board reads this week's savers, and a save that says anything but yes to Public profile stays off it", async () => {
  const DB = await freshDb(), me = await member(DB, "Me"), active = await member(DB, "Active"), idle = await member(DB, "Idle"), shy = await member(DB, "Shy");
  await save(DB, me, [workout("m", [[60, 5]])]);
  await save(DB, active, [workout("a", [[80, 5]])]);
  await save(DB, idle, [workout("i", [[80, 5]])]);
  DB.raw.prepare("UPDATE ef_state SET updated_at=? WHERE user_id=?").run(weekStart(EPOCH) - 10, idle.id);
  await save(DB, shy, [workout("s", [[80, 5]])], { port: { game: { isPublic: "false" } } });
  const ids = (await call(DB, me, "social/leaderboard?scope=public&metric=relVolume")).body.entries.map(e => e.id);
  assert.ok(ids.includes(me.id) && ids.includes(active.id));
  assert.equal(ids.includes(idle.id), false, "no save this week, so no score this week");
  assert.equal(ids.includes(shy.id), false, "a text 'false' is still no");
  const plan = DB.raw.prepare("EXPLAIN QUERY PLAN SELECT user_id FROM ef_state WHERE updated_at>=?").all(0).map(r => r.detail).join(" ");
  assert.match(plan, /ef_state_updated/, "and the read uses its index");
});

test("a retired DOTS badge is not handed to a new account; an old holder keeps it", async () => {
  const DB = await freshDb(), fresh = await member(DB, "Fresh"), old = await member(DB, "Old");
  const strong = [workout("w", [[200, 5]], { ex: "bsquat" }), workout("w2", [[140, 5]], { ex: "bench", finished: NOW - 2 * HOUR }), workout("w3", [[220, 5]], { ex: "deadlift", finished: NOW - 3 * HOUR })];
  await save(DB, fresh, strong); await save(DB, old, strong);
  DB.raw.prepare("INSERT INTO ef_achievements(user_id,achievement,unlocked_at) VALUES(?,?,?)").run(old.id, "dots-200", 1);
  assert.ok((await call(DB, fresh, "social/achievements")).body.facts.bestDots >= 200, "the week really scores past the badge's mark");
  const got = async who => (await call(DB, who, "social/achievements")).body.achievements.filter(a => a.unlocked).map(a => a.id);
  assert.equal((await got(fresh)).some(id => id.startsWith("dots-")), false);
  assert.ok((await got(old)).includes("dots-200"));
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM ef_achievements WHERE user_id=? AND achievement LIKE 'dots-%'").get(fresh.id).n, 0);
});

test("a wrong-shape request is a bad request, never a server error", async () => {
  const DB = await freshDb(), me = await member(DB, "Me");
  const routes = [["state", "PUT"], ["coach", "POST"], ["log-import", "POST"], ["social/profile", "PUT"], ["social/kudos", "POST"], ["social/block", "POST"], ["social/report", "POST"],
    ["group/create", "POST"], ["group/join", "POST"], ["friends", "POST"], ["friends/respond", "POST"], ["friends/remove", "POST"], ["nutrition", "PUT"], ["pain", "POST"], ["account", "DELETE"]];
  for (const [path, method] of routes) for (const raw of ["null", "[]", "7", "\"text\""]) {
    const r = await call(DB, me, path, method, undefined, raw);
    assert.equal(r.status, 400, `${method} ${path} ${raw} -> ${r.status} ${JSON.stringify(r.body)}`);
  }
  const base = stateFor(me, []);
  for (const players of [[null], [{ ...base.players[0], name: 5 }], [{ ...base.players[0], sessions: [null] }], [{ ...base.players[0], sessions: [{ ...workout("w", [[1, 1]]), exercises: [null] }] }], [{ ...base.players[0], sessions: [{ ...workout("w", [[1, 1]]), exercises: [{ id: "bsquat", sets: [null] }] }] }]]) {
    const r = await call(DB, me, "state", "PUT", { state: { ...base, players }, revision: 0 });
    assert.equal(r.status, 400, JSON.stringify(players).slice(0, 80) + " -> " + r.status);
  }
  assert.equal((await call(DB, me, "nutrition", "PUT", { items: [{ k: ["settings"], v: 1, t: 1 }] })).status, 400);
});

test("a group name is counted the way the table counts it; the owner can remove a member and replace the code", async () => {
  const DB = await freshDb(), owner = await member(DB, "Owner"), friend = await member(DB, "Friend"), guest = await member(DB, "Guest");
  assert.equal((await call(DB, owner, "group/create", "POST", { name: "🔥🔥", open: false })).status, 400, "two characters is too short, and says so");
  assert.equal((await call(DB, owner, "group/create", "POST", { name: "🔥🔥🔥", open: false })).status, 200);
  const code = (await call(DB, owner, "group/status")).body.group.invite_code;
  assert.equal((await call(DB, friend, "group/join", "POST", { code })).status, 200);
  assert.equal((await call(DB, friend, "group/kick", "POST", { id: owner.id })).status, 400, "a member cannot remove anyone");
  assert.equal((await call(DB, friend, "group/rotate", "POST", {})).status, 400, "or change the code");
  assert.equal((await call(DB, owner, "group/kick", "POST", { id: owner.id })).status, 400, "the owner leaves, never removes themselves");
  assert.equal((await call(DB, owner, "group/kick", "POST", { id: friend.id })).status, 200);
  assert.equal((await call(DB, friend, "group/status")).body.group, null);
  const rotated = await call(DB, owner, "group/rotate", "POST", {});
  assert.equal(rotated.status, 200); assert.notEqual(rotated.body.invite_code, code);
  assert.equal((await call(DB, guest, "group/join", "POST", { code })).status, 400, "the old code no longer works");
  assert.equal((await call(DB, guest, "group/join", "POST", { code: rotated.body.invite_code })).status, 200);
});

test("a quarantined account cannot put text on the open-group list, and its groups are not offered", async () => {
  const DB = await freshDb(), owner = await member(DB, "Owner"), looker = await member(DB, "Looker"), blocker = await member(DB, "Blocker");
  assert.equal((await call(DB, owner, "group/create", "POST", { name: "Lifters", open: true })).status, 200);
  const listed = async who => (await call(DB, who, "group/status")).body.open.map(g => g.name);
  assert.deepEqual(await listed(looker), ["Lifters"]);
  assert.equal(Object.keys((await call(DB, looker, "group/status")).body.open[0]).includes("owner"), false, "the owner's id is not sent");
  await call(DB, blocker, "social/block", "POST", { targetId: owner.id });
  assert.deepEqual(await listed(blocker), [], "not offered to someone who blocked its owner");
  for (let i = 0; i < 3; i++) { const r = await member(DB, "Rep" + i, { ageDays: 30 }); await call(DB, r, "social/report", "POST", { targetId: owner.id, reason: "Spam" }); }
  assert.deepEqual(await listed(looker), []);
  await call(DB, owner, "group/leave", "POST", {});
  assert.equal((await call(DB, owner, "group/create", "POST", { name: "Still here", open: true })).status, 400);
  assert.equal((await call(DB, owner, "group/create", "POST", { name: "Private one", open: false })).status, 200, "a private group is still theirs to make");
  assert.equal((await call(DB, looker, "social/report", "POST", { eventId: "group:abc", reason: "Spam" })).status, 200, "a group can be reported by its id");
});

test("AI calls are counted in the database: an hourly limit per account and a daily ceiling for everyone", async () => {
  const DB = await freshDb(), a = await member(DB, "A"), b = await member(DB, "B");
  const t = 1_800_000_000;
  for (let i = 0; i < AI_HOURLY.coach; i++) assert.equal(await aiLimit(DB, a.id, "coach", t), null);
  assert.equal(await aiLimit(DB, a.id, "coach", t), "hour", "the same count whichever server instance answers");
  assert.equal(await aiLimit(DB, a.id, "coach", t + 3600), null, "a new hour");
  assert.equal(await aiLimit(DB, b.id, "coach", t), null, "another account has its own");
  for (let i = 0; i < AI_HOURLY.import; i++) assert.equal(await aiLimit(DB, b.id, "import", t), null);
  assert.equal(await aiLimit(DB, b.id, "import", t), "hour");
  // Everyone together: fill the day past the ceiling with other accounts' use.
  const day = Math.floor(t / 86400) * 24;
  for (let i = 0; i < Math.ceil(AI_DAILY_CEILING / AI_HOURLY.coach) + 1; i++) {
    const id = "x" + i;
    DB.raw.prepare("INSERT INTO ef_accounts(id,facebook_id,display_name,friend_code,created_at) VALUES(?,?,?,?,0)").run(id, "t:" + id, "X", ("F" + i).padStart(16, "0"));
    DB.raw.prepare("INSERT INTO ef_ai_usage(user_id,kind,bucket,n) VALUES(?,?,?,?)").run(id, "coach", day + 1, AI_HOURLY.coach);
  }
  const c = await member(DB, "C");
  assert.equal(await aiLimit(DB, c.id, "coach", t), "day");
  assert.equal(await aiLimit(DB, c.id, "coach", t + 86400), null, "and it opens again the next day");
  await call(DB, a, "account", "DELETE", { confirm: "DELETE" });
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM ef_ai_usage WHERE user_id=?").get(a.id).n, 0, "deleting the profile deletes its counts");
});

test("a save is measured in bytes, packed when large, and refused with a reason when it cannot fit", async () => {
  const cyrillic = { notes: "ж".repeat(800_000) }; // 0.8M characters, 1.6M bytes
  const packed = await packState(cyrillic);
  assert.ok(packed.startsWith("gz1:") && packed.length < 100_000);
  assert.deepEqual(await unpackState(packed), cyrillic);
  assert.equal((await packState({ a: "plain" })).startsWith("{"), true, "a small save stays readable");
  let random = ""; for (let i = 0; i < 60_000; i++) random += Math.random().toString(36).slice(2);
  await assert.rejects(() => packState({ random }, 1000, 50_000), /Payload too large/);
});

test("a full food diary still takes a save that makes it no bigger", async () => {
  const DB = await freshDb(), me = await member(DB, "Me");
  const big = "x".repeat(499_000), put = items => call(DB, me, "nutrition", "PUT", { items });
  for (let d = 1; d <= 17; d++) assert.equal((await put([{ k: `log:2026-01-${String(d).padStart(2, "0")}`, v: big, t: d }])).status, 200);
  assert.equal((await put([{ k: "log:2026-02-01", v: "new", t: 50 }])).status, 400, "full: nothing new fits");
  assert.equal((await put([{ k: "log:2026-01-02", v: big + "more", t: 51 }])).status, 400, "and nothing grows");
  assert.equal((await put([{ k: "log:2026-01-01", v: null, t: 60 }])).status, 200, "but an item can be emptied");
  assert.equal((await put([{ k: "log:2026-02-01", v: "new", t: 61 }])).status, 200, "which makes room again");
});

test("pain entries from a fast clock are filed at our time; one older than the history is accepted and let go", async () => {
  const DB = await freshDb(), me = await member(DB, "Me");
  const entry = (id, at) => ({ event: { id, exercise: "Back squat", severity: 5, timing: "during", area: "Knee", note: "", at } });
  const fast = await call(DB, me, "pain", "POST", entry("fast-clock-01", EPOCH + 360));
  assert.equal(fast.status, 200);
  assert.ok(fast.body.events[0].at <= EPOCH + 5, "not dated ahead of the server");
  const old = await call(DB, me, "pain", "POST", entry("very-old-0001", EPOCH - 366 * 86400));
  assert.equal(old.status, 200); assert.equal(old.body.kept, false);
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM ef_pain_events WHERE id='very-old-0001'").get().n, 0);
  assert.equal((await call(DB, me, "pain", "POST", { event: { ...entry("bad-old-00001", EPOCH - 366 * 86400).event, severity: 99 } })).status, 400, "an old entry is still checked");
  assert.equal((await call(DB, me, "pain", "POST", entry("far-ahead-001", EPOCH + 3 * 86400))).status, 400, "days ahead is not a clock running fast");
});
