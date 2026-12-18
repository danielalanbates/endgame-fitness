// deltoid-loads.test.mjs — front and deltoid raises get a first-session load estimate like lateral raises do.
// From Daniel's report on 2026-12-18: a programmed deltoid raise came out with no weight (and the scheme read
// "2 × 10" — two sets after pain regulation — next to empty weight boxes, which read as "reps 2, no weight").
// Before this fix, LOAD_RULES had no deltoid/front-raise rule, so estimateLoad returned null and the train view
// left every weight box empty.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import * as PM from "../program-model.mjs";

const profile = { bench5RM: 200 };
const answers = { trainingYears: 3, sex: "male" };
const est = (name, implement = null) => PM.estimateLoad(name, {}, answers, 10, 2, "lb", implement);

test("shoulder raises programmed from the library get a load, on the lateral-raise basis", () => {
  for (const name of ["Alternating Deltoid Raise", "Standing Low-Pulley Deltoid Raise", "Dumbbell Raise",
    "Front Cable Raise", "Front Dumbbell Raise", "Front Plate Raise", "Front Two-Dumbbell Raise",
    "Side Laterals to Front Raise", "Single Dumbbell Raise",
    "Standing Dumbbell Straight-Arm Front Delt Raise Above Head", "Standing Front Barbell Raise Over Head"]) {
    assert.ok(est(name) > 0, `${name} estimates a first-session load`);
  }
  assert.equal(est("Alternating Deltoid Raise"), est("Lateral Raises"), "same basis as a lateral raise");
});

test("the cable implement survives for cable raises", () => {
  assert.ok(est("Standing Low-Pulley Deltoid Raise", "cable") > 0, "cable raise estimates on the cable stack");
});

test("stretches and bodyweight leg/hip raises still get no load", () => {
  for (const name of ["Seated Front Deltoid", "Shoulder Raise", "Front Leg Raises", "Rear Leg Raises",
    "Side Leg Raises", "Bent-Knee Hip Raise", "Hanging Leg Raise", "Skill: Tuck L-Sit Hold"]) {
    assert.equal(est(name), null, `${name} stays a no-load first session`);
  }
});
