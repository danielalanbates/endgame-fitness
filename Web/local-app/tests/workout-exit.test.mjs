// workout-exit.test.mjs — a workout in progress can always be stopped: Close asks how to end it, and Finish with nothing logged offers
// to end it. Built from Daniel's report on 2026-12-16: "there's no way to stop a workout in progress. pressing close and finish both
// don't work". Until 7.42.0 Close only hid the workout and Finish with nothing ticked did the same, so "Workout in progress" never went.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as WX from "../workout-exit.mjs";
import * as PM from "../program-model.mjs";
import * as PG from "../program-generator.mjs";
import * as RL from "../rolling.mjs";
import * as L from "../local-game.mjs";

const src = f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const set = done => ({ reps: 8, weight: 100, completed: done });
const workout = (...ex) => ({ id: "w1", name: "Full Body Strength A", startedAt: Date.now(), exercises: ex });
const ex = (name, ...sets) => ({ id: name, name, sets });

test("nothing logged: the choice is End workout or Keep going, never a silent 'kept open' or Close", () => {
  const a = workout(ex("Back Squat", set(false), set(false)));
  const x = WX.exitChoices(a, "finish");
  assert.equal(x.done, 0);
  assert.deepEqual(x.choices.map(c => c.act), ["endWorkoutDiscard", "closeSheet"], "ending is the first, main choice");
  assert.equal(x.choices[0].label, "End workout"); assert.equal(x.choices[0].kind, "primary");
  assert.equal(x.choices[1].label, "Keep going");
  assert.deepEqual(WX.exitChoices(a, "close").choices.map(c => c.act), ["endWorkoutDiscard", "closeSheet"], "no Close / Keep it for later option remains");
  assert.equal(WX.exitChoices(a, "close").choices[1].label, "Keep going");
});

test("sets logged: Finish and save comes first, ending without saving says what it deletes, and no Close option appears", () => {
  const a = workout(ex("Back Squat", set(true), set(true), set(false)), ex("Plank", set(false)));
  const x = WX.exitChoices(a, "close");
  assert.equal(x.done, 2);
  assert.deepEqual(x.choices.map(c => c.act), ["endWorkoutSave", "endWorkoutDiscard", "closeSheet"]);
  assert.match(x.choices[0].label, /save 2 sets/);
  assert.match(x.choices[1].label, /deletes 2 sets/); assert.equal(x.choices[1].kind, "danger");
  assert.equal(WX.setsOpen(a), 2);
  assert.equal(WX.setsOpen(workout({ ...ex("Row", set(false)), skipped: true })), 0, "a skipped exercise is not a leftover");
});

test("ending without saving clears only the workout in progress: saved workouts, the cycle and XP stay", () => {
  const store = L.freshStore(), p = L.addPlayer(store, { name: "Daniel" }), t = L.training(store, p.id), g = L.game(store, p.id);
  g.onboarded = true;
  PM.buildFromAnswers(t, { ...PG.defaultAnswers(), scheduleMode: "rolling", daysOn: 4, daysOff: 1, sessionsPerDay: 2 }, Date.now() - 5 * 864e5);
  const main = RL.mainDays(t).map(m => m.w);
  t.sessions.push({ id: "d1", date: new Date(Date.now() - 864e5).toISOString(), programName: main[0].workoutType, dayIndex: main[0].dayIndex, rollDay: 1, completed: true,
    exercises: [{ id: "e", name: "Back Squat", key: "back squat", tracking: "weight", sets: [{ reps: 5, weight: 135, completed: true }] }] });
  g.xp = 1234;
  const before = { sessions: JSON.stringify(t.sessions), roll: RL.rollingState(t)?.k, xp: g.xp };
  t.active = workout(ex("Goblet Squat", set(true), set(false)));
  assert.equal(WX.endWithoutSaving(t), 1, "says how many logged sets were dropped");
  assert.equal(t.active, null);
  assert.equal(JSON.stringify(t.sessions), before.sessions);
  assert.equal(RL.rollingState(t)?.k, before.roll, "still on the same day of the cycle");
  assert.equal(g.xp, before.xp);
  assert.equal(WX.endWithoutSaving(t), -1, "nothing to end");
});

