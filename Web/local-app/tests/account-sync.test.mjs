// Returning users never redo onboarding: legacy mapping, migration, cloud payload.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as AS from "../account-sync.mjs";
import * as L from "../local-game.mjs";
import { validateState } from "../../../Server/functions/_lib/endgame-engine.mjs";

const mem = (init = {}) => { const m = new Map(Object.entries(init)); return { get length() { return m.size; }, key: i => [...m.keys()][i] ?? null,
  getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), _m: m }; };
const oldPlayer = (o = {}) => ({ id: "acc1", name: "Daniel", goal: "strength", equipment: "gym", days: 4, minutes: 60, unit: "lb", created: 1, sessions: [],
  active: null, plan: null, claimed: [], recovery: 3, assessment: { experience: "intermediate", age: 41, weight: 200, height: 70, bench: 185, squat: 225, deadlift: 275, accepted: true }, ...o });
const oldState = p => ({ version: 1, selected: p.id, players: [p], rivals: [] });

test("maps old answers to the port profile with derived defaults and a review flag", () => {
  const m = AS.mapLegacyPlayer(oldPlayer());
  assert.equal(m.profile.name, "Daniel");
  assert.deepEqual(m.profile.primaryGoals, ["Get Stronger"]);
  assert.equal(m.profile.availableEquipment, "Full Gym");
  assert.equal(m.profile.experienceLevel, "Intermediate");
  assert.equal(m.profile.weight, 200); assert.equal(m.profile.benchPress5RM, 185);
  assert.equal(m.programming.priorities[0], "strength");
  assert.equal(m.programming.daysPerWeek, 4); assert.equal(m.programming.sessionLength, 60);
  assert.equal(m.programming.age, 41); assert.equal(m.programming.trainingYears, 1); assert.equal(m.programming.sex, "unspecified");
  assert.deepEqual(m.programming.injuries, []);
  assert.equal(m.needsReview, true);
  assert.equal(AS.mapLegacyPlayer({ name: "x" }), null);
  const bw = AS.mapLegacyPlayer(oldPlayer({ goal: "balanced", equipment: "dumbbells", minutes: 20, assessment: undefined }));
  assert.equal(bw.profile.availableEquipment, "Home Gym"); assert.equal(bw.programming.sessionLength, 30); assert.equal(bw.profile.experienceLevel, "Beginner");
});

test("migration: legacy device + per-account keys → onboarded port players; legacy keys untouched; one-time", () => {
  const raw1 = JSON.stringify(oldState(oldPlayer()));
  const raw2 = JSON.stringify({ state: oldState(oldPlayer({ id: "acc2", name: "Jo", goal: "muscle" })), revision: 3, dirty: false });
  const s = mem({ "endgamefitness.local.v1": raw1, "endgamefitness.local.v1.acc2": raw2, "endgamefitness.local.v1.acc2.recovery": raw2,
    "endgamefitness.local.v1.last": JSON.stringify({ user: {} }) });
  const store = L.freshStore();
  assert.equal(AS.migrateLegacy(store, s), 2);
  assert.equal(store.players.length, 2);
  const jo = store.players.find(p => p.name === "Jo");
  assert.equal(jo.legacyAccountId, "acc2");
  assert.equal(L.game(store, jo.id).onboarded, true);
  assert.equal(L.training(store, jo.id).programmingReview, "pending");
  assert.equal(s.getItem("endgamefitness.local.v1"), raw1);
  assert.equal(s.getItem("endgamefitness.local.v1.acc2"), raw2);
  assert.equal(AS.migrateLegacy(store, s), 0);
  assert.equal(store.players.length, 2);
});

test("migration never overwrites an already onboarded port player and selects a lone player", () => {
  const store = L.freshStore();
  const p = L.addPlayer(store, { name: "Daniel" });
  L.game(store, p.id).onboarded = true; L.training(store, p.id).profile = { name: "Daniel", primaryGoals: ["Longevity"] };
  AS.migrateLegacy(store, mem({ "endgamefitness.local.v1": JSON.stringify(oldState(oldPlayer())) }));
  assert.deepEqual(L.training(store, p.id).profile.primaryGoals, ["Longevity"]);
  assert.equal(store.currentPlayerId, p.id);
});

