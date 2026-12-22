// start-skips.test.mjs — a fresh workout folds pain-stopped and injury-blocked moves away before the first set.
// From Daniel's report on 2026-12-18: the app said not to do L tucks (the L-sit skill drill) for an injury, yet the
// workout still listed it with live input boxes next to a "removed from your program" chip. Now stop-level pain and
// ticked injuries mark the exercise skipped + closed at start — no inputs, undoable — and ramp-up lines follow.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import * as PS from "../pain-skip.mjs";
import * as GY from "../gymnastics.mjs";
import * as PG from "../program-generator.mjs";
import { painKey } from "../pain-rules.mjs";

// Mirrors the caller in views-train.mjs: levels are looked up by pain key (lower-cased exercise name).
const leveled = (pairs) => { const r = {}; for (const [name, level] of pairs) r[painKey(name)] = { level }; return (n) => r[painKey(n)]?.level ?? null; };

const lift = (name, extra = {}) => ({ name, kind: "lift", tracking: "weighted", sets: [{ reps: 10, weight: 20, completed: false }], ...extra });
const drill = (name, extra = {}) => ({ name, kind: "power", tracking: "timed", sets: [{ reps: 0, weight: 0, durationSecs: 15, completed: false }], ...extra });

test("a stop-level pain restriction skips the lift, including the skill drill", () => {
  const ex = [lift("Lateral Raises"), drill("Skill: Tuck L-Sit Hold"), lift("Back Squats")];
  const out = PS.planStartSkips(ex, { levelsOf: leveled([["Skill: Tuck L-Sit Hold", "stop"]]), injuries: [], flagsOf: n => PG.injuryFlags(n) });
  assert.deepEqual(out, [{ ei: 1, reason: "pain" }]);
});

test("a ticked injury the stale day still contains skips with the injury reason", () => {
  const ex = [drill("Skill: Tuck L-Sit Hold"), lift("Back Squats")];
  const out = PS.planStartSkips(ex, { levelsOf: () => null, injuries: ["Wrist"], flagsOf: n => PG.injuryFlags(n) });
  assert.deepEqual(out, [{ ei: 0, reason: "injury" }], "the drill carries its LADDER wrist flag");
});

test("watch-level pain, metcon blocks and already-skipped work are left alone", () => {
  const ex = [lift("Lateral Raises"), { name: "Chipper", kind: "metcon", sets: [{ reps: 10, weight: 0, completed: false }] }, lift("Back Squats", { skipped: true, skipReason: "conditions", closed: true })];
  const out = PS.planStartSkips(ex, { levelsOf: leveled([["Lateral Raises", "watch"]]), injuries: ["Knee"], flagsOf: n => PG.injuryFlags(n) });
  assert.deepEqual(out, [], "watch eases at start; metcon keeps its own pain flow; conditions skips stand");
});

test("a ramp-up line follows its folded lift with the same reason", () => {
  const ex = [lift("Lateral Raises"), { name: "Warm-up: Ramp-up Sets for Lateral Raises", kind: "warmup", ramp: true, rampFor: "Lateral Raises", sets: [{ reps: 8, weight: 0, completed: false }] }];
  const out = PS.planStartSkips(ex, { levelsOf: leveled([["Lateral Raises", "stop"]]), injuries: [], flagsOf: n => PG.injuryFlags(n) });
  assert.deepEqual(out, [{ ei: 0, reason: "pain" }, { ei: 1, reason: "pain" }]);
});

test("drillRow sees drills through the Skill: prefix and parenthetical qualifiers", () => {
  assert.equal(GY.drillRow("Skill: Tuck L-Sit Hold").skill, "lsit");
  assert.equal(GY.drillRow("Skill: Box Pistol Squats (each leg)").skill, "pistol");
  assert.equal(GY.drillRow("Skill: Pull-up Negatives (5 s down)").skill, "pullUp");
  assert.equal(GY.drillRow("Lateral Raises"), null);
  assert.equal(GY.drillRow(""), null);
});

test("injury flags cover skill drills by their LADDER blocked areas", () => {
  for (const a of ["Wrist", "Abdomen", "Chest"]) assert.ok(PG.injuryFlags("Skill: Tuck L-Sit Hold").includes(a), a);
  for (const a of ["Knee", "Ankle", "Abdomen", "Chest"]) assert.ok(PG.injuryFlags("Skill: Box Pistol Squats (each leg)").includes(a), a);
  assert.deepEqual(PG.injuryFlags("Lateral Raises"), [], "ordinary lifts are unchanged");
});
