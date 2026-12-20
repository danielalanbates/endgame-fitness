// rolling.test.mjs — days-on / days-off programs follow what was done, not the calendar (rolling.mjs), and breaks are handled (away.mjs).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as PM from "../program-model.mjs";
import * as PG from "../program-generator.mjs";
import * as P from "../plan-text.mjs";
import * as RL from "../rolling.mjs";
import * as AW from "../away.mjs";

const DAY = 864e5, at = (m, d, h = 12) => new Date(2026, m - 1, d, h).getTime();
function rollingPlayer(on = 4, off = 1, now = at(12, 13)) {
  const t = { sessions: [] };
  PM.buildFromAnswers(t, { ...PG.defaultAnswers(), scheduleMode: "rolling", daysOn: on, daysOff: off, sessionsPerDay: 2 }, now);
  return t;
}
const mains = t => RL.mainDays(t);
const log = (t, k, when) => { const w = mains(t)[k - 1].w; t.sessions.push({ id: `s${t.sessions.length}`, date: new Date(when).toISOString(), programName: w.workoutType, dayIndex: w.dayIndex }); };

test("the schedule reads as Day 1..N main sessions, with extras left out", () => {
  const t = rollingPlayer();
  assert.deepEqual(mains(t).map(m => m.k), [1, 2, 3, 4]);
  assert.ok(t.schedule.length > 4, "two sessions a day adds extra entries");
  assert.ok(mains(t).every(m => !t.customProgram.days[m.w.dayIndex].session));
  assert.equal(RL.rollingState({ ...t, scheduleMode: "weekly" }, at(12, 14)), null, "weekly programs are not touched");
});

test("Day 1 and Day 2 done: today is Day 3, both stay ticked, and a rebuild does not send you back to Day 1", () => {
  const t = rollingPlayer(4, 1, at(12, 12));
  log(t, 1, at(12, 13)); log(t, 2, at(12, 14, 17));
  const now = at(12, 15, 9), r = RL.rollingState(t, now);
  assert.equal(r.k, 3); assert.equal(r.rest, false); assert.equal(r.missed, 0);
  assert.deepEqual([...r.lapDone], [1, 2]);
  assert.equal(P.todaysWorkout(t, new Date(now)).dayOfWeek, "Day 3");
  // a release that rebuilds the program (continue the mesocycle) used to reset the cycle start to today and Day 1
  const start = t.rollingStartDay;
  t.programModel = 0;
  PM.ensureProgram(t, { onboarded: true }, now);
  assert.equal(t.rollingStartDay, start, "the cycle start survives a rebuild");
  assert.equal(P.todaysWorkout(t, new Date(now)).dayOfWeek, "Day 3");
  assert.equal(PM.dayDoneThisWeek(t, RL.rollingState(t, now).lapStartMs, { label: mains(t)[0].w.workoutType, weekday: "Day 1", dayIndex: mains(t)[0].w.dayIndex }), true, "Day 1 reads as done on the Program page");
});

test("a session saved with its day number keeps its place even if a rebuild renames the days", () => {
  const t = rollingPlayer();
  const w = mains(t)[0].w;
  t.sessions.push({ id: "r1", date: new Date(at(12, 13)).toISOString(), programName: "A name this program no longer has", dayIndex: 99, rollDay: 1 });
  t.sessions.push({ id: "r2", date: new Date(at(12, 14)).toISOString(), programName: w.workoutType, dayIndex: w.dayIndex, rollDay: 2 });
  const r = RL.rollingState(t, at(12, 15));
  assert.equal(r.k, 3); assert.deepEqual([...r.lapDone], [1, 2]);
});

test("a second session of the day never moves the cycle", () => {
  const t = rollingPlayer();
  log(t, 1, at(12, 13));
  t.sessions.push({ id: "x", date: new Date(at(12, 13, 18)).toISOString(), programName: "Afternoon · Zone 2 Cardio", dayIndex: 1 });
  const r = RL.rollingState(t, at(12, 14));
  assert.equal(r.k, 2); assert.deepEqual([...r.lapDone], [1]);
});

