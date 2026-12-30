// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// Swapping a food in the meal plan or the diary: what is offered first at each meal, how much of it, and what never appears.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as N from "../nutrition.mjs";
import { swapOptions, swapRow, swapFoods, canSwap, mealKind, roleOf, foodOf, STAPLES } from "../food-swaps.mjs";

const settings = N.defaultNutritionSettings(), foods = swapFoods();
const row = (id, grams, meal, role, extra = {}) => { const f = foods.find(x => x.id === id); return { meal, foodId: id, name: f.name, grams, role, ...N.scaleFood(f, grams), ...extra }; };
const top = (r, n = 6, opts = {}) => swapOptions(r, { settings, ...opts }).slice(0, n).map(o => o.food.id);

test("each meal puts its usual foods first: eggs at breakfast, not salmon; chicken or tuna at lunch, not eggs", () => {
  const fish = ["salmon", "cod", "tilapia", "shrimp", "tuna"], breakfast = top(row("greek-yogurt", 250, "Breakfast", "protein"));
  assert.ok(breakfast.includes("eggs") && !breakfast.some(id => fish.includes(id)), breakfast.join());
  const lunch = top(row("salmon", 150, "Lunch", "protein"));
  assert.ok(lunch.includes("chicken-breast") && lunch.includes("tuna") && !lunch.includes("eggs") && !lunch.includes("greek-yogurt"), lunch.join());
  const dinner = top(row("chicken-breast", 150, "Dinner", "protein"), 9);
  assert.ok(dinner.includes("salmon") && !dinner.includes("eggs") && !dinner.includes("whey"), dinner.join());
  assert.ok(!top(row("rice-cooked", 200, "Dinner", "carbs")).includes("oats"));
  assert.ok(top(row("bread", 60, "Breakfast", "carbs")).includes("oats"));
  assert.ok(swapOptions(row("eggs", 100, "Breakfast", "protein"), { settings }).some(o => o.food.id === "salmon"), "still there, only further down");
});

test("the three kinds are separate, and a row opens on its own kind", () => {
  const r = row("chicken-breast", 150, "Lunch", "protein");
  const kinds = Object.fromEntries(["protein", "carbs", "fat"].map(role => [role, top(r, 40, { role })]));
  assert.ok(kinds.carbs.includes("rice-cooked") && !kinds.carbs.includes("chicken-thigh"));
  assert.ok(kinds.fat.includes("avocado") && !kinds.fat.includes("rice-cooked"));
  assert.equal(roleOf(foodOf({ name: "Olive oil" }, foods)), "fat");
});

test("amounts: a protein keeps the protein without a jump in calories, a carb or fat keeps the calories, units are countable", () => {
  const r = row("chicken-breast", 150, "Dinner", "protein");
  for (const o of swapOptions(r, { settings })) assert.ok(o.values.kcal <= r.kcal * 1.6 && o.grams > 0, `${o.food.name}: ${o.values.kcal} for ${r.kcal}`);
  const cod = swapOptions(r, { settings }).find(o => o.food.id === "cod"); assert.ok(Math.abs(cod.values.protein - r.protein) <= 3);
  const eggs = swapOptions(row("greek-yogurt", 250, "Breakfast", "protein"), { settings }).find(o => o.food.id === "eggs");
  assert.match(eggs.serving, /^\d eggs?$/); assert.equal(eggs.grams % 50, 0);
  const pasta = swapOptions(row("rice-cooked", 250, "Dinner", "carbs"), { settings }).find(o => o.food.id === "pasta"); assert.ok(Math.abs(pasta.values.kcal - 325) < 90);
});

test("food rules hold: allergens, diets and banned foods never appear", () => {
  const all = (presetIds, extra = {}) => ["Breakfast", "Lunch", "Snack"].flatMap(m => ["protein", "carbs", "fat"].flatMap(role => swapOptions(row("banana", 118, m, "carbs"), { settings: { ...settings, presetIds, ...extra }, role }).map(o => o.food.id)));
  const has = (list, ids) => ids.filter(id => list.includes(id));
  assert.deepEqual(has(all(["vegan"]), ["eggs", "egg-white", "greek-yogurt", "cottage-cheese", "turkey-sausage", "canadian-bacon", "smoked-salmon", "turkey-breast", "tuna", "ground-turkey", "chicken-thigh", "shrimp", "cod", "tilapia", "pork-tenderloin", "sirloin", "mozzarella", "beef-jerky", "cream-cheese", "butter", "feta", "whey"]), []);
  assert.deepEqual(has(all(["milk"]), ["greek-yogurt", "cottage-cheese", "mozzarella", "cream-cheese", "butter", "feta", "whey", "cheese-cheddar"]), []);
  assert.deepEqual(has(all(["gluten"]), ["bread", "bagel", "english-muffin", "pasta", "flour-tortilla"]), []);
  assert.deepEqual(has(all(["halal"]), ["pork-tenderloin", "canadian-bacon"]), []);
  assert.deepEqual(has(all([], { allergyTerms: "shrimp, almond" }), ["shrimp", "almonds", "almond-butter"]), []);
});

