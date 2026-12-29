// nutrition-junk-score.test.mjs — the simplified food table, its junk-food versions, the search over both, and the 0-100 day score.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import { test } from "node:test";
import assert from "node:assert/strict";

const mem = new Map();
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i], get length() { return mem.size; } };
const fields = {};
globalThis.document = {
  querySelector: s => { const m = /\[name="([^"]+)"\]/.exec(s); return m && m[1] in fields ? { value: fields[m[1]], focus() {}, scrollIntoView() {} } : null; },
  querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, documentElement: { dataset: {}, style: {} }, activeElement: null, hidden: false,
  createElement: () => ({ style: {}, click() {}, classList: { add() {}, remove() {} }, append() {}, setAttribute() {} }), body: { append() {}, classList: { add() {}, remove() {}, toggle() {} } },
};
const core = await import("../core.mjs");
const L = await import("../local-game.mjs");
const N = await import("../nutrition.mjs");
const F = await import("../foods-simple.mjs");
const S = await import("../diet-food-search.mjs");
const V = await import("../views-nutrition.mjs");
const dates = await import("../diet-dates.mjs");
const { ui, store, actions } = core;
const today = dates.dayKey(new Date());
const KEY = "endgamefitness.nutrition.v1.p1";
const text = html => String(html || "").replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const stored = () => JSON.parse(mem.get(KEY) || "null");

function player(diary = {}) {
  store.players = [{ id: "p1", name: "Probe" }]; store.currentPlayerId = "p1";
  const t = L.training(store, "p1"), g = L.game(store, "p1");
  g.units = "lb";
  t.profile = { ...(t.profile || {}), weight: 180, height: 70, age: 34 };
  t.programming = { priorities: ["muscle"], sex: "male", age: 34, trainingYears: 3, daysPerWeek: 4, sessionLength: 60 };
  ui.nutrition = null; ui.nutritionQuery = ""; ui.nutritionSearch = null; ui.nutritionFound = null; ui.nutritionPlan = []; ui.nutritionAuto = null; ui.pdImportTried = true; ui.user = null; ui.nutritionRowQty = {};
  mem.set(KEY, JSON.stringify({ v: 2, settings: N.defaultNutritionSettings(), log: {}, weights: [], wearable: [], customFoods: [], savedMeals: [], sleep: [], daily: {}, health: { answeredAt: "2026-12-10T00:00:00.000Z", conditions: [], scoff: [false, false, false, false, false] }, plan: {}, body: [], ...diary }));
}
/** Type a search and press the + on the first result, the way the screen does. */
async function logFirst(query) {
  fields.nutQuery = query; fields.nutMeal = "Lunch"; fields.nutGrams = ""; fields.nutUnit = "serving";
  await actions.nutSearch();
  const food = ui.nutritionFound[0];
  assert.ok(food, `"${query}" finds a food`);
  const m = V.resolveFoodMeasure(food, { qty: 0, unit: "serving" });
  actions.nutLog({ dataset: { id: String(food.id), g: String(m.grams), serving: m.label || "" } });
  return food;
}

