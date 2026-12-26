// effort.test.mjs — the effort menu (one RPE drop-down per set, stored as the picked RPE plus reps in reserve) and what the post-workout answers change next time.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as EF from "../effort.mjs";
import * as CK from "../checkins.mjs";
import { readFileSync } from "node:fs";

const trainSrc = readFileSync(new URL("../views-train.mjs", import.meta.url), "utf8");

test("RPE and reps in reserve are the same number seen from two sides", () => {
  assert.deepEqual(EF.RPE_STEPS.map(EF.rirFromRpe), [5, 4, 3, 2, 1, 0]);
  assert.deepEqual([5, 4, 3, 2, 1, 0].map(EF.rpeFromRir), [5, 6, 7, 8, 9, 10]);
  for (const r of EF.RPE_STEPS) assert.equal(EF.rpeFromRir(EF.rirFromRpe(r)), r);
  assert.equal(EF.rirFromRpe(3), 5, "anything easier than 5 is 5 in reserve");
  assert.equal(EF.rpeFromRir(null), null); assert.equal(EF.rpeFromRir(undefined), null); assert.equal(EF.rpeFromRir(""), null);
  assert.equal(EF.rpeFromRir(8), 5, "more than 5 left still reads as the easiest choice");
  for (const r of EF.RPE_STEPS) assert.ok(EF.RPE_WORDS[r], `words for ${r}`);
});

test("every set finishes with the effort menu; only the club-style blocks keep their own flow", () => {
  for (const e of [{ name: "Barbell Back Squats", kind: "lift", tracking: "weight" }, { name: "Cable Curls", tracking: "weight" }, { name: "Clean and Jerk", kind: "power" },
    { name: "Thoracic Rotations", kind: "mobility" }, { name: "Dead Bug", kind: "stability" }, { name: "Plank", tracking: "timed" }, { name: "Warm-up: Leg Swings (10 each leg)", kind: "warmup" },
    { name: "Skill: Tuck L-Sit Hold", kind: "power" }, { name: "Zone 2 Cardio (Bike)", kind: "cardio", tracking: "timed" }])
    assert.equal(EF.isRated(e), true, e.name);
  for (const e of [{ name: "EMOM 20", kind: "metcon", protocol: "emom" }, { name: "Tabata: Pushups", kind: "metcon", protocol: "tabata" }, { name: "AMRAP 3", protocol: "amrap" }, null])
    assert.equal(EF.isRated(e), false, e?.name);
});
test("work with no reps to count gets effort words, not reps left (wall sits, carries, timed lifts)", () => {
  assert.deepEqual(EF.optionsFor(true), EF.OPTIONS);
  assert.deepEqual(EF.EFFORT_OPTIONS.map(o => o.rpe), [5, 6, 7, 8, 9, 10]);
  for (const o of EF.optionsFor(false)) assert.doesNotMatch(o.label, /reps? left/i, o.label);
  assert.ok(EF.optionsFor(false).some(o => /hard/i.test(o.label)));
  assert.match(trainSrc, /RPE_EFFORT\[r\]/, "the RPE stepper reads out effort words, not reps left");
});

test("the menu offers RPE 5-10 with plain labels, easiest first", () => {
  assert.deepEqual(EF.OPTIONS.map(o => o.rpe), [5, 6, 7, 8, 9, 10]);
  assert.deepEqual(EF.OPTIONS.map(o => o.rir), [5, 4, 3, 2, 1, 0]);
  assert.deepEqual(EF.OPTIONS.map(o => o.label), ["RPE 5 — 5 or more reps left: easy", "RPE 6 — about 4 reps left", "RPE 7 — about 3 reps left", "RPE 8 — about 2 reps left", "RPE 9 — 1 rep left", "RPE 10 — nothing left: all-out"]);
  assert.equal(EF.rirText(2), "2"); assert.equal(EF.rirText(7), "5+"); assert.equal(EF.rirText(0), "0"); assert.equal(EF.rirText(null), "");
});

test("every exercise with reps asks RIR, everything else asks RPE (Daniel, 2026-12-24)", () => {
  for (const e of [{ kind: "lift", tracking: "weighted", name: "Back Squats" }, { kind: "lift", tracking: "bodyweight", name: "Push-ups" },
    { kind: "power", tracking: "weighted", name: "Clean and Jerk" }, { kind: "accessory", tracking: "weighted", name: "Arnold Press" },
    { kind: null, tracking: "weighted", name: "Dumbbell Curl" }, { kind: "stability", name: "Dead Bug" },
    { kind: "warmup", tracking: "bodyweight", name: "Warm-up: Leg Swings (10 each leg)" }, { kind: "rehab", tracking: "bodyweight", name: "Rehab: Band External Rotation" },
    { kind: "mobility", tracking: "bodyweight", name: "Cat-Cow" }]) assert.equal(EF.isRirExercise(e), true, e.name);
  for (const e of [{ kind: "lift", tracking: "timed", name: "Dead Hang" }, { kind: "power", tracking: "timed", name: "Skill: Tuck L-Sit Hold" },
    { kind: "mobility", tracking: "timed", name: "Thoracic Rotations" }, { kind: "cardio", tracking: "weighted", name: "Rowing" },
    { kind: "intervals", name: "Bike Intervals" }, { kind: "walk", name: "Walk" },
    { kind: "cardio", tracking: "timed", name: "Zone 2 Cardio (Bike)" }, { kind: "metcon", protocol: "emom", name: "EMOM 20" }, null, {}])
    assert.equal(EF.isRirExercise(e), false, e?.name || "empty");
});

