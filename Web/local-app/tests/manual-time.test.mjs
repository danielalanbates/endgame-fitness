// manual-time.test.mjs — typed workout time: shown with hours, and counted toward a manual workout's XP.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import * as X from "../tools.mjs";
import * as G from "../game-rules.mjs";

test("a typed hour is shown as hours, not folded into minutes", () => {
  assert.equal(X.clockText(0), "0:00");
  assert.equal(X.clockText(245), "4:05");
  assert.equal(X.clockText(9000), "2:30:00");
  assert.equal(X.clockText(3600), "1:00:00");
  assert.equal(X.typedSeconds(X.clockText(9000)), 9000); // what is shown can be typed back
});

test("a hike typed as 2:30:00 with no reps earns XP", () => {
  const hike = { tracking: "timed", sets: [{ durationSecs: 9000, completed: true }] };
  const secs = X.loggedSeconds([hike]);
  assert.equal(secs, 9000);
  assert.ok(G.xpForWorkout(0, 0, secs) > 0);
});

test("logged time ignores untimed lifts and unfinished sets", () => {
  const lift = { tracking: "reps", sets: [{ durationSecs: 600, completed: true }] };
  const half = { tracking: "timed", sets: [{ durationSecs: 600, completed: false }, { durationSecs: 300, completed: true }] };
  assert.equal(X.loggedSeconds([lift, half]), 300);
});
