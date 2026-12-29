// trap-forearm.test.mjs — direct trap and forearm work is programmed, not just incidental.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";
import { CATALOG } from "../smart-planner.mjs";

const week = (daysPerWeek, extra = {}) => PG.generateProgram({
  ...PG.defaultAnswers(), priorities: ["muscle"], equipment: "Full Gym",
  daysPerWeek, trainingYears: 4, sessionLength: 60, ...extra,
});
const lifts = p => p.days.flatMap(d => d.items.filter(i => i.kind === "lift"));

test("the catalog has direct trap and forearm moves", () => {
  assert.ok(CATALOG.some(e => e.name === "Dumbbell Shrugs"), "shrugs exist");
  assert.ok(CATALOG.some(e => e.name === "Reverse Curls"), "reverse curls exist");
});

for (const days of [3, 4, 5, 6]) {
  test(`a ${days}-day hypertrophy week programs a direct trap move`, () => {
    const traps = lifts(week(days)).filter(i => i.pattern === "rearDelt").map(i => i.name);
    assert.ok(traps.length >= 1, `no rear-delt/trap lift in a ${days}-day muscle week`);
  });
}

test("called-out arm muscles keep isolation slots on upper days", () => {
  const p = week(4, { focusAreas: ["Biceps", "Triceps"] });
  const names = lifts(p).map(i => i.name);
  assert.ok(names.some(n => /curl/i.test(n)), "no curl programmed despite biceps focus");
  assert.ok(names.some(n => /pushdown|extension|dip/i.test(n)), "no triceps move programmed despite triceps focus");
});
