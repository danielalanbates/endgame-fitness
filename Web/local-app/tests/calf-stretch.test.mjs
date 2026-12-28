// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// Calf work is programmed off a step for the full stretch, and rests 90 seconds:
// small muscle, fast recovery — more than a minute, less than a compound rest.
import test from "node:test";
import assert from "node:assert/strict";
import * as SP from "../smart-planner.mjs";
import * as PM from "../program-model.mjs";
import { findGuide } from "../exercise-guides.mjs";

test("with dumbbells the calf slot is the stair version, not the floor version", () => {
  const ctx = SP.makeCtx({ goal: "Build Muscle", experience: "Intermediate", equipment: "Minimal" });
  const pick = SP.pick("calf", 0, ctx, "general", new Set());
  assert.equal(pick?.name, "Stair Calf Raises");
});

test("calf raises rest 90 seconds", () => {
  assert.equal(PM.restFor({ pattern: "calf", kind: "lift", reps: "12-15" }, "general"), 90);
});

test("both stair variants have form guides", () => {
  for (const n of ["Stair Calf Raises", "Single-Leg Stair Calf Raises"]) {
    const g = findGuide(n);
    assert.ok(g && g.s?.length >= 3, `${n} has a guide`);
    assert.match([g.c, ...g.s].join(" "), /stretch/i, `${n} coaches the bottom stretch`);
  }
});
