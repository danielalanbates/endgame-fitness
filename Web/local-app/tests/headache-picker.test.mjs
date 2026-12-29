// headache-picker.test.mjs — the Add Exercise picker holds out headache/migraine trigger moves.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";

const mem = new Map();
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i], get length() { return mem.size; } };
globalThis.document = {
  querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, documentElement: { dataset: {}, style: {} }, activeElement: null, hidden: false,
  createElement: () => ({ style: {}, click() {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, append() {}, setAttribute() {} }), body: { append() {}, classList: { add() {}, remove() {}, toggle() {} } },
};
const VT = await import("../views-train.mjs");

const library = [
  { id: "1", name: "Barbell Bench Press" }, // horizontal: hidden on headache days
  { id: "2", name: "Handstand Push-ups" }, // head below heart: hidden on headache days
  { id: "3", name: "Back Squats" }, // fine any day
  { id: "4", name: "Overhead Press" }, // upright press: fine any day
];
const names = r => r.shown.map(e => e.name);

test("no headache: the whole picker is shown", () => {
  const r = VT.pickerVisible(library, "", null);
  assert.equal(r.hidden, 0);
  assert.deepEqual(names(r), ["Barbell Bench Press", "Handstand Push-ups", "Back Squats", "Overhead Press"]);
});

test("headache: inverted and flat moves are held out, upright work stays", () => {
  const pre = { conditions: ["headache"] };
  const r = VT.pickerVisible(library, "", pre);
  assert.deepEqual(names(r), ["Back Squats", "Overhead Press"]);
  assert.equal(r.hidden, 2);
});

test("migraine: inverted and flat moves are held out", () => {
  const r = VT.pickerVisible(library, "", { conditions: ["migraine"] });
  assert.deepEqual(names(r), ["Back Squats", "Overhead Press"]);
  assert.equal(r.hidden, 2);
});

test("very light headache: only inverted moves are held out", () => {
  const r = VT.pickerVisible(library, "", { conditions: ["headache"], headacheLight: true });
  assert.deepEqual(names(r), ["Barbell Bench Press", "Back Squats", "Overhead Press"]);
  assert.equal(r.hidden, 1);
});
