// barbell-bars.test.mjs — the Equipment tab lists bar weights, and light barbell work falls back to dumbbells.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import { test } from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";

const skull = () => ({ name: "Skull Crushers", baseName: "Skull Crushers", key: "Skull Crushers", tracking: "weighted", kind: "lift", targetSets: 3, targetRepMin: 8, targetRepMax: 12, targetRir: 2, sets: [] });
const home45db = { equipment: "Home Gym", gear: ["barbell", "dumbbell"], weights: { dumbbell: [5, 10, 15, 20, 25, 30, 35, 40, 45, 50] }, barbells: [45], weightsUnit: "lb" };

test("bar defaults: full gyms have the rack of bars, home gyms the one standard bar", () => {
  assert.deepEqual(PG.defaultBars("lb", "Full Gym"), [15, 35, 45]);
  assert.deepEqual(PG.defaultBars("lb", "Home Gym"), [45]);
  assert.deepEqual(PG.defaultBars("kg", "Full Gym"), [10, 15, 20]);
  assert.deepEqual(PG.defaultBars("kg", "Home Gym"), [20]);
});

test("answers keep only real bars and default when missing", () => {
  assert.deepEqual(PG.normalizeAnswers({ equipment: "Home Gym" }).barbells, [45]);
  assert.deepEqual(PG.normalizeAnswers({ equipment: "Full Gym" }).barbells, [15, 35, 45]);
  assert.deepEqual(PG.normalizeAnswers({ equipment: "Home Gym", barbells: [45, 99] }).barbells, [45]);
});

test("the floor is the lightest owned bar", () => {
  assert.equal(PM.lightestBarLb({ barbells: [45], weightsUnit: "lb" }), 45);
  assert.equal(PM.lightestBarLb({ equipment: "Full Gym" }), 15);
  assert.ok(Math.abs(PM.lightestBarLb({ barbells: [20], weightsUnit: "kg" }) - 44.09) < 0.01);
});

test("a 15 lb barbell prescription with only a 45 becomes dumbbells", () => {
  const ex = skull();
  const rx = PM.prescribeSets(ex, { answers: home45db }, { week: 1, day: 1 }, { sessions: [], unit: "lb" });
  assert.equal(ex.implement, "dumbbell");
  assert.equal(ex.name, "Dumbbell Skull Crushers");
  assert.ok(rx.sets.every(s => s.weight > 0 && s.weight <= 50));
  assert.match(rx.note || "", /45 lb bar/);
});

test("without dumbbells the bar stays and the note names the bar", () => {
  const ex = skull();
  const rx = PM.prescribeSets(ex, { answers: { equipment: "Home Gym", gear: ["barbell"], weights: {}, barbells: [45], weightsUnit: "lb" } }, { week: 1, day: 1 }, { sessions: [], unit: "lb" });
  assert.equal(ex.implement || "barbell", "barbell");
  assert.match(rx.note || "", /45 lb bar/);
});

test("an explicitly chosen barbell is respected, never auto-switched", () => {
  const ex = { ...skull(), implement: "barbell" };
  const rx = PM.prescribeSets(ex, { answers: home45db }, { week: 1, day: 1 }, { sessions: [], unit: "lb" });
  assert.equal(ex.implement, "barbell");
  assert.match(rx.note || "", /45 lb bar/);
});

test("the Equipment tab wires bar chips to answers", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../views-programming.mjs", import.meta.url), "utf8");
  assert.match(src, /data-act="gearBar"/, "bars chips");
  assert.match(src, /a\.barbells = \[\.\.\.\(d\.bars/, "save writes answers.barbells");
});
