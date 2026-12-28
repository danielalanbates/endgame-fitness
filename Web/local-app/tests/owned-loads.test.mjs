// Loads stay within the weights the player owns: no 60 lb dumbbell lift for someone whose heaviest pair is 50 lb.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";

const day = n => new Date(Date.UTC(2026, 11, n)).toISOString();
const arnold = (w, reps = 8) => ({ id: `s${w}`, date: day(20), exercises: [{ name: "Arnold Dumbbell Press", key: "Arnold_Dumbbell_Press", targetRepMin: 8, targetRepMax: 12,
  sets: [1, 2, 3].map(() => ({ reps, weight: w, rir: 2, completed: true })) }] });
const ex = () => ({ name: "Arnold Dumbbell Press", key: "Arnold_Dumbbell_Press", tracking: "weighted", kind: "accessory", targetRepMin: 8, targetRepMax: 12, targetSets: 3, targetRir: 2 });
const prog = answers => PG.generateProgram({ ...PG.defaultAnswers(), ...answers });
const top = rx => Math.max(...rx.sets.map(s => s.weight || 0));

test("a lift from the full library knows its implement from its name", () => {
  assert.equal(PM.implementOf("Arnold Dumbbell Press", null), "dumbbell");
  assert.equal(PM.implementOf("Kettlebell Arnold Press", null), "kettlebell");
  assert.equal(PM.implementOf("Seated DB Shoulder Press", null), "dumbbell");
  assert.equal(PM.implementOf("Cable Face Pull Variation", null), null);
});

test("ticked dumbbells cap a swapped-in lift, and the extra effort becomes reps and a slow lowering", () => {
  const p = prog({ equipment: "Full Gym", gear: ["dumbbell", "bench"], weights: { dumbbell: [10, 20, 30, 40, 50] }, weightsUnit: "lb" });
  const rx = PM.prescribeSets(ex(), p, null, { sessions: [arnold(60, 10)], unit: "lb" });
  assert.equal(top(rx), 50, "never heavier than the heaviest pair");
  assert.ok(rx.sets.every(s => s.reps > 10), `reps rise to make 50 lb as hard: ${rx.sets.map(s => s.reps)}`);
  assert.match(rx.note, /Your heaviest is 50 lb: do \d+ reps and take 3 seconds to lower each one\./);
});

test("runaway reps stop at 30: a set that already grew past the cap is pulled back, and the note matches the rows", () => {
  const p = prog({ equipment: "Full Gym", gear: ["dumbbell", "bench"], weights: { dumbbell: [10, 20, 30, 40, 45] }, weightsUnit: "lb" });
  const rx = PM.prescribeSets(ex(), p, null, { sessions: [arnold(60, 31)], unit: "lb" });
  assert.equal(top(rx), 45, "never heavier than the heaviest pair");
  assert.ok(rx.sets.every(s => s.reps <= 30), `reps capped at 30: ${rx.sets.map(s => s.reps)}`);
  const most = Math.max(...rx.sets.map(s => s.reps));
  assert.match(rx.note, new RegExp(`Your heaviest is 45 lb: do ${most} reps and take 3 seconds to lower each one\\.`));
});

test("at home with nothing ticked, the usual home set (to 50 lb) is assumed", () => {
  const a = PG.normalizeAnswers({ equipment: "Home Gym" });
  assert.equal(PM.heaviestOwned("dumbbell", a), 50);
  assert.equal(PM.snapToOwned(62, "dumbbell", a), 50);
  assert.equal(PM.heaviestOwned("barbell", a), 0, "plates are not a fixed-size implement");
});

test("a full gym with nothing ticked is not guessed at, but a heavy dumbbell load says where to set it", () => {
  const p = prog({ equipment: "Full Gym" });
  assert.equal(PM.ownedList("dumbbell", p.answers), null);
  const rx = PM.prescribeSets(ex(), p, null, { sessions: [arnold(60, 10)], unit: "lb" });
  assert.ok(top(rx) > 50);
  assert.match(rx.note, /dumbbells\? Tick the ones you have under Equipment/);
});

test("within what they own, nothing changes", () => {
  const p = prog({ equipment: "Full Gym", gear: ["dumbbell", "bench"], weights: { dumbbell: Array.from({ length: 20 }, (_, i) => 5 * (i + 1)) }, weightsUnit: "lb" });
  const rx = PM.prescribeSets(ex(), p, null, { sessions: [arnold(30, 10)], unit: "lb" });
  assert.ok(top(rx) >= 30 && top(rx) <= 40);
  assert.doesNotMatch(rx.note || "", /heaviest/i);
});

test("setup asks for the heaviest dumbbells and turns the answer into the owned list", () => {
  const src = readFileSync(new URL("../app.mjs", import.meta.url), "utf8");
  assert.match(src, /Heaviest dumbbells you can use/);
  assert.match(src, /\.\.\.ownedDumbbells\(o, metric\)/);
  const a = PG.normalizeAnswers({ weights: { dumbbell: PG.WEIGHT_SETS.dumbbell.lb.filter(x => x <= 40) }, weightsUnit: "lb" });
  assert.deepEqual(a.weights.dumbbell, [5, 10, 15, 20, 25, 30, 35, 40]);
});

test("an exercise's Done button turns green and pulses once every set is done, and stays still under reduced motion", () => {
  const train = readFileSync(new URL("../views-train.mjs", import.meta.url), "utf8"), css = readFileSync(new URL("../style.css", import.meta.url), "utf8");
  assert.match(train, /btn sm ex-done\$\{e\.sets\.length > 0 && e\.sets\.every\(s => s\.completed\) \? " ready" : ""\}/);
  assert.match(css, /\.btn\.ex-done\.ready \{ background: var\(--ok\);[^}]*animation: donePulse/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.btn\.ex-done\.ready \{ animation: none; \}/);
  assert.equal((css.match(/--on-ok:/g) || []).length, 2, "a label colour for Light and Dark");
});

test("every set's effort is picked with minus and plus buttons, never a drop-down", () => {
  const train = readFileSync(new URL("../views-train.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(train, /data-change="setRpe"/);
  assert.doesNotMatch(train, /data-change="exEffort"/);
  assert.match(train, /data-act="setRpeStep"/);
  assert.match(train, /data-act="finishRpe"/);
  assert.match(train, /data-act="exEffortStep"/);
});

test("an exercise card has one Done button: the one that turns green (Daniel, 2026-12-24)", () => {
  const src = readFileSync(new URL("../views-train.mjs", import.meta.url), "utf8");
  const start = src.indexOf("function effortStepper("), end = src.indexOf("\n}\n", src.indexOf("function exerciseCard("));
  const body = src.slice(start, end);
  const doneLabels = (body.match(/>Done<\/button>|"Done"\)|`Done[ ·]/g) || []);
  assert.equal(doneLabels.length, 1, `Done labels found: ${doneLabels.join(", ")}`);
  assert.match(body, /class="btn sm ex-done\$\{[^}]+\}" data-act="foldEx".{0,160}title="Fold this exercise away">Done<\/button>/);
  assert.match(body, /`Log · \$\{v\} RIR`/); assert.match(body, /`Log · RPE \$\{r\}`/);
});
