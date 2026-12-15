// workout-polish.test.mjs — 7.31.0: the labelled volume chart, the done / partly / missed calendar, ramp-up sets with weights,
// box height and assisted-help setup, and pain in the middle of a workout.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as CH from "../charts.mjs";
import * as CAL from "../calendar.mjs";
import * as SU from "../setup.mjs";
import * as RP from "../ramp.mjs";
import * as PS from "../pain-skip.mjs";
import * as PM from "../program-model.mjs";
import * as PG from "../program-generator.mjs";
import * as C from "../celebrate.mjs";

const DAY = 864e5, NOON = h => h * 3600e3;
const day0 = Date.UTC(2026, 11, 1, 12); // 1 Dec 2026, midday UTC

// ---------- the volume chart ----------
test("axis ticks are round numbers that cover the data", () => {
  assert.deepEqual(CH.niceTicks(12400).ticks, [0, 5000, 10000, 15000]);
  assert.deepEqual(CH.niceTicks(87).ticks, [0, 25, 50, 75, 100]);
  assert.deepEqual(CH.niceTicks(0).ticks, [0, 1], "nothing yet still draws an axis");
  assert.ok(CH.niceTicks(48350).top >= 48350);
  assert.equal(CH.compact(12400), "12.4k"); assert.equal(CH.compact(950), "950"); assert.equal(CH.compact(1250000), "1.25M"); assert.equal(CH.compact(0), "0");
});
test("x labels never crowd: all of a few, about six of many, always the last", () => {
  assert.deepEqual(CH.labelIndexes(4), [0, 1, 2, 3]);
  const many = CH.labelIndexes(12); assert.ok(many.length <= 7 && many[0] === 0 && many.at(-1) === 11, many.join());
  assert.deepEqual(CH.labelIndexes(0), []);
});
test("the volume chart names both axes, labels the numbers and the dates, and is empty with fewer than two workouts", () => {
  const pts = [{ value: 8000, label: "Dec 1" }, { value: 12400, label: "Dec 3" }, { value: 9100, label: "Dec 5" }];
  const svg = CH.lineChart(pts, { unit: "lb", yTitle: "Volume (lb)", xTitle: "Workout date" });
  for (const want of ["Volume (lb)", "Workout date", "Dec 1", "Dec 3", "Dec 5", ">0<", ">5k<", ">10k<", ">15k<", "ch-axis", "ch-grid"]) assert.ok(svg.includes(want), `chart has ${want}`);
  assert.equal(svg.match(/<circle/g).length, 3);
  assert.equal(CH.lineChart([pts[0]], { unit: "lb" }), "");
  assert.ok(!CH.lineChart([{ value: 1, label: "<b>" }, { value: 2, label: "x" }], {}).includes("<b>"), "labels are escaped");
});

