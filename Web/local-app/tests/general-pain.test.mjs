// general-pain.test.mjs — headache (Head), abdomen pain and chest pain are loggable areas that steer the
// program differently: bracing lifts out for abdomen, everything above a light effort out for chest.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as PR from "../pain-rules.mjs";
import * as PP from "../pain-plan.mjs";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as L from "../local-game.mjs";

const NOW = 1_800_000_000, DAY = 86400;
const lifts = p => p.days.flatMap(d => d.items.filter(i => i.kind === "lift").map(i => i.name));
const flagged = (p, area) => [...new Set(lifts(p).filter(n => PG.injuryFlags(n).includes(area)))];
const build = (t, a, at = NOW) => PM.buildFromAnswers(t, a, at * 1000);
const fresh = () => { const store = L.freshStore(), id = "hero"; return { store, id, t: L.training(store, id), answers: { ...PG.defaultAnswers(), daysPerWeek: 4 } }; };

test("Abdomen and Chest are pain and injury areas", () => {
  assert.ok(PR.PAIN_AREAS.includes("Abdomen"));
  assert.ok(PR.PAIN_AREAS.includes("Chest"));
  assert.ok(PP.AREAS.includes("Abdomen"));
  assert.ok(PP.AREAS.includes("Chest"));
  assert.ok(PG.INJURY_AREAS.includes("Abdomen"));
  assert.ok(PG.INJURY_AREAS.includes("Chest"));
});

test("an Abdomen injury keeps out bracing lifts and leaves supported work", () => {
  for (const equipment of ["Full Gym", "Bodyweight"]) {
    const { t, answers } = fresh();
    const p = build(t, { ...answers, equipment, priorities: ["strength", "muscle", "sport"], injuries: ["Abdomen"] });
    assert.deepEqual(flagged(p, "Abdomen"), [], equipment);
    for (const n of ["Back Squats", "Deadlifts", "Overhead Press", "Pull-ups", "Barbell Rows", "Plank", "Farmer's Carry", "Push-ups"]) assert.ok(!lifts(p).includes(n), `${equipment}: ${n} is out`);
    assert.ok(lifts(p).length >= 4, `${equipment}: still a real program`);
  }
});

test("a Chest injury leaves only light work: no compounds, no conditioning, still real days", () => {
  for (const equipment of ["Full Gym", "Bodyweight"]) {
    const { t, answers } = fresh();
    const p = build(t, { ...answers, equipment, priorities: ["strength", "muscle", "sport"], injuries: ["Chest"] });
    assert.deepEqual(flagged(p, "Chest"), [], equipment);
    assert.ok(lifts(p).length >= 4, `${equipment}: still a real program`);
    assert.deepEqual(p.days.flatMap(d => d.items.filter(i => i.kind === "metcon").map(i => i.name)), [], `${equipment}: no conditioning`);
    assert.deepEqual(p.days.flatMap(d => d.items.filter(i => i.kind === "intervals").map(i => i.name)), [], `${equipment}: no intervals`);
    assert.equal(p.days.filter(d => !d.items.length).length, 0, `${equipment}: no empty days`);
    for (const n of ["Back Squats", "Deadlifts", "Barbell Bench Press", "Overhead Press", "Pull-ups"]) assert.ok(!lifts(p).includes(n), `${equipment}: ${n} is out`);
  }
});

test("supported machines and light arms do not load the abdomen", () => {
  for (const n of ["Machine Chest Press", "Barbell Curls", "Leg Curls", "Seated Cable Rows", "Chest-Supported Rows", "Lateral Raises", "Face Pulls"]) assert.ok(!PG.injuryFlags(n).includes("Abdomen"), n);
  for (const n of ["Back Squats", "Romanian Deadlifts", "Overhead Press", "Pull-ups", "Plank", "Toes-to-Bar", "Farmer's Carry", "Push-ups", "Wall Sits"]) assert.ok(PG.injuryFlags(n).includes("Abdomen"), n);
});

test("the pain plan for chest and abdomen: own tips, and chest says stop and get checked", () => {
  const chest = PP.painPlan({ area: "Chest", events: [], injuries: ["Chest"], now: NOW * 1000 });
  assert.match(chest.avoid, /Stop exercising/);
  assert.match(chest.train, /Easy walking/);
  assert.ok(chest.redFlags.some(f => /emergency services/i.test(f)), "chest red flags say when to call");
  const abd = PP.painPlan({ area: "Abdomen", events: [], injuries: ["Abdomen"], now: NOW * 1000 });
  assert.match(abd.avoid, /braces your midsection/);
  assert.match(abd.train, /chest-supported rows/);
});
