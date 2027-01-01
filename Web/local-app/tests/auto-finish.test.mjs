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

test("unticked warm-ups and ramp sets do not block auto-finish; the plan is what counts", () => {
  const warm = { name: "Warm-up: Ramp-up Sets for Squat", kind: "warmup", ramp: true, sets: [set(false), set(false)] };
  assert.equal(AF.workoutResolved({ exercises: [ex("Squat", true, true), warm] }), true, "all planned sets done, warm-up untouched");
  assert.equal(AF.workoutResolved({ exercises: [ex("Squat", true, false), warm] }), false, "a planned set still open still blocks it");
  assert.equal(AF.isResolved(warm), true, "an unticked warm-up is not owed work");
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
  const second = t.schedule.find(w => w !== w1 && RL.dayKeyOf(w) === RL.dayKeyOf(w1));
  if (second) {
    const n = AF.nextWorkout(t, ses, at(12, 13, 18));
    assert.equal(n.workout, second, "Day 1's second session comes before Day 2 (Daniel, 2026-12-19)");
    assert.equal(n.index, t.schedule.indexOf(second));
    t.sessions.push({ id: "s1", date: new Date(at(12, 13, 19)).toISOString(), programName: second.workoutType, dayIndex: second.dayIndex });
  }
  const n = AF.nextWorkout(t, t.sessions.at(-1), at(12, 13, 20));
  assert.equal(n.workout, mains[1].w, "Day 2 follows once Day 1 is fully done");
  assert.equal(n.index, t.schedule.indexOf(mains[1].w));
  assert.match(n.label, /^Day 2 · /);
});

test("weekly program: finishing workout 1 of a two-session day lines up workout 2, not the next day", () => {
  const t = { scheduleMode: "weekly", schedule: [
    { dayIndex: 0, workoutType: "Full Body A", dayOfWeek: "Monday" },
    { dayIndex: 0, workoutType: "Conditioning", dayOfWeek: "Monday" },
    { dayIndex: 1, workoutType: "Full Body B", dayOfWeek: "Tuesday" }], sessions: [] };
  const first = { id: "s1", date: new Date().toISOString(), programName: "Full Body A", dayIndex: 0 };
  t.sessions.push(first);
  const n = AF.nextWorkout(t, first);
  assert.equal(n.index, 1, "Monday's second session is next");
  assert.equal(n.workout.workoutType, "Conditioning");
  const doneBoth = { id: "s2", date: new Date().toISOString(), programName: "Conditioning", dayIndex: 0 };
  t.sessions.push(doneBoth);
  assert.equal(AF.nextWorkout(t, doneBoth).index, 2, "then Tuesday — never back to the finished session");
});

test("timer sounds are on unless switched off: a saved profile with no value is not silent", () => {
  assert.equal(soundOn({}), true);
  assert.equal(soundOn({ restSound: true }), true);
  assert.equal(soundOn({ restSound: false }), false);
  assert.equal(soundOn(undefined), true);
});
