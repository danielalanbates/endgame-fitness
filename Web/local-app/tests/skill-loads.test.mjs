// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Bodyweight skill drills never get a barbell estimate, and their reps are read from the drill (pistols are 5 per leg,
// not the planner's default 8).
import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../local-game.mjs";
import * as PM from "../program-model.mjs";
import * as PG from "../program-generator.mjs";
import * as GY from "../gymnastics.mjs";
import { parseTarget } from "../plan-text.mjs";

const NOW = Date.parse("2026-12-10T12:00:00Z");
const profile = { benchPress5RM: 185, squat5RM: 225, deadlift5RM: 275 };
const answers = { ...PG.defaultAnswers(), gear: ["barbell", "dumbbell", "bodyweight"] };
const load = name => PM.estimateLoad(name, profile, answers, 8, 2, "lb", null);

test("bodyweight names never get a load estimate, even where a loaded rule also matches", () => {
  for (const name of ["Incline Push-ups", "Pistol Squats", "Box Pistol Squats", "Nordic Curl Negatives", "Pull-up Negatives",
    "Dip Negatives", "Seated Rope Pull-ups", "Skill: Box Pistol Squats (each leg)", "Skill: Incline Push-ups", "Bodyweight Squats", "Box Squats"]) {
    assert.equal(load(name), null, `${name} should have no load`);
  }
});

test("loaded lifts still get a load estimate", () => {
  for (const name of ["Barbell Box Squats", "Dumbbell Curls", "Incline Dumbbell Press", "Back Squats"]) {
    assert.ok(load(name) > 0, `${name} should have a load`);
  }
});

test("the pistol drill is named with its per-leg qualifier and carries the count, not a rep range", () => {
  const gear = ["bodyweight", "pullupBar"];
  const targets = GY.skillTargets([], gear, []);
  assert.ok(targets.includes("pistol"), "pistol is a target for a player who has no skills yet");
  const drill = GY.skillDrill([], gear, [], targets.indexOf("pistol"));
  assert.deepEqual({ name: drill.name, reps: drill.reps, sets: drill.sets }, { name: "Skill: Box Pistol Squats (each leg)", reps: "5", sets: 3 });
  const parsed = parseTarget(`${drill.name} ${drill.sets}x${drill.reps}`);
  assert.equal(parsed.repMin, 5, "5 per leg is read as 5, not the planner default of 8");
  assert.equal(parsed.repMax, 5);
  assert.equal(parsed.name, "Skill: Box Pistol Squats (each leg)");
});

test("negatives with a tempo keep their count; holds stay timed", () => {
  const pullNeg = parseTarget("Skill: Pull-up Negatives (5 s down) 3x3");
  assert.equal(pullNeg.repMin, 3);
  assert.equal(pullNeg.name, "Skill: Pull-up Negatives (5 s down)");
  const hold = parseTarget("Skill: Tuck L-Sit Hold 3x15s");
  assert.equal(hold.seconds, 15);
  assert.equal(hold.repMin, undefined);
});

test("every generated skill item in a grid of gear and skill profiles is bodyweight, with a sensible rep count", () => {
  const gearSets = [["barbell", "dumbbell", "kettlebell", "machine", "cable", "bodyweight", "band"], ["dumbbell", "bodyweight"], ["bodyweight"]];
  const skillSets = [[], GY.SKILL_IDS];
  let checked = 0;
  for (const gear of gearSets) for (const skills of skillSets) for (const trainingYears of [0, 6]) {
    const a = { ...PG.defaultAnswers(), gear, equipment: "Custom", trainingYears, skillsAnswered: true, skills };
    const t = L.training(L.freshStore(), "hero");
    PM.buildFromAnswers(t, a, NOW);
    const p = t.customProgram;
    for (const [di] of p.days.entries()) {
      for (const ex of PM.dayPlan(p, di, 1)) {
        if (!String(ex.name).startsWith("Skill:")) continue;
        checked++;
        assert.equal(PM.estimateLoad(ex.name, profile, a, ex.repMin ?? 8, 2, "lb", null), null, `${ex.name} must not be loaded`);
        if (ex.repMin != null) assert.ok(ex.repMin >= 1 && ex.repMin <= 12, `${ex.name} reps ${ex.repMin}`);
      }
    }
  }
  assert.ok(checked > 0, "the grid produced skill items to check");
});

test("saved programs from before this fix rebuild on load", () => {
  assert.ok(PM.MODEL_VERSION >= 6);
  // Only the model version is stale here: same name, generated, not edited, has a schedule.
  const current = { customProgram: { source: "generated" }, programName: PM.PROGRAM_NAME, programModel: PM.MODEL_VERSION, schedule: [{}] };
  assert.equal(PM.needsRebuild(current), false);
  assert.equal(PM.needsRebuild({ ...current, programModel: PM.MODEL_VERSION - 1 }), true);
});