test("the RIR control starts at the exercise's target and steps 0..5 (7.97.1)", () => {
  assert.equal(EF.startRir(undefined, 3), 3, "the card says Target: 3 RIR, so the control says 3");
  assert.equal(EF.startRir(undefined, undefined), 2, "no target: 2");
  assert.equal(EF.startRir(0, 3), 0, "a picked 0 is kept, not treated as empty");
  assert.equal(EF.startRir(null, 9), 5);
  assert.equal(EF.stepRir(null, 1, 3), 4);
  assert.equal(EF.stepRir(null, -1, 3), 2);
  assert.equal(EF.stepRir(2, 1), 3);
  assert.equal(EF.stepRir(0, -1), 0);
  assert.equal(EF.stepRir(5, 1), 5);
});

test("the card wires lifts to one RIR stepper and everything else to the RPE menu", () => {
  assert.match(trainSrc, /effortCell\(s, ei, si, .*EF\.isRirExercise\(e\)/, "the per-set control follows the exercise");
  assert.match(trainSrc, /data-act="setRirStep"/, "minus and plus set the number");
  assert.match(trainSrc, /data-act="finishRir"/, "the button between them finishes the set");
  const step = /setRirStep\(el\) \{([\s\S]*?)\n  \},/.exec(trainSrc)[1];
  assert.ok(!step.includes("toggleSet"), "changing the number never closes the set");
  assert.ok(!trainSrc.includes('data-change="setRir"'), "no separate RIR drop-down remains");
  assert.match(trainSrc, /Log · \$\{v\} RIR/, "the button says what it will log");
});

const sess = (id, daysAgo, post, now) => ({ id, date: new Date(now - daysAgo * 864e5).toISOString(), checkin: { post } });
test("what you asked for after the last workout changes the next one, once", () => {
  const now = Date.UTC(2026, 11, 15, 12);
  const easier = CK.nextAdvice([sess("a", 1, { effort: "right", next: "easier" }, now)], { now });
  assert.deepEqual([easier.id, easier.factor, easier.rirAdd], ["a", 0.95, 1]); assert.match(easier.text, /easier one/);
  const brutal = CK.nextAdvice([sess("b", 1, { effort: "brutal", next: "same" }, now)], { now });
  assert.deepEqual([brutal.factor, brutal.rirAdd], [0.95, 1]); assert.match(brutal.text, /brutal/);
  const harder = CK.nextAdvice([sess("c", 2, { effort: "easy", next: "harder" }, now)], { now });
  assert.deepEqual([harder.factor, harder.rirAdd], [1.025, -1]);
  assert.equal(CK.nextAdvice([sess("d", 1, { effort: "hard", next: "harder" }, now)], { now }), null, "it already felt hard: no push");
  assert.equal(CK.nextAdvice([sess("e", 1, { effort: "right", next: "same" }, now)], { now }), null, "the same means the same");
  assert.equal(CK.nextAdvice([sess("f", 1, { effort: "right", next: "easier" }, now)], { now, used: "f" }), null, "used once, then done");
  assert.equal(CK.nextAdvice([sess("g", 11, { effort: "right", next: "easier" }, now)], { now }), null, "answers go stale after 10 days");
  assert.equal(CK.nextAdvice([], { now }), null);
  const newest = CK.nextAdvice([sess("old", 5, { next: "easier" }, now), sess("new", 1, { effort: "easy", next: "harder" }, now)], { now });
  assert.equal(newest.id, "new", "the latest answer is the one that counts");
});
test("two cautious trims take the more cautious of each; one alone is untouched", () => {
  assert.deepEqual(CK.combineTrims([{ factor: 0.9, rirAdd: 1 }, { factor: 0.95, rirAdd: 1 }]), { factor: 0.9, rirAdd: 1 });
  assert.deepEqual(CK.combineTrims([null, { factor: 1.025, rirAdd: -1 }]), { factor: 1.025, rirAdd: -1 });
  assert.equal(CK.combineTrims([null, null]), null);
});

test("a set rated RPE reads RPE, never RIR (cardio, distance, calories)", () => {
  assert.deepEqual(EF.displayRating({ rpe: 8, rir: 2 }), { text: "<b>RPE 8</b>", aria: "RPE 8" });
  assert.deepEqual(EF.displayRating({ rpe: 10, rir: 0 }), { text: "<b>RPE 10</b>", aria: "RPE 10" });
  assert.deepEqual(EF.displayRating({ rir: 2 }), { text: "<b>2</b> RIR", aria: "2 reps in reserve" });
  assert.deepEqual(EF.displayRating({ rir: 5 }), { text: "<b>5+</b> RIR", aria: "5+ reps in reserve" });
  assert.deepEqual(EF.displayRating({}), { text: "Done", aria: "done" });
  assert.equal(EF.rpeText(7.4), "RPE 7");
  assert.equal(EF.rpeText(null), "");
});

test("the first set still to do in every exercise can have its reps in reserve changed before it is logged", () => {
  // With a warm-up left undone, set 1 of every lift must still show − and +, not Done alone.
  assert.match(trainSrc, /isOpen = si === e\.sets\.findIndex\(x => !x\.completed\)/, "each card opens its own first undone set");
  assert.match(trainSrc, /if \(!next && !open && !s\.completedAt\) return finish\("rir-quick", "Log"\)/, "only the sets after it get the quiet button");
  assert.match(trainSrc, /e\.targetRir, isNext \|\| isOpen, e\)/);
});

