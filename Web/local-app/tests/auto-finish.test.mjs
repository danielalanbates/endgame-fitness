// auto-finish.test.mjs — every exercise done or skipped finishes the workout and lines up the next one (auto-finish.mjs); timer sounds default on.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as PM from "../program-model.mjs";
import * as PG from "../program-generator.mjs";
import * as RL from "../rolling.mjs";
import * as AF from "../auto-finish.mjs";
import { soundOn } from "../sound.mjs";

const set = completed => ({ reps: 5, weight: 100, completed });
const ex = (name, ...done) => ({ name, sets: done.map(set) });

test("an exercise is resolved when skipped or every set is done; folding a card is not finishing it", () => {
  assert.equal(AF.isResolved(ex("Squat", true, true)), true);
  assert.equal(AF.isResolved(ex("Squat", true, false)), false);
  assert.equal(AF.isResolved({ ...ex("Squat", false, false), skipped: true }), true);
  assert.equal(AF.isResolved({ ...ex("Squat", false, false), closed: true }), false, "closed (folded) but not done");
  assert.equal(AF.isResolved({ name: "Empty", sets: [] }), true, "nothing to do on it");
});

test("a Tabata or AMRAP counts once it is logged, even when fewer sets than planned were done", () => {
  assert.equal(AF.isResolved({ ...ex("Tabata: Burpees", true, true, true, false, false, false, false, false), protocol: "tabata" }), true, "stopped after three rounds and logged");
  assert.equal(AF.isResolved({ ...ex("Tabata: Burpees", false, false), protocol: "tabata" }), false);
  assert.equal(AF.isResolved({ ...ex("AMRAP 5", false, true), protocol: "amrap" }), true);
  assert.equal(AF.isResolved({ ...ex("AMRAP 5", false), protocol: "amrap" }), false);
});

test("the workout is resolved when every exercise is done or skipped and something was really done", () => {
  assert.equal(AF.workoutResolved({ exercises: [ex("A", true), { ...ex("B", false), skipped: true }] }), true, "done + skipped");
  assert.equal(AF.workoutResolved({ exercises: [ex("A", true), ex("B", true, false)] }), false, "one set still open");
  assert.equal(AF.workoutResolved({ exercises: [{ ...ex("A", false), skipped: true }, { ...ex("B", false), skipped: true }] }), false, "all skipped: nothing to save");
  assert.equal(AF.workoutResolved({ exercises: [] }), false);
  assert.equal(AF.workoutResolved(null), false);
});

test("weekly program: the next workout is the next entry of the schedule, wrapping round", () => {
  const t = { scheduleMode: "weekly", schedule: [{ dayIndex: 0, workoutType: "Upper A", dayOfWeek: "Monday" }, { dayIndex: 1, workoutType: "Lower A", dayOfWeek: "Tuesday" }, { dayIndex: 3, workoutType: "Upper B", dayOfWeek: "Thursday" }], sessions: [] };
  const n = AF.nextWorkout(t, { dayIndex: 1, programName: "Lower A" });
  assert.deepEqual([n.index, n.label], [2, "Thursday · Upper B"]);
  assert.equal(AF.nextWorkout(t, { dayIndex: 3, programName: "Upper B" }).index, 0, "wraps to the first");
  assert.equal(AF.nextWorkout(t, { dayIndex: null, programName: "Empty Workout" }), null, "an unscheduled workout moves nothing");
  assert.equal(AF.nextWorkout({ schedule: [] }, { dayIndex: 0 }), null);
});

test("days on / days off: the next workout is the next day of the cycle", () => {
  const DAY = 864e5, at = (m, d, h = 12) => new Date(2026, m - 1, d, h).getTime();
  const t = { sessions: [] };
  PM.buildFromAnswers(t, { ...PG.defaultAnswers(), scheduleMode: "rolling", daysOn: 4, daysOff: 1 }, at(12, 12));
  const mains = RL.mainDays(t), w1 = mains[0].w;
  const ses = { id: "s0", date: new Date(at(12, 13)).toISOString(), programName: w1.workoutType, dayIndex: w1.dayIndex };
  t.sessions.push(ses);
  const n = AF.nextWorkout(t, ses, at(12, 13, 18));
  assert.equal(n.workout, mains[1].w, "Day 2 follows Day 1");
  assert.equal(n.index, t.schedule.indexOf(mains[1].w));
  assert.match(n.label, /^Day 2 · /);
});

test("timer sounds are on unless switched off: a saved profile with no value is not silent", () => {
  assert.equal(soundOn({}), true);
  assert.equal(soundOn({ restSound: true }), true);
  assert.equal(soundOn({ restSound: false }), false);
  assert.equal(soundOn(undefined), true);
});
