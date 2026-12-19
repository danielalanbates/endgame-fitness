// warmup-personal.test.mjs — warm-ups adapt to age, injury history and pain stops.
// From Daniel's report on 2026-12-18: "the number of warmups as well as duration and reps and sets of warmup
// movements should be influenced by injury history, age, and a variety of other factors". Older and hurt players
// get more drills and a longer pulse raise; drills that load a stopped joint are left out like ticked injuries
// are; and at 55+ each drill prescribes fewer reps.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import * as SP from "../smart-planner.mjs";

const ctx = (over = {}) => SP.makeCtx({ equipment: "Full Gym", sessionLength: 60, ...over });

test("warm-up counts grow with age and when anything is hurt", () => {
  const young = SP.strengthWarmup(60, ctx({ goal: "Build Muscle", age: 30 }));
  assert.deepEqual(young, { raise: 5, drills: 3, ramp: 3 });
  assert.deepEqual(SP.strengthWarmup(60, ctx({ goal: "Build Muscle", age: 45 })), { raise: 5, drills: 3, ramp: 3 }, "40s keep the count — their gentler prep is fewer reps, not more time");
  assert.deepEqual(SP.strengthWarmup(60, ctx({ goal: "Build Muscle", age: 60 })), { raise: 5, drills: 3, ramp: 3 }, "short sessions stay tight — the gentler reps still apply");
  assert.deepEqual(SP.strengthWarmup(80, ctx({ goal: "Build Muscle", age: 60 })), { raise: 6, drills: 4, ramp: 3 }, "55+ with room: one more drill and a longer raise");
  assert.deepEqual(SP.strengthWarmup(60, ctx({ goal: "Build Muscle", age: 30, injuries: ["Knee"] })), { raise: 5, drills: 4, ramp: 3 }, "ticked injury: one more drill");
  assert.deepEqual(SP.strengthWarmup(60, ctx({ goal: "Build Muscle", age: 30, painAreas: ["Shoulder"] })), { raise: 5, drills: 4, ramp: 3 }, "pain stop: one more drill");
  assert.deepEqual(SP.strengthWarmup(25, ctx({ goal: "Build Muscle", age: 60, injuries: ["Wrist"] })), { raise: 2, drills: 4, ramp: 2 }, "short session: the injury still adds its drill, the age minutes wait for room");
});

test("drills that load a stopped joint are left out, like ticked injuries", () => {
  const names = SP.warmDrillItems([0, 1], 8, ctx({ age: 30, gear: ["bodyweight", "band"], painAreas: ["Shoulder"] })).map(i => i.name);
  assert.ok(!names.some(n => /Wall Slides/.test(n)), `no shoulder-flagged drills: ${names}`);
  assert.ok(names.length > 0, "other areas still get drills");
  const ticked = SP.warmDrillItems([2], 4, ctx({ age: 30, gear: ["bodyweight"], injuries: ["Knee"] })).map(i => i.name);
  assert.ok(!ticked.some(n => /Spiderman/.test(n)), "ticked injuries still rule drills out");
});

test("from 40+ each drill prescribes fewer reps; build-ups and younger players are untouched", () => {
  assert.equal(SP.scaleWarmupReps("Scapular Push-ups (10)", ctx({ age: 60 })), "Scapular Push-ups (8)");
  assert.equal(SP.scaleWarmupReps("Knee-to-Wall Ankle Rocks (10 each side)", ctx({ age: 60 })), "Knee-to-Wall Ankle Rocks (8 each side)");
  assert.equal(SP.scaleWarmupReps("Arm Circles (10 each way)", ctx({ age: 60 })), "Arm Circles (8 each way)");
  assert.equal(SP.scaleWarmupReps("Build-up Efforts (3 x 20 s, getting faster)", ctx({ age: 60 })), "Build-up Efforts (3 x 20 s, getting faster)", "timed build-ups untouched");
  assert.equal(SP.scaleWarmupReps("Scapular Push-ups (10)", ctx({ age: 45 })), "Scapular Push-ups (8)", "40s get the gentler reps without extra time");
  assert.equal(SP.scaleWarmupReps("Scapular Push-ups (10)", ctx({ age: 39 })), "Scapular Push-ups (10)", "under 40 untouched");
  const items = SP.warmDrillItems([0], 2, ctx({ age: 60, gear: ["bodyweight"] }));
  assert.ok(items.every(i => i.minutes === 1 && i.warmDrill), "drill shape unchanged");
  assert.ok(items.some(i => /\(8\)|\(8 each|\(12\)/.test(i.name)), `reps scaled in picked drills: ${items.map(i => i.name)}`);
});

test("pain areas reach the planner context like ticked injuries do", () => {
  assert.deepEqual(ctx({ painAreas: ["Knee"] }).painAreas, ["Knee"]);
  assert.deepEqual(ctx({}).painAreas, [], "absent when nothing hurts");
});
