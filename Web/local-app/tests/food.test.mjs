// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// 7.76.0: serving-first food logging — servings are the primary quantity, grams only convert in and out.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as F from "../food.mjs";

test("seed database covers Daniel's breakfast, Kirkland included", () => {
  const ids = F.FOODS.map(f => f.id);
  for (const id of ["kirkland-protein-bar", "quest-protein-bar", "coconut-milk-canned", "pb-cookie-homemade", "hazelnut-chocolate-treat"]) {
    assert.ok(ids.includes(id), "missing " + id);
  }
  const kirkland = F.foodById("kirkland-protein-bar");
  assert.equal(kirkland.servingLabel, "1 bar");
  assert.equal(kirkland.kcal, 190);
  assert.equal(kirkland.proteinG, 21);
  assert.equal(F.foodById("nope"), null);
});

test("entries store servings, macros scale from servings", () => {
  const e = F.logEntry("kirkland-protein-bar", 1, "breakfast");
  assert.deepEqual(e, { foodId: "kirkland-protein-bar", servings: 1, meal: "breakfast" });
  assert.ok(!("grams" in e), "grams are never stored on the entry");
  const m = F.entryMacros(e);
  assert.equal(m.kcal, 190);
  assert.equal(m.proteinG, 21);
  assert.equal(m.grams, 60);
  const dbl = F.entryMacros(F.logEntry("quest-protein-bar", 2, "breakfast"));
  assert.equal(dbl.kcal, 380);
  assert.equal(dbl.proteinG, 40);
});

test("150 g of coconut milk resolves to 2.5 servings, not a gram entry", () => {
  assert.equal(F.servingsFromGrams(F.foodById("coconut-milk-canned"), 150), 2.5);
  const e = F.logEntry("coconut-milk-canned", F.servingsFromGrams(F.foodById("coconut-milk-canned"), 150), "breakfast");
  const m = F.entryMacros(e);
  assert.equal(m.kcal, 295);
  assert.equal(m.grams, 150);
});

test("typed servings: blank clears, nonsense is refused", () => {
  assert.equal(F.cleanServings("2"), 2);
  assert.equal(F.cleanServings("2.5"), 2.5);
  assert.equal(F.cleanServings("1,5"), 1.5);
  assert.equal(F.cleanServings(""), null);
  assert.equal(F.cleanServings("abc"), undefined);
  assert.equal(F.cleanServings("0"), undefined);
  assert.equal(F.cleanServings("100"), undefined);
});

test("bad entries and foods are refused", () => {
  assert.equal(F.logEntry("kirkland-protein-bar", 0), null);
  assert.equal(F.logEntry("nope", 1), null);
  assert.equal(F.logEntry("kirkland-protein-bar", 1, "brunch"), null);
  assert.equal(F.entryMacros({ foodId: "nope", servings: 1 }), null);
  assert.equal(F.customFood(null), null);
  assert.equal(F.customFood({ name: "x" }), null);
  assert.equal(F.servingsFromGrams(F.foodById("kirkland-protein-bar"), -5), undefined);
  assert.equal(F.gramsFromServings(F.foodById("kirkland-protein-bar"), 0), undefined);
});

test("breakfast totals add every entry", () => {
  const entries = [
    F.logEntry("kirkland-protein-bar", 1, "breakfast"),
    F.logEntry("quest-protein-bar", 1, "breakfast"),
    F.logEntry("coconut-milk-canned", 2.5, "breakfast"),
    F.logEntry("pb-cookie-homemade", 1, "breakfast"),
    F.logEntry("hazelnut-chocolate-treat", 1, "breakfast"),
  ];
  const t = F.dayTotals(entries);
  assert.equal(t.kcal, 918);
  assert.equal(t.proteinG, 50);
  assert.ok(t.grams > 0);
  assert.deepEqual(F.dayTotals([]), { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, sugarG: 0, grams: 0 });
});
