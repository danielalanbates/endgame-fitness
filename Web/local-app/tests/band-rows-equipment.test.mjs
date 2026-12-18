// band-rows-equipment.test.mjs — bands are used last: unticked bands never appear, and joint limits or an
// already-used lift never silently demote a player with free weights to band work.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
//
// Daniel, 2026-12-18: dumbbells and barbells selected, pressed build-my-program again, program still showed
// Band Rows. Diagnosis: with bands unticked Band Rows was already impossible; it appeared when bands were in
// the gear (the Full Gym / Home Gym preset includes them, and the Equipment tab showed preset ticks as if
// selected) together with an elbow injury or stop-level elbow pain — every loaded row is elbow-flagged and
// Band Rows is the gentle row that remains. Separately, weekly joint limits and the already-used-today filter
// could promote band work over an available free-weight option (a beginner's second vertical-pull slot got
// Band Lat Pulldowns while Lat Pulldowns was already in the program).
import test from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as SP from "../smart-planner.mjs";

const lifts = p => p.days.flatMap(d => d.items.filter(i => i.kind === "lift").map(i => i.name));
const bandOnly = p => lifts(p).filter(n => SP.CATALOG.find(m => m.name === n)?.gear.every(g => g === "band"));

test("bands unticked: no band-only lift appears, whatever the days, experience, age or injuries", () => {
  for (const daysPerWeek of [2, 3, 4, 5, 6]) for (const trainingYears of [0, 3]) for (const injuries of [[], ["Elbow"], ["Shoulder"], ["Low back"]]) {
    const p = PG.generateProgram({ ...PG.defaultAnswers(), gear: ["barbell", "dumbbell"], daysPerWeek, trainingYears, injuries });
    assert.deepEqual(bandOnly(p), [], `${daysPerWeek} days, ${trainingYears} years, injuries ${injuries}: unticked bands stay out`);
    assert.ok(!lifts(p).includes("Band Rows"));
  }
});

test("a learned swap to Band Rows does not survive a rebuild with bands unticked", () => {
  for (const from of ["Chest-Supported Rows", "One-Arm Dumbbell Rows", "Barbell Rows", "Doorframe Rows"]) {
    const t = { sessions: [], pain: [], prefs: { learnedSwaps: [{ from, to: "Band Rows" }] } };
    const p = PM.buildFromAnswers(t, { ...PG.defaultAnswers(), gear: ["barbell", "dumbbell"], daysPerWeek: 5 }, Date.now());
    assert.ok(!lifts(p).includes("Band Rows"), `learned swap ${from} -> Band Rows must not leak past unticked bands`);
  }
});

test("bands do not beat an available free-weight option when joint limits or today's work filter it out", () => {
  // Before the fix a beginner on the Full Gym preset got Band Lat Pulldowns as the second vertical pull:
  // Lat Pulldowns was already used / joint-limited, so the band move was promoted over it.
  for (const daysPerWeek of [2, 3]) for (const age of [30, 50]) {
    const p = PG.generateProgram({ ...PG.defaultAnswers(), gear: [], daysPerWeek, trainingYears: 0, age });
    assert.ok(!lifts(p).includes("Band Lat Pulldowns"), `${daysPerWeek} days, age ${age}: no band demotion while cable rows/pulldowns exist`);
    assert.ok(lifts(p).some(n => /Rows|Lat Pulldowns/.test(n)), "the pull slot is still trained with free weights or cable");
  }
  // Same guard at the planner level: Lat Pulldowns already used today hands the slot to the fallback row.
  const ctx = SP.makeCtx({ goal: "Build Muscle", experience: "Beginner", equipment: "Full Gym" });
  const pick = SP.pick("vPull", 0, ctx, "general", new Set(["Lat Pulldowns"]));
  assert.ok(pick && pick.name !== "Band Lat Pulldowns", `fallback is ${pick?.name}, not band work`);
});

test("a hurt elbow still gets its gentle row when bands are ticked, and no row at all when they are not", () => {
  const withBands = PG.generateProgram({ ...PG.defaultAnswers(), gear: ["barbell", "dumbbell", "band"], injuries: ["Elbow"], daysPerWeek: 4 });
  assert.ok(lifts(withBands).includes("Band Rows"), "every loaded row loads the elbow; Band Rows is the safe row");
  const without = PG.generateProgram({ ...PG.defaultAnswers(), gear: ["barbell", "dumbbell"], injuries: ["Elbow"], daysPerWeek: 4 });
  assert.ok(!lifts(without).includes("Band Rows"), "unticked bands stay out even for a hurt elbow");
});

test("the program explanation says what equipment really decided it", () => {
  const ticked = PG.generateProgram({ ...PG.defaultAnswers(), gear: ["barbell", "dumbbell"] });
  const line = PM.explainProgram(ticked).find(([k]) => k === "Equipment")[1];
  assert.match(line, /Only what you ticked/);
  assert.match(line, /Barbell & plates, Dumbbells/);
  assert.match(line, /bands are used last/);
  const preset = PG.generateProgram({ ...PG.defaultAnswers(), gear: [] });
  const presetLine = PM.explainProgram(preset).find(([k]) => k === "Equipment")[1];
  assert.match(presetLine, /preset/);
  assert.match(presetLine, /includes resistance bands/);
});