test("missed days: the plan waits, says how long, and a skip moves it on", () => {
  const t = rollingPlayer();
  log(t, 1, at(12, 10));
  let r = RL.rollingState(t, at(12, 14));
  assert.equal(r.k, 2); assert.equal(r.missed, 3, "three whole days waiting");
  assert.equal(RL.skipDay(t, at(12, 14, 8)), 2);
  r = RL.rollingState(t, at(12, 14, 9));
  assert.equal(r.k, 3); assert.equal(r.missed, 0); assert.equal(r.last.skipped, true);
  assert.equal(RL.skipDay(t, at(12, 14, 10)), 3, "skipping again moves on again");
  assert.equal(RL.rollingState(t, at(12, 14, 11)).k, 4);
  assert.equal(RL.rollingState({ ...t, sessions: [] , rollSkips: undefined }, at(12, 14)).missed, 0, "nothing is missed before the first workout");
});

test("trained today: today's page stays on the day just done; the next day opens tomorrow", () => {
  const t = rollingPlayer();
  log(t, 1, at(12, 13, 8));
  let r = RL.rollingState(t, at(12, 13, 20));
  assert.equal(r.trainedToday, true); assert.equal(r.k, 1);
  assert.equal(RL.skipDay(t, at(12, 13, 21)), null, "nothing to skip when today is already trained");
  r = RL.rollingState(t, at(12, 14, 7));
  assert.equal(r.k, 2); assert.equal(r.trainedToday, false);
});

test("finishing the cycle: the off days are rest, the ticks stay until the new cycle starts", () => {
  const t = rollingPlayer(2, 2);
  log(t, 1, at(12, 1)); log(t, 2, at(12, 2));
  let r = RL.rollingState(t, at(12, 3));
  assert.equal(r.rest, true); assert.equal(r.k, null); assert.equal(P.todaysWorkout(t, new Date(at(12, 3))), null);
  assert.deepEqual([...r.lapDone], [1, 2]); assert.equal(r.next, 1);
  r = RL.rollingState(t, at(12, 4));
  assert.equal(r.rest, true, "two off days");
  r = RL.rollingState(t, at(12, 5));
  assert.equal(r.rest, false); assert.equal(r.k, 1); assert.equal(r.lapDone.size, 0, "a new cycle starts with nothing ticked"); assert.equal(r.missed, 0);
  r = RL.rollingState(t, at(12, 8));
  assert.equal(r.k, 1); assert.equal(r.missed, 3, "Day 1 has been waiting since the 5th");
});

test("ordinary calendar behaviour is kept when the schedule is not a generated Day 1..N list", () => {
  const sched = ["A", "B", "C"].map(w => ({ workoutType: w, dayOfWeek: "", exercises: [] }));
  const state = { schedule: sched, scheduleMode: "rolling", cycleDaysOn: 3, cycleDaysOff: 1, cycleStartDay: new Date(2026, 10, 16).getTime() };
  assert.equal(RL.rollingState(state, at(11, 17)), null);
});

test("layoff trim: nothing under 8 days, then lighter and lighter", () => {
  assert.equal(AW.layoffTrim(7), null);
  assert.deepEqual([8, 14, 28, 56].map(d => [AW.layoffTrim(d).factor, AW.layoffTrim(d).rirAdd]), [[0.95, 0], [0.9, 1], [0.85, 1], [0.8, 1]]);
  assert.match(AW.layoffTrim(20).text, /20 days since your last workout/);
});

test("days away ignore recovery and steps sessions", () => {
  const sessions = [{ date: new Date(at(12, 1)).toISOString(), programName: "Full Body Strength A" }, { date: new Date(at(12, 9)).toISOString(), programName: "Recovery Session" }, { date: new Date(at(12, 10)).toISOString(), programName: "Steps Walk" }];
  assert.equal(AW.daysAway(sessions, at(12, 14)), 13);
  assert.equal(AW.daysAway([], at(12, 14)), null);
});

