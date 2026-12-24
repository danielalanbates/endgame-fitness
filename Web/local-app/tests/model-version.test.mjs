// model-version.test.mjs — a change to what the generator builds must bump MODEL_VERSION, or players keep their old saved program.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
//
// Saved programs are only rebuilt when `t.programModel < MODEL_VERSION` (program-model.mjs needsRebuild). In 7.20 to 7.22 the
// generator changed without a bump, so existing players never saw the new training until they rebuilt by hand. This test
// fingerprints what the generator builds for a fixed set of players. If it fails: bump MODEL_VERSION, then put the new
// version and fingerprint below.
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as GL from "../goals.mjs";

const EXPECTED = { version: 27, fingerprint: "a5f3e051305c1bfa" };
const strip = (k, v) => (k === "id" ? undefined : v); // ids are random
function fingerprint() {
  const out = [];
  for (const [id, level, days] of [["marathon", "intermediate", 3], ["general-strength", "beginner", 4], ["crossfit", "advanced", 5], ["hyrox", "competitor", 4], ["calisthenics", "intermediate", 4], ["fat-loss", "beginner", 3]]) {
    out.push(JSON.stringify(PG.generateProgram(GL.applyGoalToAnswers({ daysPerWeek: days, sessionsPerDay: 2, equipment: "Full Gym", injuries: days === 4 ? ["Knee"] : [] }, { id, level, ...(id === "marathon" ? { goalTimeSecs: 12600 } : {}) })), strip));
  }
  out.push(JSON.stringify(PG.generateProgram({ daysPerWeek: 4, sessionsPerDay: 2, equipment: "Full Gym" }), strip));
  return crypto.createHash("sha256").update(out.join("\n")).digest("hex").slice(0, 16);
}
test("generated programs changed? then MODEL_VERSION must have been bumped", () => {
  assert.equal(fingerprint(), fingerprint(), "the generator is deterministic");
  assert.equal(PM.MODEL_VERSION, EXPECTED.version, "MODEL_VERSION and the expected version here must match");
  assert.equal(fingerprint(), EXPECTED.fingerprint, `The generator now builds different programs. Bump MODEL_VERSION in program-model.mjs so saved programs rebuild, then set EXPECTED to { version: <new>, fingerprint: "${fingerprint()}" }.`);
});

test("a program saved by an older model is rebuilt on launch, with the goal's banners and the mesocycle week kept", () => {
  const NOW = 1_800_000_000_000, DAY = 864e5, t = { sessions: [], pain: [] }, g = { onboarded: true };
  PM.buildFromAnswers(t, GL.applyGoalToAnswers({ daysPerWeek: 3, sessionsPerDay: 1, equipment: "Full Gym" }, { id: "marathon", level: "intermediate", goalTimeSecs: 12600 }), NOW);
  t.cycleStartDay = PM.weekStart(NOW - 14 * DAY);
  delete t.customProgram.overrides; t.programModel = PM.MODEL_VERSION - 1; // what a player saved before this release has
  assert.equal(PM.needsRebuild(t), true);
  assert.equal(PM.ensureProgram(t, g, NOW), true);
  assert.equal(t.programModel, PM.MODEL_VERSION);
  assert.ok(t.customProgram.overrides.length, "the new program carries the goal's overrides");
  assert.equal(PM.mesoPosition(t, NOW).week, 3, "the mesocycle week is kept");
});
