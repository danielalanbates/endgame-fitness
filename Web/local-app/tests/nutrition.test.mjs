// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// 7.76.0: Nutrition merged from Portion Daily — targets, hard rules, planner, trend, wearable import.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as N from "../nutrition.mjs";
import * as W from "../wearable.mjs";
import { readFileSync } from "node:fs";

const prof = { weightKg: 80, heightCm: 178, age: 30, sex: "male", activity: "active" };

test("targets: protein is a floor from body weight; keto caps carbs", () => {
  const t = N.dailyTargets(prof, { goal: "lose" });
  assert.equal(t.proteinG, 176);
  assert.ok(t.kcal < t.tdee);
  assert.equal(N.dailyTargets(prof, { dietStyle: "keto" }).carbsG <= 50, true);
  assert.equal(N.dailyTargets({}, {}), null);
});

test("hard rules block at the single gate, with Portion Daily exceptions", () => {
  assert.equal(N.checkFood("Peanut butter", { presetIds: ["milk"] }).ok, true); // not dairy butter
  assert.equal(N.checkFood("Grilled salmon", { presetIds: ["vegetarian"] }).ok, false);
  assert.equal(N.checkFood("Oat milk latte", { presetIds: ["milk"] }).ok, true);
  assert.equal(N.checkFood("Canned tuna", { bannedTerms: "canned tuna, smoked" }).ok, false);
  assert.equal(N.checkFood("Chicken breast, cooked", { presetIds: ["vegetarian", "gluten"] }).ok, false);
});

test("planner never plans a blocked food and log totals add up", () => {
  const targets = N.dailyTargets(prof, {});
  const plan = N.planDay(targets, { presetIds: ["vegetarian"], mealsPerDay: 3 });
  assert.equal(plan.length, 3);
  assert.ok(plan.every(m => N.checkFood(m.name, { presetIds: ["vegetarian"] }).ok));
  const entries = plan.map(m => ({ kcal: m.kcal, protein: m.protein, fat: m.fat, carbs: m.carbs, fiber: m.fiber }));
  assert.equal(N.dayTotals(entries).kcal, plan.reduce((a, m) => a + m.kcal, 0));
  assert.ok(N.searchFoods("chicken", { presetIds: ["vegetarian"] })[0].check.ok === false);
});

test("weight trend gives kg per week; sleep advice uses the 8 h default", () => {
  const tr = N.weightTrend([{ date: "2026-01-01", kg: 82 }, { date: "2026-01-15", kg: 81 }]);
  assert.equal(tr.kgPerWeek, -0.5);
  assert.match(N.sleepAdvice(6.5), /short/);
  assert.match(N.sleepAdvice(null), /8 hours/);
});

test("wearable import parses CSV and health-export XML", () => {
  const csv = W.parseWearableCsv("date,steps,resting_hr,sleep_hours,weight_kg\n2026-01-01,9000,58,7.5,80.5");
  assert.deepEqual(csv, [{ date: "2026-01-01", steps: 9000, restingHr: 58, sleepHours: 7.5, kg: 80.5 }]);
  const xml = `<HealthData><Record type="HKQuantityTypeIdentifierStepCount" startDate="2026-01-01 08:00:00 +0000" endDate="2026-01-01 09:00:00 +0000" value="5000"/></HealthData>`;
  const rows = W.parseAppleHealthXml(xml);
  assert.equal(rows[0].steps, 5000);
  assert.equal(W.wearableSupport().directSync, false); // no web API: documented, not faked
});

test("wearables live in Settings; live HR shows only in an active workout when connected", () => {
  const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
  assert.doesNotMatch(read("views-nutrition.mjs").split("Settings → Wearables")[0].split("export function nutritionView")[1], /Wearables|nutHr/);
  assert.match(read("app.mjs"), /wearablesSettingsCard\(\)/);
  assert.match(read("views-train.mjs"), /ui\.nutritionHr \? ` <span class="chip">.*id="live-hr"/);
});
