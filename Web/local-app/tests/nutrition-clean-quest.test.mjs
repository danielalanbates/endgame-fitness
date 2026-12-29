// nutrition-clean-quest.test.mjs — direct food logging feeds the Clean Fuel trial.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import { test } from "node:test";
import assert from "node:assert/strict";

// Fixed day whose quest board deals Clean Fuel for p1 (game-rules board is date-deterministic).
Date.now = () => new Date(2026, 11, 29, 12).getTime();

const mem = new Map();
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i], get length() { return mem.size; } };
const fields = {};
globalThis.document = {
  querySelector: s => { const m = /\[name="([^"]+)"\]/.exec(s); return m && m[1] in fields ? { value: fields[m[1]], focus() {}, scrollIntoView() {} } : null; },
  querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, documentElement: { dataset: {}, style: {} }, activeElement: null, hidden: false,
  createElement: () => ({ style: {}, click() {}, classList: { add() {}, remove() {}, toggle() {} }, append() {}, setAttribute() {} }), body: { append() {}, classList: { add() {}, remove() {}, toggle() {} } },
};
const core = await import("../core.mjs");
const L = await import("../local-game.mjs");
const N = await import("../nutrition.mjs");
const V = await import("../views-nutrition.mjs");
const dates = await import("../diet-dates.mjs");
const { ui, store, actions } = core;
const today = dates.dayKey(new Date());
const KEY = "endgamefitness.nutrition.v1.p1";
const stored = () => JSON.parse(mem.get(KEY) || "null");
const questProgress = () => { const q = L.activeQuests(store, "p1", Math.floor(Date.now() / 1000)).find(q => q.metric === "cleanMeals"); assert.ok(q, "today's board deals Clean Fuel"); return q.progress; };

function player(settings = {}) {
  store.players = [{ id: "p1", name: "Probe" }]; store.currentPlayerId = "p1";
  const t = L.training(store, "p1"), g = L.game(store, "p1");
  g.units = "lb"; g.quests = {};
  t.profile = { ...(t.profile || {}), weight: 180, height: 70, age: 34 };
  t.programming = { priorities: ["muscle"], sex: "male", age: 34, trainingYears: 3, daysPerWeek: 4, sessionLength: 60 };
  ui.nutrition = null; ui.nutritionQuery = ""; ui.nutritionSearch = null; ui.nutritionFound = null; ui.nutritionPlan = []; ui.nutritionAuto = null; ui.pdImportTried = true; ui.user = null; ui.nutritionRowQty = {};
  mem.set(KEY, JSON.stringify({ v: 2, settings: { ...N.defaultNutritionSettings(), ...settings }, log: {}, weights: [], wearable: [], customFoods: [], savedMeals: [], sleep: [], daily: {}, health: { answeredAt: "2026-12-10T00:00:00.000Z", conditions: [], scoff: [false, false, false, false, false] }, plan: {}, body: [] }));
}
/** Type a search, pick the meal, and press the + on the first result, the way the screen does. */
async function logAs(query, meal) {
  fields.nutQuery = query; fields.nutMeal = meal; fields.nutGrams = ""; fields.nutUnit = "serving";
  await actions.nutSearch();
  const food = ui.nutritionFound[0];
  assert.ok(food, `"${query}" finds a food`);
  const m = V.resolveFoodMeasure(food, { qty: 0, unit: "serving" });
  actions.nutLog({ dataset: { id: String(food.id), g: String(m.grams), serving: m.label || "" } });
  return food;
}

test("logging a clean food directly advances Clean Fuel once per meal", async () => {
  player();
  assert.equal(questProgress(), 0);
  await logAs("whey protein", "Breakfast");
  assert.equal(questProgress(), 1, "first clean log counts");
  assert.equal(stored().log[today].filter(e => e.meal === "Breakfast").length, 1);
  assert.equal(stored().log[today][0].planClean, true, "the entry is stamped like plan logging");
  await logAs("chicken breast", "Breakfast");
  assert.equal(questProgress(), 1, "a second clean log in the same meal does not farm the quest");
  await logAs("tuna", "Lunch");
  assert.equal(questProgress(), 2, "another meal counts again");
});

test("a banned clean food logs as overate, never as quest progress", async () => {
  player({ bannedFoodIds: ["whey"] });
  await logAs("whey protein", "Breakfast");
  const entries = stored().log[today];
  assert.equal(entries.length, 1);
  assert.equal(entries[0].banned, true);
  assert.equal(entries[0].planClean, undefined, "no quest stamp on banned food");
  assert.equal(questProgress(), 0);
  assert.equal(N.nutritionScoreDay(entries, null, null, { final: false, bannedIds: ["whey"] }).overate, true);
});
