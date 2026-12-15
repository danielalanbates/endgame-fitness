// sides.test.mjs — every one-sided movement the generator can prescribe says whose count it is ("each side / leg / arm").
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as SD from "../sides.mjs";
import * as PM from "../program-model.mjs";
import * as GL from "../goals.mjs";
import * as SP from "../smart-planner.mjs";
import { schemeText } from "../plan-text.mjs";

test("one-sided movements say each side, each leg or each arm", () => {
  const say = n => SD.eachWord(n);
  for (const n of ["Thoracic Rotations", "Thread the Needle", "World's Greatest Stretch", "Hip Flexor Stretch", "Couch Stretch", "90/90 Hip Switches", "Bird Dog", "Side Plank", "Dead Bug", "Bodyweight Dead Bug", "Pallof Press", "Band Pallof Press", "Bodyweight Archer Push-ups", "Tandem Stance", "Suitcase Carry"]) assert.equal(say(n), "each side", n);
  for (const n of ["Hamstring Floss", "Ankle Rocks", "Single-Leg Balance", "Eyes-Closed Single-Leg Balance", "Single-Leg Clock Reaches", "Dumbbell Bulgarian Split Squats", "Dumbbell Split Squats", "Dumbbell Walking Lunges", "Reverse Lunges", "Step-ups", "Pistol Squats", "Single-Leg Calf Raises", "Single-Leg Glute Bridges", "Single-Leg Hip Hinges"]) assert.equal(say(n), "each leg", n);
  for (const n of ["Shoulder CARs", "Dumbbell One-Arm Rows", "Barbell Half-Kneeling Landmine Press"]) assert.equal(say(n), "each arm", n);
});
test("two-sided movements, protocol blocks and names that already say it are left alone", () => {
  for (const n of ["Cat-Cow", "Child's Pose", "Deep Squat Hold", "Heel-to-Toe Walk", "Barbell Back Squats", "Pull-ups", "Warm-up: Leg Swings (10 each leg) ", "Skill: Box Pistol Squats (each leg)", "Warm-up: Ramp-up Sets for Dumbbell Walking Lunges",
    "AMRAP 8: Mountain Climbers 20, Bodyweight Walking Lunge 10", "EMOM 9: Bodyweight Walking Lunge 10, Sit-Up 12", "Zone 2 Cardio (Rower)"]) assert.equal(SD.eachWord(n), "", n);
});
test("the scheme text carries the side words", () => {
  assert.equal(schemeText({ name: "Thoracic Rotations", sets: 2, repMin: 10 }), "2 × 10 each side");
  assert.equal(schemeText({ name: "Side Plank", sets: 3, seconds: 30 }), "3 × 30s each side");
  assert.equal(schemeText({ name: "Dumbbell Walking Lunges", sets: 2, repMin: 8, repMax: 12 }), "2 × 8–12 each leg");
  assert.equal(schemeText({ name: "Barbell Back Squats", sets: 3, repMin: 8, repMax: 12 }), "3 × 8–12");
  assert.equal(schemeText({ name: "EMOM 20: Bodyweight Walking Lunge 10, Sit-Up 12", protocol: "emom", rounds: 20 }), "EMOM 20");
});
test("circuit moves that alternate sides say how the count splits", () => {
  assert.equal(SD.metconMoveText("Bodyweight Walking Lunge", 10), "Bodyweight Walking Lunge 10 steps (5 each leg)");
  assert.equal(SD.metconMoveText("Mountain Climbers", 20), "Mountain Climbers 20 (10 each leg)");
  assert.equal(SD.metconMoveText("Pushups", 8), "Pushups 8");
});
test("sweep: no one-sided movement the generator can write goes out without its side words", () => {
  const ONE_SIDED = /thoracic rotation|thread the needle|world'?s greatest|hip flexor|couch stretch|90\/90|bird dog|side plank|dead bug|pallof|archer|single-leg|split squat|lunge|one-arm|single-arm|pistol|shoulder cars|ankle rock|hamstring floss|clock reach|tandem|step-?up|suitcase/i;
  const seen = new Set();
  const pools = [...SP.MOBILITY_POOL, ...SP.BALANCE_POOL, ...SP.STABILITY_POOL].map(d => d.name);
  for (const eq of ["Full Gym", "Home Gym", "Bodyweight Only"]) for (const goal of GL.PURSUIT_GOALS.filter((_, i) => i % 6 === 0)) {
    const t = { sessions: [], pain: [] };
    PM.buildFromAnswers(t, GL.applyGoalToAnswers({ daysPerWeek: 5, sessionsPerDay: 2, equipment: eq, age: 45 }, { id: goal.id, level: "intermediate" }), 1_800_000_000_000);
    t.customProgram.days.forEach((d, di) => PM.dayPlan(t.customProgram, di, 1).forEach(p => seen.add(p.name)));
  }
  assert.ok(seen.size > 40, "the sweep saw a real variety of exercises");
  const protocol = /^(warm-?up:|skill:|amrap\b|emom\b|tabata\b|chipper\b|conditioning finisher|vo2max)/i;
  for (const n of [...seen, ...pools]) {
    if (!ONE_SIDED.test(n) || protocol.test(n) || /\beach\b/i.test(n)) continue;
    assert.ok(SD.eachWord(n), `"${n}" is done one side at a time but nothing says each side/leg/arm`);
  }
});