// ---------- the calendar ----------
const session = (daysFromStart, extra = {}) => ({ id: `s${daysFromStart}${Math.random()}`, date: new Date(day0 + daysFromStart * DAY).toISOString(), programName: "Day", exercises: [{ name: "Squat", plannedSets: 3, sets: [{ completed: true }, { completed: true }, { completed: true }] }], ...extra });
test("a finished workout is done, or partly done when planned sets were left out", () => {
  assert.equal(CAL.sessionStatus(session(0)), "done");
  assert.equal(CAL.sessionStatus(session(0, { exercises: [{ name: "Squat", plannedSets: 3, sets: [{ completed: true }] }] })), "partly", "one of three sets");
  assert.equal(CAL.sessionStatus(session(0, { plan: { sets: 10, done: 7 } })), "partly", "the count saved with the workout wins (it includes skipped exercises)");
  assert.equal(CAL.sessionStatus(session(0, { plan: { sets: 10, done: 10 } })), "done");
  assert.equal(CAL.sessionStatus(session(0, { exercises: [{ name: "Warm-up: Leg Swings", kind: "warmup", plannedSets: 2, sets: [{ completed: true }] }, { name: "Squat", plannedSets: 3, sets: [{ completed: true }, { completed: true }, { completed: true }] }] })), "done", "warm-ups are not counted");
  assert.equal(CAL.sessionStatus({ exercises: [] }), "done", "nothing planned counts as done");
});
test("planCounts counts planned sets, caps what was done, and ignores warm-ups and unplanned exercises", () => {
  const ex = [
    { planned: true, sets0: 3, sets: [{ completed: true }, { completed: true }, { completed: true }, { completed: true }] }, // 4 done of 3 planned: capped at 3
    { planned: true, sets0: 2, sets: [{ completed: false }, { completed: false }] },                                           // skipped
    { planned: true, kind: "warmup", name: "Warm-up: Easy Cardio", sets0: 1, sets: [{ completed: true }] },
    { planned: false, sets0: 3, sets: [{ completed: true }] },
  ];
  assert.deepEqual(CAL.planCounts(ex), { sets: 5, done: 3 });
  assert.equal(CAL.planCounts([{ planned: false, sets: [{}] }]), null);
});
function weeklyPlayer() {
  return { scheduleMode: "weekly", cycleStartDay: day0, schedule: [{ dayOfWeek: "Tuesday", dayIndex: 0 }, { dayOfWeek: "Thursday", dayIndex: 1 }], customProgram: { days: [{}, {}] }, sessions: [], rollSkips: [] };
}
test("weekly program: a planned weekday with nothing logged is missed, a rest day is not, today is not over yet", () => {
  const t = weeklyPlayer(); // 1 Dec 2026 is a Tuesday
  t.sessions.push(session(0), session(2, { plan: { sets: 4, done: 2 } })); // Tue done, Thu partly
  const now = day0 + 8 * DAY; // Wed 9 Dec
  const m = CAL.dayStatuses(t, day0, now, now);
  const at = n => m.get(CAL.dayKey(day0 + n * DAY));
  assert.equal(at(0)?.status, "done"); assert.equal(at(2)?.status, "partly");
  assert.equal(at(1), undefined, "Wednesday is a rest day");
  assert.equal(at(7)?.status, "missed", "Tuesday 8 Dec: nothing logged");
  assert.equal(at(8), undefined, "today is not missed yet");
  assert.match(at(2).sets, /2 of 4/);
});
test("days before the program began are never missed, and a player with no program has no missed days", () => {
  const t = weeklyPlayer(); const now = day0 + 8 * DAY;
  const m = CAL.dayStatuses(t, day0 - 30 * DAY, now, now);
  assert.equal(m.get(CAL.dayKey(day0 - 7 * DAY)), undefined);
  const none = { sessions: [session(0)], schedule: [] };
  const m2 = CAL.dayStatuses(none, day0 - 3 * DAY, day0 + 3 * DAY, day0 + 3 * DAY);
  assert.deepEqual([...m2.values()].map(v => v.status), ["done"]);
});
test("days on / days off: the plan resting on an off day is not a missed day, but a waiting workout is", () => {
  const NOW = day0 + 10 * DAY, t = { sessions: [], pain: [] };
  PM.buildFromAnswers(t, { ...PG.defaultAnswers(), scheduleMode: "rolling", daysOn: 2, daysOff: 1, daysPerWeek: 2, sessionsPerDay: 1, equipment: "Full Gym" }, day0);
  t.rollingStartDay = day0;
  const mains = (t.schedule || []).filter(w => /^Day \d+$/.test(w.dayOfWeek));
  assert.equal(mains.length, 2, "two training days in the cycle");
  t.sessions.push({ id: "a", date: new Date(day0).toISOString(), programName: mains[0].workoutType, rollDay: 1, exercises: [] }, { id: "b", date: new Date(day0 + DAY).toISOString(), programName: mains[1].workoutType, rollDay: 2, exercises: [] });
  const m = CAL.dayStatuses(t, day0, NOW, NOW), at = n => m.get(CAL.dayKey(day0 + n * DAY));
  assert.equal(at(0)?.status, "done"); assert.equal(at(1)?.status, "done");
  assert.equal(at(2), undefined, "Day 3 of the cycle is the planned rest day");
  assert.equal(at(3)?.status, "missed", "the next training day came and nothing was logged");
  assert.equal(at(4)?.status, "missed", "and it is still waiting");
  assert.equal(at(10), undefined, "today");
  // pressing Skip marks that day as skipped
  t.rollSkips = [{ k: 1, at: day0 + 3 * DAY }];
  assert.equal(CAL.dayStatuses(t, day0, NOW, NOW).get(CAL.dayKey(day0 + 3 * DAY)).skipped, true);
});
test("the legend names every colour the calendar uses", () => {
  assert.deepEqual(CAL.LEGEND.map(l => l.key), ["done", "partly", "missed", "rest"]);
  for (const l of CAL.LEGEND) assert.ok(l.label && l.means);
});