test("cloud payload passes the server validator, keeps old data and round-trips the port answers", () => {
  const user = { id: "acc1", display_name: "Daniel B" };
  const store = L.freshStore();
  const p = L.addPlayer(store, { name: "Daniel" });
  AS.applyMapped(store, p.id, AS.mapLegacyPlayer(oldPlayer()));
  L.training(store, p.id).programming.injuries = ["Knee"];
  const old = oldState(oldPlayer({ claimed: ["q1"] }));
  const state = validateState(JSON.parse(JSON.stringify(AS.cloudPayload(old, user, store, p.id))));
  assert.deepEqual(state.players[0].claimed, ["q1"]);
  assert.equal(state.players[0].port.programming.injuries[0], "Knee");
  const fresh = validateState(AS.cloudPayload(null, user, store, p.id));
  assert.equal(fresh.players[0].id, "acc1");
  // another device restores the exact answers
  const other = L.freshStore(), q = L.addPlayer(other, { name: "Daniel" });
  assert.ok(AS.applyMapped(other, q.id, AS.mapLegacyPlayer(state.players[0])));
  assert.deepEqual(L.training(other, q.id).programming.injuries, ["Knee"]);
  assert.equal(L.game(other, q.id).onboarded, true);
  assert.equal(AS.cloudPayload(null, user, L.freshStore(), "nobody"), null);
});

// ---------- Workout history from the previous web app (built with the old engine's own functions) ----------
import * as E from "../../../Server/functions/_lib/endgame-engine.mjs";
function v7PlayerWithHistory(unit = "lb") {
  const p = { ...E.newPlayer("Daniel", "strength", "gym", 4, 60), unit, assessment: oldPlayer().assessment };
  for (let i = 0; i < 3; i++) {
    const a = E.startWorkout(p); a.started -= 3000e3;
    a.exercises.forEach(x => x.sets.forEach(t => { t.done = true; t.weight ||= 40; }));
    const d = E.finishWorkout(p), off = 86400e3 * (3 - i) * 2; d.started -= off; d.finished -= off; d.day = E.dayKey(new Date(d.finished));
  }
  E.startWorkout(p); // an unfinished v7 workout is not history
  return validateState(JSON.parse(JSON.stringify(oldState(p)))).players[0];
}

test("legacy migration brings the old workout history: sessions, XP, level, records (not an empty dashboard)", () => {
  const p = v7PlayerWithHistory();
  const store = L.freshStore();
  AS.migrateLegacy(store, mem({ [AS.LEGACY_KEY]: JSON.stringify(oldState(p)) }));
  const id = store.players[0].id, t = store.training[id], g = store.games[id];
  assert.equal(t.sessions.length, 3);
  assert.ok(t.sessions.every(s => s.completed && s.exercises.length && s.exercises.every(e => e.sets.every(x => x.completed))));
  assert.equal(t.sessions[0].exercises[0].name, E.byId(p.sessions[0].exercises[0].id).name);
  assert.equal(g.totalWorkouts, 3); assert.ok(g.xp > 0 && g.level > 1);
  assert.ok(t.sessions.every((s, i, a) => !i || new Date(a[i - 1].date) <= new Date(s.date)));
});

test("kg history converts to lb; flagged v7 sessions are kept but earn nothing", () => {
  const p = v7PlayerWithHistory("kg");
  p.sessions[0].flagged = true;
  const s = AS.mapLegacySessions(p);
  assert.equal(s[1].exercises[0].sets[0].weight, Math.round(p.sessions[1].exercises[0].sets[0].weight * 2.20462262 * 10) / 10);
  const store = L.freshStore(), pl = L.addPlayer(store, { name: "D" });
  AS.importSessions(store, pl.id, s);
  assert.equal(store.training[pl.id].sessions.length, 3); assert.equal(store.games[pl.id].totalWorkouts, 2);
});

test("stores migrated before history import get it backfilled once, without duplicates or a second player", () => {
  const p = v7PlayerWithHistory(), storage = mem({ [AS.LEGACY_KEY]: JSON.stringify(oldState(p)) });
  const store = L.freshStore();
  AS.migrateLegacy(store, storage);
  const id = store.players[0].id;
  store.training[id].sessions = []; store.games[id] = { ...L.freshGame(), onboarded: true }; delete store.legacySessionsImported; // the store the first port build left
  AS.migrateLegacy(store, storage);
  assert.equal(store.players.length, 1); assert.equal(store.training[id].sessions.length, 3); assert.equal(store.games[id].totalWorkouts, 3);
  AS.migrateLegacy(store, storage); AS.importSessions(store, id, AS.mapLegacySessions(p));
  assert.equal(store.training[id].sessions.length, 3); assert.equal(store.games[id].totalWorkouts, 3);
});

