// nutrition-log-qty.test.mjs — typed amounts win on +, unit switches convert, logged rows edit in place, banned foods log with a warning.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import { test } from "node:test";
import assert from "node:assert/strict";

const mem = new Map();
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i], get length() { return mem.size; } };
const fields = {};
const fakeEls = {};
globalThis.document = {
  querySelector: s => {
    if (s in fakeEls) return fakeEls[s];
    const m = /\[name="([^"]+)"\]/.exec(s);
    return m && m[1] in fields ? { value: fields[m[1]], focus() {}, scrollIntoView() {} } : null;
  },
  querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, documentElement: { dataset: {}, style: {} }, activeElement: null, hidden: false,
  createElement: () => ({ style: {}, click() {}, classList: { add() {}, remove() {} }, append() {}, setAttribute() {} }), body: { append() {}, classList: { add() {}, remove() {}, toggle() {} } },
};
const core = await import("../core.mjs");
const L = await import("../local-game.mjs");
const N = await import("../nutrition.mjs");
const V = await import("../views-nutrition.mjs");
const GV = await import("../views-goals.mjs");
const dates = await import("../diet-dates.mjs");
const { ui, store, actions } = core;
const today = dates.dayKey(new Date());
const KEY = "endgamefitness.nutrition.v1.p1";
const stored = () => JSON.parse(mem.get(KEY) || "null");
const entries = () => stored().log[today] || [];

function player() {
  store.players = [{ id: "p1", name: "Probe" }]; store.currentPlayerId = "p1";
  const t = L.training(store, "p1"), g = L.game(store, "p1");
  g.units = "lb";
  t.profile = { ...(t.profile || {}), weight: 180, height: 70, age: 34 };
  t.programming = { priorities: ["muscle"], sex: "male", age: 34, trainingYears: 3, daysPerWeek: 4, sessionLength: 60 };
  ui.nutrition = null; ui.nutritionQuery = ""; ui.nutritionSearch = null; ui.nutritionFound = null; ui.nutritionPlan = []; ui.nutritionAuto = null; ui.pdImportTried = true; ui.user = null; ui.nutritionRowQty = {}; ui.logRowQty = {};
  for (const k of Object.keys(fakeEls)) delete fakeEls[k];
  mem.set(KEY, JSON.stringify({ v: 2, settings: N.defaultNutritionSettings(), log: {}, weights: [], wearable: [], customFoods: [], savedMeals: [], sleep: [], daily: {}, health: { answeredAt: "2026-12-10T00:00:00.000Z", conditions: [], scoff: [false, false, false, false, false] }, plan: {}, body: [] }));
}
async function search(query) {
  fields.nutQuery = query; fields.nutMeal = "Lunch"; fields.nutGrams = ""; fields.nutUnit = "serving";
  await actions.nutSearch();
  const food = (ui.nutritionFound || [])[0];
  assert.ok(food, `"${query}" finds a food`);
  return food;
}

test("typing an amount then hitting + logs the typed amount, not the stale button", async () => {
  player();
  const food = await search("psyllium");
  const id = String(food.id);
  assert.equal(id, "psyllium-husk");
  // The row was drawn at 1 tbsp (9 g); the player typed 2 before tapping +, without blurring first.
  fakeEls[`input[data-change="nutRowAmt"][data-id="${id}"]`] = { value: "2" };
  fakeEls[`select[data-change="nutRowUnit"][data-id="${id}"]`] = { value: "p:0" };
  actions.nutLog({ dataset: { id, g: "9", serving: "1 tbsp" } });
  const e = entries()[0];
  assert.ok(e, "logged");
  assert.equal(e.grams, 18, "two tablespoons, not the stale 9 g button");
  for (const k of Object.keys(fakeEls)) delete fakeEls[k];
});

