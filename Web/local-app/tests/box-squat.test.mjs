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

test("a programmed box squat with no history is 90% of the back squat it is equivalent to", () => {
  const { p, ex } = programWithBoxSquat();
  assert.ok(ex, "the generated program includes barbell box squats");
  const reps = ex.targetRepMin;
  assert.ok(reps > 0, "the box squat has a planned rep range");
  const rx = PM.prescribeSets(ex, p, { week: 1 }, { sessions: [], profile, now: NOW });
  const expected = roundToLoadable(PM.seedLoad(PM.BACK_LIFT, profile, reps, 2) * PM.BOX_FACTOR, "lb", "barbell");
  assert.equal(Math.max(...rx.sets.map(s => s.weight)), expected);
  assert.ok(rx.sets.every(s => s.reps === reps), "box sets keep the planned rep target");
});

test("a logged box squat counts as a back squat at weight / BOX_FACTOR for the next prescription", () => {
  const { p, ex } = programWithBoxSquat();
  const sessions = [{ id: "s1", date: "2026-12-03T12:00:00Z", exercises: [{ name: "Barbell Box Squats", tracking: "weighted",
    sets: [{ reps: 5, weight: 200, rir: 2, completed: true }, { reps: 5, weight: 200, rir: 2, completed: true }] }] }];
  const rx = PM.prescribeSets(ex, p, { week: 1 }, { sessions, profile, now: NOW });
  const top = Math.max(...rx.sets.map(s => s.weight));
  // A 200 lb box squat is a 222 lb back squat (200 / 0.9). The logged 5s fall under the planned range, so the next weight stays under 200.
  assert.ok(top >= 160 && top < 200, `${top} lb is worked out from the box squat history`);
});

test("box squat history is not mixed into the back squat when the same session also has a back squat", () => {
  const { p, ex } = programWithBoxSquat();
  const both = [{ id: "s1", date: "2026-12-03T12:00:00Z", exercises: [
    { name: "Back Squats", tracking: "weighted", sets: [{ reps: 5, weight: 225, rir: 2, completed: true }] },
    { name: "Barbell Box Squats", tracking: "weighted", sets: Array.from({ length: 4 }, () => ({ reps: 8, weight: 100, rir: 2, completed: true })) }] }];
  const rx = PM.prescribeSets(ex, p, { week: 1 }, { sessions: both, profile, now: NOW });
  // The 100 lb box set would give about 85 lb if it were used; the 225 lb back squat gives far more.
  assert.ok(Math.max(...rx.sets.map(x => x.weight)) >= 150, "worked out from the 225 lb back squat, not the 100 lb box set");
});
