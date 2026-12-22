// limiter-rename.test.mjs — the limiter log ("what gave out first") recommends a fix once, the next time the
// lift is programmed; and the Romanian deadlift is shown as the stiff-legged deadlift without breaking history.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as PM from "../program-model.mjs";
import { keysFor, lastLimiter, lastPerformance } from "../tools.mjs";

const profile = { benchPress5RM: 185, squat5RM: 225, deadlift5RM: 275 };
const program = { answers: { sex: "male" }, primaryGoal: "Build Muscle", experience: "Intermediate", meso: { loadingWeeks: 6 } };
const ex = overrides => ({ name: "Barbell Bench Press", baseName: "Barbell Bench Press", key: "k1", implement: "barbell",
  tracking: "weighted", targetSets: 3, targetRepMin: 8, targetRepMax: 12, primaryMuscles: ["Chest"], sets: [], ...overrides });
const session = (key, sets, extra = {}) => ({ id: "s1", date: "2026-12-18T12:00:00Z",
  exercises: [{ name: "Barbell Bench Press", key, sets, ...extra }] });
const done = (reps, weight) => ({ reps, weight, completed: true });

test("renamed lifts display under the new name", () => {
  assert.equal(PM.displayName("Romanian Deadlifts", "barbell"), "Barbell Stiff-Legged Deadlifts");
  assert.equal(PM.displayName("Dumbbell Romanian Deadlifts", "dumbbell"), "Dumbbell Stiff-Legged Deadlifts");
  assert.equal(PM.displayName("Barbell Bench Press", "barbell"), "Barbell Bench Press");
});

test("history keys survive the rename", () => {
  assert.deepEqual(keysFor("barbell stiff legged deadlift"), ["barbell stiff legged deadlift", "barbell romanian deadlift"]);
  const sessions = [session("barbell romanian deadlift", [done(10, 125)])];
  assert.equal(lastPerformance("barbell stiff legged deadlift", sessions).sets[0].weight, 125);
});

test("the newest session's limiter wins; a fresh log without one clears the old", () => {
  const old = session("k1", [done(8, 100)], { limiter: "forearms" });
  old.date = "2026-12-10T12:00:00Z";
  const fresh = session("k1", [done(8, 100)]);
  assert.deepEqual(lastLimiter("k1", [old, fresh]), null);
  assert.deepEqual(lastLimiter("k1", [old]), { muscle: "forearms" });
});

test("a non-target limiter adds the fix to the next programming, never at log time", () => {
  const sessions = [session("k1", [done(8, 100)], { limiter: "forearms" })];
  const rx = PM.prescribeSets(ex(), program, null, { sessions, profile, unit: "lb" });
  assert.match(rx.note, /Your forearms gave out first last time: bring lifting straps\./);
});

test("a limiter on the target muscle records without a tip", () => {
  const sessions = [session("k1", [done(8, 100)], { limiter: "Chest" })];
  const rx = PM.prescribeSets(ex(), program, null, { sessions, profile, unit: "lb" });
  assert.doesNotMatch(rx.note || "", /gave out first/);
});

test("no limiter logged means no tip", () => {
  const sessions = [session("k1", [done(8, 100)])];
  const rx = PM.prescribeSets(ex(), program, null, { sessions, profile, unit: "lb" });
  assert.doesNotMatch(rx.note || "", /gave out first/);
});