test("switching a row from servings to grams converts the serving size", async () => {
  player();
  const food = await search("psyllium");
  const id = String(food.id);
  ui.nutritionRowQty = { [id]: { qty: 1, unit: "p:0" } }; // 1 tbsp on screen
  globalThis.__changes.nutRowUnit({ dataset: { id }, value: "g" });
  assert.deepEqual(ui.nutritionRowQty[id], { qty: 9, unit: "g" }, "one tablespoon becomes ~9 g, not 100 g");
});

test("logged rows edit quantity in place and macros follow", async () => {
  player();
  const food = await search("psyllium");
  const id = String(food.id);
  actions.nutLog({ dataset: { id, g: "9", serving: "1 tbsp" } });
  assert.equal(entries()[0].grams, 9);
  globalThis.__changes.nutLogQty({ dataset: { id: "log:0" }, value: "2" });
  const e = entries()[0];
  assert.equal(e.grams, 18, "two tablespoons now");
  const def = N.SIMPLE_BY_ID.get(id);
  assert.equal(e.kcal, N.scaleFood(def, 18).kcal, "macros rescaled to 18 g");
  assert.equal(e.serving, "2 × 1 tbsp");
});

test("logged rows convert units through grams", async () => {
  player();
  const food = await search("psyllium");
  const id = String(food.id);
  actions.nutLog({ dataset: { id, g: "18", serving: "2 × 1 tbsp" } });
  globalThis.__changes.nutLogUnit({ dataset: { id: "log:0" }, value: "g" });
  const e = entries()[0];
  assert.equal(e.grams, 18, "size kept across the switch");
  assert.deepEqual(ui.logRowQty[0], { qty: 18, unit: "g" });
});

test("the meal sticks across a reload until the tab is left", async () => {
  player();
  fields.nutMeal = "Lunch";
  await search("oats");
  assert.equal(ui.nutritionMeal, "Lunch");
  ui.nutritionMeal = null; // a reload forgets in-memory state but not the visit
  let html = V.nutritionView();
  let sel = html.match(/<select name="nutMeal"[^>]*>([\s\S]*?)<\/select>/)[1];
  assert.ok(/<option selected>Lunch<\/option>/.test(sel), "still Lunch after reload");
  V.clearStickyMeal(); // leaving the tab
  html = V.nutritionView();
  sel = html.match(/<select name="nutMeal"[^>]*>([\s\S]*?)<\/select>/)[1];
  assert.ok(new RegExp(`<option selected>${N.defaultMeal()}<\\/option>`).test(sel), "back to the time of day after leaving");
});

test("tapping the meal name sets the meal for the next log", async () => {
  player();
  fields.nutMeal = "Lunch";
  await search("oats");
  let html = V.nutritionView();
  assert.ok(html.includes('class="meal-pick" data-act="nutMealFocus" data-meal="Dinner"'), "the Dinner row itself is tappable");
  actions.nutMealFocus({ dataset: { meal: "Dinner" } });
  assert.equal(ui.nutritionMeal, "Dinner");
  fields.nutMeal = "Dinner";
  const food = ui.nutritionFound[0];
  actions.nutLog({ dataset: { id: String(food.id), g: "40", serving: "1 bowl" } });
  assert.equal(entries()[0].meal, "Dinner", "the log follows the tapped meal");
});

test("a meal row saves its foods and loads them back into another meal", async () => {
  player();
  fields.nutMeal = "Lunch";
  const food = await search("oats");
  actions.nutLog({ dataset: { id: String(food.id), g: "40", serving: "1 bowl" } });
  actions.nutSaveMeal({ dataset: { meal: "Lunch" } });
  assert.equal(stored().savedMeals[0].name, "Lunch", "saved under the meal name");
  assert.equal(stored().savedMeals[0].items[0].name, food.name);
  const other = await search("eggs");
  fields.nutMeal = "Dinner";
  actions.nutLog({ dataset: { id: String(other.id), g: "100", serving: "2 eggs" } });
  actions.nutLoadMeal({ dataset: { meal: "Dinner" } });
  assert.equal(ui.sheet?.name, "nutLoadMeal");
  assert.equal(ui.sheet?.meal, "Dinner");
  actions.nutLogSavedMeal({ dataset: { i: "0" } });
  const dinner = entries().filter(e => e.meal === "Dinner");
  assert.equal(dinner.length, 1, "loading replaces the meal, it does not add");
  assert.equal(dinner[0].name, food.name, "the saved lunch loads into dinner");
  assert.equal(entries().filter(e => e.meal === "Lunch").length, 1, "other meals are untouched");
});

