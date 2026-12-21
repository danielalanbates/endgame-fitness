// warmup-practice.test.mjs — the Practice Set names a rep number (half the first lift's working reps), stays
// rep-based (no timer), and the single RIR stepper finishes a set. Daniel, 2026-12-21: the card said "half your
// reps" with no number, timed warm-ups showed a timer, and rep work had two rating inputs plus a huge menu on Mac.
import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../local-game.mjs";
import * as PM from "../program-model.mjs";
import * as PG from "../program-generator.mjs";
import * as PT from "../plan-text.mjs";
import * as EF from "../effort.mjs";

const NOW = Date.parse("2026-12-10T12:00:00Z");
function practiceSet() {
  const t = L.training(L.freshStore(), "hero");
  PM.buildFromAnswers(t, { ...PG.defaultAnswers(), gear: ["dumbbell", "bodyweight"], goal: "Get Stronger" }, NOW);
  for (let di = 0; di < t.customProgram.days.length; di++) {
    const found = PM.dayPlan(t.customProgram, di, 1).find(p => /^Warm-up: Practice Set of /.test(p.name));
    if (found) return found;
  }
  return null;
}

test("the practice set programs a rep number from the first lift", () => {
  const p = practiceSet();
  assert.ok(p, "a practice set is programmed");
  assert.match(p.name, /1 easy set of \d+ reps/, `names the reps: ${p.name}`);
  assert.equal(p.sets, 1);
  assert.ok(p.repMin >= 3 && p.repMax >= p.repMin, "a real rep target");
  assert.equal(p.seconds, undefined, "not timed");
});

test("a warm-up that names its reps is rep-based, timed blocks still time", () => {
  assert.equal(PT.inferTracking("Warm-up: Practice Set of Bodyweight Squats (1 easy set of 5 reps)"), "bodyweight");
  assert.equal(PT.inferTracking("Warm-up: Practice Set of Back Squats (1 easy set of 5 reps)"), "weighted");
  assert.equal(PT.inferTracking("Warm-up: Easy Cardio (10 min)"), "timed");
});
