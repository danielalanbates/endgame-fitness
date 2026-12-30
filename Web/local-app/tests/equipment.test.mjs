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
  assert.deepEqual(PG.normalizeAnswers({ gear: ["dumbbell", "laser"], gearExact: true }).gear, ["dumbbell"]);
  assert.deepEqual(PG.normalizeAnswers({ gear: ["dumbbell", "laser"] }).gear, ["dumbbell", "bench"], "a list from before the page asked about a bench is taken to have one");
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
  // one purposeful activity, never a "pick any" list (cardio-modality.mjs)
  const z2 = SP.zone2Name(SP.makeCtx({ gear: ["rower", "bike"] }));
  assert.match(z2, /^Zone 2 Cardio \((Bike|Rower)\)$/);
  assert.ok(SP.CATALOG.some(m => m.gear.includes("medicineBall")) && SP.CATALOG.some(m => m.gear.includes("gripTrainer")));
  assert.ok(!SP.GEAR["Full Gym"].includes("rower"));
});

test("implement-first names, quick implement swap, seeds only for the matching implement", () => {
  assert.equal(PM.displayName("Split Squats", "barbell"), "Barbell Split Squats");
  assert.equal(PM.displayName("Split Squats", "dumbbell"), "Dumbbell Split Squats");
  assert.equal(PM.displayName("One-Arm Dumbbell Rows", "kettlebell"), "Kettlebell One-Arm Rows");
  assert.equal(PM.displayName("Dumbbell Bench Press", "dumbbell"), "Dumbbell Bench Press");
  assert.equal(PM.displayName("Leg Press", "machine"), "Leg Press");
  const p = PG.generateProgram({ ...PG.defaultAnswers(), equipment: "Full Gym" });
  const plan = p.days.flatMap((d, di) => PM.dayPlan(p, di, 1).map((x, ii) => ({ x, di, ii }))).filter(o => o.x.kind === "lift");
  for (const { x } of plan) assert.equal(x.name, PM.displayName(x.baseName, x.implement));
  const multi = plan.find(o => PM.implementsFor(o.x.baseName, p).length > 1);
  assert.ok(multi, "some lift has more than one implement");
  const other = PM.implementsFor(multi.x.baseName, p).find(g => g !== multi.x.implement);
  const p2 = PM.setImplement(p, multi.di, multi.ii, other);
  assert.equal(PM.dayPlan(p2, multi.di, 1)[multi.ii].implement, other);
  assert.throws(() => PM.setImplement(p, multi.di, multi.ii, "sled"));
  const rx = PM.prescribeSets({ name: "Dumbbell Romanian Deadlifts", baseName: "Romanian Deadlifts", implement: "dumbbell", targetRepMin: 8, targetSets: 3 }, p, null, { profile: { deadlift5RM: 300 } });
  assert.ok(rx.sets[0].weight > 0 && rx.sets[0].weight < 120, "barbell RDL seed is not used as-is for dumbbells: per-hand estimate");
});

test("thigh toner: tickable gear with a programmed squeeze", () => {
  assert.ok(PG.GEAR_ITEMS.some(([id]) => id === "thighToner"));
  assert.deepEqual(PG.normalizeAnswers({ gear: ["thighToner"], gearExact: true }).gear, ["thighToner"]);
  const m = SP.CATALOG.find(x => x.name === "Thigh Toner Squeezes");
  assert.ok(m && m.gear.includes("thighToner"), "the catalog move reads the device");
  assert.equal(PM.implementOf("Thigh Toner Squeezes", { answers: { equipment: "Home Gym" }, config: { gear: ["thighToner"] } }), "thighToner");
  assert.equal(PM.displayName("Thigh Toner Squeezes", "thighToner"), "Thigh Toner Squeezes");
});