test("every basic has a junk-food version with its own believable numbers", () => {
  assert.ok(F.SIMPLE_BASICS.length >= 55, "a wide set of basics");
  for (const b of F.SIMPLE_BASICS) {
    const twin = F.SIMPLE_BY_ID.get(`${b.id}-junk`);
    assert.ok(twin?.junk && twin.basicId === b.id, `${b.name} has a junk-food version`);
    assert.ok(twin.phrases.length >= 3, `${twin.name} carries the phrases people type`);
  }
  for (const f of F.SIMPLE_FOODS) {
    const fromMacros = 4 * f.protein + 4 * f.carbs + 9 * f.fat + 7 * (f.alcohol || 0);
    assert.ok(Math.abs(fromMacros - f.kcal) <= Math.max(25, 0.12 * f.kcal), `${f.name}: ${f.kcal} kcal agrees with its macros (${Math.round(fromMacros)})`);
    assert.ok(f.protein + f.fat + f.carbs + (f.alcohol || 0) <= 100.5, `${f.name}: no more than 100 g of macros in 100 g`);
    assert.ok(f.kcal <= 900 && f.sugar <= f.carbs + 0.5 && f.fiber <= f.carbs + 0.5 && f.satFat <= f.fat + 0.5, `${f.name}: parts fit inside the whole`);
    assert.ok(f.sodiumMg >= 0 && f.sodiumMg <= 2000);
  }
  // The foods named in the request, and what the restaurant or store does to them.
  const get = id => F.SIMPLE_BY_ID.get(id);
  for (const id of ["potato", "broccoli", "bread", "cookies", "turkey-sandwich", "milk"]) assert.ok(get(id) && get(`${id}-junk`), id);
  assert.ok(get("potato-junk").fat >= 12, "fries carry their frying fat");
  assert.ok(get("potato-junk").kcal > 3 * get("potato").kcal);
  assert.ok(get("chicken-breast-junk").protein < get("chicken-breast").protein / 1.5 && get("chicken-breast-junk").carbs > 10, "nuggets: less protein, breading carbs");
  assert.ok(get("turkey-breast-junk").sodiumMg >= 5 * get("turkey-breast").sodiumMg, "deli meat is salty");
  assert.ok(get("greek-yogurt-junk").sugar >= 4 * get("greek-yogurt").sugar, "sweetened yogurt is mostly added sugar");
  assert.ok(get("water-junk").sugar > 10 && get("water").kcal === 0, "soda against water");
});

test("search: the phrase the words name, junk-food version first, plain one beside it", async () => {
  await S.loadGeneric();
  const ids = q => N.searchFoods(q, {}).map(r => r.food.id), typed = q => S.searchGeneric(q, 8).map(f => f.id);
  assert.deepEqual(ids("chicken wing").slice(0, 2), ["chicken-wings-junk", "chicken-wings"]);
  assert.deepEqual(ids("oreos").slice(0, 2), ["cookies-junk", "cookies"]);
  for (const [q, first] of [["chips", "popcorn-junk"], ["fries", "potato-junk"], ["bacon", "pork-chop-junk"], ["ice cream", "ice-cream-junk"], ["pizza", "pizza-junk"], ["soda", "water-junk"], ["coke", "water-junk"],
    ["candy", "dark-chocolate-junk"], ["donut", "bagel-junk"], ["beer", "beer-junk"], ["taco", "tacos-junk"], ["burrito", "burrito-bowl-junk"], ["hot dog", "chicken-sausage-junk"], ["cereal", "cereal-junk"],
    ["orange", "orange"], ["steak", "sirloin-junk"], ["eggs", "eggs"], ["milk", "milk"], ["broccoli", "broccoli"], ["turkey sandwich", "turkey-sandwich"], ["whey protein", "whey"], ["chocolate milk", "chocolate-milk-junk"]]) {
    assert.equal(ids(q)[0], first, `"${q}" leads with ${first} (got ${ids(q).slice(0, 3).join(", ")})`);
    assert.equal(typed(q)[0], first, `"${q}" in the typed search leads with ${first} (got ${typed(q).slice(0, 3).join(", ")})`);
  }
  assert.deepEqual(ids("wheat bread"), ["bread"], "white bread is not wheat bread");
  assert.ok(!ids("ice cream").some(id => /lentils|salmon|spinach|milk$/.test(id)), "a word inside another phrase is not a match");
  assert.ok(!ids("steak").includes("turkey-sandwich-junk"), "cheesesteak is not steak");
  // A query no single food answers offers each part.
  const parts = ids("bagel with cream cheese");
  assert.ok(parts.includes("bagel") && parts.includes("cottage-cheese-junk"), `bagel and cream cheese are both offered (${parts.join(", ")})`);
  assert.ok(!parts.some(id => id.startsWith("broccoli")), "the word 'with' matches nothing");
  assert.deepEqual(typed("brocoli").slice(0, 1), ["broccoli"], "a typo still finds the food");
  assert.equal(ids("xyznosuchfood").length, 0);
});