test("cloud save history maps too (signed-in returning user)", () => {
  const p = { ...v7PlayerWithHistory(), id: "acct-1" };
  const m = AS.mapLegacyPlayer(p);
  assert.equal(m.sessions.length, 3);
  const withPort = AS.mapLegacyPlayer({ ...p, port: { profile: m.profile, programming: m.programming, game: {} } });
  assert.equal(withPort.sessions.length, 3);
});

// ---------- Answers sync between devices (2026-12-02: phone sign-in re-asked every question) ----------
function deviceWithAnswers(injury, answersAt) {
  const store = L.freshStore(), p = L.addPlayer(store, { name: "Daniel" });
  AS.applyMapped(store, p.id, AS.mapLegacyPlayer(oldPlayer()));
  const t = L.training(store, p.id);
  t.programming.injuries = [injury]; t.programmingReview = null; t.answersAt = answersAt;
  return { store, id: p.id, t };
}
const cloudFrom = (dev, user = { id: "acc1", display_name: "Daniel" }) =>
  validateState(JSON.parse(JSON.stringify(AS.cloudPayload(oldState(oldPlayer()), user, dev.store, dev.id)))).players[0];

test("a new phone restores the answers another device saved (no onboarding), keeping their edit time", () => {
  const mac = deviceWithAnswers("Knee", 1000);
  const cloud = cloudFrom(mac);
  assert.equal(cloud.port.updatedAt, 1000);
  const phone = L.freshStore(), q = L.addPlayer(phone, { name: "Daniel" });
  assert.ok(AS.applyMapped(phone, q.id, AS.mapLegacyPlayer(cloud)));
  assert.equal(L.game(phone, q.id).onboarded, true);
  assert.deepEqual(L.training(phone, q.id).programming.injuries, ["Knee"]);
  assert.equal(L.training(phone, q.id).answersAt, 1000);
  assert.equal(AS.syncDecision(phone, q.id, cloud), "none"); // same copy: nothing to move
});

test("sync: the most recently edited answers win; old-app defaults never beat real answers", () => {
  const mac = deviceWithAnswers("Knee", 1000), phone = deviceWithAnswers("Shoulder", 2000);
  const fromPhone = cloudFrom(phone), fromMac = cloudFrom(mac);
  assert.equal(AS.syncDecision(mac.store, mac.id, fromPhone), "pull");
  assert.equal(AS.syncDecision(phone.store, phone.id, fromMac), "push");
  assert.ok(AS.adoptAnswers(mac.store, mac.id, AS.mapLegacyPlayer(fromPhone)));
  assert.deepEqual(mac.t.programming.injuries, ["Shoulder"]);
  assert.equal(mac.t.answersAt, 2000);
  assert.equal(AS.syncDecision(mac.store, mac.id, fromPhone), "none");
  // account has only the old web app's player (no port): real answers are uploaded
  assert.equal(AS.syncDecision(mac.store, mac.id, oldPlayer()), "push");
  // account copy is unreviewed defaults with no edit time, this device has reviewed answers with no edit time either
  const legacyOnly = deviceWithAnswers("Knee", 0); legacyOnly.t.programmingReview = "pending";
  const unreviewed = cloudFrom(legacyOnly);
  assert.equal(unreviewed.port.needsReview, true);
  const reviewed = deviceWithAnswers("Hip", 0);
  assert.equal(AS.syncDecision(reviewed.store, reviewed.id, unreviewed), "push");
  // …and the other way: this phone only has the old app's defaults, the account has reviewed answers → pull them
  assert.equal(AS.syncDecision(legacyOnly.store, legacyOnly.id, cloudFrom(reviewed)), "pull");
  // a player still onboarding is never synced here (applyMapped restores them instead)
  const s = L.freshStore(), n = L.addPlayer(s, { name: "New" });
  assert.equal(AS.syncDecision(s, n.id, fromPhone), "none");
});

