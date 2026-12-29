// nutrition-plan-guide.test.mjs — the meal plan is a choice, never a mandate: pure-fiber calories count
// metabolizable energy, the guided builder fills only chosen meals with familiar foods first, and the countdown
// names the training block for a custom goal.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import * as N from "../nutrition.mjs";
import { PANTRY_FOODS } from "../foods-simple.mjs";
import { countdownModel, endgameCardHtml } from "../endgame-countdown.mjs";

const T = { kcal: 2200, proteinG: 150, fatG: 70, carbsG: 250 };
const S = () => N.defaultNutritionSettings();

test("psyllium husk counts metabolizable calories, keeps its fiber", () => {
  const psy = PANTRY_FOODS.find(f => f.id === "psyllium-husk");
  assert.ok(psy?.pureFiber, "psyllium is flagged pure fiber");
  const tbsp = N.scaleFood(psy, 9);
  assert.ok(tbsp.kcal <= 3, `1 tbsp is ~2 metabolizable kcal, not 17 (got ${tbsp.kcal})`);
  assert.ok(tbsp.fiber >= 7, `the fiber still counts toward the fiber goal (got ${tbsp.fiber} g)`);
  assert.equal(tbsp.carbs, 8, "label carbs still shown");
  const plain = N.scaleFood({ kcal: 100, protein: 10, fat: 5, carbs: 10, fiber: 0 }, 200);
  assert.equal(plain.kcal, 200, "ordinary foods scale as before");
});

test("the guided plan fills only chosen meals", () => {
  const logged = [{ meal: "Breakfast", name: "Oats", grams: 100, kcal: 300, protein: 10, fat: 5, carbs: 55, fiber: 8 }];
  const all = N.planDay(T, S(), undefined, logged);
  assert.ok(all.some(r => r.mealName === "Breakfast") === false, "an eaten meal is never re-planned");
  assert.ok(all.length > 0, "other meals still plan");
  const lunch = N.planDay(T, S(), undefined, logged, { onlyMeals: ["Lunch"] });
  assert.ok(lunch.length > 0, "the chosen meal plans");
  assert.ok(lunch.every(r => r.mealName === "Lunch"), "only the chosen meal is filled");
  assert.equal(N.planDay(T, S(), undefined, logged, { onlyMeals: [] }).length, 0, "no meals chosen means no plan");
});

test("familiar foods lead the plan when asked", () => {
  const base = N.planDay(T, S(), undefined, []);
  const fav = N.planDay(T, S(), undefined, [], { preferIds: ["edamame", "tempeh", "lentils"] });
  assert.ok(fav.length > 0 && base.length > 0);
  const ids = rows => rows.map(r => r.foodId);
  const novel = ids(fav).filter(id => !ids(base).includes(id));
  assert.ok(novel.length > 0 || JSON.stringify(ids(fav)) !== JSON.stringify(ids(base)), "familiar foods change the plan toward them");
  assert.ok(fav.some(r => ["edamame", "tempeh", "lentils"].includes(r.foodId)), "a familiar food is in the plan");
});

test("a custom goal counts down the training block, a pursuit goal counts down the goal", () => {
  const now = new Date(2026, 11, 26, 12, 0), mon = new Date(2026, 11, 21, 0, 0).getTime();
  const meso = { week: 1, total: 6, weekStartMs: mon, deload: false };
  const custom = countdownModel({ programming: { priorities: ["muscle"] } }, { now, mesoPos: meso });
  assert.match(endgameCardHtml(custom), /days left in this training block for building muscle/);
  const goal = countdownModel({ programming: { priorities: ["muscle"], pursuitGoal: { id: "x" } } }, { now, goalName: "Powerlifting", mesoPos: meso });
  assert.match(endgameCardHtml(goal), /days until your goal of Powerlifting/);
});

// Picking a goal through the real sheet action: an explicit cut ends the baseline measure and exits hand-typed
// maintenance targets, so "lose fat" always beats a stuck maintenance card.
const mem = new Map();
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i], get length() { return mem.size; } };
globalThis.document = {
  querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, documentElement: { dataset: {}, style: {} }, activeElement: null, hidden: false,
  createElement: () => ({ style: {}, remove() {}, setAttribute() {}, click() {}, classList: { add() {}, remove() {} }, append() {} }), body: { append() {} },
};
const core = await import("../core.mjs");
const LG = await import("../local-game.mjs");
const VN = await import("../views-nutrition.mjs");
const setup = (settings = {}) => {
  core.store.players = [{ id: "p1", name: "Probe" }]; core.store.currentPlayerId = "p1";
  const t = LG.training(core.store, "p1"); LG.game(core.store, "p1");
  t.profile = { weight: 200, height: 70, age: 30 };
  t.programming = { priorities: ["fatloss"], sex: "male", age: 30, trainingYears: 3, daysPerWeek: 4, sessionLength: 60 };
  core.ui.nutrition = null; core.ui.pdImportTried = true;
  mem.set("endgamefitness.nutrition.v1.p1", JSON.stringify({ v: 2, settings: { ...N.defaultNutritionSettings(), ...settings }, log: {}, weights: [], wearable: [], customFoods: [], savedMeals: [], sleep: [], daily: {}, health: { answeredAt: "2026-12-10T00:00:00.000Z", conditions: [], scoff: [false, false, false, false, false] } }));
};
const saved = () => JSON.parse(mem.get("endgamefitness.nutrition.v1.p1"));

test("picking lose fat ends the baseline measure", () => {
  setup();
  assert.equal(VN.dietToday()?.block?.kind, "baseline");
  core.actions.nutGoalPick({ dataset: { v: "lose" } });
  assert.equal(saved().settings.pursue, "lose");
  assert.equal(saved().settings.skipBaseline, true);
  assert.equal(VN.dietToday()?.block?.kind, "lose");
});

test("picking a goal exits hand-typed targets, keeps a clinician's", () => {
  setup({ targetMode: "manual", manual: { kcal: 2500, proteinG: 150, fatG: 80, carbsG: 250, fiberG: 25, waterMl: 0 } });
  core.actions.nutGoalPick({ dataset: { v: "lose" } });
  assert.equal(saved().settings.targetMode, "auto", "your own typed numbers follow the new goal");
  setup({ targetMode: "manual", manualClinician: true, manual: { kcal: 2500, proteinG: 150, fatG: 80, carbsG: 250, fiberG: 25, waterMl: 0 } });
  core.actions.nutGoalPick({ dataset: { v: "lose" } });
  assert.equal(saved().settings.targetMode, "manual", "a clinician's numbers stay");
});

test("banning happens in Settings: find the food, ban it, unban it", () => {
  setup();
  core.actions.nutBan({ dataset: { id: "cola" } });
  assert.deepEqual(saved().settings.bannedFoodIds, ["cola"]);
  assert.equal(VN.dietToday()?.block && N.checkFood({ id: "cola", name: "Cola" }, saved().settings).bannedFood, true, "the banned food flags in checks");
  core.actions.nutUnban({ dataset: { id: "cola" } });
  assert.deepEqual(saved().settings.bannedFoodIds, [], "unbanned from the Settings list");
});
