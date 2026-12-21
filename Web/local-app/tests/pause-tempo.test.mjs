// pause-tempo.test.mjs — every rep-based lift is programmed pause or no pause: dead-stop work always
// pauses, Olympic and ballistic work never does, everything else pauses only for muscle goals.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as PM from "../program-model.mjs";

test("dead-stop work always pauses, whatever the goal", () => {
  for (const base of ["Deadlifts", "Trap Bar Deadlifts", "High-Handle Trap Bar Deadlifts", "Barbell Box Squats", "Pause Squats"]) {
    assert.equal(PM.pauseFor(base, "Get Stronger"), true, base);
    assert.equal(PM.pauseFor(base, "Build Muscle"), true, base);
  }
});

test("Olympic and ballistic work never pauses, even for muscle", () => {
  for (const base of ["Power Snatch", "Power Clean", "Clean and Jerk", "Push Press", "Kettlebell Swings", "Medicine Ball Slams", "Box Jumps"]) {
    assert.equal(PM.pauseFor(base, "Build Muscle"), false, base);
  }
});

test("ordinary lifts pause only when the goal is muscle", () => {
  assert.equal(PM.pauseFor("Barbell Bench Press", "Build Muscle"), true);
  assert.equal(PM.pauseFor("Romanian Deadlifts", "Build Muscle"), true);
  assert.equal(PM.pauseFor("Barbell Bench Press", "Get Stronger"), false);
  assert.equal(PM.pauseFor("Barbell Bench Press", undefined), false);
  assert.equal(PM.pauseFor("Barbell Bench Press", "Lose Weight"), false);
});
