// olympic-loads.test.mjs — snatches, cleans, jerks and push presses get a first-session load estimate from the
// deadlift, instead of no rule matching and the train view leaving every weight box empty (Daniel, 2026-12-21:
// Power Snatch programmed 45 lb across with no estimate behind it).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as PM from "../program-model.mjs";

const profile = { benchPress5RM: 185, squat5RM: 225, deadlift5RM: 275 };
const answers = { sex: "male" };
const est = name => PM.estimateLoad(name, profile, answers, 3, 2, "lb", "barbell");

test("olympic lifts estimate from the deadlift, power versions lighter than classic pulls", () => {
  for (const name of ["Power Snatch", "Squat Snatch", "Power Clean", "Clean and Jerk", "Split Jerk", "Push Press"]) {
    assert.ok(est(name) > 45, `${name} estimates above the empty bar: ${est(name)}`);
  }
  assert.ok(est("Power Snatch") <= est("Power Clean"), "the snatch catches less than the clean");
  assert.ok(est("Squat Snatch") <= est("Power Clean"), "squat snatch reads as a snatch, not a squat");
  assert.ok(est("Push Press") < est("Back Squats"), "push press below a squat");
});

test("the classic barbell lifts read exactly as before", () => {
  assert.equal(est("Back Squats"), 220);
  assert.equal(est("Deadlifts"), 270);
  assert.equal(est("Overhead Press"), 115);
});
