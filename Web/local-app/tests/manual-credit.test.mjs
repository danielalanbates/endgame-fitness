// manual-credit.test.mjs — a manual workout counts for what is in it, not for "a workout happened" (manual-credit.mjs).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as PM from "../program-model.mjs";
import * as PG from "../program-generator.mjs";
import * as P from "../plan-text.mjs";
import * as RL from "../rolling.mjs";
import * as AF from "../auto-finish.mjs";
import * as MC from "../manual-credit.mjs";
import { isCardioExercise } from "../tools.mjs";

const at = (m, d, h = 12) => new Date(2026, m - 1, d, h).getTime();
const NOW = at(12, 13, 18);
const LIB = new Map(JSON.parse(readFileSync(new URL("../exercise_library.json", import.meta.url))).exercises.map(e => [P.normalizeName(e.name), e]));

/** A days-on / days-off player on day 1, with a lifting session and a separate Zone 2 session that day. */
function player() {
  const t = { sessions: [] };
  PM.buildFromAnswers(t, PG.normalizeAnswers({ sex: "male", age: 36, priorities: ["muscle", "conditioning", "longevity"], scheduleMode: "rolling", daysOn: 4, daysOff: 1, sessionsPerDay: 2, sessionLength: 60 }), at(12, 13));
  return t;
}
const ctxFor = t => ({
  planOf: w => PM.workoutPlan(t, w.dayIndex, NOW),
  info: name => {
    const entry = LIB.get(P.normalizeName(name)) || (/^hik/i.test(name) ? { category: "cardio" } : null);
    const own = t.customProgram.days.flatMap(d => d.items).find(i => i.muscles && P.normalizeName(i.name) === P.normalizeName(name));
    return entry || own ? { ...entry, muscles: own?.muscles } : null;
  },
});
const timed = (name, minutes) => ({ name, tracking: "timed", sets: [{ completed: true, durationSecs: minutes * 60, weight: 0, reps: 0 }] });
const lifted = (name, sets, muscles = []) => ({ name, tracking: "weight", primaryMuscles: muscles, sets: Array.from({ length: sets }, () => ({ completed: true, weight: 100, reps: 10 })) });
const manual = (t, exercises, extra = {}) => { const s = { id: `m${t.sessions.length}`, date: new Date(at(12, 13, 9)).toISOString(), programName: "Workout", dayIndex: null, exercises, ...extra }; t.sessions.push(s); return s; };
const credit = t => MC.todayCredit(t, ctxFor(t), NOW);
const part = (c, kind) => c.parts.find(p => p.kind === kind);
const mainAndZone2 = t => {
  const group = RL.dayGroups(t)[0];
  return { main: group.entries.find(e => RL.isMainEntry(t, e.w)).w, zone2: group.entries.find(e => /zone 2/i.test(e.w.workoutType)).w };
};
const liftsOf = (t, w) => ctxFor(t).planOf(w).filter(p => p.kind === "lift");

test("a hike on a lifting + Zone 2 day: the cardio is done, the lifting is still to do, and the day stays open", () => {
  const t = player(), { main, zone2 } = mainAndZone2(t);
  const hike = manual(t, [timed("Hiking", 75)]);
  MC.settle(t, ctxFor(t), NOW);
  const c = credit(t);
  assert.equal(part(c, "cardio").done, true);
  assert.equal(part(c, "cardio").logged, 75);
  assert.equal(part(c, "lift").done, false);
  assert.equal(part(c, "lift").got, 0);
  assert.equal(c.entries.find(e => e.w === zone2).done, true, "the Zone 2 session is covered");
  assert.equal(c.entries.find(e => e.w === main).done, false);
  assert.equal(c.complete, false);
  assert.equal(hike.rollDay, undefined, "the cycle does not move");
  assert.equal(RL.rollingState(t, NOW).k, 1);
  assert.equal(RL.rollingState(t, NOW).trainedToday, false);
  const { plan, dropped } = MC.remaining(ctxFor(t).planOf(main), c.entries.find(e => e.w === main));
  assert.ok(dropped.some(n => /zone 2/i.test(n)), "the Zone 2 finisher comes off the lifting session");
  assert.ok(!plan.some(p => p.kind === "cardio"));
  assert.equal(plan.filter(p => p.kind === "lift").length, liftsOf(t, main).length, "every lift is still there");
});

test("a day stamped by the old rule is opened again when the work does not earn it", () => {
  const t = player(), { main } = mainAndZone2(t);
  const hike = manual(t, [timed("Hiking", 60)], { dayIndex: main.dayIndex, rollDay: 1 });
  assert.equal(RL.rollingState(t, NOW).trainedToday, true, "the old stamp counted the day");
  assert.equal(MC.settle(t, ctxFor(t), NOW), true);
  assert.equal(hike.dayIndex, null);
  assert.equal(hike.rollDay, undefined);
  assert.equal(RL.rollingState(t, NOW).trainedToday, false);
  assert.equal(MC.settle(t, ctxFor(t), NOW), false, "settling twice changes nothing");
});

