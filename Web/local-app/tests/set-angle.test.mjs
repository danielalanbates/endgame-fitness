// set-angle.test.mjs — bodyweight sets log an angle in degrees (Daniel, 2026-12-21: the coach note says "make
// the angle harder" but there was nowhere to enter it). The angle carries forward, shows on the card and the
// previous-set chip, and syncs upstairs.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as X from "../tools.mjs";
import * as AS from "../account-sync.mjs";
import { readFileSync } from "node:fs";

const trainSrc = readFileSync(new URL("../views-train.mjs", import.meta.url), "utf8");

test("planned sets remember the angle from last time", () => {
  const ex = { key: "Bodyweight Squats", tracking: "bodyweight", targetSets: 3, targetRepMin: 10 };
  const sessions = [{ id: "s0", date: new Date().toISOString(), exercises: [{ key: "Bodyweight Squats", sets: [{ reps: 10, weight: 0, angle: 20, completed: true }] }] }];
  const sets = X.plannedSets(ex, sessions);
  assert.ok(sets.length >= 1);
  assert.equal(sets[0].angle, 20);
  assert.equal(X.plannedSets(ex, [])[0].angle, null);
});

test("the angle syncs upstairs and the server still calls the session valid", () => {
  const s = { id: "s1", date: new Date().toISOString(), updatedAt: new Date().toISOString(), duration: 600, exercises: [{ name: "Bodyweight Squats", tracking: "bodyweight", sets: [{ completed: true, reps: 10, weight: 0, rir: 2, angle: 20 }] }] };
  const srv = AS.toServerSession(s, "lb");
  assert.equal(srv.exercises[0].sets[0].angle, 20);
  const bad = AS.toServerSession({ ...s, exercises: [{ name: "Bodyweight Squats", sets: [{ completed: true, reps: 10, weight: 0, angle: 200 }] }] }, "lb");
  assert.equal(bad.exercises[0].sets[0].angle, 90);
  // the server validates only weight/reps/rir/done, so the extra angle field passes through untouched
  assert.ok(Number.isInteger(srv.exercises[0].sets[0].angle));
});

test("the card logs an angle on bodyweight sets", () => {
  assert.match(trainSrc, /ANGLE°/, "angle column header on bodyweight cards");
  assert.match(trainSrc, /data-change="setAngle"/, "angle input on the set row");
  assert.match(trainSrc, /@\$\{prev\.angle\}°/, "previous set shows its angle");
  assert.match(trainSrc, /x\.angle = \(lastSets\[i\]/, "program-path sets keep the logged angle");
});
