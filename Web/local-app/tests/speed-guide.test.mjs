// speed-guide.test.mjs — every exercise carries a plain speed guide (Daniel, 2026-12-24), and the angle column shows only
// where an angle changes the exercise (Daniel, 2026-12-24: pull-ups don't need one).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as TP from "../speed-guide.mjs";
import * as BA from "../body-angle.mjs";
import * as SP from "../smart-planner.mjs";
import * as VR from "../variants.mjs";
import * as LD from "../ladders.mjs";

const trainSrc = readFileSync(new URL("../views-train.mjs", import.meta.url), "utf8");
const label = (ex, goal) => TP.speedOf(ex, goal)?.label;

test("every catalog lift, variant and ladder rung gets a speed and a line", () => {
  const names = new Set([...SP.CATALOG.map(m => m.name), ...VR.VARIANT_NAMES, ...LD.LADDER_NAMES]);
  for (const name of names) {
    const m = SP.CATALOG.find(x => x.name === name);
    const s = TP.speedOf({ name, kind: m?.kind || (VR.familyOf(name) ? "power" : "lift") });
    assert.ok(s, `${name} has a speed`);
    assert.ok(TP.SPEEDS.includes(s.label), `${name}: ${s.label}`);
    assert.ok(s.line.length > 15 && /\.$/.test(s.line), `${name} has a plain sentence`);
  }
});

test("speed follows what the movement is for", () => {
  assert.equal(label("Clean and Jerk"), "Explosive");
  assert.equal(label({ name: "Hang Power Snatch", kind: "power" }), "Explosive");
  assert.equal(label("Single-Arm Dumbbell Push Press"), "Explosive");
  assert.equal(label("Kettlebell Swings"), "Explosive");
  assert.equal(label("Box Jumps"), "Explosive");
  assert.equal(label({ name: "Zercher Squats", kind: "power" }), "Medium", "a strongman grind is not explosive");
  assert.equal(label("Farmer's Carry"), "Fast");
  assert.equal(label("Dumbbell Curls"), "Slow");
  assert.equal(label("Lateral Raises"), "Slow");
  assert.equal(label("Pull-up Negatives"), "Slow");
  assert.equal(label("Dead Bug"), "Slow");
  assert.equal(label("Plank"), "Hold");
  assert.equal(label({ name: "Dead Hang", tracking: "timed" }), "Hold");
  assert.equal(label({ name: "Back Squats", pause: true }), "Slow");
  assert.match(TP.speedOf({ name: "Back Squats", pause: true }).line, /pause at the bottom/i);
  assert.match(TP.speedOf({ name: "Seated Cable Rows", pause: true }).line, /pause with your arms long/i);
  assert.match(TP.speedOf({ name: "Lateral Raises", pause: true }).line, /pause at the top/i);
  assert.doesNotMatch(TP.speedOf({ name: "Back Squats", pause: true }).line, /\b\d+[-\s]*second/i);
  assert.equal(label("Warm-up: Cat-Cow"), "Slow");
  assert.equal(label({ name: "Warm-up: Ramp-up Sets for Clean and Jerk", ramp: true }), "Medium");
  assert.equal(label("Rehab: Banded External Rotation"), "Slow");
  assert.equal(label({ name: "EMOM 12", kind: "metcon", protocol: "emom" }), "Fast");
  assert.equal(TP.speedOf({ name: "Zone 2 Cardio", kind: "cardio" }), null, "cardio keeps its own pace guide");
  assert.equal(TP.speedOf("Recumbent Bike"), null);
});

test("the big lifts follow the player's top goal", () => {
  assert.equal(label("Back Squats", TP.goalOf({ priorities: ["strength", "muscle"] })), "Fast");
  assert.equal(label("Back Squats", TP.goalOf({ priorities: ["sport"] })), "Fast");
  assert.equal(label("Back Squats", TP.goalOf({ priorities: ["muscle"], focusAreas: ["phosphagen"] })), "Fast");
  assert.equal(label("Back Squats", TP.goalOf({ priorities: ["muscle"] })), "Medium");
  assert.equal(label("Back Squats", TP.goalOf({ priorities: ["longevity"] })), "Medium");
  assert.equal(label("Back Squats", TP.goalOf({ priorityMode: "custom", customPriorities: ["strength"], priorities: ["muscle"] })), "Fast");
  assert.match(TP.speedOf({ name: "Deadlifts", targetRepMax: 2 }, {}).line, /Heavy weight still moves slowly/);
});

test("the speed shows on the exercise card, the block card and How To", () => {
  assert.match(trainSrc, /\$\{rungChip\(e\)\}\$\{speedChip\}/);
  assert.match(trainSrc, /\$\{esc\(moveText\)\}<\/span>\$\{speedChipHtml\(e\)\}/);
  assert.match(trainSrc, /<b>Speed: \$\{esc\(speedOfEx\(e\)\.label\)\}\.<\/b>/);
});

test("an angle column only where the angle changes the exercise (and box squats use box height instead)", () => {
  for (const n of ["Pull-ups", "Chin-ups", "Push-ups", "Ring Dips", "Toes-to-Bar", "Glute Bridges", "Handstand Push-ups", "Barbell Bench Press", "Box Squats", "Box Pistol Squats"])
    assert.equal(BA.angleMatters({ name: n, tracking: "bodyweight" }), false, `${n} has no angle`);
  for (const n of ["Bodyweight Squats", "Pistol Squats", "Incline Push-ups", "Wall Push-ups", "Pike Push-ups", "Feet-Elevated Pike Push-ups", "Inverted Rows", "Suspension Rows", "Doorframe Rows", "Towel Rows", "Incline Dumbbell Press", "Decline Bench Press", "Back Extensions"])
    assert.equal(BA.angleMatters({ name: n }), true, `${n} keeps its angle`);
  assert.equal(BA.angleMatters({ name: "Incline Treadmill Walk", kind: "cardio" }), false);
  assert.equal(BA.angleMatters({ name: "Incline Push-ups", tracking: "timed" }), false);
  assert.match(trainSrc, /const angled = !timed && !stretch && !bwBoxOnly && !bwAngleOnly && BA\.angleMatters\(e\)/);
});

test("the In-depth coaching line moves at the same speed as the card", async () => {
  const WHY = await import("../why.mjs");
  assert.equal(TP.speedKey("Dumbbell Curls"), "slow");
  assert.equal(TP.speedKey("Plank"), null, "holds keep their own line");
  assert.equal(TP.speedKey("Back Squats", TP.goalOf({ priorities: ["strength"] })), "fast");
  const strength = { source: "generated", answers: { priorities: ["strength"] }, days: [] };
  assert.match(WHY.coachingFor({ name: "Back Squats", kind: "lift", targetRepMin: 8, targetRepMax: 10 }, { program: strength }).tempo, /drive up as fast as you can/);
  assert.match(WHY.coachingFor({ name: "Dumbbell Curls", kind: "lift", targetRepMin: 10 }, {}).tempo, /Move slowly/);
  assert.match(WHY.coachingFor({ name: "Kettlebell Swings", kind: "lift", targetRepMin: 12 }, {}).tempo, /fast as you can on every rep/);
});