test("a manual workout with the day's lifts finishes the lifting and moves the cycle; Zone 2 is still to do", () => {
  const t = player(), { main, zone2 } = mainAndZone2(t);
  const s = manual(t, liftsOf(t, main).map(p => lifted(p.name, p.sets)));
  MC.settle(t, ctxFor(t), NOW);
  assert.equal(s.dayIndex, main.dayIndex);
  assert.equal(s.rollDay, 1);
  assert.equal(RL.rollingState(t, NOW).trainedToday, true);
  const c = credit(t);
  assert.equal(c.entries.find(e => e.w === main).done, true);
  assert.equal(c.entries.find(e => e.w === zone2).done, false);
  const next = AF.nextWorkout(t, s, NOW, new Set(c.entries.filter(e => e.done).map(e => e.idx)));
  assert.ok(next, "something comes next");
});

test("part of the lifting: the same exercises are cut to the sets left, and muscle work counts for a different exercise", () => {
  const t = player(), { main } = mainAndZone2(t), lifts = liftsOf(t, main), first = lifts[0];
  manual(t, [lifted(first.name, 1)]);
  let c = credit(t), entry = c.entries.find(e => e.w === main);
  assert.equal(entry.done, false);
  const { plan } = MC.remaining(ctxFor(t).planOf(main), entry);
  assert.equal(plan.find(p => p.name === first.name).sets, first.sets - 1);
  t.sessions = [];
  manual(t, [lifted("Some Other Squat", 3, ["quadriceps"])]);
  c = credit(t);
  const quadSets = t.customProgram.days[main.dayIndex].items.filter(i => i.kind === "lift" && i.muscles.Quads >= 1).reduce((n, i) => n + i.sets, 0);
  assert.ok(quadSets > 0);
  assert.equal(part(c, "lift").got, Math.min(3, quadSets), "quad sets count toward the planned quad lift");
  assert.equal(MC.settle(t, ctxFor(t), NOW), false, "a few sets do not finish the day");
});

test("a short walk covers part of the cardio, and says how much is left", () => {
  const t = player();
  manual(t, [timed("Walking, Treadmill", 10)]);
  const c = credit(t), cardio = part(c, "cardio");
  assert.equal(cardio.done, false);
  assert.equal(cardio.got, 10);
  assert.ok(cardio.need > 10);
});

test("cardio logged without a time is asked about, then counted", () => {
  const t = player(), { zone2 } = mainAndZone2(t);
  const s = manual(t, [{ name: "Hike", tracking: "weight", sets: [{ completed: true, weight: 0, reps: 1 }] }]);
  let c = credit(t);
  assert.deepEqual(c.untimed, [{ id: s.id, ei: 0, name: "Hike" }]);
  assert.equal(part(c, "cardio").done, false);
  assert.equal(MC.setMinutes(t, s.id, 0, "nonsense"), false);
  assert.equal(MC.setMinutes(t, s.id, 0, "60"), true);
  c = credit(t);
  assert.equal(c.untimed.length, 0);
  assert.equal(c.entries.find(e => e.w === zone2).done, true);
});

test("a session started from the plan is not counted again, and yesterday's work does not count today", () => {
  const t = player(), { main, zone2 } = mainAndZone2(t);
  t.sessions.push({ id: "p", date: new Date(at(12, 13, 8)).toISOString(), programName: main.workoutType, dayIndex: main.dayIndex, rollDay: 1, exercises: [timed("Zone 2 Cardio (Bike)", 6)] });
  assert.equal(credit(t), null, "nothing off-plan to count");
  manual(t, [timed("Hiking", 45)]);
  const c = credit(t);
  assert.equal(c.entries.find(e => e.w === main).recorded, true);
  assert.equal(c.entries.find(e => e.w === zone2).done, true);
  assert.equal(t.sessions[1].rollDay, undefined);
  t.sessions = [];
  manual(t, [timed("Hiking", 45)], { date: new Date(at(12, 12)).toISOString() });
  assert.equal(credit(t), null);
});

test("easy cardio does not cover intervals, and lifts with cardio-like names stay lifts", () => {
  assert.equal(MC.kindOf({ name: "Seated Cable Row", sets: [{ weight: 100, reps: 10 }] }, null), "lift");
  assert.equal(MC.kindOf({ name: "Farmer's Walk" }, { category: "strongman" }), "lift");
  assert.equal(MC.kindOf({ name: "Hiking" }, null), "cardio");
  assert.equal(MC.kindOf({ name: "Hill Sprints" }, { category: "cardio" }), "intervals");
  assert.equal(isCardioExercise({ name: "Seated Cable Row", sets: [{ weight: 100, reps: 10 }] }), false);
  assert.equal(isCardioExercise({ name: "Barbell Walking Lunge" }), false);
  assert.equal(P.inferTracking("Hike"), "timed");
  assert.equal(P.inferTracking("Walk"), "timed");
  const t = { scheduleMode: "weekly", schedule: [{ dayIndex: 0, dayOfWeek: "Sunday", workoutType: "Intervals", exercises: [] }], sessions: [] };
  const ctx = { planOf: () => [{ kind: "intervals", name: "Bike Intervals", sets: 1, minutes: 20 }], info: () => null };
  manual(t, [timed("Hiking", 60)]);
  const c = MC.todayCredit(t, ctx, NOW);
  assert.equal(part(c, "intervals").done, false);
  assert.equal(c.complete, false);
});