test("the day score: junk food costs points, an open day is not marked down for what is still to eat", () => {
  const targets = { kcal: 2400, proteinG: 160, fatG: 80, carbsG: 260 };
  const egg = { ...N.scaleFood(F.SIMPLE_BY_ID.get("eggs"), 50), grams: 50, foodId: "eggs", name: "Eggs, whole" };
  const open = F.nutritionScoreDay([egg], targets, null, { final: false });
  assert.equal(open.score, 100, "one egg at breakfast is a clean day so far");
  assert.ok(open.toGo.some(x => x.unit === "g protein" && x.amount > 100), "what is left to eat is listed");
  const closed = F.nutritionScoreDay([egg], targets, null);
  assert.ok(closed.score <= 60, "a finished day with one egg falls short");
  const fries = { ...N.scaleFood(F.SIMPLE_BY_ID.get("potato-junk"), 117), grams: 117, foodId: "potato-junk", name: "French fries, fast food" };
  assert.equal(F.nutritionScoreDay([egg, fries], targets, null, { final: false }).score, 100 - F.JUNK_POINTS, "one serving of fries");
  assert.equal(F.nutritionScoreDay([egg, fries, fries, fries], targets, null, { final: false }).score, 100 - 3 * F.JUNK_POINTS);
  assert.equal(F.nutritionScoreDay(Array(9).fill(fries), null, null, { final: false }).deductions.find(d => d.kind === "junk").points, F.JUNK_CAP, "junk food is capped");
  // An entry saved without an id is still known by its name; an entry may carry the flag itself.
  const { foodId, ...byName } = fries;
  assert.equal(F.nutritionScoreDay([byName], targets, null, { final: false }).junkServings, 1);
  assert.equal(F.nutritionScoreDay([{ name: "Gas station nachos", grams: 150, kcal: 500, junk: true }], targets, null, { final: false }).junkServings, 1.5);
  // Going over is scored at once.
  const big = { name: "x", grams: 100, kcal: 3600, protein: 160, fat: 200, carbs: 290 };
  assert.ok(F.nutritionScoreDay([big], targets, null, { final: false }).deductions.some(d => d.reason === "over calorie target"));
  // A day on target with no junk food is 100.
  const clean = { name: "y", grams: 100, kcal: 2400, protein: 165, fat: 80, carbs: 255, fiber: 30, sugar: 40 };
  assert.equal(F.nutritionScoreDay([clean], targets, null).score, 100);
});

test("logging a junk food from the search takes points off the score the player sees", async () => {
  player();
  const before = text(V.nutritionView());
  assert.match(before, /Nutrition score/, "the score is on the Nutrition screen before anything is logged");
  const cookies = await logFirst("oreos");
  assert.equal(cookies.id, "cookies-junk");
  const row = stored().log[today].at(-1);
  assert.equal(row.foodId, "cookies-junk", "the saved entry knows which food it is");
  assert.equal(row.junk, true);
  await logFirst("fries");
  await logFirst("broccoli");
  const page = text(V.nutritionView());
  assert.match(page, /Nutrition score so far 84\/100/, page.slice(page.indexOf("Nutrition score"), page.indexOf("Nutrition score") + 220));
  assert.match(page, /16 off for 2 junk-food servings/);
  assert.match(page, /Still to eat today for a full score: \d+ g protein/);
  assert.match(page, /Cookies, store-bought\s+Junk food/, "the logged row is tagged");
  assert.doesNotMatch(page, /Broccoli\s+Junk food/);
  // The search list tags the junk-food version too, and Home carries the same number.
  fields.nutQuery = "chicken wing"; await actions.nutSearch();
  assert.match(text(V.nutritionView()), /Chicken wings, fast food \(fried\)\s+Junk food/);
  assert.match(text(V.fuelCard()), /Nutrition score so far 84\/100/);
  // Yesterday's finished day is shown as a final number.
  const d = stored(); d.log[dates.addDays(today, -1)] = [{ ...row, meal: "Dinner" }]; mem.set(KEY, JSON.stringify(d)); ui.nutrition = null;
  assert.match(text(V.nutritionView()), /Yesterday finished at \d+\/100/);
});
