// swap-permanent.test.mjs — a workout swap sticks in the program, and swapping back restores the range.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import { test } from "node:test";
import assert from "node:assert/strict";

const mem = new Map();
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(String(k), String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i], get length() { return mem.size; } };
globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
globalThis.location = { hostname: "localhost", pathname: "/", hash: "" };
globalThis.document = { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, documentElement: { dataset: {}, style: {} }, activeElement: null, hidden: false,
  createElement: () => ({ style: {}, click() {}, classList: { add() {}, remove() {}, toggle() {} }, append() {}, setAttribute() {} }), body: { append() {}, classList: { add() {}, remove() {}, toggle() {} } } };
const core = await import("../core.mjs"), L = await import("../local-game.mjs");
const PM = await import("../program-model.mjs"), PG = await import("../program-generator.mjs");
const PT = await import("../plan-text.mjs");
const VT = await import("../views-train.mjs");
const { store, T, G, actions, ui } = core;

function player() {
  const p = L.addPlayer(store, { name: `Swapper ${store.players.length + 1}` });
  store.currentPlayerId = p?.id || p;
  const t = T(); G().onboarded = true;
  t.profile = { sex: "male", age: 35, weight: 190 };
  const dayName = new Date().toLocaleDateString("en-US", { weekday: "long" });
  const daysPerWeek = [2, 3, 4, 5, 6, 7].find(n => PG.SPREAD[n].includes(dayName)) ?? 7;
  PM.buildFromAnswers(t, PG.normalizeAnswers({ ...PG.defaultAnswers(), priorities: ["muscle"], equipment: "Full Gym", daysPerWeek, trainingYears: 3, age: 35, sex: "male" }), Date.now());
  VT.startScheduled(PT.todaysWorkout(t, new Date()));
  return t;
}
/** First planned lift with an approved program swap. */
function swappable(t, a) {
  for (let i = 0; i < a.exercises.length; i++) {
    const e = a.exercises[i];
    if (!e.planned || !e.baseName) continue;
    const at = PM.findLift(t.customProgram, e.baseName, a.dayIndex);
    if (!at) continue;
    const approved = PM.swapOptions(t.customProgram, at[0], at[1]);
    if (approved.length) return { ei: i, base: e.baseName, approved };
  }
  return null;
}
const rangeOf = e => [e.targetRepMin, e.targetRepMax];

test("an approved swap joins the program and keeps its kind; swapping back restores the range", () => {
  const t = player(), a = t.active, found = swappable(t, a);
  assert.ok(found, "a swappable planned lift is in the workout");
  const range = rangeOf(a.exercises[found.ei]), to = found.approved[0];
  ui.sheet = { name: "swapActive", ei: found.ei };
  actions.swapActivePick({ dataset: { name: to } });
  const at = a.exercises.findIndex(x => x.baseName === to);
  assert.ok(at >= 0, "the workout carries the new lift");
  assert.equal(a.exercises[at].kind, "lift", "the swap keeps its kind");
  assert.ok(PM.findLift(t.customProgram, to, a.dayIndex), "the program carries it too");
  ui.sheet = { name: "swapActive", ei: at };
  actions.swapActivePick({ dataset: { name: found.base } });
  const back = a.exercises.find(x => x.baseName === found.base);
  assert.ok(back, "swapping back returns the lift");
  assert.deepEqual(rangeOf(back), range, "and its original rep range, not a compounded one");
  assert.ok(PM.findLift(t.customProgram, found.base, a.dayIndex), "the program is restored too");
});

test("swinging back and forth never climbs the reps", () => {
  const t = player(), a = t.active, found = swappable(t, a);
  assert.ok(found, "a swappable planned lift is in the workout");
  const range = rangeOf(a.exercises[found.ei]), to = found.approved[0];
  const swing = name => { const i = a.exercises.findIndex(x => x.baseName === name); ui.sheet = { name: "swapActive", ei: i }; actions.swapActivePick({ dataset: { name } }); };
  swing(to); swing(found.base); swing(to); swing(found.base);
  const e = a.exercises.find(x => x.baseName === found.base);
  assert.deepEqual(rangeOf(e), range, `two round trips land exactly on ${range}`);
});

test("swapping a warm-up ramp opens the parent lift's swap sheet", () => {
  const t = player(), a = t.active, found = swappable(t, a);
  assert.ok(found, "a swappable planned lift is in the workout");
  const parent = a.exercises[found.ei].name;
  a.exercises.splice(found.ei, 0, { id: "ramp-test", name: `Warm-up: Ramp-up Sets for ${parent}`, kind: "warmup", autoRamp: true, sets: [] });
  actions.swapActive({ dataset: { ei: String(found.ei) } });
  assert.equal(ui.sheet?.ei, found.ei + 1, "the sheet opens on the parent lift, not the empty-handed ramp");
});

test("a stale swap index says so instead of throwing", () => {
  player();
  ui.sheet = { name: "swapActive", ei: 9999 };
  assert.doesNotThrow(() => actions.swapActivePick({ dataset: { name: "Barbell Bench Press" } }));
});