test("the RPE stepper starts at the pick, else the target, else 7, and stays 5..10", () => {
  assert.equal(EF.startRpe(undefined, 2), 8);
  assert.equal(EF.startRpe(undefined, undefined), 7);
  assert.equal(EF.startRpe(9, 2), 9);
  assert.equal(EF.stepRpe(10, 1), 10);
  assert.equal(EF.stepRpe(5, -1), 5);
  assert.equal(EF.stepRpe(undefined, 1, 3), 8);
  assert.equal(EF.stepEffort(null, 1), 6);
  assert.equal(EF.stepEffort(null, -1), 6);
  assert.equal(EF.stepEffort(10, 1), 10);
  assert.equal(EF.stepEffort(1, -1), 1);
  assert.equal(EF.prescribedRpe({ kind: "cardio", name: "Zone 2 Cardio (Bike)" }), 6);
  assert.equal(EF.prescribedRpe({ kind: "intervals", name: "VO2max Intervals: 4 min hard / 3 min easy" }), 8);
  assert.equal(EF.prescribedRpe({ kind: "intervals", name: "Uphill Walk Intervals: 1 min brisk / 2 min easy" }), 7);
  assert.equal(EF.prescribedRpe({ kind: "warmup", name: "Warm-up: Easy Walk" }), 5);
  assert.equal(EF.prescribedRpe({ kind: "metcon", protocol: "emom", name: "EMOM 10" }), 8);
  assert.equal(EF.startRpe(null, null, { kind: "cardio", name: "Zone 2 Cardio (Bike)" }), 6);
});

test("clicking the RPE or RIR rating on the last set also presses Done, and every prescribed set starts at its target effort", async () => {
  const { placeRamps } = await import("../ramp.mjs");
  const { plannedSets } = await import("../tools.mjs");
  const arr = [{ name: "Warm-up: Ramp-up Sets for Back Squats", kind: "warmup", sets: [] },
    { name: "Back Squats", kind: "lift", tracking: "weighted", implement: "barbell", targetRepMin: 5, targetRir: 2, sets: [{ weight: 225, reps: 5, rir: 2, completed: false }] }];
  placeRamps(arr, { unit: "lb" });
  assert.equal(arr[0].targetRir, 5);
  assert.ok(arr[0].sets.every(s => s.rir === 5), "ramp-up sets preset to easy RIR 5");
  const planned = plannedSets({ key: "sq", tracking: "weighted", targetSets: 2, targetRepMin: 6, targetRir: 3 }, [{ exercises: [{ key: "sq", sets: [{ reps: 6, weight: 200, rir: 0, completed: true }] }] }]);
  assert.ok(planned.every(s => s.rir === 3), "plannedSets uses prescribed targetRir instead of stale last-session RIR");
  const e = { kind: "lift", targetRir: 4, sets: [{ rir: 2, completed: false }, { rir: 1, completed: true }] };
  EF.syncSetEffort(e);
  assert.deepEqual(e.sets.map(s => s.rir), [4, 1], "syncSetEffort updates open sets without rewriting finished sets");
  assert.match(trainSrc, /if \(el\._autoFold && exerciseDone\) e\.closed = true;/);
  for (const name of ["finishRpe", "finishRir"]) {
    const body = trainSrc.slice(trainSrc.indexOf(`  ${name}(el) {`), trainSrc.indexOf("\n  },", trainSrc.indexOf(`  ${name}(el) {`)));
    assert.match(body, /_autoFold = true/, `${name} folds the card when the last set is rated`);
  }
  const setRpeBody = trainSrc.slice(trainSrc.indexOf("  setRpe(el) {"), trainSrc.indexOf("  exRest(el) {"));
  assert.match(setRpeBody, /_autoFold: true/);
  const effortBody = trainSrc.slice(trainSrc.indexOf("  exEffort(el) {"), trainSrc.indexOf("  amrapExtra(el) {"));
  assert.match(effortBody, /_autoFold: true/);
  assert.match(trainSrc, /<section class="card ex closed" id="excard-\$\{e\.id\}">/, "closed card keeps its anchor id");
});
