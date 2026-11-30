// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as LN from "../learning.mjs";

const prog = PG.generateProgram({ ...PG.defaultAnswers(), equipment: "Full Gym", priorities: ["muscle", "strength", "longevity", "mobility", "fatloss", "conditioning", "sport"] });
const set = n => Array.from({ length: n }, () => ({ reps: 8, weight: 100, completed: true }));
function dayWith(pattern) {
  for (let di = 0; di < prog.days.length; di++) for (let ii = 0; ii < prog.days[di].items.length; ii++) {
    const it = prog.days[di].items[ii]; if (it.kind === "lift" && it.pattern === pattern && PM.swapOptions(prog, di, ii).length) return { di, ii, it };
  }
}

test("catalogMatch and basicallySame: bench ≈ incline bench, bench ≠ squats", () => {
  assert.equal(LN.catalogMatch("Barbell Bench Press").name, "Barbell Bench Press");
  assert.equal(LN.catalogMatch("Incline Dumbbell Press").pattern, "hPush");
  assert.ok(LN.basicallySame(LN.catalogMatch("Barbell Bench Press"), LN.catalogMatch("Incline Dumbbell Press")));
  assert.ok(!LN.basicallySame(LN.catalogMatch("Barbell Bench Press"), LN.catalogMatch("Back Squats")));
});

test("added + skipped the same day: the added lift replaces the skipped one when the engine approves", () => {
  const { di, ii, it } = dayWith("hPush"), to = PM.swapOptions(prog, di, ii)[0];
  const active = { dayIndex: di, exercises: [
    { name: PM.displayName(it.name, "barbell"), baseName: it.name, planned: true, targetSets: it.sets, sets: [{ reps: 8, weight: 0, completed: false }] },
    { name: to, planned: false, sets: set(3) },
  ] };
  const r = LN.learnFromWorkout(prog, active, null);
  assert.equal(r.program.days[di].items[ii].name, to);
  assert.equal(r.prefs.learnedSwaps[0].from, it.name);
  assert.match(r.notes[0], /now replaces/);
  assert.equal(prog.days[di].items[ii].name, it.name, "input not mutated");
  // An unrelated added lift (a squat for a skipped press) changes nothing.
  const r2 = LN.learnFromWorkout(prog, { dayIndex: di, exercises: [active.exercises[0], { name: "Goblet Squats", planned: false, sets: set(3) }] }, null);
  assert.equal(r2.program, prog);
});

test("same substitute twice becomes permanent; extra sets twice add one set only under MRV", () => {
  const { di, ii, it } = dayWith("hPush"), to = PM.swapOptions(prog, di, ii)[0];
  const sub = { dayIndex: di, exercises: [{ name: to, baseName: to, swappedFrom: it.name, planned: true, sets: set(3) }] };
  let r = LN.learnFromWorkout(prog, sub, null);
  assert.equal(r.program, prog, "once is not a preference");
  r = LN.learnFromWorkout(prog, sub, r.prefs);
  assert.equal(r.program.days[di].items[ii].name, to);
  const lift = prog.days[di].items.find(x => x.kind === "lift");
  const extra = { dayIndex: di, exercises: [{ name: lift.name, baseName: lift.name, planned: true, targetSets: lift.sets, sets: set(lift.sets + 2) }] };
  let e = LN.learnFromWorkout(prog, extra, null);
  e = LN.learnFromWorkout(prog, extra, e.prefs);
  const after = e.program.days[di].items.find(x => x.name === lift.name), v = PG.weeklySets(e.program);
  assert.ok(after.sets === lift.sets + 1 || /weekly limit/.test(e.notes.join()), e.notes.join());
  for (const g of Object.keys(v)) assert.ok(v[g] <= e.program.targets[g].mrv + 1e-9, g);
});

test("learned swaps survive a rebuild when still approved", () => {
  const { di, ii, it } = dayWith("hPush"), to = PM.swapOptions(prog, di, ii)[0];
  const t = { prefs: { learnedSwaps: [{ from: it.name, to }] } };
  const p = PM.buildFromAnswers(t, prog.answers);
  assert.ok(p.days.some(d => d.items.some(x => x.name === to)));
});
