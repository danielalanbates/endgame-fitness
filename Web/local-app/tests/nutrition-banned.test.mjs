// nutrition-banned.test.mjs — banned foods by id and the overate flag.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import { test } from "node:test";
import assert from "node:assert/strict";

const mem = new Map();
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i], get length() { return mem.size; } };
globalThis.document = {
  querySelector: () => null,
  querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, documentElement: { dataset: {}, style: {} }, activeElement: null, hidden: false,
  createElement: () => ({ style: {}, click() {}, classList: { add() {}, remove() {}, toggle() {} }, append() {}, setAttribute() {} }), body: { append() {}, classList: { add() {}, remove() {}, toggle() {} } },
};
const N = await import("../nutrition.mjs");
const F = await import("../foods-simple.mjs");

const settingsWith = ids => ({ ...N.defaultNutritionSettings(), bannedFoodIds: ids });

test("banning a food by id blocks it by id, not by word, and unbanning restores it", () => {
  const s = settingsWith(["cookies-junk"]);
  const banned = N.checkFood(F.SIMPLE_BY_ID.get("cookies-junk"), s);
  assert.equal(banned.ok, false);
  assert.equal(banned.bannedFood, true);
  assert.match(String(banned.blockedBy), /banned/);
  // The plain basic is untouched: banning store cookies does not ban homemade ones.
  assert.equal(N.checkFood(F.SIMPLE_BY_ID.get("cookies"), s).ok, true);
  // A name string with no id never matches a ban.
  assert.equal(N.checkFood("cookies", s).ok, true);
  assert.equal(N.checkFood(F.SIMPLE_BY_ID.get("cookies-junk"), settingsWith([])).ok, true);
});

test("the planner never cooks with a banned food", () => {
  const targets = { kcal: 2400, proteinG: 160, fatG: 80, carbsG: 260 };
  const s = { ...N.defaultNutritionSettings(), bannedFoodIds: ["chicken-breast", "eggs", "greek-yogurt"] };
  const plan = N.planDay(targets, s, N.FOODS, []);
  assert.ok(plan.length > 0, "a plan is still built from what is left");
  assert.ok(!plan.some(m => ["chicken-breast", "eggs", "greek-yogurt"].includes(m.foodId)), "no banned food is planned");
});

test("logging a banned food costs banned points and marks the day overate", () => {
  const targets = { kcal: 2400, proteinG: 160, fatG: 80, carbsG: 260 };
  const fries = { ...N.scaleFood(F.SIMPLE_BY_ID.get("potato-junk"), 117), grams: 117, foodId: "potato-junk", name: "French fries, fast food" };
  const clean = N.nutritionScoreDay([fries], targets, null, { final: false });
  assert.equal(clean.overate, false);
  assert.equal(clean.deductions.find(d => d.kind === "banned"), undefined);
  const over = N.nutritionScoreDay([fries], targets, null, { final: false, bannedIds: ["potato-junk"] });
  assert.equal(over.bannedServings, 1);
  assert.equal(over.deductions.find(d => d.kind === "banned")?.points, N.BANNED_POINTS);
  assert.equal(over.overate, true);
  // Banned is not double-counted as junk.
  assert.equal(over.junkServings, 0);
  // An entry stamped banned at log time counts even after an unban.
  const stamped = N.nutritionScoreDay([{ ...fries, banned: true }], targets, null, { final: false });
  assert.equal(stamped.overate, true);
  assert.equal(stamped.bannedServings, 1);
});

test("overate is also true over the calorie target, and false on a clean day", () => {
  const targets = { kcal: 2400, proteinG: 160, fatG: 80, carbsG: 260 };
  const big = { name: "x", grams: 100, kcal: 3600, protein: 160, fat: 200, carbs: 290 };
  assert.equal(N.nutritionScoreDay([big], targets, null, { final: false }).overate, true);
  const ok = { name: "y", grams: 100, kcal: 2400, protein: 165, fat: 80, carbs: 255, fiber: 30, sugar: 40 };
  const day = N.nutritionScoreDay([ok], targets, null);
  assert.equal(day.score, 100);
  assert.equal(day.overate, false);
});

test("pumpkin pie is its own food, not apple or blueberry pie", () => {
  const ids = q => N.searchFoods(q, {}).map(r => r.food.id);
  assert.ok(ids("pumpkin pie").includes("pumpkin-pie"), `pumpkin pie is found (${ids("pumpkin pie").slice(0, 3).join(", ")})`);
  assert.ok(ids("pumpkin pie").includes("pumpkin-pie-junk"), "the store-bought twin is beside it");
  assert.ok(!ids("pumpkin pie").slice(0, 2).some(id => /apple|blueberr/.test(id)), "no apple or blueberry pie leads for pumpkin pie");
  const twin = F.SIMPLE_BY_ID.get("pumpkin-pie-junk");
  assert.equal(twin.basicId, "pumpkin-pie");
  assert.ok(twin.phrases.length >= 3);
});

test("banned food ids survive a settings migration", () => {
  const s = N.migrateSettings({ bannedFoodIds: ["cookies-junk"] });
  assert.deepEqual(s.bannedFoodIds, ["cookies-junk"]);
  assert.deepEqual(N.migrateSettings({}).bannedFoodIds, []);
  assert.deepEqual(N.migrateSettings({ bannedFoodIds: "nope" }).bannedFoodIds, []);
});
