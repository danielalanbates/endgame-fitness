// tracked-goal.test.mjs — custom programs can track a goal for measurement (7.85.0).
// A tracked goal measures (benchmarks, levels, experience shaping) without touching
// the player's own priority order.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";
import * as GL from "../goals.mjs";

const tracked = { id: "general-strength", level: "beginner" };

test("custom keeps a tracked goal and its priorities; goal mode clears tracking", () => {
  const a = PG.normalizeAnswers({ priorityMode: "custom", priorities: ["muscle", "longevity"], trackedGoal: tracked });
  assert.deepEqual(a.trackedGoal, { ...tracked });
  assert.deepEqual(a.priorities.slice(0, 2), ["muscle", "longevity"]);
  assert.equal(a.pursuitGoal, null);
  const g = PG.normalizeAnswers({ priorityMode: "goal", pursuitGoal: tracked, trackedGoal: tracked });
  assert.equal(g.trackedGoal, null, "goal mode: the pursuit goal measures");
  assert.equal(PG.normalizeAnswers({ priorityMode: "custom", trackedGoal: { id: "nope", level: "beginner" } }).trackedGoal, null);
});

test("the measured goal is the pursuit goal, else the tracked one", () => {
  assert.deepEqual(PG.measuredGoal({ pursuitGoal: tracked, trackedGoal: tracked }).id, "general-strength");
  assert.deepEqual(PG.measuredGoal({ pursuitGoal: null, trackedGoal: tracked }).id, "general-strength");
  assert.equal(PG.measuredGoal({}), null);
});

test("tracking shapes experience and volume like a goal level, never the priorities", () => {
  assert.ok(PG.yearsOf({ trackedGoal: { ...tracked, programLevel: "competitor" } }) >= 5, "a tracked competitor level reads as experienced");
  assert.equal(PG.yearsOf({ trackedGoal: null, trainingYears: 1 }), 1);
  const a = GL.trackGoalInAnswers({ priorityMode: "custom", priorities: ["muscle", "longevity"] }, tracked);
  assert.equal(a.priorityMode, "custom");
  assert.deepEqual(a.priorities.slice(0, 2), ["muscle", "longevity"]);
  assert.equal(a.trackedGoal.id, "general-strength");
  assert.equal(a.pursuitGoal, null);
});

test("switching goals refreshes an open builder draft, so the old goal cannot come back on save", async () => {
  const { ui } = await import("../core.mjs");
  const { syncBuilderDraft } = await import("../views-goals.mjs");
  ui.sheet = { name: "builder", a: { pursuitGoal: { id: "crossfit", level: "beginner" } } };
  try {
    syncBuilderDraft({ programming: { pursuitGoal: { id: "bodybuilding", level: "beginner" }, priorityMode: "goal" } });
    assert.equal(ui.sheet.a.pursuitGoal?.id, "bodybuilding", "the draft names the new goal");
  } finally {
    ui.sheet = null;
  }
  ui.sheet = { name: "swap", a: { pursuitGoal: { id: "crossfit", level: "beginner" } } };
  try {
    syncBuilderDraft({ programming: { pursuitGoal: { id: "bodybuilding", level: "beginner" } } });
    assert.equal(ui.sheet.a.pursuitGoal?.id, "crossfit", "other sheets are left alone");
  } finally {
    ui.sheet = null;
  }
});

test("tracking a goal parks it too, so the builder offers the goal just picked", () => {
  const a = GL.trackGoalInAnswers(PG.normalizeAnswers({ priorityMode: "goal", pursuitGoal: { id: "crossfit", level: "beginner" } }), { id: "bodybuilding", level: "beginner" });
  assert.equal(a.trackedGoal?.id, "bodybuilding");
  assert.equal(a.parkedGoal?.id, "bodybuilding", "the stale parked goal is replaced");
  assert.equal(a.priorityMode, "custom", "tracking still leaves the mix in charge");
});