test("the workout header has no Close button; Finish and End open the choice", () => {
  const v = src("views-train.mjs");
  const head = v.slice(v.indexOf("function activeWorkout("), v.indexOf("</header>", v.indexOf("function activeWorkout(")));
  assert.doesNotMatch(head, /data-act="closeWorkout"/, "Close button removed from the workout header");
  const finish = v.slice(v.indexOf("\n  finishWorkout() {"), v.indexOf("\n  finishWorkoutNow() {"));
  assert.match(finish, /if \(!done\) return openSheet\("endWorkout", \{ from: "finish" \}\)/, "Finish with nothing logged offers to end it");
  assert.doesNotMatch(finish, /workoutClosed = true/);
  for (const act of ["endWorkoutSave", "endWorkoutDiscard", "endWorkoutAsk"]) assert.match(v, new RegExp(`\\n {2}${act}\\(`), `${act} action exists`);
  assert.match(v, /s\.name === "endWorkout"/, "the choice is drawn");
  // "Workout in progress" can be ended from the Workouts page and the dashboard, without resuming first
  assert.match(v, /data-act="endWorkoutAsk">End<\/button><button class="btn primary" data-act="resumeWorkout">/);
  // 8.15.0: the dashboard's banner became Home's Today card, drawn by today-card.mjs
  assert.match(src("today-card.mjs"), /data-act="endWorkoutAsk">End<\/button><button class="btn primary" data-act="resumeWorkout">/);
  assert.match(src("app.mjs"), /todayCardHtml\(todayModel\(/);
});

test("ending with nothing logged forgets today's check-in answers, so the next start asks again (Daniel, 2026-12-18)", () => {
  const today = new Date().toISOString().slice(0, 10);
  const empty = (dc) => ({ dayCheckin: dc, sessions: [], active: workout(ex("Goblet Squat", set(false))) });
  const answered = { day: today, pre: { energy: 3 } };
  let t = empty(answered);
  assert.equal(WX.endWithoutSaving(t), 0);
  assert.equal(t.dayCheckin, undefined, "answers that never made it into a workout are forgotten");
  t = empty({ day: today, skipped: true });
  WX.endWithoutSaving(t);
  assert.equal(t.dayCheckin, undefined, "a skip that led nowhere is forgotten too");
  t = empty(answered);
  t.active.exercises[0].sets[0].completed = true;
  WX.endWithoutSaving(t);
  assert.deepEqual(t.dayCheckin, answered, "logged sets keep the answers: the workout used them");
  t = empty(answered);
  t.sessions = [{ id: "s1", date: new Date().toISOString(), checkin: { pre: { energy: 4 } } }];
  WX.endWithoutSaving(t);
  assert.deepEqual(t.dayCheckin, answered, "an earlier finished session today still supplies answers");
});

test("the ⋯-menu discard uses the same end-without-saving path, so an empty discard there forgets the check-in too", () => {
  const v = src("views-train.mjs");
  const body = v.slice(v.indexOf("\n  discardWorkout() {"), v.indexOf("\n  finishWorkout() {"));
  assert.match(body, /WX\.endWithoutSaving\(T\(\)\)/, "same forgetting of an empty check-in");
  assert.doesNotMatch(body, /active = null/, "no inline nulling that would bypass it");
});

test("ending without saving stops every running timer and keeps saved progress (the action itself)", () => {
  const v = src("views-train.mjs");
  const body = v.slice(v.indexOf("\n  endWorkoutDiscard() {"), v.indexOf("\n  resumeWorkout()"));
  for (const bit of ["cancelAutoFinish()", "stopRest()", "ui.stopWork?.()", "ui.tabata = null", "WX.endWithoutSaving(t)", "persist()"]) assert.ok(body.includes(bit), bit);
  assert.doesNotMatch(body, /sessions/, "never touches saved workouts");
});
