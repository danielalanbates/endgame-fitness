// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// Handle bands and loop bands are separate equipment: loop bands gate pull-up
// assistance (moves and warm-ups), handle bands gate band-loaded lifts.
import test from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";
import * as SP from "../smart-planner.mjs";
import * as BW from "../bodyweight.mjs";

const lifts = p => p.days.flatMap(d => d.items.filter(i => i.kind === "lift").map(i => i.name));

test("legacy 'band' ticks migrate to both new band items", () => {
  const g = PG.gearList({ gear: ["band", "dumbbell"] });
  assert.ok(g.includes("bandHandle") && g.includes("bandLoop"), `got ${g}`);
});

test("handle bands alone never program pull-up assistance", () => {
  const p = PG.generateProgram({ ...PG.defaultAnswers(), gear: ["bandHandle", "pullupBar", "dumbbell"], gearExact: true, daysPerWeek: 4, trainingYears: 3 });
  assert.ok(!lifts(p).includes("Band-Assisted Pull-ups"), `got ${lifts(p).filter(n => /assist/i.test(n))}`);
});

test("loop bands alone never program handle-band lifts", () => {
  const p = PG.generateProgram({ ...PG.defaultAnswers(), gear: ["bandLoop", "pullupBar", "dumbbell"], gearExact: true, daysPerWeek: 4, trainingYears: 3 });
  for (const n of ["Band Rows", "Band Curls", "Band Pushdowns", "Band Lateral Raises", "Band Face Pulls", "Band Lat Pulldowns"]) assert.ok(!lifts(p).includes(n), `${n} needs handle bands`);
});

test("pull-up warm-up assistance needs loop bands", () => {
  const ex = { name: "Pull-ups", kind: "lift", sets: [{ reps: 5 }] };
  const base = { answers: { equipment: "Full Gym" }, gear: ["bandHandle"], profile: { age: 30 } };
  const withLoop = BW.bodyweightWarmupPlan(ex, { ...base, gear: ["bandLoop"] });
  const noLoop = BW.bodyweightWarmupPlan(ex, { ...base, gear: ["bandHandle"] });
  const txt = w => JSON.stringify(w);
  assert.ok(/assist/i.test(txt(withLoop)), "loop bands assist the warm-up");
  assert.ok(!/Band\/machine assisted/.test(txt(noLoop)), `handle bands must not assist: ${txt(noLoop).slice(0, 300)}`);
});

test("a player's own training years beat the goal's level (ten years is not a beginner build)", () => {
  const base = { ...PG.defaultAnswers(), priorities: ["muscle"], equipment: "Full Gym", daysPerWeek: 4 };
  const novice = PG.generateProgram({ ...base, trainingYears: 0, pursuitGoal: { id: "bodybuilding", level: "beginner" } });
  const veteran = PG.generateProgram({ ...base, trainingYears: 10, yearsOwn: true, pursuitGoal: { id: "bodybuilding", level: "beginner" } });
  const sets = p => p.days.flatMap(d => d.items.filter(i => i.kind === "lift").reduce((n, i) => n + (i.sets || 0), 0)).reduce((a, b) => a + b, 0);
  assert.ok(sets(veteran) > sets(novice), `veteran ${sets(veteran)} sets vs novice ${sets(novice)}`);
  assert.equal(PG.experienceFor(PG.yearsOf({ trainingYears: 10, yearsOwn: true, pursuitGoal: { id: "x", level: "beginner" } })), "Veteran");
});
