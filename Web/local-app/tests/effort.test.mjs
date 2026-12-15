// effort.test.mjs — effort boxes (RPE 5-10 stored as reps in reserve) and what the post-workout answers change next time.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as EF from "../effort.mjs";
import * as CK from "../checkins.mjs";

test("RPE and reps in reserve are the same number seen from two sides", () => {
  assert.deepEqual(EF.RPE_STEPS.map(EF.rirFromRpe), [5, 4, 3, 2, 1, 0]);
  assert.deepEqual([5, 4, 3, 2, 1, 0].map(EF.rpeFromRir), [5, 6, 7, 8, 9, 10]);
  for (const r of EF.RPE_STEPS) assert.equal(EF.rpeFromRir(EF.rirFromRpe(r)), r);
  assert.equal(EF.rirFromRpe(3), 5, "anything easier than 5 is 5 in reserve");
  assert.equal(EF.rpeFromRir(null), null); assert.equal(EF.rpeFromRir(undefined), null); assert.equal(EF.rpeFromRir(""), null);
  assert.equal(EF.rpeFromRir(8), 5, "more than 5 left still reads as the easiest box");
  for (const r of EF.RPE_STEPS) assert.ok(EF.RPE_WORDS[r], `words for ${r}`);
});

test("every set finishes with an effort box; only the club-style blocks keep their own flow", () => {
  for (const e of [{ name: "Barbell Back Squats", kind: "lift", tracking: "weight" }, { name: "Cable Curls", tracking: "weight" }, { name: "Clean and Jerk", kind: "power" },
    { name: "Thoracic Rotations", kind: "mobility" }, { name: "Dead Bug", kind: "stability" }, { name: "Plank", tracking: "timed" }, { name: "Warm-up: Leg Swings (10 each leg)", kind: "warmup" },
    { name: "Skill: Tuck L-Sit Hold", kind: "power" }, { name: "Zone 2 Cardio (Bike)", kind: "cardio", tracking: "timed" }])
    assert.equal(EF.isRated(e), true, e.name);
  for (const e of [{ name: "EMOM 20", kind: "metcon", protocol: "emom" }, { name: "Tabata: Pushups", kind: "metcon", protocol: "tabata" }, { name: "AMRAP 3", protocol: "amrap" }, null])
    assert.equal(EF.isRated(e), false, e?.name);
});
test("the boxes lead with reps in reserve and carry the RPE underneath", () => {
  assert.deepEqual(EF.BOXES.map(b => b.label), ["5+", "4", "3", "2", "1", "0"]);
  assert.deepEqual(EF.BOXES.map(b => b.rpe), [5, 6, 7, 8, 9, 10]);
  assert.deepEqual(EF.BOXES.map(b => b.rir), [5, 4, 3, 2, 1, 0]);
  assert.equal(EF.rirText(2), "2"); assert.equal(EF.rirText(7), "5+"); assert.equal(EF.rirText(0), "0"); assert.equal(EF.rirText(null), "");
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
