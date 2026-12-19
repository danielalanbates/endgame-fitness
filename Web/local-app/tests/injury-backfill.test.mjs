// injury-backfill.test.mjs — an injured day uses the allotted time instead of banking it.
// From Daniel's report on 2026-12-19: a 2-hour limit produced about an hour of programming, and "if the user is
// injured, shouldn't the program be implementing more beneficial training to get the best possible training in
// the user's allotted time?" When injuries or pain stops empty patterns, survivors grow past their normal caps
// and a joint-safe conditioner tops the day up to the limit.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";
import * as SP from "../smart-planner.mjs";

const build = (injuries, len = 120) => PG.generateProgram({
  daysPerWeek: 4, sessionLength: len, equipment: "Full Gym", trainingYears: 3,
  injuries, priorities: ["muscle", "strength", "longevity", "mobility"],
});
const upperDays = p => p.days.filter(d => /Upper Body/.test(d.label));
const minutes = d => d.items.reduce((a, it) => a + SP.duration(it), 0);

test("injured upper days grow survivors past normal caps and add a joint-safe conditioner", () => {
  const p = build(["Shoulder", "Elbow"]);
  const uppers = upperDays(p);
  assert.ok(uppers.length > 0, "upper days exist");
  for (const d of uppers) {
    const lifts = d.items.filter(i => i.kind === "lift");
    assert.ok(lifts.some(l => l.sets > 5), `${d.label}: a survivor grows past the intermediate compound cap (5)`);
    assert.ok(d.items.some(i => i.kind === "cardio"), `${d.label}: a conditioner tops the day up`);
    assert.ok(minutes(d) > 80, `${d.label}: uses the allotted time (${Math.round(minutes(d))} min)`);
    for (const it of d.items) for (const area of ["Shoulder", "Elbow"])
      assert.ok(!PG.injuryFlags(it.name).includes(area), `${it.name} stays out with a ${area} injury`);
  }
});

test("healthy days are untouched: normal caps, no strength-day conditioner", () => {
  const p = build([]);
  for (const d of upperDays(p)) {
    assert.ok(d.items.every(i => i.kind !== "cardio"), `${d.label}: no top-up conditioner when nothing is hurt`);
    for (const l of d.items.filter(i => i.kind === "lift"))
      assert.ok(l.sets <= 6, `${l.name}: within normal caps`);
  }
});