test("weeks with no workout slide the mesocycle later, once, and the program restarts the count after a new workout", () => {
  const t = rollingPlayer(4, 1, at(11, 2));
  const w0 = PM.mesoPosition(t, at(11, 2));
  log(t, 1, at(11, 3));
  assert.equal(AW.settleAway(t, at(11, 4)), 0, "no empty weeks yet");
  const early = PM.mesoPosition(t, at(11, 23)).week;
  assert.equal(AW.settleAway(t, at(11, 23)), 2, "two empty weeks (9th and 16th) before this one");
  assert.equal(early, 4, "without the slide, the calendar would say week 4");
  assert.equal(PM.mesoPosition(t, at(11, 23)).week, w0.week + 1, "with it: week 2, the next week you actually train");
  assert.equal(AW.settleAway(t, at(11, 23)), 0, "calling again changes nothing");
  assert.equal(AW.settleAway(t, at(11, 24)), 0);
  assert.equal(AW.settleAway(t, at(11, 30)), 1, "another empty week adds one more, not three");
  log(t, 2, at(11, 30, 18));
  assert.equal(AW.settleAway(t, at(11, 30, 19)), 0);
  assert.equal(PM.mesoPosition(t, at(11, 30)).week, w0.week + 1);
  assert.equal(AW.settleAway(t, at(12, 7)), 0, "the week right after a workout is not an empty week");
  assert.equal(PM.mesoPosition(t, at(12, 7)).week, w0.week + 2);
});

test("a player with no workouts yet is never slid", () => {
  const t = rollingPlayer();
  assert.equal(AW.settleAway(t, at(12, 28)), 0);
});

test("a manual workout is stamped with today's open day", () => {
  const t = rollingPlayer(4, 1, at(12, 12));
  const tag = RL.manualDayTag(t, at(12, 13));
  assert.equal(tag.rollDay, 1, "first open day");
  assert.equal(tag.dayIndex, mains(t)[0].w.dayIndex);
  // a manual session carrying the stamp counts for the day even under another name
  const manual = { id: "m", date: new Date(at(12, 13)).toISOString(), programName: "Workout", dayIndex: tag.dayIndex, rollDay: tag.rollDay };
  t.sessions.push(manual);
  const r = RL.rollingState(t, at(12, 13, 18));
  assert.deepEqual([...r.lapDone], [1], "lap credit via rollDay");
  assert.equal(RL.matchesScheduledDay(manual, mains(t)[0].w.workoutType, mains(t)[0].w.dayIndex, new Date(at(12, 13)).toDateString()), true);
});

test("manualDayTag finds nothing on a rest day and skips finished days (weekly)", () => {
  const sunday = { scheduleMode: "weekly", schedule: [{ dayIndex: 0, dayOfWeek: "Sunday", workoutType: "Easy Run" }], sessions: [] };
  const tag = RL.manualDayTag(sunday, at(12, 13));
  assert.deepEqual(tag, { dayIndex: 0, rollDay: null });
  sunday.sessions.push({ id: "s", date: new Date(at(12, 13)).toISOString(), programName: "Easy Run", dayIndex: 0 });
  assert.equal(RL.manualDayTag(sunday, at(12, 13)), null, "day already done");
  const monday = { scheduleMode: "weekly", schedule: [{ dayIndex: 0, dayOfWeek: "Monday", workoutType: "Easy Run" }], sessions: [] };
  assert.equal(RL.manualDayTag(monday, at(12, 13)), null, "nothing scheduled Sunday");
  assert.equal(RL.matchesScheduledDay({ date: new Date(at(12, 12)).toISOString(), programName: "Workout", dayIndex: 0 }, "Easy Run", 0, new Date(at(12, 13)).toDateString()), false, "yesterday does not count");
});