// ---------- Bidirectional web workout sync (server leaderboards, social feed, raids, multi-device) ----------
test("web workouts upload in cloudPayload, pass validateState, and merge cleanly across devices with tombstones", () => {
  const user = { id: "acc-web", display_name: "Casey" };
  const mac = deviceWithAnswers("Knee", 5000);
  const s1 = { id: "w-web-1", date: "2026-12-01T10:00:00.000Z", programName: "Upper Power", duration: 1800, completed: true, clientRev: 1, updatedAt: "2026-12-01T10:30:00.000Z",
    exercises: [
      { id: "ex1", name: "Dumbbell Bench Press", baseName: "Incline Dumbbell Press", key: "incline_dumbbell_press", primaryMuscles: ["chest"], tracking: "weighted",
        sets: [{ reps: 10, weight: 135, rir: 2, completed: true }] },
      { id: "ex3", name: "Landmine Press", baseName: "Landmine Press", key: "landmine_press", primaryMuscles: ["shoulders"], tracking: "weighted",
        sets: [{ reps: 8, weight: 90, rir: 2, completed: true }] },
    ] };
  mac.t.sessions.push(s1);
  const payload = validateState(JSON.parse(JSON.stringify(AS.cloudPayload(null, user, mac.store, mac.id))));
  assert.equal(payload.players[0].sessions.length, 1);
  assert.equal(payload.players[0].sessions[0].exercises[0].id, "catalog:Dumbbell Bench Press");
  assert.equal(payload.players[0].sessions[0].exercises[1].id, "web:vertical:Landmine Press");

  // Phone restores from cloud and receives the web workout
  const phone = L.freshStore(), q = L.addPlayer(phone, { name: "Casey" });
  assert.ok(AS.applyMapped(phone, q.id, AS.mapLegacyPlayer(payload.players[0])));
  assert.equal(L.training(phone, q.id).sessions.length, 1);
  assert.equal(L.training(phone, q.id).sessions[0].exercises[0].sets[0].weight, 135);

  // Phone edits s1 (clientRev 2) and logs s2, then deletes s1? First test edit + s2 merge back to Mac
  const ps1 = L.training(phone, q.id).sessions[0];
  ps1.clientRev = 2; ps1.exercises[0].sets[0].weight = 145; ps1.updatedAt = "2026-12-01T11:00:00.000Z";
  const s2 = { id: "w-web-2", date: "2026-12-02T10:00:00.000Z", programName: "Lower", duration: 1500, completed: true, clientRev: 1, updatedAt: "2026-12-02T10:25:00.000Z",
    exercises: [{ id: "ex2", name: "Goblet Squats", baseName: "Goblet Squats", key: "goblet", primaryMuscles: ["quadriceps"], tracking: "weighted",
      sets: [{ reps: 12, weight: 70, rir: 2, completed: true }] }] };
  L.training(phone, q.id).sessions.push(s2);
  const cloudAfterPhone = validateState(JSON.parse(JSON.stringify(AS.cloudPayload(payload, user, phone, q.id))));
  const res = AS.mergeCloudSessions(mac.store, mac.id, cloudAfterPhone.players[0]);
  assert.equal(res.added, 1);
  assert.equal(res.updated, 1);
  assert.equal(mac.t.sessions.find(x => x.id === "w-web-1").exercises[0].sets[0].weight, 145);

  // Phone deletes s1 → tombstone removes it on Mac without resurrecting
  L.training(phone, q.id).sessions = L.training(phone, q.id).sessions.filter(x => x.id !== "w-web-1");
  L.training(phone, q.id).deletedSessions = ["w-web-1"];
  const cloudAfterDelete = validateState(JSON.parse(JSON.stringify(AS.cloudPayload(cloudAfterPhone, user, phone, q.id))));
  const delRes = AS.mergeCloudSessions(mac.store, mac.id, cloudAfterDelete.players[0]);
  assert.equal(delRes.deleted, 1);
  assert.equal(mac.t.sessions.some(x => x.id === "w-web-1"), false);
});

