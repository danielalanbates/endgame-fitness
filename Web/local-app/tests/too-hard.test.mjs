// too-hard.test.mjs — a bodyweight move the player keeps failing steps down, and at its easiest version is set aside and replaced.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as SP from "../smart-planner.mjs";
import * as LN from "../learning.mjs";
import * as LD from "../ladders.mjs";
import { findGuide } from "../exercise-guides.mjs";

const NOW = Date.parse("2026-12-28T18:00:00Z"), DAY = 864e5;
function lifter() {
  const t = { sessions: [], pain: [], prefs: null, profile: { sex: "male", age: 35, weight: 190 } };
  PM.buildFromAnswers(t, PG.normalizeAnswers({ ...PG.defaultAnswers(), priorityMode: "custom", priorities: ["muscle"], priorityPercents: { muscle: 100 }, equipment: "Home Gym", age: 35, sex: "male", trainingYears: 10, daysPerWeek: 6 }), NOW);
  return t;
}
/** One finished workout in which `name` got 3, 3 and 2 reps with nothing left. Returns the notes the player sees. */
function fail(t, name, now = NOW) {
  const p = t.customProgram, at = PM.findLift(p, name);
  assert.ok(at, `${name} is in the program`);
  const plan = PM.dayPlan(p, at[0], 1).find(x => (x.baseName || x.name) === name);
  const active = { dayIndex: at[0], exercises: [{ name, baseName: name, planned: true, kind: "lift", targetRepMin: plan.repMin, targetRepMax: plan.repMax, targetSets: 3, sets: [3, 3, 2].map(reps => ({ reps, weight: 0, rir: 0, completed: true })) }] };
  const lr = LN.learnFromWorkout(p, active, t.prefs, now);
  t.prefs = lr.prefs; t.customProgram = lr.program;
  PM.refreshPainExpiry(t, now);
  return lr.notes;
}
const names = p => p.days.flatMap(d => d.items.filter(it => it.kind === "lift").map(it => it.name));

test("the hamstring ladder has a rung under sliding leg curls, with a catalog entry and a how-to", () => {
  const l = LD.LADDERS.find(x => x.id === "hamstring");
  assert.deepEqual(l.rungs, ["Hamstring Walkouts", "Sliding Leg Curls", "Nordic Curls"]);
  for (const n of l.rungs) { assert.ok(SP.CATALOG.find(m => m.name === n), `${n} is a catalog lift`); assert.ok(findGuide(n)?.s?.length >= 2, `${n} has steps`); }
  assert.deepEqual(LD.harderRungs("Hamstring Walkouts"), ["Sliding Leg Curls", "Nordic Curls"]);
  assert.deepEqual(LD.harderRungs("Nordic Curls"), []);
  assert.equal(SP.CATALOG.find(m => m.name === "Hamstring Walkouts").skillOnly, true, "the generator never builds it on its own");
});

test("failing sliding leg curls steps them down, takes the harder rung on other days down too, then sets the move aside", () => {
  const t = lifter();
  assert.ok(names(t.customProgram).includes("Sliding Leg Curls"), "a home-gym muscle program starts with sliding leg curls");
  const first = fail(t, "Sliding Leg Curls");
  assert.match(first.join(" "), /next workouts use Hamstring Walkouts/);
  assert.ok(names(t.customProgram).includes("Hamstring Walkouts"));
  assert.ok(!names(t.customProgram).includes("Sliding Leg Curls"));
  assert.ok(!names(t.customProgram).includes("Nordic Curls"), "nobody who misses sliding curls is left with Nordic curls on another day");
  // The easiest rung, missed twice in a row.
  assert.doesNotMatch(fail(t, "Hamstring Walkouts").join(" "), /set aside/, "one bad workout is not enough");
  const third = fail(t, "Hamstring Walkouts");
  assert.match(third.join(" "), /set aside for 8 weeks/);
  for (const n of ["Hamstring Walkouts", "Sliding Leg Curls", "Nordic Curls"]) {
    assert.ok(PM.tooHardKeys(t, NOW).includes(n.toLowerCase()), `${n} is held out`);
    assert.ok(!names(t.customProgram).includes(n), `${n} is out of the rebuilt program`);
  }
  assert.ok(PG.weeklySets(t.customProgram).Hamstrings >= 6, "hamstrings are still trained by other lifts");
  // A rebuild for any other reason keeps them out; after eight weeks they may come back.
  PM.buildFromAnswers(t, t.programming, NOW + DAY, { continueMeso: true });
  assert.ok(!names(t.customProgram).includes("Sliding Leg Curls"));
  assert.deepEqual(PM.tooHardKeys(t, NOW + (PM.TOO_HARD_DAYS + 1) * DAY), []);
  assert.equal(PM.refreshPainExpiry(t, NOW + (PM.TOO_HARD_DAYS + 1) * DAY), true, "the program is rebuilt once the hold ends");
});

test("a good workout clears the count, and a loaded set is never judged", () => {
  const t = lifter();
  fail(t, "Sliding Leg Curls");
  fail(t, "Hamstring Walkouts");
  const p = t.customProgram, at = PM.findLift(p, "Hamstring Walkouts"), plan = PM.dayPlan(p, at[0], 1).find(x => (x.baseName || x.name) === "Hamstring Walkouts");
  const ok = { dayIndex: at[0], exercises: [{ name: "Hamstring Walkouts", baseName: "Hamstring Walkouts", planned: true, kind: "lift", targetRepMin: plan.repMin, targetRepMax: plan.repMax, targetSets: 3, sets: [7, 7, 6].map(reps => ({ reps, weight: 0, completed: true })) }] };
  t.prefs = LN.learnFromWorkout(p, ok, t.prefs, NOW).prefs;
  assert.deepEqual(t.prefs.strikes, {}, "the miss is forgotten");
  assert.doesNotMatch(fail(t, "Hamstring Walkouts").join(" "), /set aside/);
  assert.equal(LD.judge({ targetRepMin: 6, targetRepMax: 10, sets: [{ reps: 3, weight: 135, completed: true }] }), null);
});
