// nutrition-meal-shares.test.mjs — snacks are planned, and each meal eats from its share of the day.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import { test } from "node:test";
import assert from "node:assert/strict";
import * as N from "../nutrition.mjs";

const TARGETS = { kcal: 2400, proteinG: 180, fatG: 80, carbsG: 240, fiberG: 30 };

test("shares default and normalize", () => {
  assert.deepEqual(N.mealShares(undefined), { breakfast: 25, lunch: 30, dinner: 30, snack: 15 });
  assert.deepEqual(N.mealShares({ mealShare: { snack: 50, breakfast: 50, lunch: 0, dinner: 0 } }), { breakfast: 50, lunch: 0, dinner: 0, snack: 50 });
  assert.deepEqual(N.mealShares({ mealShare: { snack: 0, breakfast: 0, lunch: 0, dinner: 0 } }), { breakfast: 25, lunch: 30, dinner: 30, snack: 15 });
});

test("meal roles follow the slot, and goals split every macro by share", () => {
  assert.equal(N.mealRole(0), "breakfast");
  assert.equal(N.mealRole(2), "dinner");
  assert.equal(N.mealRole(3), "snack");
  assert.equal(N.mealRole(6), "snack");
  const names = ["Breakfast", "Lunch", "Dinner", "Snack"];
  const g = N.mealGoal("Snack", TARGETS, undefined, names);
  assert.equal(g.kcal, 360, "15% of 2400");
  assert.equal(g.proteinG, 27, "15% of 180");
  const sum = names.map(n => N.mealGoal(n, TARGETS, undefined, names).kcal).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - TARGETS.kcal) <= names.length, `meal goals cover the day (${sum})`);
});

test("a three-meal day plans a snack with real macros", () => {
  const plan = N.planDay(TARGETS, N.defaultNutritionSettings());
  assert.ok(plan.length > 0, "a plan is built");
  const snack = plan.filter(r => r.mealName === "Snack");
  assert.ok(snack.length > 0, "the appended snack is planned, not skipped");
  const kcal = snack.reduce((n, r) => n + r.kcal, 0);
  assert.ok(kcal > 200, `the snack carries macros (${Math.round(kcal)} kcal)`);
});

test("raising the snack share moves macros to the snack", () => {
  const s = { ...N.defaultNutritionSettings(), mealShare: { snack: 60, breakfast: 13, lunch: 13, dinner: 14 } };
  const by = {};
  for (const r of N.planDay(TARGETS, s)) by[r.mealName] = (by[r.mealName] || 0) + r.kcal;
  assert.ok(by.Snack > by.Lunch && by.Snack > by.Breakfast && by.Snack > by.Dinner, `snack leads at 60% (${JSON.stringify(by, (k, v) => typeof v === "number" ? Math.round(v) : v)})`);
});

test("custom meal names keep their slot's share", () => {
  const s = { ...N.defaultNutritionSettings(), mealNames: ["Pre-workout", "Post-workout", "Supper"] };
  const names = N.mealNames(s);
  assert.ok(names.includes("Snack"), "the snack is still appended");
  const g = N.mealGoal("Pre-workout", TARGETS, s, names);
  assert.equal(g.kcal, 600, "first slot eats breakfast's 25%");
});
