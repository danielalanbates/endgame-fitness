// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// The hero survives a new phone; talents can be bought; imports pay nothing; files from other people are safe to open.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as L from "../local-game.mjs";
import * as G from "../game-rules.mjs";
import * as AS from "../account-sync.mjs";
import * as PS from "../progress-save.mjs";
import { localToday, validateImportRows } from "../../../Server/functions/api/endgame/[[path]].js";

const DAY = 86400000, start = Date.parse("2026-10-01T17:00:00Z");
const workout = (i, extra = {}) => ({ id: "w" + i, date: new Date(start + i * DAY).toISOString(), updatedAt: new Date(start + i * DAY).toISOString(), clientRev: 1, programName: "Push", duration: 2700, completed: true,
  exercises: [{ id: "e" + i, name: "Barbell Squat", key: "Barbell_Squat", category: "strength", tracking: "weight", sets: [1, 2, 3].map(k => ({ id: `s${i}-${k}`, reps: 8, weight: 135 + i, rir: k === 3 ? null : 2, completed: true })) }], ...extra });
function hero(n = 30) {
  const store = L.freshStore(), p = L.addPlayer(store, { name: "Ada" }), t = L.training(store, p.id), g = L.game(store, p.id);
  g.onboarded = true; t.profile = { name: "Ada", age: 30, weight: 170, height: 70, experienceLevel: "Beginner", primaryGoals: ["Strength"], availableEquipment: "Full Gym" }; t.programming = { priorities: ["strength"] };
  for (let i = 0; i < n; i++) { const s = workout(i); t.sessions.push(s); L.applySession(store, p.id, s, { now: Math.floor(Date.parse(s.date) / 1000) }); }
  return { store, id: p.id, g, t };
}
const cloudOf = h => { const u = { id: "u1", display_name: "Ada" }; return AS.cloudPayload(null, u, h.store, h.id).players[0]; };

test("a talent can be bought with an unspent point, and the reason is given when it cannot", () => {
  const { store, id, g } = hero(10); assert.ok(g.talentPoints > 0);
  const first = G.TALENT_TREE.nodes.find(n => n.tier === 1), had = g.talentPoints;
  L.spendTalent(store, id, first.id); assert.equal(g.talentRanks[first.id], 1); assert.equal(g.talentPoints, had - 1);
  const locked = G.TALENT_TREE.nodes.find(n => n.tier === 3); assert.throws(() => L.spendTalent(store, id, locked.id), /Spend|Requires/);
});

test("a new phone gets the whole hero back, and signing in twice changes nothing", () => {
  const h = hero(30), first = G.TALENT_TREE.nodes.find(n => n.tier === 1);
  L.spendTalent(h.store, h.id, first.id); h.g.xp += 5000; h.g.level = G.levelForXP(h.g.xp); h.g.dailiesDone = 12; h.g.cosmetics.push("ember"); h.g.seasonClaims.s1 = [1, 2]; h.g.titles.push("Night Owl");
  const cloud = JSON.parse(JSON.stringify(cloudOf(h))), store = L.freshStore(), p = L.addPlayer(store, { name: "Ada" });
  AS.applyMapped(store, p.id, AS.mapLegacyPlayer(cloud));
  const g = L.game(store, p.id);
  assert.equal(g.xp, h.g.xp); assert.equal(g.level, h.g.level); assert.deepEqual(g.talentRanks, h.g.talentRanks); assert.equal(g.talentPoints, h.g.talentPoints);
  assert.deepEqual(g.seasonClaims.s1, [1, 2]); assert.equal(g.dailiesDone, 12); assert.ok(g.cosmetics.includes("ember") && g.titles.includes("Night Owl"));
  const again = AS.mergeCloudSessions(store, p.id, cloud); assert.deepEqual([again.added, again.updated, again.deleted, again.progress], [0, 0, 0, false]);
  assert.equal(g.xp, h.g.xp, "nothing is paid twice");
});

test("two devices settle on the same hero whichever saves last", () => {
  const a = hero(12), b = hero(12); b.id = a.id && b.id;
  a.g.xp += 300; a.g.dailiesDone = 3; b.g.xp += 900; b.g.seasonClaims.s1 = [1];
  PS.mergeProgress(a.g, PS.progressOf(b.g)); PS.mergeProgress(b.g, PS.progressOf(a.g));
  assert.equal(a.g.xp, b.g.xp); assert.deepEqual(PS.progressOf(a.g).seasonClaims, PS.progressOf(b.g).seasonClaims); assert.equal(b.g.dailiesDone, 3);
  assert.equal(PS.progressAhead(a.g, PS.progressOf(b.g)), false);
});

