// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as SP from "../smart-planner.mjs";

const gearOf = name => SP.CATALOG.find(m => m.name === name)?.gear;
const lifts = p => p.days.flatMap(d => d.items.filter(i => i.kind === "lift"));

test("Equipment tab list limits the generated program to ticked gear (+ bodyweight)", () => {
  const p = PG.generateProgram({ ...PG.defaultAnswers(), equipment: "Full Gym", gear: ["dumbbell"] });
  assert.ok(lifts(p).length > 0);
  for (const it of lifts(p)) assert.ok(gearOf(it.name).some(g => ["dumbbell", "bodyweight"].includes(g)), it.name);
});

test("empty gear list falls back to the equipment preset; unknown ids are dropped", () => {
  assert.deepEqual(PG.normalizeAnswers({ gear: ["dumbbell", "laser"] }).gear, ["dumbbell"]);
  const p = PG.generateProgram({ ...PG.defaultAnswers(), equipment: "Full Gym", gear: [] });
  assert.ok(lifts(p).some(it => gearOf(it.name).includes("barbell") || gearOf(it.name).includes("machine")));
});

test("Find substitute: same pattern, owned gear, injury-safe, other equipment first, excludes workout lifts", () => {
  const p = PG.generateProgram({ ...PG.defaultAnswers(), equipment: "Full Gym", injuries: ["Shoulder"] });
  const subs = PM.substituteOptions(p, "Barbell Bench Press", ["Machine Chest Press"]);
  assert.ok(subs.length > 0);
  assert.ok(!subs.includes("Machine Chest Press") && !subs.includes("Barbell Bench Press"));
  for (const n of subs) { const m = SP.CATALOG.find(x => x.name === n); assert.equal(m.pattern, "hPush"); assert.ok(!PG.injuryFlags(n).includes("Shoulder"), n); }
  assert.ok(!gearOf(subs[0]).includes("barbell"), "different equipment first: " + subs[0]);
  const db = PG.generateProgram({ ...PG.defaultAnswers(), gear: ["dumbbell"] });
  for (const n of PM.substituteOptions(db, "Goblet Squats")) assert.ok(gearOf(n).some(g => ["dumbbell", "bodyweight"].includes(g)), n);
});

test("weights: defaults go up to the likely max; snapping uses the heaviest owned weight at or under the target", () => {
  assert.equal(Math.max(...PG.defaultWeights("dumbbell", "lb", "Full Gym")), 100);
  assert.equal(Math.max(...PG.defaultWeights("dumbbell", "lb", "Home Gym")), 50);
  assert.equal(Math.max(...PG.defaultWeights("kettlebell", "kg", "Full Gym")), 32);
  const a = PG.normalizeAnswers({ gear: ["dumbbell"], weights: { dumbbell: [10, 20, 35, 999] }, weightsUnit: "lb" });
  assert.deepEqual(a.weights.dumbbell, [10, 20, 35]);
  assert.equal(PM.snapToOwned(32, "dumbbell", a), 20);
  assert.equal(PM.snapToOwned(5, "dumbbell", a), 10);
  assert.equal(PM.snapToOwned(135, "barbell", a), 135);
  const kg = { weights: { kettlebell: [16, 24] }, weightsUnit: "kg" };
  assert.ok(Math.abs(PM.snapToOwned(50, "kettlebell", kg) - 16 * 2.20462) < 0.01);
});
test("new gear: cardio machines name Zone 2 work; ball and grip lifts exist; presets unchanged", () => {
  assert.match(SP.zone2Name(SP.makeCtx({ gear: ["rower", "bike"] })), /bike or rower/);
  assert.ok(SP.CATALOG.some(m => m.gear.includes("medicineBall")) && SP.CATALOG.some(m => m.gear.includes("gripTrainer")));
  assert.ok(!SP.GEAR["Full Gym"].includes("rower"));
});
