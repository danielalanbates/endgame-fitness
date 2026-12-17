// cooldown-one-set.test.mjs — mobility moves that close a training day are one set; mobility and recovery days keep two.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Daniel (7.39.0): "Why is thoracic rotations 2 sets of 10? ... As a cooldown, it should just be 1 set." The per-set count stays
// ("1 × 10 each side"), and exercise names never change, so saved history still matches.
import test from "node:test";
import assert from "node:assert/strict";
import * as SP from "../smart-planner.mjs";
import * as PG from "../program-generator.mjs";
import * as GL from "../goals.mjs";
import { parseTarget, schemeText } from "../plan-text.mjs";

const POOL = new Map(SP.MOBILITY_POOL.map(d => [d.name, d.scheme]));
const mobility = items => items.filter(it => it.kind === "mobility");
const sets = it => parseInt(String(it.reps).split("x")[0], 10);

test("oneSet keeps the reps or hold and makes it a single set", () => {
  assert.equal(SP.oneSet("2x10"), "1x10");
  assert.equal(SP.oneSet("2x45s"), "1x45s");
  assert.equal(SP.oneSet("2x5"), "1x5");
  assert.equal(SP.oneSet("3x30s"), "1x30s");
});

test("a cooldown after lifting, zone 2 or intervals is one set of each mobility move", () => {
  const ctx = SP.makeCtx({ goal: "Longevity", sessionLength: 60 });
  for (const kind of ["strength", "mixed", "zone2", "intervals", "gentleIntervals"]) {
    for (let variant = 0; variant < 6; variant++) {
      const mob = mobility(SP.build({ kind, variant }, ctx).items);
      for (const it of mob) {
        assert.equal(sets(it), 1, `${kind} ${variant}: ${it.name} ${it.reps}`);
        assert.equal(it.reps, SP.oneSet(POOL.get(it.name)), "same reps or hold per set as the pool");
      }
    }
  }
  assert.ok(mobility(SP.build({ kind: "strength", variant: 0 }, ctx).items).length, "the strength day has a mobility cooldown to check");
});

test("mobility and recovery days keep two sets, since mobility is the day's work", () => {
  const ctx = SP.makeCtx({ goal: "Longevity", sessionLength: 60 });
  for (const kind of ["mobility", "recovery"]) {
    const mob = mobility(SP.build({ kind, variant: 1 }, ctx).items);
    assert.ok(mob.length, kind);
    for (const it of mob) assert.equal(it.reps, POOL.get(it.name), `${kind}: ${it.name}`);
  }
  // A flexibility goal's "Strength + Mobility" day: the mobility half is the main work, not a cooldown.
  const flex = SP.makeCtx({ goal: "Increase Flexibility", sessionLength: 60 });
  const mob = mobility(SP.build({ kind: "mixed", variant: 0 }, flex).items);
  assert.ok(mob.length);
  for (const it of mob) assert.equal(it.reps, POOL.get(it.name), `flexibility mixed: ${it.name}`);
});

test("in a generated program, mobility closing a lifting or cardio day is one set and names are unchanged", () => {
  let checked = 0;
  for (const [id, level, days] of [["general-strength", "beginner", 4], ["marathon", "intermediate", 3], ["fat-loss", "beginner", 3]]) {
    const p = PG.generateProgram(GL.applyGoalToAnswers({ daysPerWeek: days, sessionsPerDay: 1, equipment: "Full Gym", priorities: ["mobility"] }, { id, level, ...(id === "marathon" ? { goalTimeSecs: 12600 } : {}) }));
    for (const day of p.days) {
      if (["mobility", "recovery"].includes(day.kind)) continue;
      if (day.kind === "mixed" && /Mobility/.test(day.label)) continue;
      for (const it of mobility(day.items)) {
        assert.ok(POOL.has(it.name), `name unchanged: ${it.name}`);
        assert.equal(sets(it), 1, `${day.label}: ${it.name} ${it.reps}`);
        checked++;
      }
    }
  }
  assert.ok(checked > 0, "some cooldown mobility was checked");
});

test("a one-set cooldown reads as 1 × 10 each side", () => {
  const t = parseTarget(`Thoracic Rotations ${SP.oneSet("2x10")}`);
  assert.equal(t.sets, 1);
  assert.equal(schemeText(t), "1 × 10 each side");
  assert.equal(schemeText(parseTarget(`Cat-Cow ${SP.oneSet("2x10")}`)), "1 × 10");
});
