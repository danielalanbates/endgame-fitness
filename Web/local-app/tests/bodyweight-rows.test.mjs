// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// A suspension row, ring row, inverted row or band-only exercise is never given a barbell-style starting weight
// (Daniel: "Am I really supposed to have 75 pounds of weight on top of me while I do a body weight row?").
import test from "node:test";
import assert from "node:assert/strict";
import * as PM from "../program-model.mjs";
import * as PG from "../program-generator.mjs";
import * as SP from "../smart-planner.mjs";
import { inferTracking } from "../plan-text.mjs";

const profile = { benchPress5RM: 185, squat5RM: 225, deadlift5RM: 275 };
const answers = { ...PG.defaultAnswers(), gear: ["barbell", "dumbbell", "bodyweight", "suspension", "bandHandle", "bandLoop", "pullupBar"] };
const load = (name, implement = null) => PM.estimateLoad(name, profile, answers, 10, 2, "lb", implement);
const WEIGHT_GEAR = ["barbell", "dumbbell", "kettlebell", "machine", "cable"];

test("suspension, ring, TRX and inverted rows get no starting weight", () => {
  for (const name of ["Suspension Rows", "Suspension Row", "Inverted Rows", "Inverted Row", "Inverted Row with Straps", "Ring Rows", "TRX Row",
    "Australian Pull-ups", "Body Rows", "Ring Dips", "Doorframe Rows", "Towel Rows"]) {
    assert.equal(load(name), null, `${name} should have no load`);
  }
});

test("no catalog exercise without weight-holding gear is ever given a barbell-style weight", () => {
  const BAND_GEAR = ["bandHandle", "bandLoop", "band"];
  const bare = SP.CATALOG.filter(m => !m.gear.some(g => WEIGHT_GEAR.includes(g)));
  assert.ok(bare.some(m => m.name === "Suspension Rows") && bare.some(m => m.name === "Band Rows"), "the sweep covers the exercises that were wrongly loaded");
  for (const m of bare) {
    if (PM.isBandLoaded(m.name)) {
      assert.ok(load(m.name) > 0, `${m.name} opens with a band tension to adjust`);
    } else {
      assert.equal(load(m.name), null, `${m.name} (${m.gear.join("+")}) should have no load`);
    }
  } // assistance (Band-Assisted Pull-ups) stays bodyweight: the band helps you up, it is not the load
});

test("a programmed suspension row has every set at no added weight", () => {
  const ex = { name: "Suspension Rows", baseName: "Suspension Rows", key: "suspension-rows", tracking: "bodyweight", targetSets: 3, targetRepMin: 10, targetRepMax: 15 };
  const rx = PM.prescribeSets(ex, { answers, experience: "Intermediate", primaryGoal: "Hypertrophy", meso: { loadingWeeks: 4 } }, { week: 1 }, { sessions: [], profile, now: Date.parse("2026-12-10T12:00:00Z") });
  assert.equal(rx.sets.length, 3);
  assert.ok(rx.sets.every(s => s.weight === 0), "no weight on any set");
  assert.doesNotMatch(rx.note, /Estimated from your profile|pick a weight/);
  assert.match(rx.note, /Your bodyweight is the load\./);
});

test("the log treats these rows as bodyweight, so the weight box means added weight", () => {
  for (const name of ["Suspension Rows", "Inverted Rows", "Ring Rows", "TRX Rows", "Ring Dips", "Australian Pull-ups"]) assert.equal(inferTracking(name), "bodyweight", name);
  // The plural spellings the programs use ("Push-ups") used to slip past the name check and be logged as loaded lifts.
  for (const name of ["Push-ups", "Pull-ups", "Chin-ups", "Pike Push-ups", "Incline Push-ups", "Sit-ups"]) assert.equal(inferTracking(name), "bodyweight", name);
  // The exercise library files some of them under "other" or no equipment; that must not make them loaded lifts.
  assert.equal(inferTracking("Inverted Rows", { category: "strength", equipment: null }), "bodyweight");
  assert.equal(inferTracking("Inverted Row with Straps", { category: "strength", equipment: "other" }), "bodyweight");
  assert.equal(inferTracking("Ring Dips", { category: "strength", equipment: "other" }), "bodyweight");
  assert.equal(inferTracking("Weighted Pull Ups", { category: "strength", equipment: "other" }), "weighted", "a deliberately weighted lift stays weighted");
  assert.equal(inferTracking("Barbell Rows"), "weighted");
  assert.equal(inferTracking("Cable Rows"), "weighted");
});

test("loaded rows and barbell lifts that merely use bands still get a weight", () => {
  for (const name of ["Barbell Rows", "One-Arm Dumbbell Rows", "Cable Rows", "Seated Cable Row", "Deadlift with Bands", "Bench Press - With Bands", "Squat with Bands", "Reverse Band Bench Press"]) {
    assert.ok(load(name) > 0, `${name} should still have a load`);
  }
});

test("only real bodyweight moves get the bodyweight note", () => {
  for (const name of ["Suspension Rows", "Inverted Rows", "Push-ups", "Pull-ups", "Ring Dips"]) assert.equal(PM.isBodyweightMove(name), true, name);
  for (const name of ["Weighted Pull-ups", "Weighted Dips", "Barbell Rows", "Cable Rows", "Back Squats", "Deadlift with Bands"]) assert.equal(PM.isBodyweightMove(name), false, name);
});
