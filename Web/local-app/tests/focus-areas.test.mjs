// focus-areas.test.mjs — Build Your Program focus areas: body parts + anaerobic systems (7.83.0).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";

const base = { ...PG.defaultAnswers(), daysPerWeek: 4, sessionLength: 90, equipment: "Full Gym", trainingYears: 3, priorities: ["muscle", "strength", "longevity", "mobility"] };

test("focus areas validate, cap at three, and default to none", () => {
  assert.deepEqual(PG.normalizeAnswers({}).focusAreas, []);
  assert.deepEqual(PG.normalizeAnswers({ focusAreas: ["Chest", "silly", "Back", "Quads", "Core"] }).focusAreas, ["Chest", "Back", "Quads"]);
  assert.deepEqual(PG.normalizeAnswers({ focusAreas: "Chest" }).focusAreas, []);
});

test("a focused part trains ~1.5x within its MRV cap and gains priority", () => {
  const plain = PG.volumeTargets(PG.normalizeAnswers(base));
  const focused = PG.volumeTargets(PG.normalizeAnswers({ ...base, focusAreas: ["Chest"] }));
  assert.ok(focused.Chest.hi > plain.Chest.hi, `Chest ${plain.Chest.hi} -> ${focused.Chest.hi}`);
  assert.ok(focused.Chest.hi <= focused.Chest.mrv, "the recoverable cap still holds");
  assert.equal(focused.Chest.priority, true);
  assert.equal(focused.Back.hi, plain.Back.hi, "unfocused parts unchanged");
});

test("explosive power adds a heavy day; lactate power adds a circuit day", () => {
  const days = a => PG.generateProgram({ ...base, focusAreas: a }).days.filter(d => d.items.some(i => i.kind === "lift"));
  const plain = days([]);
  const heavy = ds => ds.filter(d => d.intensity === "heavy").length;
  assert.ok(plain.length >= 2, "test needs two strength days");
  assert.ok(heavy(days(["phosphagen"])) > heavy(plain), "phosphagen adds heavy work");
  assert.ok(days(["glycolytic"]).some(d => d.intensity === "circuit"), "glycolytic adds a circuit day");
  assert.ok(!plain.some(d => d.intensity === "circuit"), "no focus: no circuit day");
  assert.deepEqual(days([]).map(d => d.intensity), plain.map(d => d.intensity), "no focus: mix untouched");
});