// ---------- box height and assisted help ----------
test("exercises that use a box are found by name; breathing and ordinary squats are not", () => {
  assert.equal(SU.boxKind("Barbell Box Squats"), "squat"); assert.equal(SU.boxKind("Skill: Box Pistol Squats (each leg)"), "pistol");
  assert.equal(SU.boxKind("Box Jumps"), "jump"); assert.equal(SU.boxKind("Low Box Jumps"), "jump"); assert.equal(SU.boxKind("Dumbbell Step-ups"), "stepup");
  assert.equal(SU.boxKind("Feet-Elevated Pike Push-ups"), "elevated");
  assert.equal(SU.boxKind("Back Squats"), null); assert.equal(SU.boxKind("Box Breathing"), null);
  assert.ok(SU.boxStartIn("Low Box Jumps") < SU.boxStartIn("Box Jumps"));
});
test("a box exercise starts at the last height used, else a start that matches the boxes you own, and the height is kept", () => {
  const e = { name: "Barbell Box Squats", sets: [] }, mem = {};
  SU.applySetup(e, mem, { answers: { weights: { plyoBox: [12, 20, 24] }, weightsUnit: "lb" } });
  assert.equal(e.boxIn, 16 && 20 === 20 ? 12 : 0, "no history: the owned height nearest to 16 in (12 and 20 are both 4 away: the first wins)");
  assert.equal(e.boxFrom, "start");
  e.boxIn = 24; e.note = "pad on the box"; SU.remember(mem, e);
  const again = SU.applySetup({ name: "Barbell Box Squats", sets: [] }, mem, {});
  assert.equal(again.boxIn, 24, "next time it starts at 24"); assert.equal(again.boxFrom, "last"); assert.equal(again.note, "pad on the box");
  assert.equal(SU.boxDisplay(24, "lb"), "24"); assert.equal(SU.boxDisplay(24, "kg"), "61"); assert.equal(SU.boxFromDisplay("61", "kg"), 24);
  assert.equal(SU.boxFromDisplay("abc", "lb"), null); assert.equal(SU.boxFromDisplay("-3", "lb"), null);
  assert.equal(SU.setupKey({ baseName: "Box Jumps", name: "x" }), "box jumps");
});
test("assisted lifts take weight off: help is stored as pounds of help, the weight stays zero, and the suggestion follows what you did", () => {
  assert.equal(SU.isAssisted("Band-Assisted Pull-ups"), true); assert.equal(SU.isAssisted("Assisted Pull-ups"), true); assert.equal(SU.isAssisted("Pull-ups"), false);
  const e = { name: "Band-Assisted Pull-ups", implement: "band", targetRepMax: 8, sets: [{ reps: 5, weight: 0, completed: false }, { reps: 5, weight: 0, completed: false }] };
  SU.applySetup(e, {}, { bodyweightLb: 180, answers: { weights: { band: [10, 20, 30, 40, 50, 60] }, weightsUnit: "lb" } });
  assert.equal(e.assisted, true); assert.deepEqual(e.sets.map(s => s.weight), [0, 0]);
  assert.ok(e.sets.every(s => s.assistLb === 60), `about a third of 180 lb, snapped to a band you own: ${e.sets[0].assistLb}`);
  assert.equal(e.assistFrom, "start");
  // last time: −50 lb, every set hit the top with reps to spare → try less help; otherwise the same
  const mem = { "band-assisted pull-ups": { assistLb: 50, note: "200% length" } };
  const next = SU.applySetup({ name: "Band-Assisted Pull-ups", implement: "band", targetRepMax: 8, sets: [{ reps: 5, completed: false }] }, mem, { lastSets: [{ reps: 8, rir: 2, completed: true, assistLb: 50 }, { reps: 8, rir: 1, completed: true, assistLb: 50 }] });
  assert.equal(next.sets[0].assistLb, 45); assert.equal(next.assistFrom, "less"); assert.equal(next.note, "200% length");
  const same = SU.applySetup({ name: "Band-Assisted Pull-ups", targetRepMax: 8, sets: [{ reps: 5, completed: false }] }, mem, { lastSets: [{ reps: 6, rir: 2, completed: true }] });
  assert.equal(same.sets[0].assistLb, 50); assert.equal(same.assistFrom, "last");
  assert.equal(SU.nextAssistLb(0, []), null);
  const fromSets = SU.applySetup({ name: "Assisted Dips", sets: [{ reps: 5, completed: false }] }, {}, { lastSets: [{ reps: 4, completed: true, assistLb: 40 }] });
  assert.equal(fromSets.sets[0].assistLb, 40, "falls back to the help in the last logged sets");
  const m2 = SU.remember({}, { name: "Assisted Dips", sets: [{ assistLb: 35 }] }); assert.equal(m2["assisted dips"].assistLb, 35);
});
test("'Band-Assisted Pull-ups' keeps its hyphen when written with its implement", () => {
  assert.equal(PM.displayName("Band-Assisted Pull-ups", "band"), "Band-Assisted Pull-ups");
  assert.equal(PM.displayName("Dumbbell Bench Press", "dumbbell"), "Dumbbell Bench Press");
  assert.equal(PM.displayName("Overhead Press", "barbell"), "Barbell Overhead Press");
});

