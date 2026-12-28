// nutrition-produce.test.mjs — meal planner includes real USDA fruits and vegetables in every meal plan.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as N from "../nutrition.mjs";
import { swapFoods, STAPLES, roleOf } from "../food-swaps.mjs";
import { foodWhy } from "../why.mjs";

const VEGGIES = new Set(["broccoli", "spinach", "carrots", "bell-pepper", "green-beans", "asparagus", "cucumber", "zucchini", "cauliflower"]);
const FRUITS = new Set(["blueberries", "strawberries", "raspberries", "apple", "orange", "banana", "mango"]);
const HIGH_CARB_FRUITS = new Set(["apple", "orange", "banana", "mango"]);

test("new vegetable and fruit staples match exact USDA SR Legacy macros in foods-usda.json", () => {
  const usda = JSON.parse(readFileSync(new URL("../foods-usda.json", import.meta.url), "utf8"));
  for (const [id, name] of [
    ["broccoli", "Broccoli"], ["spinach", "Spinach"], ["carrots", "Carrots"],
    ["bell-pepper", "Bell pepper, red"], ["green-beans", "Green beans"], ["asparagus", "Asparagus"],
    ["cucumber", "Cucumber"], ["zucchini", "Zucchini"], ["cauliflower", "Cauliflower"],
    ["raspberries", "Raspberries"], ["mango", "Mango"],
  ]) {
    const row = usda.foods.find(r => r[1] === name && r[0] < 200000);
    const mine = STAPLES.find(f => f.id === id);
    assert.ok(row && mine, `missing ${id}`);
    assert.deepEqual([mine.kcal, mine.protein, mine.fat, mine.carbs, mine.fiber], row.slice(2, 7), `${id} matches USDA SR Legacy`);
  }
});

test("standard 3- and 4-meal plans include real fruits and vegetables without missing calorie/protein targets", () => {
  const foods = swapFoods();
  for (const mealsPerDay of [3, 4]) {
    const s = { ...N.defaultNutritionSettings(), mealsPerDay, dietStyle: "app" };
    const t = { kcal: 2200, proteinG: 160, fatG: 70, carbsG: 230 };
    const plan = N.planDay(t, s, foods);
    const produce = plan.filter(r => r.role === "produce");
    assert.ok(produce.length >= mealsPerDay, `${mealsPerDay} meals -> ${produce.length} produce rows`);
    assert.ok(produce.some(r => FRUITS.has(r.foodId)), "includes real fruit");
    assert.ok(produce.some(r => VEGGIES.has(r.foodId)), "includes real non-starchy vegetables");
    const sum = N.dayTotals(plan);
    assert.ok(Math.abs(sum.kcal - t.kcal) <= t.kcal * 0.12, `kcal ${sum.kcal} vs ${t.kcal}`);
    assert.ok(sum.protein >= t.proteinG * 0.9, `protein ${sum.protein} vs ${t.proteinG}`);
    const why = foodWhy(produce[0], { rows: plan, targets: t, settings: s });
    assert.match(why, /fiber/i);
    assert.equal(roleOf(foods.find(f => f.id === produce[0].foodId), produce[0]), "carbs", "produce row swaps cleanly via carbs tab");
  }
});

test("keto and low-carb plans include low-carb vegetables and never pick high-carb fruits", () => {
  const foods = swapFoods();
  for (const [style, carbsG] of [["keto", 40], ["lowCarb", 90]]) {
    const s = { ...N.defaultNutritionSettings(), mealsPerDay: 3, dietStyle: style };
    const t = { kcal: 2000, proteinG: 140, fatG: style === "keto" ? 140 : 120, carbsG };
    const plan = N.planDay(t, s, foods);
    const produce = plan.filter(r => r.role === "produce");
    assert.ok(produce.some(r => VEGGIES.has(r.foodId)), `${style} includes non-starchy veggies`);
    assert.ok(!produce.some(r => HIGH_CARB_FRUITS.has(r.foodId)), `${style} excludes high-carb fruit`);
    assert.ok(N.dayTotals(plan).carbs <= carbsG + 10, `${style} carbs stay controlled: ${N.dayTotals(plan).carbs}`);
  }
});

test("banned produce is skipped cleanly while keeping other vegetables in the plan", () => {
  const foods = swapFoods();
  const s = { ...N.defaultNutritionSettings(), mealsPerDay: 3, bannedTerms: "broccoli, blueberries" };
  const plan = N.planDay({ kcal: 2200, proteinG: 160, fatG: 70, carbsG: 230 }, s, foods);
  assert.ok(!plan.some(r => /broccoli|blueberries/i.test(r.name)));
  assert.ok(plan.some(r => r.role === "produce" && VEGGIES.has(r.foodId)), "picks another allowed veggie");
});