test("a swap keeps the meal and the diary's marks, and what you log often at a meal moves up", () => {
  const r = row("chicken-breast", 150, "Lunch", "protein", { planSub: true }), o = swapOptions(r, { settings })[0], next = swapRow(r, o, "protein");
  assert.deepEqual([next.meal, next.planSub, next.foodId, next.name, next.kcal], ["Lunch", true, o.food.id, o.food.name, o.values.kcal]);
  const log = Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`2026-12-0${i + 1}`, [{ meal: "Lunch", name: "Eggs, whole", kcal: 143 }]]));
  assert.equal(top(r, 1)[0] === "eggs", false); assert.ok(top(r, 4, { log }).includes("eggs"), "their own habit counts");
  assert.ok(canSwap({ name: "Rice, cooked", kcal: 200 }, foods), "food the planner placed before this release can be swapped too");
  assert.ok(!canSwap({ name: "Grandma's stew", kcal: 400 }, foods));
});

test("meals with their own names still count as breakfast, lunch, dinner or a snack", () => {
  const s = { ...settings, mealsPerDay: 4, mealNames: ["First meal", "Second", "Third", "Late bite"] };
  assert.deepEqual(["First meal", "Second", "Third", "Late bite", "Morning shake", "Supper"].map(m => mealKind(m, s)), ["breakfast", "lunch", "dinner", "snack", "breakfast", "dinner"]);
});

test("the staples agree with the simplified database where they overlap, and planner foods keep their kind when logged", () => {
  const { SIMPLE_BY_ID } = N;
  let shared = 0;
  for (const f of STAPLES) {
    const simple = SIMPLE_BY_ID.get(f.id);
    if (!simple) continue;
    shared++;
    assert.deepEqual([f.kcal, f.protein, f.fat, f.carbs, f.fiber ?? 0], [simple.kcal, simple.protein, simple.fat, simple.carbs, simple.fiber ?? 0], `${f.id} matches the simplified database`);
  }
  assert.ok(shared > 10, `enough overlap to pin the values: ${shared}`);
  for (const f of STAPLES) assert.ok(Math.abs(f.protein * 4 + f.carbs * 4 + f.fat * 9 - f.kcal) < f.kcal * 0.35 + 15, `${f.name}: macros and calories agree`);
  const src = readFileSync(new URL("../views-nutrition.mjs", import.meta.url), "utf8");
  assert.equal(src.split("role: m.role, foodId: m.foodId").length - 1, 2, "one food and the whole day log the same shape (no automatic fill)");
});

test("an allergy or diet covers foods and dishes whose name does not say it", () => {
  const ok = (food, preset) => N.checkFood(typeof food === "string" ? { name: food } : food, { ...settings, presetIds: [preset] }).ok;
  for (const [name, preset] of [["Mozzarella, part-skim", "milk"], ["Parmesan, grated", "milk"], ["Queso fresco", "milk"], ["Fettuccine alfredo", "milk"], ["Pizza, pepperoni", "milk"], ["Candies, SNICKERS Bar", "peanut"], ["Pancakes, plain", "egg"], ["Paella", "shellfish"], ["Flour tortilla", "gluten"],
    ["Tilapia, cooked", "vegan"], ["Mozzarella, part-skim", "vegan"], ["Octopus", "vegetarian"], ["Bison, ground", "pescatarian"]]) assert.equal(ok(name, preset), false, `${name} on ${preset}`);
  for (const [name, preset] of [["Oat milk latte", "milk"], ["Rice cakes", "gluten"], ["Corn tortilla", "gluten"], ["Gluten free pancakes", "gluten"], ["Goat cheese", "vegetarian"], ["Kidney beans", "vegan"], ["Butternut squash", "treenut"], ["Vegan alfredo sauce", "vegan"]]) assert.equal(ok(name, preset), true, `${name} on ${preset}`);
  assert.equal(ok({ name: "Chocolate chip cookie", ingredients: "almond flour, coconut oil, dark chocolate" }, "milk"), true, "an ingredient list settles it");
});

test("nuts swap in by the handful, not bare grams", () => {
  const oil = row("olive-oil", 14, "Dinner", "fat");
  const almonds = swapOptions(oil, { settings }).find(o => o.food.id === "almonds");
  assert.ok(almonds, "almonds are offered for oil");
  assert.match(almonds.serving, /handful/, `got: ${almonds.serving}`);
  assert.ok(almonds.grams >= 15, `a filling amount, got ${almonds.grams} g`);
  const walnuts = swapOptions(oil, { settings }).find(o => o.food.id === "walnuts");
  assert.match(walnuts.serving, /handful/, `got: ${walnuts.serving}`);
});
