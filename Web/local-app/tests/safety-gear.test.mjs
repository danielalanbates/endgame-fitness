// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as SG from "../safety-gear.mjs";

test("remembers the latest safety gear per lift (base name first)", () => {
  const sessions = [
    { date: "2026-11-01", exercises: [{ name: "Barbell Back Squats", baseName: "Back Squats", safety: ["belt"] }] },
    { date: "2026-11-20", exercises: [{ name: "Barbell Back Squats", baseName: "Back Squats", safety: ["belt", "kneeSleeves", "bogus"] }] },
  ];
  assert.deepEqual(SG.rememberedSafety(sessions, { name: "Barbell Back Squats", baseName: "Back Squats" }), ["belt", "kneeSleeves"]);
  assert.deepEqual(SG.rememberedSafety(sessions, { name: "Leg Press" }), []);
  assert.deepEqual(SG.safetyUsage(sessions), { belt: 2, kneeSleeves: 1, bogus: 1 });
});
test("coach notes: heavy barbell without safeties, injured area without support, straps", () => {
  assert.match(SG.safetyNotes({ name: "Barbell Back Squats" }, [], { implement: "barbell" })[0], /safety bars or get a spotter/);
  assert.deepEqual(SG.safetyNotes({ name: "Barbell Back Squats" }, ["safetyBars"], { implement: "barbell" }), []);
  assert.match(SG.safetyNotes({ name: "Dumbbell Split Squats" }, [], { flags: ["Knee"], injuries: ["Knee"] })[0], /knee sleeves or knee wraps/);
  assert.deepEqual(SG.safetyNotes({ name: "Dumbbell Split Squats" }, ["kneeSleeves"], { flags: ["Knee"], injuries: ["Knee"] }), []);
  assert.match(SG.safetyNotes({ name: "Barbell Deadlifts" }, ["straps"], {}).join(), /without them/);
  assert.deepEqual(SG.safetyNotes({ name: "Overhead Press" }, [], { implement: "barbell" }), [], "no safeties cue for overhead pressing");
  assert.match(SG.safetyNotes({ name: "Barbell Bench Press" }, [], { implement: "barbell" })[0], /safety bars or get a spotter/);
});