test("a respec travels: the newest set of talents wins and no point appears or vanishes", () => {
  const a = hero(20), first = G.TALENT_TREE.nodes.find(n => n.tier === 1); L.spendTalent(a.store, a.id, first.id);
  const old = PS.progressOf(a.g), total = a.g.talentPoints + 1; a.g.talentsAt -= 10; old.talentsAt -= 20;
  L.respec(a.store, a.id); const b = JSON.parse(JSON.stringify(a.g)); b.talentRanks = { ...old.talentRanks }; b.talentPoints = old.talentPoints; b.talentsAt = old.talentsAt;
  PS.mergeProgress(b, PS.progressOf(a.g)); assert.deepEqual(b.talentRanks, {}); assert.equal(b.talentPoints, total);
});

test("a damaged or edited progress block cannot break or inflate the hero", () => {
  const g = L.freshGame(), before = JSON.stringify(PS.progressOf(g));
  for (const bad of [null, 5, "x", [], { xp: -1, talentPoints: "9", talentRanks: { nope: 9 }, titles: ["<img src=x>"], seasonClaims: { s1: [99, "a"], __proto__: [1] }, streak: 4 }]) PS.mergeProgress(g, bad);
  assert.equal(JSON.stringify(PS.progressOf(g)).replace('"s1":[]', ""), before.replace('"s1":[]', ""));
  const huge = PS.cleanProgress({ talentRanks: Object.fromEntries(G.TALENT_TREE.nodes.map(n => [n.id, 999])) }); for (const n of G.TALENT_TREE.nodes) assert.ok(huge.talentRanks[n.id] <= n.max_rank);
});

test("a pasted log pays no XP, quests or ranks, and still sets the records to beat", () => {
  const store = L.freshStore(), p = L.addPlayer(store, { name: "Ada" }), g = L.game(store, p.id);
  const rows = Array.from({ length: 40 }, (_, i) => ({ date: new Date(start + i * DAY).toISOString().slice(0, 10), name: "Old", exercises: [{ name: "Bench Press", sets: [{ reps: 5, weight: 200, unit: "lb" }] }] }));
  assert.equal(AS.importSessions(store, p.id, AS.mapImportSessions(rows)), 40);
  assert.deepEqual([g.xp, g.level, g.talentPoints, g.totalWorkouts, g.totalVolume, Object.keys(g.achievements).length], [0, 1, 0, 0, 0, 0]);
  const now = workout(60, { exercises: [{ id: "b", name: "Bench Press", key: "bench press", category: "strength", sets: [{ id: "1", reps: 5, weight: 150, completed: true }] }] });
  const r = L.applySession(store, p.id, now, { now: Math.floor(Date.parse(now.date) / 1000) }); assert.ok(r.xpGained > 0); assert.equal(r.prs, 0, "150 is under the 200 in the log");
});

test("past 400 workouts nothing is copied twice, and a set with no reps-left answer stays that way", () => {
  const h = hero(430); h.t.sessions[2].notes = "first note"; h.t.sessions[3].exercises.push({ id: "r", name: "Rowing", key: "rowing", tracking: "timed", category: "cardio", sets: [{ id: "t", seconds: 1200, completed: true }] });
  const cloud = JSON.parse(JSON.stringify(cloudOf(h))), xp = h.g.xp, m = AS.mergeCloudSessions(h.store, h.id, cloud);
  assert.deepEqual([m.added, m.updated, h.t.sessions.length, h.g.xp], [0, 0, 430, xp]); assert.equal(h.t.sessions[2].notes, "first note");
  const store = L.freshStore(), p = L.addPlayer(store, { name: "Ada" }); AS.applyMapped(store, p.id, AS.mapLegacyPlayer(cloud));
  const s = L.training(store, p.id).sessions; assert.equal(s.length, 430); assert.equal(s[2].notes, "first note"); assert.ok(s[3].exercises.some(e => e.name === "Rowing"));
  assert.deepEqual(s.at(-1).exercises[0].sets.map(x => x.rir), [2, 2, null]);
});

test("weights survive the trip through a kg account", () => {
  const h = hero(1); h.g.units = "kg"; h.t.sessions[0].exercises[0].sets.forEach((x, i) => { x.weight = [225, 135, 45][i]; });
  const back = AS.mapLegacySessions(JSON.parse(JSON.stringify(cloudOf(h)))); assert.deepEqual(back[0].exercises[0].sets.map(x => x.weight), [225, 135, 45]);
});

