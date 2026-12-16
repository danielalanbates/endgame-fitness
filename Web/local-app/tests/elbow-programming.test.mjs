// elbow-programming.test.mjs — a hurt elbow keeps out every press, row, pull-up, curl and triceps move, not only seven named lifts.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
//
// Daniel, 2026-12-16: "am I still gonna get asked to do multiple pushing exercises while I have a hurt elbow on day 1?"
// Before 7.33.0 the Elbow injury only excluded seven named exercises (skull crushers, dips, chin-ups and so on) and turned
// on joint care, so Day 1 still had a dumbbell press, rows, push-up drills and Tabata push-ups.
import test from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as L from "../local-game.mjs";

const NOW = 1_800_000_000, DAY = 86400; // seconds
const answers = (extra = {}) => ({ ...PG.defaultAnswers(), daysPerWeek: 4, ...extra });
const build = (a, t = { sessions: [] }) => (PM.buildFromAnswers(t, a, NOW * 1000), t.customProgram);
const names = (p, kinds) => p.days.flatMap(d => d.items.filter(it => !kinds || kinds.includes(it.kind)).map(it => it.name));
const elbowMoves = p => [...new Set(names(p).filter(n => PG.injuryFlags(n).includes("Elbow")))];

test("presses, rows, pull-ups, curls and triceps lifts are flagged for the elbow; flyes, raises and face pulls are not", () => {
  const flagged = n => PG.injuryFlags(n).includes("Elbow");
  for (const n of ["Barbell Bench Press", "Overhead Press", "Dumbbell Shoulder Press", "Neutral-Grip Dumbbell Press", "Machine Chest Press", "Push-ups",
    "Barbell Rows", "Chest-Supported Rows", "Pull-ups", "Chin-ups", "Band-Assisted Pull-ups", "Lat Pulldowns", "Barbell Curls", "Skull Crushers", "Weighted Dips"])
    assert.ok(flagged(n), `${n} loads the elbow`);
  for (const n of ["Dumbbell Flyes", "Pec Deck", "Lateral Raises", "Band Lateral Raises", "Face Pulls", "Rear Delt Flyes", "Back Squats", "Dead Bug", "Sliding Leg Curls", "Band Rows"])
    assert.ok(!flagged(n), `${n} leaves the elbow alone`);
});

test("names outside the catalog (warm-ups, drills, Tabata and metcon moves) are judged by their words", () => {
  const flagged = n => PG.injuryFlags(n).includes("Elbow");
  for (const n of ["Tabata: Pushups", "Push-up", "Burpees", "Ring Rows", "Dumbbell Curls", "Handstand Hold"]) assert.ok(flagged(n), `${n} loads the elbow`);
  for (const n of ["Warm-up: Scapular Push-ups (10)", "Leg Curls", "Leg Press", "Back Extensions", "Warm-up: Leg Swings (10 each leg)", "Tabata: Bodyweight Squats"]) assert.ok(!flagged(n), `${n} leaves the elbow alone`);
});

test("a warm-up for a lift carries that lift's elbow load: ramp-up sets for a bench press yes, a practice set of band rows no", () => {
  assert.ok(PG.injuryFlags("Warm-up: Ramp-up Sets for Barbell Bench Press (2-3 lighter sets building to your working weight)").includes("Elbow"));
  assert.ok(!PG.injuryFlags("Warm-up: Practice Set of Band Rows (1 easy set at half your reps)").includes("Elbow"));
  assert.ok(!PG.injuryFlags("Practice Set of Band Rows (1 easy set at half your reps)").includes("Elbow"), "with or without the Warm-up: prefix");
});

test("with an elbow injury no day of the program holds an elbow-loading move, whatever the goal, days or equipment", () => {
  for (const equipment of ["Full Gym", "Dumbbells Only", "Bodyweight Only"]) for (const daysPerWeek of [3, 4, 5, 6]) for (const first of ["strength", "muscle", "fatLoss", "longevity"]) {
    const p = build(answers({ equipment, daysPerWeek, priorities: [first, ...PG.defaultAnswers().priorities.filter(x => x !== first)], injuries: ["Elbow"] }));
    assert.deepEqual(elbowMoves(p), [], `${equipment}, ${daysPerWeek} days, ${first}: nothing may load the elbow`);
    assert.equal(p.days.filter(d => !d.items.length).length, 0, "no day is left empty");
  }
});

test("without the injury the same program still presses and rows (the rule only applies when the player lists the elbow)", () => {
  const p = build(answers({ injuries: [] }));
  assert.ok(elbowMoves(p).length > 0);
});

test("stop-level elbow pain routes around every elbow-loading lift, even with no injury ticked", () => {
  const store = L.freshStore(), id = "hero", t = L.training(store, id), a = answers({ injuries: [] });
  const before = names(build(a, t), ["lift"]).filter(n => PG.injuryFlags(n).includes("Elbow"));
  assert.ok(before.length > 0, "the plain program has elbow-loading lifts");
  const press = before[0];
  L.logPain(store, id, { exercise: press, severity: 8, timing: "during", area: "Elbow", at: NOW - DAY }, NOW);
  const after = build(a, t);
  assert.deepEqual(names(after, ["lift"]).filter(n => before.includes(n)), [], "every lift that loads the elbow is out");
});