test("each meal row shows its macro goal from the day targets and shares", async () => {
  player();
  fields.nutMeal = "Lunch";
  const food = await search("oats");
  actions.nutLog({ dataset: { id: String(food.id), g: "40", serving: "1 bowl" } });
  const targets = { kcal: 2400, proteinG: 180, fatG: 80, carbsG: 240 };
  const html = V.mealsTable(entries(), targets, N.defaultNutritionSettings());
  assert.ok(html.includes("meal-goal"), "a goal row renders");
  assert.ok(html.includes("Meal goal"), "the row names the meal goal");
  assert.ok(/Meal goal<\/th>.*600/.test(html), "lunch aims at 600 of 2400");
  assert.ok(/Meal goal<\/th>.*360/.test(html), "the snack aims at 360");
});

test("Clear empties one meal and leaves the rest", async () => {
  player();
  fields.nutMeal = "Lunch";
  const food = await search("oats");
  actions.nutLog({ dataset: { id: String(food.id), g: "40", serving: "1 bowl" } });
  fields.nutMeal = "Dinner";
  actions.nutLog({ dataset: { id: String(food.id), g: "40", serving: "1 bowl" } });
  actions.nutClearMeal({ dataset: { meal: "Dinner" } });
  assert.equal(entries().length, 1);
  assert.equal(entries()[0].meal, "Lunch");
});

test("removing a logged food rebuilds the day plan and keeps later rows' amounts on their rows", async () => {
  player();
  fields.nutMeal = "Lunch";
  const food = await search("oats");
  actions.nutLog({ dataset: { id: String(food.id), g: "40", serving: "1 bowl" } });
  actions.nutLog({ dataset: { id: String(food.id), g: "80", serving: "2 bowls" } });
  // A stale plan and a pending amount on the second row, the way they look before a delete.
  const stale = [{ meal: "Lunch", name: food.name, grams: 40, kcal: 150, proteinG: 5, fatG: 3, carbsG: 27, fiberG: 4 }];
  ui.nutritionPlan = stale;
  ui.logRowQty = { 1: { qty: 3, unit: "g" } };
  actions.nutRemove({ dataset: { i: "0" } });
  assert.equal(entries().length, 1);
  assert.notEqual(ui.nutritionPlan, stale, "the plan is rebuilt around what is left");
  assert.deepEqual(ui.logRowQty, { 0: { qty: 3, unit: "g" } }, "the second row's amount slid down with it");
  assert.equal(entries()[0].grams, 80, "the surviving entry is untouched");
});

test("a banned food keeps its + button and logs with a warning, never a block", async () => {
  player();
  actions.nutBan({ dataset: { id: "psyllium-husk" } });
  assert.ok(stored().settings.bannedFoodIds.includes("psyllium-husk"), "banned in Settings");
  const food = await search("psyllium");
  assert.ok(String(food.id) === "psyllium-husk", "still found");
  actions.nutLog({ dataset: { id: String(food.id), g: "9", serving: "1 tbsp" } });
  const e = entries()[0];
  assert.ok(e, "logged, not blocked");
  assert.equal(e.banned, true, "marked banned so it counts as overate");
});

