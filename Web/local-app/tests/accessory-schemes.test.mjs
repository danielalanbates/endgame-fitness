// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Wave/block schemes are for heavy strength lifts. An accessory on a strength goal progresses through its planned range.
import test from "node:test";
import assert from "node:assert/strict";
import { prescribe, coachContext } from "../smart-coach.mjs";
import * as PM from "../program-model.mjs";

// Intensification week of an 8-week cycle: the block scheme's reps are 5.
const ctx = coachContext({ experience: "Intermediate", goal: "Get Stronger", unit: "lb", weekInCycle: 4, cycleWeeks: 8, deloadEnabled: true });
const history = PM.coachHistory(["2026-11-19", "2026-11-26", "2026-12-03"].map(d => ({ id: d, date: `${d}T12:00:00Z`,
  exercises: [{ name: "Leg Extensions", key: "leg-ext", tracking: "weighted", sets: [1, 2, 3].map(() => ({ reps: 10, weight: 60, rir: 2, completed: true })) }] })));

test("an accessory on a strength goal stays in its planned rep range during a block week", () => {
  const ex = { name: "Leg Extensions", key: "leg-ext", tracking: "weighted", targetSets: 3, targetRepMin: 8, targetRepMax: 12, heavy: false };
  const rx = prescribe(ex, history, ctx, { now: Date.parse("2026-12-10T12:00:00Z") / 1000 });
  assert.ok(rx?.sets?.length, "a prescription is returned");
  assert.ok(rx.sets.every(s => s.reps >= 8 && s.reps <= 12), `reps ${rx.sets.map(s => s.reps)} must sit in 8-12`);
});

test("a heavy strength lift keeps the block scheme's reps", () => {
  const ex = { name: "Back Squats", key: "leg-ext", tracking: "weighted", targetSets: 3, targetRepMin: 8, targetRepMax: 12, heavy: true };
  const rx = prescribe(ex, history, ctx, { now: Date.parse("2026-12-10T12:00:00Z") / 1000 });
  assert.ok(rx?.sets?.length, "a prescription is returned");
  assert.equal(rx.sets[0].reps, 5, "Intensification block uses 5 reps on heavy lifts");
});