test("a PIN still opens the player after a backup is restored on another phone", async () => {
  const store = L.freshStore(), p = L.addPlayer(store, { name: "Ada" }); p.pinHash = await L.pinHash(p.id, "1234");
  const other = L.freshStore(), id = L.importPlayer(other, L.exportPlayer(store, p.id)), q = other.players.find(x => x.id === id);
  assert.equal(await L.pinMatches(q, "1234"), true); assert.equal(await L.pinMatches(q, "9999"), false);
  const third = L.freshStore(), id3 = L.importPlayer(third, L.exportPlayer(other, id)); assert.equal(await L.pinMatches(third.players.find(x => x.id === id3), "1234"), true, "and after a second move");
});

test("a file from someone else cannot carry markup or a workout the app cannot draw", () => {
  const store = L.freshStore(), bad = { format: "endgame-fitness-player", player: { id: "x", name: "Eve", symbol: 999, avatarImg: 'data:image/png;base64,x" onerror="alert(1)', avatarEmoji: "<img>" },
    game: {}, training: { sessions: [{ id: 'x"><img src=x onerror=alert(2)>', date: "2026-01-01", exercises: [] }, { id: "ok", date: "2026-01-01", exercises: [{ name: "Squat" }, { name: "Bench", sets: [null, { reps: 5, weight: "100" }] }] }, { id: "nodate", date: "x", exercises: [] }] } };
  const id = L.importPlayer(store, JSON.stringify(bad)), p = store.players[0], s = store.training[id].sessions;
  assert.equal(p.avatarImg, null); assert.equal(p.avatarEmoji, null); assert.equal(p.symbol, 0);
  assert.deepEqual(s.map(x => x.id), ["ok"]); assert.equal(s[0].exercises.length, 1); assert.equal(s[0].exercises[0].sets[0].weight, 100);
  const r = L.importWorkouts([], JSON.stringify({ sessions: [{ id: "a", date: "2026-01-01", exercises: [{ name: "Squat" }] }] })); assert.equal(r.sessions[0].exercises.length, 0);
});

test("an online weekly quest pays once", () => {
  const { store, id, g } = hero(3), q = { id: "show_up@2952", name: "Show Up", xp: 100, done: true }, xp = g.xp;
  assert.equal(L.claimWeekly(store, id, q).xp, 100); assert.equal(g.xp, xp + 100); assert.equal(L.claimWeekly(store, id, q).xp, 0); assert.equal(L.claimWeekly(store, id, { ...q, id: "b@1", done: false }).xp, 0);
});

test("old quest boards are cleared, claimed or not", () => {
  const { store, id, g } = hero(40), t = Math.floor(start / 1000) + 90 * 86400; L.activeQuests(store, id, t);
  assert.ok(Object.values(g.quests).every(q => q.expiresAt > t)); assert.ok(Object.keys(g.quests).length <= 12);
});

test("a log import uses the player's own date and refuses dates that do not exist", () => {
  const t = Date.parse("2026-12-21T20:00:00Z") / 1000;
  assert.equal(localToday("2026-12-22", t), "2026-12-22"); assert.equal(localToday("2026-12-20", t), "2026-12-20"); assert.equal(localToday("2027-03-01", t), "2026-12-21"); assert.equal(localToday(undefined, t), "2026-12-21");
  const row = date => ({ date, name: "A", exercises: [{ name: "Bench", sets: [{ reps: 5, weight: 100 }] }] });
  assert.deepEqual(validateImportRows(JSON.stringify({ sessions: ["2026-02-31", "2026-00-10", "2026-12-22", "2026-12-23"].map(row) }), "2026-12-22").map(x => x.date), ["2026-12-22"]);
});

test("after a restore the records follow each lift to its library id, so the next record counts", () => {
  const h = hero(6), cloud = JSON.parse(JSON.stringify(cloudOf(h))), store = L.freshStore(), p = L.addPlayer(store, { name: "Ada" });
  AS.applyMapped(store, p.id, AS.mapLegacyPlayer(cloud)); const g = L.game(store, p.id);
  AS.relinkRestored(L.training(store, p.id).sessions, n => (/squat/i.test(n) ? { id: "Barbell_Squat", primary: ["quads"] } : null), g.records);
  assert.deepEqual(Object.keys(g.records), ["Barbell_Squat"]); assert.equal(g.records.Barbell_Squat[8], 140);
  const s = workout(9, {}); s.exercises[0].sets = [{ id: "x", reps: 8, weight: 145, completed: true }];
  assert.equal(L.applySession(store, p.id, s, { now: Math.floor(Date.parse(s.date) / 1000) }).prs, 1);
});
