// rest-day.test.mjs — the rest-day card writes out the walk's target before Start, and Start opens that same walk (7.52.0).
// Daniel, 2026-12-17: "the walk [is] supposed to be 20 minutes ... it isn't written anywhere until the user clicks start walk."
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as RD from "../rest-day.mjs";

test("the card names the walk's minutes before Start", () => {
  assert.equal(RD.REST_WALK.minutes, 20);
  assert.match(RD.restDayTarget(), /20-minute walk/);
  assert.match(RD.restWalkButton(), /^Start 20-Min Walk$/);
  assert.doesNotMatch(RD.restDayTarget() + RD.restDayWhy, /steps|calorie/i); // minutes are the target, not steps or calories
});

test("Start opens the walk the card describes", () => {
  const s = RD.restWalkSession();
  assert.equal(s.workoutType, "Steps Walk"); // keeps the check-in skip (views-checkin askAbout) and saved history matching
  assert.deepEqual(s.exercises, ["Easy Walk 20 min"]);
  assert.equal(s.estimatedDuration, RD.REST_WALK.minutes);
});

test("Workouts uses the shared rest-day text and session, and the module ships", () => {
  const src = readFileSync(new URL("../views-train.mjs", import.meta.url), "utf8");
  assert.match(src, /RD\.restDayTarget\(\)/);
  assert.match(src, /startSteps\(\) \{ startScheduled\(RD\.restWalkSession\(\)\); \}/);
  assert.doesNotMatch(src, /Start Steps Walk/);
  assert.match(readFileSync(new URL("../sw.js", import.meta.url), "utf8"), /'rest-day\.mjs'/);
  assert.match(readFileSync(new URL("../../../scripts/build-web.mjs", import.meta.url), "utf8"), /"rest-day\.mjs"/);
});
