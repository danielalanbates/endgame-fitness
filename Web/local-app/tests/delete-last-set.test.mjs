// delete-last-set.test.mjs — X'ing out the last set of an exercise marks it done: the plan shrinks with every
// deletion and the emptied card folds away instead of lingering half-empty. Undo brings it back.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";

const mem = new Map();
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i], get length() { return mem.size; } };
globalThis.document = {
  querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, documentElement: { dataset: {}, style: {} }, activeElement: null, hidden: false,
  createElement: () => ({ style: {}, remove() {}, setAttribute() {}, click() {}, classList: { add() {}, remove() {} }, append() {} }), body: { append() {} },
};
const core = await import("../core.mjs");
const VT = await import("../views-train.mjs");

const lift = (sets0 = 2) => ({ id: "e1", name: "Dumbbell Curls", pattern: "biceps", kind: "lift", sets0, closed: false, sets: Array.from({ length: sets0 }, (_, i) => ({ reps: 10, weight: 20, completed: false, n: i })) });
const setup = (sets0) => {
  core.store.players = [{ id: "p1", name: "Probe" }]; core.store.currentPlayerId = "p1";
  const t = core.T();
  t.active = { id: "w1", dayIndex: 0, exercises: [lift(sets0)] };
  return t.active;
};

test("deleting a set shrinks the plan; deleting the last set closes the card as done", () => {
  const a = setup(2);
  core.actions.deleteSet({ dataset: { ei: "0", si: "1" } });
  assert.equal(a.exercises[0].sets.length, 1);
  assert.equal(a.exercises[0].sets0, 1, "the plan no longer owes the deleted set");
  assert.ok(!a.exercises[0].closed, "a set remains: the card stays open");
  core.actions.deleteSet({ dataset: { ei: "0", si: "0" } });
  assert.equal(a.exercises[0].sets.length, 0);
  assert.equal(a.exercises[0].sets0, 0);
  assert.equal(a.exercises[0].closed, true, "the emptied exercise folds away as done");
});

test("the only set of an exercise: one X marks it done, Undo brings it back", () => {
  const a = setup(1);
  core.actions.deleteSet({ dataset: { ei: "0", si: "0" } });
  assert.equal(a.exercises[0].closed, true);
  core.actions.undoLast();
  assert.equal(a.exercises[0].sets.length, 1, "undo restores the set");
  assert.ok(!a.exercises[0].closed, "undo reopens the card");
});
