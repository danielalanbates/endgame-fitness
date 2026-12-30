// implement-rep-comp.test.mjs — swapping to a lighter implement raises the rep range so the work stays
// roughly constant (Daniel, 2026-12-21: barbell RDL 125 lb vs dumbbell 50s kept the same reps).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as PM from "../program-model.mjs";

const bb = { implement: "barbell", targetRepMin: 8, targetRepMax: 12, sets: [{ weight: 125 }] };
const db = { implement: "dumbbell", targetRepMin: 8, targetRepMax: 12, sets: [{ weight: 50 }] };

test("dumbbell loads count per hand: 2x50 vs 125 totals", () => {
  assert.equal(PM.totalLoadOf(bb, 125), 125);
  assert.equal(PM.totalLoadOf(db, 50), 100);
});

test("lighter pair bumps 8-12 to 10-15", () => {
  assert.deepEqual(PM.compensateReps(bb, db), { repMin: 10, repMax: 15 });
});

test("no bump when the new total is within 5%", () => {
  const same = { implement: "dumbbell", targetRepMin: 8, targetRepMax: 12, sets: [{ weight: 62.5 }] };
  assert.equal(PM.compensateReps(bb, same), null);
});

test("no bump when swapping heavier", () => {
  assert.equal(PM.compensateReps(db, bb), null);
});

test("no bump without weights or rep ranges, and high-rep schemes are left alone", () => {
  assert.equal(PM.compensateReps({ ...bb, sets: [] }, db), null);
  assert.equal(PM.compensateReps({ ...bb, targetRepMin: null }, db), null);
  assert.equal(PM.compensateReps({ ...bb, targetRepMin: 15, targetRepMax: 30 }, { ...db, targetRepMin: 15, targetRepMax: 30 }), null);
});

test("scaling is capped so a huge drop never programs silly reps", () => {
  const tiny = { implement: "dumbbell", targetRepMin: 8, targetRepMax: 12, sets: [{ weight: 10 }] };
  assert.deepEqual(PM.compensateReps(bb, tiny), { repMin: 16, repMax: 24 });
});

test("a second swap works from the pre-compensation range, never compounding", () => {
  const bumped = { implement: "dumbbell", targetRepMin: 10, targetRepMax: 15, repBase: { min: 8, max: 12 }, sets: [{ weight: 50 }] };
  assert.deepEqual(PM.compensateReps(bumped, { implement: "dumbbell", targetRepMin: 10, targetRepMax: 15, sets: [{ weight: 40 }] }), { repMin: 10, repMax: 15 }, "from the 8-12 base, not the bumped 10-15");
});