// ---------- ramp-up warm-up sets ----------
test("a ramp-up line is recognised and names its lift", () => {
  const n = "Warm-up: Ramp-up Sets for Dumbbell Bench Press (2-3 lighter sets building to your working weight)";
  assert.equal(RP.isRampName(n), true); assert.equal(RP.rampTarget(n), "Dumbbell Bench Press");
  assert.equal(RP.isRampName("Warm-up: Leg Swings (10 each leg)"), false); assert.equal(RP.rampTarget("Back Squats"), null);
});
test("ramp-up sets build to the working weight without reaching it, on loads that exist", () => {
  assert.deepEqual(RP.rampSets(30, { implement: "dumbbell" }), [{ reps: 8, weight: 15 }, { reps: 5, weight: 20 }, { reps: 3, weight: 25 }]);
  const bar = RP.rampSets(225, { implement: "barbell" }); assert.ok(bar.length >= 2 && bar.every(s => s.weight < 225 && s.weight >= 45), JSON.stringify(bar));
  assert.ok(bar.every((s, i) => i === 0 || s.weight > bar[i - 1].weight), "each step is heavier");
  assert.deepEqual(RP.rampSets(55, { implement: "barbell" }).map(s => s.weight), [45], "light barbell work warms up on the empty bar");
  assert.deepEqual(RP.rampSets(0).map(s => s.weight), [0, 0, 0], "no working weight yet: blanks to fill in");
  assert.ok(RP.rampSets(100, { unit: "kg", implement: "barbell" }).every(s => s.weight < 100 && s.weight >= 20));
});
test("the ramp line becomes sets and moves right above its lift; other warm-ups stay at the top", () => {
  const ex = [{ name: "Warm-up: Easy Cardio (Rower)", kind: "warmup", sets: [{}] }, { name: "Warm-up: Ramp-up Sets for Dumbbell Bench Press (x)", kind: "warmup", sets: [{}] },
    { name: "Kettlebell Swings (explosive)", kind: "power", sets: [{}] }, { name: "Skill: Box Pistol Squats (each leg)", kind: "power", sets: [{}] },
    { name: "Dumbbell Bench Press", baseName: "Dumbbell Bench Press", kind: "lift", implement: "dumbbell", targetRepMin: 6, sets: [{ weight: 30, reps: 6, completed: false }] }];
  RP.placeRamps(ex, { unit: "lb" });
  assert.deepEqual(ex.map(e => e.name.slice(0, 22)), ["Warm-up: Easy Cardio (", "Kettlebell Swings (exp", "Skill: Box Pistol Squa", "Warm-up: Ramp-up Sets ", "Dumbbell Bench Press"]);
  const ramp = ex[3]; assert.equal(ramp.ramp, true); assert.equal(ramp.tracking, "weighted"); assert.equal(ramp.kind, "warmup");
  assert.deepEqual(ramp.sets.map(s => s.weight), [15, 20, 25]); assert.equal(ramp.sets0, 3); assert.match(ramp.coachNote, /30 lb/);
  assert.ok(ramp.restOverride > 0, "a short rest between ramp sets");
  const lone = [{ name: "Warm-up: Ramp-up Sets for Snatch (x)", kind: "warmup", sets: [{}] }, { name: "Back Squats", kind: "lift", sets: [{ weight: 100 }] }];
  RP.placeRamps(lone); assert.equal(lone[0].ramp, undefined, "no matching lift: left as a plain drill");
});

