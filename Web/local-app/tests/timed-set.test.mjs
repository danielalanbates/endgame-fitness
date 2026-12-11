// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Timed-set countdown: Start runs the set's time down on wall-clock time; pause keeps what is left; m:ss rounds up.
import test from "node:test";
import assert from "node:assert/strict";
import * as TS from "../timed-set.mjs";

const T0 = 1_800_000_000_000;

test("start runs the set's seconds down on wall-clock time", () => {
  const run = TS.startRun({ wid: "w1", ei: 0, si: 1, seconds: 45, now: T0 });
  assert.equal(TS.remainingMs(run, T0), 45_000);
  assert.equal(TS.remainingMs(run, T0 + 10_000), 35_000);
  assert.equal(TS.isDone(run, T0 + 44_999), false);
  assert.equal(TS.isDone(run, T0 + 45_000), true);
  assert.equal(TS.remainingMs(run, T0 + 999_000), 0, "never goes negative");
});

test("a throttled timer still lands on the right time when it wakes up", () => {
  const run = TS.startRun({ wid: "w1", ei: 0, si: 0, seconds: 30, now: T0 });
  assert.equal(TS.fmtLeft(TS.remainingMs(run, T0 + 25_500)), "0:05");
  assert.equal(TS.isDone(run, T0 + 31_000), true);
});

test("pause keeps the time left; resume counts from there", () => {
  const running = TS.startRun({ wid: "w1", ei: 0, si: 0, seconds: 60, now: T0 });
  const paused = TS.togglePause(running, T0 + 20_000);
  assert.equal(paused.at, null);
  assert.equal(TS.remainingMs(paused, T0 + 500_000), 40_000, "time passes while paused without counting");
  const resumed = TS.togglePause(paused, T0 + 500_000);
  assert.equal(TS.remainingMs(resumed, T0 + 510_000), 30_000);
});

test("pause does not mutate the run it was given", () => {
  const run = TS.startRun({ wid: "w1", ei: 0, si: 0, seconds: 10, now: T0 });
  TS.togglePause(run, T0 + 4_000);
  assert.equal(run.at, T0);
  assert.equal(run.ms, 10_000);
});

test("m:ss rounds up so the last second reads 0:01", () => {
  assert.equal(TS.fmtLeft(60_000), "1:00");
  assert.equal(TS.fmtLeft(59_001), "1:00");
  assert.equal(TS.fmtLeft(1), "0:01");
  assert.equal(TS.fmtLeft(0), "0:00");
  assert.equal(TS.fmtLeft(-5), "0:00");
  assert.equal(TS.fmtLeft(125_000), "2:05");
});

test("no run means nothing left", () => {
  assert.equal(TS.remainingMs(null, T0), 0);
});
