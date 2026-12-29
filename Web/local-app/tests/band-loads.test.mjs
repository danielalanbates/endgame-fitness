// Copyright (c) 2026 Daniel Bates. All rights reserved.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as PM from "../program-model.mjs";

test("a band is the load for band lifts, not bodyweight", () => {
  for (const n of ["Band Lat Pulldowns", "Band Rows", "Band Curls", "Band Pushdowns", "Band Lateral Raises", "Band Face Pulls", "Banded Pull-Apart"]) {
    assert.equal(PM.isBandLoaded(n), true, n);
    assert.equal(PM.isBodyweightMove(n), false, n);
  }
  assert.equal(PM.implementOf("Banded Pull-Apart"), "band");
});

test("band-assisted pull-ups and rows on straps stay bodyweight", () => {
  assert.equal(PM.isBandLoaded("Band-Assisted Pull-ups"), false);
  assert.equal(PM.isBodyweightMove("Band-Assisted Pull-ups"), true);
  assert.equal(PM.isBodyweightMove("Push-ups"), true);
  assert.equal(PM.isBandLoaded("Push-ups"), false);
  assert.equal(PM.isBandLoaded("Lat Pulldowns"), false);
});

test("the chosen implement decides: a Pallof press on a band is band work, on a cable it is not", () => {
  assert.equal(PM.isBandLoaded("Pallof Press", "band"), true);
  assert.equal(PM.isBandLoaded("Pallof Press", "cable"), false);
});

test("the band lat pulldown carries a band tension, never bodyweight", () => {
  const ex = { name: "Band Lat Pulldowns", baseName: "Band Lat Pulldowns", key: "Band Lat Pulldowns", tracking: "weighted", implement: "band", kind: "accessory", targetSets: 3, targetRepMin: 12, targetRepMax: 15, targetRir: 2 };
  const out = PM.prescribeSets(ex, { answers: { equipment: "Home Gym" } }, { week: 1, day: 1 }, { sessions: [], unit: "lb" });
  assert.doesNotMatch(String(out.note || ""), /bodyweight/i);
  assert.match(String(out.note || ""), /band tension/i);
  assert.ok(out.sets.every(s => s.weight > 0), "every band move opens with a tension to adjust");
});