test("weigh-ins sync across devices inside the port payload and pass the server validator", () => {
  const user = { id: "acc-w", display_name: "Casey" };
  const mac = deviceWithAnswers("Knee", 5000);
  mac.t.weighins = [{ d: "2026-11-01", lb: 200, at: 1 }, { d: "2026-11-08", lb: 199, at: 2 }, { d: "junk", lb: 50 }];
  const cloud = validateState(JSON.parse(JSON.stringify(AS.cloudPayload(oldState(oldPlayer()), user, mac.store, mac.id)))).players[0];
  assert.deepEqual(cloud.port.weighins.map(w => w.d), ["2026-11-01", "2026-11-08"]);
  const phone = L.freshStore(), q = L.addPlayer(phone, { name: "Casey" });
  assert.ok(AS.applyMapped(phone, q.id, AS.mapLegacyPlayer(cloud)));
  assert.deepEqual(L.training(phone, q.id).weighins.map(w => [w.d, w.lb]), [["2026-11-01", 200], ["2026-11-08", 199]]);
  L.training(phone, q.id).weighins.push({ d: "2026-11-08", lb: 198, at: 3 }, { d: "2026-11-15", lb: 197, at: 4 });
  const cloud2 = validateState(JSON.parse(JSON.stringify(AS.cloudPayload(null, user, phone, q.id)))).players[0];
  AS.mergeCloudSessions(mac.store, mac.id, cloud2);
  assert.deepEqual(L.training(mac.store, mac.id).weighins.map(w => [w.d, w.lb]),
    [["2026-11-01", 200], ["2026-11-08", 198], ["2026-11-15", 197]]);
});

test("deleting the linked player tombstones it: the account copy is not pulled back", () => {
  const store = L.freshStore();
  const p = L.addPlayer(store, { name: "Hero" });
  store.membershipLinks = { acc1: p.id };
  L.training(store, p.id).answersAt = 1000;
  AS.recordPlayerDelete(store, p.id, 1000, 2000);
  assert.deepEqual(store.deletedPlayers[p.id], { at: 2000, answersAt: 1000 });
  // The account's copy, edited before the delete: blocked.
  assert.equal(AS.pullBlockedByDelete(store, { port: { updatedAt: 1000 } }), true);
  assert.equal(AS.pullBlockedByDelete(store, { port: { updatedAt: 900 } }), true);
  // A newer save from another device wins.
  assert.equal(AS.pullBlockedByDelete(store, { port: { updatedAt: 1001 } }), false);
  AS.prunePlayerDeletes(store, 1001);
  assert.equal(store.deletedPlayers, undefined, "superseded tombstone is dropped");
  // No tombstone, no block.
  assert.equal(AS.pullBlockedByDelete(L.freshStore(), { port: { updatedAt: 1000 } }), false);
  assert.equal(AS.pullBlockedByDelete(store, null), false);
});

test("tombstones are capped and a delete with no edit time still blocks an empty copy", () => {
  const store = L.freshStore();
  for (let i = 0; i < 25; i++) AS.recordPlayerDelete(store, `p${i}`, i, i);
  assert.equal(Object.keys(store.deletedPlayers).length, 20);
  assert.equal(store.deletedPlayers.p0, undefined, "oldest first out");
  const s2 = L.freshStore();
  AS.recordPlayerDelete(s2, "x", 0, 5);
  assert.equal(AS.pullBlockedByDelete(s2, { port: {} }), true, "an empty cloud copy is the deleted player with nothing newer");
  assert.equal(AS.pullBlockedByDelete(s2, null), false);
});

test("vacation dates ride along to the account and back, merging across devices", () => {
  const now = Date.now(), wk = 7 * 864e5;
  const mac = deviceWithAnswers("Knee", 1000);
  mac.t.timeOff = [{ id: "off-1", label: "Beach week", from: now + wk, to: now + 2 * wk }];
  const cloud = cloudFrom(mac);
  assert.deepEqual(cloud.port.timeOff, mac.t.timeOff, "the port carries the dates and passes server validation");
  const phone = L.freshStore(), q = L.addPlayer(phone, { name: "Daniel" });
  assert.ok(AS.applyMapped(phone, q.id, AS.mapLegacyPlayer(cloud)));
  assert.deepEqual(L.training(phone, q.id).timeOff, mac.t.timeOff, "a new device restores them");
  // a second window marked on the phone merges with the mac's on the next sync
  const pt = L.training(phone, q.id);
  pt.timeOff = [...pt.timeOff, { id: "off-2", label: "Ski trip", from: now + 30 * wk, to: now + 31 * wk }];
  const merged = AS.mergeTimeOff(mac.t.timeOff, pt.timeOff);
  assert.equal(merged.length, 2, "both windows survive");
  // junk never survives: bad rows dropped, long-past windows pruned
  assert.deepEqual(AS.cleanTimeOff([{ id: 1, from: 1, to: 2 }, { id: "old", label: "x", from: now - 60 * wk, to: now - 59 * wk }], now), []);
});
