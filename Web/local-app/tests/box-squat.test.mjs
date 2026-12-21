// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Box squats are programmed from the back squat they are equivalent to: the box load is the back-squat prescription × BOX_FACTOR,
// and a logged box squat counts as a back squat at weight / BOX_FACTOR.
import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../local-game.mjs";
import * as PM from "../program-model.mjs";
import * as PG from "../program-generator.mjs";
import { roundToLoadable } from "../smart-coach.mjs";

const NOW = Date.parse("2026-12-10T12:00:00Z");
const profile = { benchPress5RM: 185, squat5RM: 225, deadlift5RM: 275 };
const answers = { ...PG.defaultAnswers(), gear: ["barbell", "dumbbell", "bodyweight"], goal: "Get Stronger" };

// The exercise shape views-train builds: makeExercise maps repMin/repMax/sets, then baseName and implement are copied on.
const appShape = p => ({ ...p, targetSets: p.sets ?? null, targetRepMin: p.repMin ?? null, targetRepMax: p.repMax ?? null, tracking: "weighted", key: p.baseName ?? p.name });
function programWithBoxSquat() {
  const t = L.training(L.freshStore(), "hero");
  PM.buildFromAnswers(t, answers, NOW);
  const p = t.customProgram;
  for (let di = 0; di < p.days.length; di++) {
    const ex = PM.dayPlan(p, di, 1).find(e => e.baseName === PM.BOX_LIFT);
    if (ex) return { p, ex: appShape(ex) };
  }
  return { p, ex: null };
}

test("box squat estimate is the back squat estimate × BOX_FACTOR, rounded to loadable", () => {
  const back = PM.estimateLoad(PM.BACK_LIFT, profile, answers, 5, 2, "lb", "barbell");
  assert.ok(back > 0);
  assert.equal(PM.estimateLoad(PM.BOX_LIFT, profile, answers, 5, 2, "lb", "barbell"), roundToLoadable(back * PM.BOX_FACTOR, "lb", "barbell"));
});

test("a programmed box squat with no history is 90% of the back squat it is equivalent to, and says so", () => {
  const { p, ex } = programWithBoxSquat();
  assert.ok(ex, "the generated program includes barbell box squats");
  const reps = ex.targetRepMin;
  assert.ok(reps > 0, "the box squat has a planned rep range");
  const rx = PM.prescribeSets(ex, p, { week: 1 }, { sessions: [], profile, now: NOW });
  const expected = roundToLoadable(PM.seedLoad(PM.BACK_LIFT, profile, reps, 2) * PM.BOX_FACTOR, "lb", "barbell");
  assert.equal(Math.max(...rx.sets.map(s => s.weight)), expected);
  assert.match(rx.note, /as hard as \d+(\.\d)? lb back squat/);
  assert.ok(rx.sets.every(s => s.reps === reps), "box sets keep the planned rep target");
  assert.ok(rx.note.startsWith(`Box squats: ${rx.sets[0].reps} reps `), "the note states the reps the rows prescribe");
});

test("a logged box squat counts as a back squat at weight / BOX_FACTOR for the next prescription", () => {
  const { p, ex } = programWithBoxSquat();
  const sessions = [{ id: "s1", date: "2026-12-03T12:00:00Z", exercises: [{ name: "Barbell Box Squats", tracking: "weighted",
    sets: [{ reps: 5, weight: 200, rir: 2, completed: true }, { reps: 5, weight: 200, rir: 2, completed: true }] }] }];
  const rx = PM.prescribeSets(ex, p, { week: 1 }, { sessions, profile, now: NOW });
  const top = Math.max(...rx.sets.map(s => s.weight));
  // The note's back-squat figure is what the box load is computed from: box = roundToLoadable(X × 0.9). A 200 lb box is a 222 lb back-squat equivalent, so X should be in that neighbourhood.
  const x = Number(/as hard as (\d+(?:\.\d)?) lb back squat/.exec(rx.note)?.[1]);
  assert.ok(x >= 180 && x <= 240, `back-squat figure ${x} should be near the 222 lb equivalent`);
  // The logged 5s fall under the planned range, so regulation drops a step below the 200 lb equivalent.
  assert.equal(top, roundToLoadable(x * PM.BOX_FACTOR, "lb", "barbell") - 5);
  assert.ok(rx.note.includes(`Box squats: ${rx.sets[0].reps} reps `));
});

test("box squat history is not mixed into the back squat when the same session also has a back squat", () => {
  const { p, ex } = programWithBoxSquat();
  const both = [{ id: "s1", date: "2026-12-03T12:00:00Z", exercises: [
    { name: "Back Squats", tracking: "weighted", sets: [{ reps: 5, weight: 225, rir: 2, completed: true }] },
    { name: "Barbell Box Squats", tracking: "weighted", sets: [{ reps: 5, weight: 100, rir: 2, completed: true }] }] }];
  const rx = PM.prescribeSets(ex, p, { week: 1 }, { sessions: both, profile, now: NOW });
  // The back-squat figure in the note comes from the mapped history only. The 100 lb box set would give ~111 lb if it were used.
  const x = Number(/as hard as (\d+(?:\.\d)?) lb back squat/.exec(rx.note)?.[1]);
  assert.ok(x >= 180, `back-squat figure ${x} must come from the 225 lb back squat, not the 100 lb box set`);
});
