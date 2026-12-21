// cardio-metric.test.mjs — a cardio block is logged by one variable (distance, steps, calories or avg heart
// rate) stored on the exercise for future programming; editing any value stops the save countdown.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as CL from "../cardio-log.mjs";
import * as SU from "../setup.mjs";

const run = { name: "Zone 2 Cardio", kind: "cardio", tracking: "timed" };

test("the metric defaults to distance where distance logs, heart rate elsewhere, and a stored pick wins", () => {
  assert.equal(CL.metricOf(run), "distance");
  assert.equal(CL.metricOf({ ...run, metric: "steps" }), "steps");
});

test("step and calorie counts parse like the other fields: blank clears, nonsense leaves", () => {
  assert.equal(CL.cleanCount("8,200", 1_000_000), 8200);
  assert.equal(CL.cleanCount("", 1_000_000), null);
  assert.equal(CL.cleanCount("abc", 1_000_000), undefined);
  assert.equal(CL.cleanCount("-5", 1_000_000), undefined);
  assert.equal(CL.cleanCount("99999999", 100_000), undefined);
});

test("summaries and history carry the picked variable", () => {
  const e = { ...run, sets: [{ durationSecs: 1800, steps: 8200, calories: 320, avgHr: 142, completed: true }] };
  assert.match(CL.exerciseSummary(e, "lb"), /8,200 steps/);
  assert.match(CL.exerciseSummary(e, "lb"), /320 kcal/);
  assert.match(CL.setLine(e.sets[0], e, "lb"), /8,200 steps/);
  assert.match(CL.prevLine(e.sets[0], "lb"), /8,200 st/);
  const c = CL.sessionCardio({ exercises: [e] }, "lb");
  assert.equal(c.steps, 8200);
  assert.equal(c.calories, 320);
});

test("the picked metric rides setup memory to the next session", () => {
  const mem = SU.remember({}, { baseName: "Zone 2 Cardio", metric: "steps" });
  const fresh = { baseName: "Zone 2 Cardio", tracking: "timed", sets: [] };
  SU.applySetup(fresh, mem, {});
  assert.equal(fresh.metric, "steps");
});
