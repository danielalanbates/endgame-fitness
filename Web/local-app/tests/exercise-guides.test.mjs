// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as SP from "../smart-planner.mjs";
import * as GY from "../gymnastics.mjs";
import * as EG from "../exercise-guides.mjs";

test("every SmartPlanner catalog lift, drill, skill and warm-up has a curated guide", () => {
  for (const m of SP.CATALOG) {
    const dir = EG.directionsFor(m.name);
    assert.ok(dir, `missing guide for ${m.name}`);
    assert.ok(dir.cue && dir.steps.length > 0 && dir.safety, `incomplete guide for ${m.name}`);
  }
  for (const pool of [SP.MOBILITY_POOL, SP.BALANCE_POOL, SP.STABILITY_POOL]) {
    for (const d of pool) {
      const dir = EG.directionsFor(d.name);
      assert.ok(dir && dir.steps.length > 0, `missing drill guide for ${d.name}`);
    }
  }
  for (const v of Object.values(GY.LADDER)) {
    const dir = EG.directionsFor("Skill: " + v[0]);
    assert.ok(dir && dir.steps.length > 0, `missing skill guide for ${v[0]}`);
  }
  const ramp = EG.directionsFor("Ramp-up Sets for Back Squats (2-3 lighter sets)");
  assert.ok(ramp.cue.includes("Back Squats") || ramp.steps.some(s => s.includes("Back Squats")));
  const z2 = EG.directionsFor("Zone 2 Cardio");
  assert.match(z2.cue, /60-70%/);
});

test("implement-first names and library fallback resolve cleanly", () => {
  const db = EG.directionsFor({ name: "Kettlebell Goblet Squats", baseName: "Goblet Squats" });
  assert.ok(db && db.steps.length > 0 && db.safety);
  const customLib = EG.directionsFor("Custom Cable Pull", { instructions: ["Stand tall and pull smoothly to your chest. Keep shoulders down."] });
  assert.ok(customLib && customLib.steps.length === 1 && customLib.cue.length > 0);
});