test("an explicit fat-loss pick beats the two-week baseline measure", () => {
  player();
  // A fresh diary asked for fat loss: the engine starts with its baseline measure.
  const d0 = stored(); d0.settings.pursue = "lose"; mem.set(KEY, JSON.stringify(d0));
  ui.nutrition = null;
  assert.equal(V.dietToday().block.kind, "baseline");
  // Picking fat loss again — every path funnels through setPursue — skips the measure.
  const d = stored(); actions.setPursue(d, "lose"); mem.set(KEY, JSON.stringify(d));
  assert.equal(JSON.parse(mem.get(KEY)).settings.skipBaseline, true, "the explicit pick skips the measure");
  ui.nutrition = null;
  assert.equal(V.dietToday().block.kind, "lose", "the pick, not the measure, decides");
});

test("a vetoed fat-loss row names its blocker and opens the health check", () => {
  player();
  const d = stored(); d.health = { ...d.health, pregnant: true }; mem.set(KEY, JSON.stringify(d));
  ui.nutrition = null;
  const html = V.nutSheets({ name: "nutGoal" });
  assert.ok(html.includes("Not available"), "the veto is said out loud");
  assert.ok(html.includes("data-act=\"nutHealthOpen\""), "the vetoed row opens the health check");
  assert.ok(!html.includes('data-act="nutGoalPick" data-v="lose"'), "a vetoed pick cannot be tapped");
  const ok = stored(); ok.health = { answeredAt: "2026-12-10T00:00:00.000Z", conditions: [], scoff: [false, false, false, false, false] }; mem.set(KEY, JSON.stringify(ok));
  ui.nutrition = null;
  assert.ok(V.nutSheets({ name: "nutGoal" }).includes('data-act="nutGoalPick" data-v="lose"'), "answered and eligible: fat loss is pickable");
});

test("the Goal tab carries the same eating-goal picker", () => {
  player();
  const html = GV.goalsView();
  assert.ok(html.includes("Eating goal"), "the section is on the Goal tab");
  assert.ok(html.includes("Your nutrition goal"), "the goal card moved to the Goal tab too");
  assert.ok(html.includes('data-act="nutGoalPick"'), "its rows pick through the same action");
});

test("search results come ten a page with a Next button", async () => {
  player();
  fields.nutQuery = "chicken"; fields.nutMeal = "Lunch"; fields.nutGrams = ""; fields.nutUnit = "serving";
  await actions.nutSearch();
  const total = (ui.nutritionSearch || []).length;
  assert.ok(total > 10, `enough results to paginate (${total})`);
  const table = () => V.nutritionView();
  const first = table();
  const rows = html => [...html.matchAll(/<tr class="[^"]*nut-res-row"/g)].length;
  assert.ok(rows(first) <= 10, "page one shows at most ten");
  assert.ok(first.includes("data-act=\"nutPageNext\""), "a Next button replaces the wall");
  assert.ok(first.includes(`of ${total}`), "the count is said plainly");
  const firstNames = [...first.matchAll(/nutLog"[^>]*aria-label="Log ([^"]*)"/g)].map(m => m[1]);
  actions.nutPageNext();
  const second = table();
  assert.ok(!second.includes("data-act=\"nutPageNext\"") || second.includes("data-act=\"nutPageBack\""), "later pages offer a way back");
  const secondNames = [...second.matchAll(/nutLog"[^>]*aria-label="Log ([^"]*)"/g)].map(m => m[1]);
  assert.ok(secondNames.length > 0 && secondNames.some(n => !firstNames.includes(n)), "page two shows different foods");
});

test("a food outside the player's rules still logs, with a warning", async () => {
  player();
  const d = stored(); d.settings.allergyTerms = "peanut"; d.settings.strictRules = true; mem.set(KEY, JSON.stringify(d));
  ui.nutrition = null;
  const food = await search("peanut butter");
  assert.equal(N.checkFood(food, stored().settings, "Lunch", today).ok, false, "outside the allergy rule");
  actions.nutLog({ dataset: { id: String(food.id), g: "32", serving: "2 tbsp" } });
  assert.ok(entries()[0], "logged, not blocked");
});