// ---------- pain in the middle of a workout ----------
const lift = (name, extra = {}) => ({ name, kind: "lift", sets: [{ completed: false }], ...extra });
const flags = n => (/press|push|fly|dip/i.test(n) ? ["Shoulder"] : /squat|lunge|jump/i.test(n) ? ["Knee"] : []);
test("shoulder pain stops this exercise and swaps or skips the later ones that load the shoulder, and leaves the rest alone", () => {
  const ex = [lift("Dumbbell Bench Press", { sets: [{ completed: true }, { completed: false }] }), lift("Chest-Supported Rows"), lift("Barbell Overhead Press", { baseName: "Overhead Press" }), lift("Dumbbell Flyes"),
    { name: "Tabata: Push-ups", kind: "metcon", protocol: "tabata", movements: [{ name: "Push-ups" }], sets: [{}] }, lift("Back Squats")];
  const plan = PS.planPainChanges(ex, 0, "Shoulder", { flagsOf: flags, swapsFor: e => (e.baseName === "Overhead Press" ? ["Dumbbell Shoulder Press", "Landmine Press"] : []) });
  assert.deepEqual(plan.map(p => [p.ei, p.action]), [[0, "stop"], [2, "skip"], [3, "skip"], [4, "skip"]]);
  assert.equal(plan[0].current, true, "the exercise the pain was on keeps what was done");
  const withSafe = PS.planPainChanges(ex, 0, "Shoulder", { flagsOf: flags, swapsFor: e => (e.baseName === "Overhead Press" ? ["Dumbbell Shoulder Press", "Cable Rows"] : []) });
  assert.deepEqual(withSafe.find(p => p.ei === 2), { ei: 2, action: "swap", to: "Cable Rows", current: false }, "a swap must not load the joint either");
  assert.match(PS.painNote(plan, ex, "Shoulder"), /Stopped Dumbbell Bench Press here.*skipped Barbell Overhead Press.*shoulder/);
});
test("pain with no named joint only affects the exercise it was logged on; finished and folded exercises are left alone", () => {
  const ex = [lift("Back Squats"), lift("Lunges"), lift("Jump Squats", { closed: true }), lift("Box Jumps", { sets: [{ completed: true }] })];
  assert.deepEqual(PS.planPainChanges(ex, 0, null, { flagsOf: flags }).map(p => p.ei), [0]);
  assert.deepEqual(PS.planPainChanges(ex, 0, "Other", { flagsOf: flags }).map(p => p.ei), [0]);
  assert.deepEqual(PS.planPainChanges(ex, 0, "Knee", { flagsOf: flags }).map(p => p.ei), [0, 1], "the folded and the finished ones stay");
  assert.equal(PS.painNote([], ex, "Knee"), "");
  assert.ok(PS.JOINT_AREAS.includes("Low back") && !PS.JOINT_AREAS.includes("Other"));
  // a high joint-stress score counts even when the name carries no tag
  const stress = (n, j) => (n === "Good Mornings" && j === "Low back" ? 2.5 : 0);
  assert.deepEqual(PS.planPainChanges([lift("Deadlift"), lift("Good Mornings")], 0, "Low back", { flagsOf: () => [], stressOf: stress }).map(p => p.ei), [0, 1]);
});

// ---------- every set answers the tap ----------
test("a set that earns no XP (a hold, a ramp-up set) still gets a pop", () => {
  const c = C.setCheer({ gain: 0 });
  assert.equal(c.label, "Set logged"); assert.ok(c.sparks > 0 && c.ms > 0 && c.cue);
});
