// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Diary rows: one row per food per meal, whichever input logged it (search, a planned food, a saved meal, a copied meal).
import test from "node:test";
import assert from "node:assert/strict";
import * as N from "../nutrition.mjs";
import { nutritionScoreDay } from "../foods-simple.mjs";

const row = (over = {}) => ({ meal: "Lunch", name: "Chicken breast, cooked", foodId: "chicken", grams: 100, serving: null, kcal: 165, protein: 31, fat: 4, carbs: 0, fiber: 0, ...over });
const targets = { kcal: 2000, proteinG: 150, fatG: 70, carbsG: 200 };

test("the same food added again to the same meal grows its one row", () => {
  const rows = [row()];
  const { row: got, merged } = N.addDiaryRow(rows, row({ grams: 85, kcal: 140, protein: 26, fat: 3 }));
  assert.equal(merged, true);
  assert.equal(rows.length, 1);
  assert.equal(got.grams, 185);
  assert.equal(got.kcal, 305);
  assert.equal(got.protein, 57);
  assert.equal(got.fat, 7);
  assert.equal(got.serving, null, "a merged row reads in grams, not as a count of servings");
});

test("the same food in another meal, or another food in the same meal, is its own row", () => {
  const rows = [row()];
  assert.equal(N.addDiaryRow(rows, row({ meal: "Dinner" })).merged, false);
  assert.equal(N.addDiaryRow(rows, row({ foodId: "rice", name: "Rice, cooked" })).merged, false);
  assert.equal(rows.length, 3);
});

test("a food with no id is one row by its name, whatever the case or spacing", () => {
  const rows = [row({ foodId: undefined, name: "Protein shake", kcal: 120 })];
  N.addDiaryRow(rows, row({ foodId: undefined, name: "  protein SHAKE ", kcal: 120, grams: 300 }));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kcal, 240);
});

test("the day's totals are the same before and after rows are added up", () => {
  const rows = [
    row(),
    row({ meal: "Dinner", foodId: "rice", name: "Rice, cooked", kcal: 130, protein: 3, fat: 0, carbs: 28 }),
    row({ grams: 50, kcal: 82, protein: 15, fat: 2, carbs: 0 }),
  ];
  const before = N.dayTotals(rows);
  const tidy = N.consolidateDiary(rows);
  assert.equal(tidy.length, 2);
  assert.deepEqual(N.dayTotals(tidy), before);
});

test("a day saved with duplicate rows is consolidated once, then left alone", () => {
  const once = N.consolidateDiary([row(), row(), row({ meal: "Breakfast" })]);
  assert.equal(once.length, 2);
  assert.deepEqual(N.consolidateDiary(once), once);
});

test("planned and logged copies of one food end up as one row in the meal groups", () => {
  const groups = N.groupByMeal(N.consolidateDiary([row({ kcal: 165 }), row({ grams: 150, kcal: 250, protein: 47, fat: 5 }), row({ meal: "Dinner" })]));
  const lunch = groups.find(g => g.name === "Lunch");
  assert.equal(lunch.entries.length, 1);
  assert.equal(lunch.totals.kcal, 415);
});

test("junk servings and the junk score are the same whether the portions are apart or one row", () => {
  const apart = [
    row({ junk: true, servingG: 50, name: "Cheese puffs", foodId: "puffs", grams: 100, kcal: 300 }),
    row({ junk: true, servingG: 50, name: "Cheese puffs", foodId: "puffs", grams: 50, kcal: 150 }),
  ];
  const one = N.consolidateDiary(apart);
  assert.equal(one.length, 1);
  assert.equal(one[0].junk, true);
  const a = nutritionScoreDay(apart, targets, () => null);
  const b = nutritionScoreDay(one, targets, () => null);
  assert.equal(a.junkServings, 3);
  assert.equal(b.junkServings, a.junkServings);
  assert.equal(b.score, a.score);
});

test("a banned flag and the clean-fuel step carry over to the row they join", () => {
  const rows = [row({ planClean: true })];
  const { row: got } = N.addDiaryRow(rows, row({ banned: true, grams: 20 }));
  assert.equal(got.banned, true);
  assert.equal(got.planClean, true);
});
