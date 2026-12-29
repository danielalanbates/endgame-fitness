// finish-the-rest.test.mjs — a workout saved partly done, then finished later the same day.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Goes through the same actions the buttons call: start, tick sets, save, start again.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
globalThis.location = { hostname: "localhost", pathname: "/", hash: "" };
globalThis.document = { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, documentElement: { dataset: {}, style: {} }, activeElement: null, hidden: false,
  createElement: () => ({ style: {}, click() {}, classList: { add() {}, remove() {} }, append() {}, setAttribute() {} }), body: { append() {}, classList: { add() {}, remove() {}, toggle() {} } } };
const core = await import("../core.mjs"), L = await import("../local-game.mjs");
const PM = await import("../program-model.mjs"), PG = await import("../program-generator.mjs"), CAL = await import("../calendar.mjs");
const VT = await import("../views-train.mjs"); await import("../views-checkin.mjs");
const { store, T, G, actions } = core;

function player() {
  const p = L.addPlayer(store, { name: `Rest tester ${store.players.length + 1}` });
  store.currentPlayerId = p?.id || p;
  const t = T(); G().onboarded = true;
  t.profile = { sex: "male", age: 35, weight: 190 };
  t.settings = { ...(t.settings || {}), checkins: false };
  PM.buildFromAnswers(t, PG.normalizeAnswers({ ...PG.defaultAnswers(), priorities: ["muscle"], equipment: "Full Gym", daysPerWeek: 4, trainingYears: 3, age: 35, sex: "male" }), Date.now());
  return t;
}
const isLift = e => e.kind === "lift" && !e.ramp && !/^warm-?up/i.test(e.name);
const shape = a => a.exercises.filter(isLift).map(e => `${e.name}: ${e.sets.map(s => s.weight).join("/")}`);
/** Ticks `n` sets of exercise `ei` at the top of its rep range, two reps in reserve. */
function tick(a, ei, n) {
  const e = a.exercises[ei];
  for (let si = 0; si < n; si++) { e.sets[si].reps = e.targetRepMax || e.sets[si].reps || 8; e.sets[si].rir = 2; actions.toggleSet({ dataset: { ei, si }, _quiet: true }); }
}

test("Finish the Rest: a lift that was fully done does not come back, and the rest keeps the loads it was planned at", () => {
  const t = player(), w = { ...t.schedule[0], dayIndex: 0 };
  VT.startScheduled(w);
  const a = t.active, planned = shape(a), lifts = a.exercises.map((e, i) => i).filter(i => isLift(a.exercises[i]));
  assert.ok(lifts.length >= 3, "the day has at least three lifts");
  const [first, second] = lifts, firstName = a.exercises[first].name, secondName = a.exercises[second].name;
  const firstSets = a.exercises[first].sets.length, secondSets = a.exercises[second].sets.length;
  assert.ok(secondSets >= 2);
  tick(a, first, firstSets);           // every set, every one at the top of the range
  tick(a, second, 1);                  // one set of the next lift
  actions.finishWorkoutNow();
  const saved = t.sessions.at(-1);
  assert.equal(CAL.workStatus([saved]).status, CAL.STATUS.partly);
  const left = CAL.workStatus([saved]).left;
  VT.startScheduled(w);
  const b = t.active;
  assert.equal(b.continues, saved.id, "this start is the rest of that workout");
  assert.ok(!b.exercises.some(e => isLift(e) && e.name === firstName), `${firstName} was fully done and is not asked for again`);
  assert.ok(!b.exercises.some(e => new RegExp(`ramp-up sets for ${firstName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").test(e.name)), "its ramp-up sets do not come back either");
  const again = b.exercises.find(e => isLift(e) && e.name === secondName);
  assert.equal(again.sets.length, secondSets - 1, `${secondName} has the sets that were left`);
  const plannedSecond = planned.find(x => x.startsWith(secondName + ":")).split(": ")[1].split("/");
  assert.deepEqual(again.sets.map(s => String(s.weight)), plannedSecond.slice(1), "at the loads the day was planned at, not a step up from this morning");
  assert.equal(CAL.planCounts(b.exercises).sets, left, "the sets offered match the count on the Finish the Rest button");
  for (const e of b.exercises.filter(isLift)) assert.doesNotMatch(e.coachNote || "", /hit the top last time|more weight/i, `${e.name} is not progressed from the first part of the same workout`);
  // Answering the check-in afterwards prescribes the open lifts again: still from before the workout began.
  VT.applyDay(t);
  assert.equal(t.active.exercises.find(e => isLift(e) && e.name === secondName).sets.length, secondSets - 1);
  assert.deepEqual(t.active.exercises.find(e => isLift(e) && e.name === secondName).sets.map(s => String(s.weight)), plannedSecond.slice(1));
});
