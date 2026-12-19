// AI log imports land as ordinary sessions: mapped rows feed prescriptions, calibration and the coach like any
// logged workout, but mint no XP and re-importing the same rows adds nothing twice.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as AS from "../account-sync.mjs";
import * as L from "../local-game.mjs";
import { sessionXP } from "../../../Server/functions/_lib/endgame-engine.mjs";

const rows = () => ([
  { date: "2026-11-02", name: "Push day", exercises: [
    { name: "Bench Press", sets: [{ reps: 8, weight: 135, unit: "lb", rir: 2 }, { reps: 8, weight: 135, unit: "lb", rir: 1 }] },
    { name: "Push-ups", sets: [{ reps: 15, weight: null, unit: null, rir: null }] },
  ] },
  { date: "2026-11-04", name: null, exercises: [
    { name: "Back Squat", sets: [{ reps: 5, weight: 100, unit: "kg", rir: 2 }] },
  ] },
]);
const resolve = name => (name === "Bench Press" ? { id: "bench-press", primary: ["Chest"], category: "strength", mechanic: "compound" } : null);

test("mapImportSessions builds importSessions-shaped sessions in lb", () => {
  const [push, legs] = AS.mapImportSessions(rows(), { unit: "lb", resolve });
  assert.ok(push.id.startsWith("import-") && legs.id.startsWith("import-") && push.id !== legs.id);
  assert.equal(push.day, "2026-11-02");
  assert.equal(push.programName, "Push day");
  assert.equal(legs.programName, "Imported workout", "a missing title reads as an imported workout");
  const [bench, pushups] = push.exercises;
  assert.equal(bench.key, "bench-press", "the library id wins so future workouts match this history");
  assert.equal(bench.exerciseID, "bench-press");
  assert.deepEqual(bench.primaryMuscles, ["Chest"]);
  assert.equal(pushups.key, "push ups", "no library hit reads as the normalized name, like makeExercise falls back to");
  assert.deepEqual(push.exercises[0].sets.map(s => [s.reps, s.weight, s.rir]), [[8, 135, 2], [8, 135, 1]]);
  assert.ok(push.exercises.every(e => e.sets.every(s => s.completed === true && !("done" in s))), "completed, not done: visible to prescriptions, invisible to XP");
  assert.equal(legs.exercises[0].sets[0].weight, 220.5, "a stated kg converts to lb (100 kg)");
  assert.equal(push.completed, true);
});

test("mapImportSessions drops bad rows and assumes the player unit when unstated", () => {
  const out = AS.mapImportSessions([
    { date: "not-a-date", exercises: [{ name: "X", sets: [{ reps: 5 }] }] },
    { date: "2026-11-05", exercises: [{ name: "", sets: [{ reps: 5 }] }, { name: "No Sets", sets: [{ reps: 0 }] }] },
    { date: "2026-11-06", exercises: [{ name: "Squat", sets: [{ reps: 5, weight: 100, unit: null, rir: 99 }] }] },
  ], { unit: "kg" });
  assert.equal(out.length, 1);
  assert.equal(out[0].exercises[0].sets[0].weight, 220.5, "unstated unit reads as the player's kg");
  assert.equal(out[0].exercises[0].sets[0].rir, null, "an out-of-range rir reads as unstated, not a number");
});

test("mapImportSessions is deterministic, so confirming twice adds nothing", () => {
  const a = AS.mapImportSessions(rows(), { unit: "lb", resolve });
  const b = AS.mapImportSessions(rows(), { unit: "lb", resolve });
  assert.deepEqual(a.map(s => s.id), b.map(s => s.id));
  const store = L.freshStore(), p = L.addPlayer(store, { name: "Daniel" });
  assert.equal(AS.importSessions(store, p.id, a), 2);
  assert.equal(AS.importSessions(store, p.id, b), 0, "same rows, same ids: skipped as dupes");
  const t = L.training(store, p.id);
  assert.equal(t.sessions.length, 2);
  const keys = t.sessions.flatMap(s => s.exercises.map(e => e.key || e.exerciseID || e.name));
  assert.ok(keys.includes("bench-press") && keys.includes("push ups"), "imported keys match what future workouts log under");
  for (const s of t.sessions) assert.equal(sessionXP(s), 0, "imports feed the program, never the score");
});
