// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// 7.76.0: Nutrition merged from Portion Daily — targets, hard rules, planner, trend, wearable import.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as N from "../nutrition.mjs";
import * as W from "../wearable.mjs";
import * as G from "../game-rules.mjs";
import { readFileSync } from "node:fs";

const TARGETS = { lose: { kcal: 2150, proteinG: 160, fatG: 72, carbsG: 216 }, maintain: { kcal: 2700, proteinG: 130, fatG: 90, carbsG: 343 }, gain: { kcal: 3000, proteinG: 130, fatG: 100, carbsG: 395 } };


test("hard rules block at the single gate, with Portion Daily exceptions", () => {
  assert.equal(N.checkFood("Peanut butter", { presetIds: ["milk"] }).ok, true); // not dairy butter
  assert.equal(N.checkFood("Grilled salmon", { presetIds: ["vegetarian"] }).ok, false);
  assert.equal(N.checkFood("Oat milk latte", { presetIds: ["milk"] }).ok, true);
  assert.equal(N.checkFood("Canned tuna", { bannedTerms: "canned tuna, smoked" }).ok, false);
  assert.equal(N.checkFood("Chicken breast, cooked", { presetIds: ["vegetarian", "gluten"] }).ok, false);
});

test("planner never plans a blocked food and log totals add up", () => {
  const targets = TARGETS.maintain;
  const plan = N.planDay(targets, { presetIds: ["vegetarian"], mealsPerDay: 3 });
  assert.equal(new Set(plan.map(m => m.meal)).size, 4, "three meals plus the planned snack");
  assert.ok(plan.every(m => N.checkFood(m.name, { presetIds: ["vegetarian"] }).ok));
  const entries = plan.map(m => ({ kcal: m.kcal, protein: m.protein, fat: m.fat, carbs: m.carbs, fiber: m.fiber }));
  assert.equal(N.dayTotals(entries).kcal, plan.reduce((a, m) => a + m.kcal, 0));
  assert.ok(N.searchFoods("chicken", { presetIds: ["vegetarian"] })[0].check.ok === false);
});

test("weight trend gives kg per week; sleep advice uses the 8 h default", () => {
  const tr = N.weightTrend([{ date: "2026-01-01", kg: 82 }, { date: "2026-01-08", kg: 81.5 }, { date: "2026-01-15", kg: 81 }]);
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

test("Portion Daily conversion fills settings and copies a day's food (7.78.0)", () => {
  const pd = { goal: { type: "lose" }, prefs: { diet: { style: "balanced" }, meals: { names: ["Breakfast", "Lunch", "Dinner"] }, rules: { presets: ["milk", "peanut", "wheat", "soy", "gluten", "lowhistamine"], bannedOther: ["smoked salmon"] } },
    plan: { committed: { kcal: 3190 } }, weights: [{ date: "2026-12-18", kg: 80.9 }],
    days: { "2026-12-19": { entries: [{ name: "Almond Flour Tortillas", brand: "Maria and Ricardo's", grams: 44, per100: { kcal: 364, protein: 11.4, fat: 25, carbs: 29.6, fiber: 11.4 } }], sleepH: null } } };
  const c = N.convertPortionDaily(pd, "2026-12-19");
  assert.deepEqual(c.settings.presetIds.sort(), ["gluten", "lowHistamine", "milk", "peanut", "soy", "wheat"]); // wheat is its own preset again
  assert.equal(c.settings.pursue, "lose");
  assert.equal(c.settings.targetMode, "auto", "the diary's own computed calories are not a manual override");
  assert.equal(c.settings.mealsPerDay, 3);
  assert.equal(c.entries[0].kcal, 160);
  assert.equal(N.checkFood("Almond Flour Tortillas", c.settings).ok, true); // almond flour is not wheat
  assert.equal(N.checkFood("Smoked salmon plate", c.settings).ok, false);
});

test("sleep estimate: claimed nights at face value, unclaimed nights count short", () => {
  const est = N.sleepEstimate([{ date: "2026-12-18", hours: 8.5, source: "quest" }], 8, "2026-12-19", 7);
  assert.equal(est.knownNights, 1);
  assert.ok(est.missedNights >= 5 && est.hours < 8.5);
  assert.match(est.verdict, /unclaimed/);
  assert.equal(N.sleepEstimate([], 8, "2026-12-19", 7).missedNights, 6);
});

test("the sleep quest is on the daily board every day; wearables sit in Settings", () => {
  const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
  assert.match(read("game-rules.mjs"), /sleep_8h/);
  assert.match(read("views-game.mjs"), /sleepQuestCard/);
  assert.match(read("views-game.mjs"), /data-act="sleepCheck"/, "one tap checks the goal time: no hours input");
  assert.doesNotMatch(read("views-game.mjs"), /name="sleepHours"/, "no manual entry on the home card");
  assert.match(read("views-nutrition.mjs"), /sleepCheck\(\)/, "checking logs the target and advances the quest");
});

test("auto-import fills fresh nutrition from Portion Daily once, never overwrites (7.79.0)", () => {
  const fresh = { settings: N.defaultNutritionSettings(), log: {}, weights: [], wearable: [], customFoods: [], sleep: [] };
  const pd = { goal: { type: "lose" }, prefs: { diet: { style: "balanced" }, meals: { names: ["Breakfast", "Lunch"] }, rules: { presets: ["milk"], bannedOther: [] } }, plan: { committed: { kcal: 3190 } }, weights: [{ date: "2026-12-18", kg: 80.9 }], days: { "2026-12-19": { entries: [{ name: "Banana", brand: "", grams: 118, per100: { kcal: 89, protein: 1.1, fat: 0.3, carbs: 22.8, fiber: 2.6 } }], sleepH: null } } };
  const merged = N.autoImportNutrition(fresh, pd, "2026-12-19");
  assert.equal(merged.settings.pursue, "lose");
  assert.equal(merged.settings.mealsPerDay, 2);
  assert.equal(merged.log["2026-12-19"].length, 1);
  assert.equal(merged.weights.length, 1);
  assert.equal(N.autoImportNutrition(merged, pd, "2026-12-19"), merged); // second run is a no-op
});

test("Settings shows the player's picture, including Google (7.79.0)", () => {
  const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
  assert.match(read("app.mjs"), /<h3>Account<\/h3><button class="row-btn" data-act="openAccount">\$\{badge\(p, 36\)\}/);
});

test("diary groups by meal like Portion Daily; import keeps each food's meal (7.80.0)", () => {
  assert.equal(N.mealName(1), "Breakfast");
  assert.equal(N.mealName(4), "Snack");
  const groups = N.groupByMeal([{ meal: "Lunch", name: "Carrots", grams: 300, kcal: 123, protein: 3, fat: 1, carbs: 29 }, { meal: "Mystery", name: "X", grams: 10, kcal: 5, protein: 0, fat: 0, carbs: 1 }]);
  assert.equal(groups[1].name, "Lunch");
  assert.equal(groups[1].totals.kcal, 123);
  assert.equal(groups.at(-1).entries[0].name, "X");
  const pd = { goal: { type: "maintain" }, prefs: { diet: { style: "balanced" }, meals: { names: ["Breakfast", "Lunch"] }, rules: { presets: [], bannedOther: [] } }, plan: {}, weights: [], days: { "2026-12-19": { entries: [{ name: "Banana", brand: "", meal: "Breakfast", grams: 118, per100: { kcal: 89, protein: 1, fat: 0, carbs: 23, fiber: 3 } }], sleepH: null } } };
  assert.equal(N.convertPortionDaily(pd, "2026-12-19").entries[0].meal, "Breakfast");
});

test("sleep estimate uses local day math; PD body stats fill missing profile (7.81.0)", () => {
  const est = N.sleepEstimate([{ date: "2026-12-18", hours: 8.5, source: "quest" }], 8, "2026-12-19", 7);
  assert.equal(est.knownNights, 1);
  assert.equal(N.sleepEstimate([], 8, "not-a-date", 7), null);
  const fb = N.pdBodyStats({ profile: { birthDate: "1987-12-10", heightCm: 177.8, sex: "male" }, weights: [{ date: "2026-12-18", kg: 80.9 }] });
  assert.equal(fb.weightKg, 80.9);
  assert.equal(fb.heightCm, 177.8);
  assert.ok(fb.age >= 38 && fb.age <= 40);
});

test("clean-fuel picks earn quest progress, never penalties (7.82.0)", () => {
  assert.equal(N.isCleanPick({ protein: 31, fiber: 0 }), true, "chicken breast");
  assert.equal(N.isCleanPick({ protein: 9, fiber: 8 }), true, "lentils, fiber all-star");
  assert.equal(N.isCleanPick({ protein: 1.1, fiber: 2.6 }), false, "banana: fine food, no bonus");
  assert.equal(N.isCleanPick({}), false);
  const def = G.DAILY_QUESTS.find(q => q.key === "clean_3");
  assert.equal(def.metric, "cleanMeals");
});

test("extractFoodDiary accepts a move file or a raw diary, nothing else", () => {
  const diary = { days: { "2026-12-19": { entries: [] } } };
  assert.equal(N.extractFoodDiary(diary), diary);
  assert.deepEqual(N.extractFoodDiary({ app: "endgamefitness-move", keys: { "portiondaily.v2": JSON.stringify(diary) } }), diary);
  assert.equal(N.extractFoodDiary({ app: "endgamefitness-move", keys: {} }), null);
  assert.equal(N.extractFoodDiary({ days: [1, 2] }), null);
  assert.equal(N.extractFoodDiary(null), null);
  assert.equal(N.extractFoodDiary("days"), null);
});

test("a planned day lands near the targets instead of stacking protein", () => {
  for (const goal of ["lose", "maintain", "gain"]) for (const mealsPerDay of [3, 4]) {
    const settings = { mealsPerDay }, targets = TARGETS[goal];
    const day = N.dayTotals(N.planDay(targets, settings));
    const near = (have, want, low, high, what) => assert.ok(have >= want * low && have <= want * high, `${goal}/${mealsPerDay} ${what}: ${have} for ${want}`);
    near(day.kcal, targets.kcal, 0.9, 1.1, "kcal");
    near(day.protein, targets.proteinG, 0.85, 1.3, "protein");
    near(day.carbs, targets.carbsG, 0.7, 1.25, "carbs");
    near(day.fat, targets.fatG, 0.6, 1.35, "fat");
  }
});

test("simplified seeds exist and servings are the default amount", () => {
  for (const id of ["potato", "broccoli", "bread", "cookies", "turkey-sandwich", "milk", "potato-junk", "cookies-junk", "milk-junk"]) {
    assert.ok(N.FOODS.some(f => f.id === id), "seed missing: " + id);
  }
  assert.ok(N.searchFoods("oreos", {}).some(r => r.food.id === "cookies-junk"), "brand words find the junk twin");
  const whey = N.FOODS.find(f => f.id === "whey");
  assert.deepEqual(N.servingOf(whey), { label: "1 scoop", grams: 31 });
  assert.deepEqual(N.scaleFood(whey, 31), { kcal: 120, protein: 24, fat: 1, carbs: 3, fiber: 0, sugar: 0.9, satFat: 0.3, sodiumMg: 62 });
  assert.equal(N.defaultAmount(whey), 31); // one serving, unless an amount is typed
  assert.equal(N.defaultAmount(whey, 150), 150);
  const chicken = N.FOODS.find(f => f.id === "chicken-breast");
  assert.equal(N.servingOf(chicken), null);
  assert.equal(N.defaultAmount(chicken, 150), 150); // weight-only foods keep the grams box
  assert.equal(N.scaleFood(N.FOODS.find(f => f.id === "cookies"), 30).kcal, 147); // 30 g = 1 serving
  // Store-bought twins default to their serving, not the basic's scoop/can/cup.
  const bar = N.FOODS.find(f => f.id === "whey-junk");
  assert.deepEqual(N.servingOf(bar), { label: "1 bar", grams: 60 });
  assert.equal(N.defaultAmount(bar), 60); // one tap logs one bar
  assert.deepEqual(N.servingOf(N.FOODS.find(f => f.id === "milk-junk")), { label: "1 shake", grams: 300 });
  assert.deepEqual(N.servingOf(N.FOODS.find(f => f.id === "cookies-junk")), { label: "3 cookies", grams: 34 });
  assert.deepEqual(N.servingOf(N.FOODS.find(f => f.id === "ground-beef-90-junk")), { label: "1 burger", grams: 210 });
  assert.deepEqual(N.servingOf(N.FOODS.find(f => f.id === "potato-junk")), { label: "1 serving", grams: 117 });
  assert.deepEqual(N.servingOf(N.FOODS.find(f => f.id === "blueberries-junk")), { label: "1 muffin", grams: 110 });
});

test("7.93.1: a diary file import adds log rows and keeps your settings", () => {
  const mine = { ...N.defaultNutritionSettings(), mealsPerDay: 5, dietStyle: "keto" };
  const current = { settings: mine, log: {}, weights: [], sleep: [], daily: {}, customFoods: [], savedMeals: [], health: null };
  const pd = { days: { "2026-12-20": { entries: [
    { meal: "Breakfast", name: "Protein Bar", brand: "Kirkland Signature", grams: 60, per100: { kcal: 316.6667, protein: 35, fat: 11.6667, carbs: 26.6667, fiber: 16.6667 } },
    { meal: "Breakfast", name: "Coconut milk, canned (full-fat)", grams: 150, per100: { kcal: 197, protein: 2, fat: 21.3, carbs: 2.8, fiber: 0 } },
  ] } } };
  assert.ok(N.extractFoodDiary(pd), "the file shape reads as a diary");
  const conv = N.convertPortionDaily(pd, "2026-12-20");
  assert.equal(conv.entries.length, 2);
  assert.equal(conv.entries[0].name, "Protein Bar (Kirkland Signature)");
  assert.deepEqual([conv.entries[0].kcal, conv.entries[0].protein], [190, 21]);
  assert.equal(conv.entries[1].kcal, 296);
  const once = N.mergeFoodDiary(current, conv, { keepChanged: true });
  assert.equal(once.settings.mealsPerDay, 5, "customized setting survives");
  assert.equal(once.settings.dietStyle, "keto", "customized setting survives");
  assert.equal(once.log["2026-12-20"].length, 2, "both rows land");
  const twice = N.mergeFoodDiary(once, conv, { keepChanged: true });
  assert.equal(twice.log["2026-12-20"].length, 2, "importing twice adds nothing");
});

test("search ranks by relevance, junk twins read first, any word order", () => {
  assert.equal(N.searchFoods("whey protein", {})[0].food.id, "whey");
  assert.equal(N.searchFoods("chocolate milk", {})[0].food.id, "chocolate-milk-junk");
  const wings = N.searchFoods("chicken wing", {}).map(r => r.food.id);
  assert.equal(wings[0], "chicken-wings-junk", "junk wings read before regular wings");
  assert.ok(wings.includes("chicken-wings"), "regular wings still offered");
  const oreos = N.searchFoods("oreos", {}).map(r => r.food.id);
  assert.equal(oreos[0], "cookies-junk", "a brand word finds junk cookies");
  assert.ok(oreos.includes("cookies"), "plain cookies ride along");
  const sub = N.searchFoods("turkey sandwich", {}).map(r => r.food.id);
  assert.ok(sub[0] === "turkey-sandwich" && sub[1] === "turkey-sandwich-junk", "the exact name wins; the deli twin rides right behind");
  const rows = N.searchFoods("protein bar", {});
  assert.ok(rows.length > 1, "several foods match");
  assert.ok(rows.every((r, i) => i === 0 || rows[i - 1].score >= r.score, "best first"));
  assert.ok(N.searchFoods("milkshake", {}).some(r => r.food.id === "milk-junk"));
  assert.equal(N.searchFoods("xyznosuchfood", {}).length, 0);
});

test("misspellings still find food, and the spell-checker only fills after", async () => {
  const { searchFoods } = await import("../nutrition.mjs");
  const dfs = await import("../diet-food-search.mjs");
  await dfs.loadGeneric(); // the big table cannot be fetched under Node: the basics answer without it
  assert.deepEqual(dfs.searchGeneric("chiken wings", 5).slice(0, 2).map(f => f.id), ["chicken-wings-junk", "chicken-wings"], "a typo'd name still finds the pair, junk-food version first");
  assert.equal(dfs.searchGeneric("chicken wing", 5)[0].id, "chicken-wings-junk", "the common phrase leads with junk, plain right behind");
  assert.ok(dfs.searchGeneric("chicken wing", 5).some(f => f.id === "chicken-wings"), "regular wings ride along");
  assert.equal(dfs.searchGeneric("brocoli", 5)[0].id, "broccoli", "typo finds broccoli");
  assert.deepEqual(dfs.preferTyped([{ id: "a" }, { id: "b" }], [{ id: "b" }, { id: "c" }], 3).map(r => r.id), ["a", "b", "c"]);
  assert.deepEqual(dfs.preferTyped([], [{ id: "hush-puppies" }], 3).map(r => r.id), ["hush-puppies"], "no typed hits reads as before");
  assert.ok(searchFoods("wings", {}).length > 1, "short queries match twins and basics");
});

test("miss streak counts days missing any named meal, ending yesterday", () => {
  const log = {
    "2026-12-20": [{ meal: "Breakfast", kcal: 1 }, { meal: "Lunch", kcal: 1 }, { meal: "Dinner", kcal: 1 }, { meal: "Snack", kcal: 1 }],
    "2026-12-21": [{ meal: "Lunch", kcal: 1 }],
    "2026-12-22": [],
  };
  assert.deepEqual(N.missRun(log, N.defaultNutritionSettings(), "2026-12-23"), ["2026-12-22", "2026-12-21"]);
  assert.deepEqual(N.missRun(log, N.defaultNutritionSettings(), "2026-12-21"), [], "a full day breaks the run");
  // 8.0.0: nobody misses a day before they start. A new diary used to open on a 365-day miss streak.
  assert.deepEqual(N.missRun({}, N.defaultNutritionSettings(), "2026-12-23"), [], "an empty diary has missed nothing");
  assert.deepEqual(N.missRun({ "2026-12-21": [{ meal: "Lunch", kcal: 1 }] }, N.defaultNutritionSettings(), "2026-12-23"), ["2026-12-22", "2026-12-21"], "starts at the first day with food");
  assert.equal(N.missRun({ "2024-01-01": [{ meal: "Lunch", kcal: 1 }] }, N.defaultNutritionSettings(), "2026-12-23").length, 365, "capped, never infinite");
});

test("planner diagnostics name the rules blocking the most foods", () => {
  const s = { ...N.defaultNutritionSettings(), presetIds: ["vegan", "gluten", "peanut", "soy"] };
  const b = N.planBlockers(s);
  assert.ok(b.blocked > 0 && b.total === N.FOODS.length);
  assert.ok(b.top.length > 0 && b.top[0][1] >= 1);
  assert.equal(N.planBlockers(N.defaultNutritionSettings()).blocked, 0, "defaults block nothing");
});

test("water goal runs higher on training days and in active goal phases", async () => {
  const { waterTarget, waterContextFor, waterWhy } = await import("../diet-targets.mjs");
  const base = waterTarget({ sex: "male" });
  assert.equal(waterTarget({ sex: "male" }, null, { trainingDay: false, activePhase: null }), base);
  assert.ok(waterTarget({ sex: "male" }, null, { trainingDay: true, activePhase: null }) > base);
  assert.ok(waterTarget({ sex: "female" }, null, { trainingDay: true, activePhase: "fat-loss" }) > waterTarget({ sex: "female" }));
  assert.equal(waterTarget({ sex: "male" }, 2000, { trainingDay: true, activePhase: "fat-loss" }), 2000, "a chosen number always wins");
  const ctx = waterContextFor([1, 3, 5], "lose", "2026-12-21");
  assert.deepEqual(ctx, { trainingDay: true, activePhase: "fat-loss" });
  assert.match(waterWhy(ctx), /training day/);
  assert.equal(waterWhy({ trainingDay: false, activePhase: null }), "Your everyday baseline.");
});

test("photo marks give a waist-to-height and a photo-range body-fat estimate", async () => {
  const DB = await import("../diet-body.mjs");
  const calc = DB.waistFromMarks({ top: 0, bottom: 1, left: 0.4, right: 0.6 }, { top: 0, bottom: 1, left: 0.44, right: 0.56 });
  assert.ok(!calc.error && calc.whtr > 0.3 && calc.whtr < 0.7);
  const range = DB.bodyFatRange(calc.whtr, "male", "photo");
  assert.ok(range && range.low < range.high && range.high - range.low === 12);
  assert.ok(DB.waistFromMarks({ top: 0, bottom: 0, left: 0, right: 0 }, { top: 0, bottom: 1, left: 0.4, right: 0.6 }).error);
  assert.equal(DB.bodyFatRange(calc.whtr, "unspecified", "photo"), null, "no range without a sex");
});

test("amounts list as servings by default, grams when picked", () => {
  const row = { grams: 60, serving: "1 bar" };
  assert.equal(N.qtyText(row, N.defaultNutritionSettings()), "1 bar (60 g)");
  assert.equal(N.qtyText(row, { ...N.defaultNutritionSettings(), measures: "grams" }), "60 g · 1 bar");
  assert.equal(N.qtyText({ grams: 150 }, N.defaultNutritionSettings()), "150 g", "no serving, no label");
  assert.equal(N.qtyText({ grams: 150 }, { measures: "grams" }), "150 g");
  assert.equal(N.qtyText({ grams: 0 }, {}), "0 g", "missing settings read as servings");
  assert.equal(N.defaultNutritionSettings().measures, "servings");
});

test("exact serving labels fire only on exact serving multiples", () => {
  const whey = N.FOODS.find(f => f.id === "whey");
  assert.equal(N.exactServing(whey, 31), "1 scoop");
  assert.equal(N.exactServing(whey, 62), null, "multiples are not labeled, only single servings");
  assert.equal(N.exactServing(whey, 32), null);
  assert.equal(N.exactServing({ name: "x" }, 31), null, "no portions, no label");
  assert.equal(N.qtyText({ grams: 31, serving: N.exactServing(whey, 31) }, {}), "1 scoop (31 g)");
});

test("settings save themselves: no dropdowns, no save button", () => {
  const src = readFileSync(new URL("../views-nutrition.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(src, /<select data-nut-setting/, "every setting is buttons now");
  assert.doesNotMatch(src, /nutSaveSettings|nutSaveHealth|nutSaveBody/, "no save actions left");
  assert.doesNotMatch(src, />Save nutrition settings|>Save health answers|>Use it</, "no save buttons left");
  assert.match(src, /data-change="nutSetting"/, "controls write through one auto-save handler");
  assert.match(src, /seg\("Amounts", "measures"/, "grams/servings preference is a button pair");
});

test("water defaults to ounces; each macro has its own color", async () => {
  assert.equal(N.defaultNutritionSettings().volumeUnit, "floz");
  const views = await import("../views-nutrition.mjs");
  assert.deepEqual(Object.keys(views.MACRO_COLORS).sort(), ["carbs", "fat", "fiber", "protein"]);
  assert.equal(new Set(Object.values(views.MACRO_COLORS)).size, 4, "four macros, four colors");
  const src = readFileSync(new URL("../views-nutrition.mjs", import.meta.url), "utf8");
  for (const [label, color] of [["Protein (floor)", "protein"], ["Fat", "fat"], ["Carbs", "carbs"], ["Fiber", "fiber"]]) {
    assert.match(src, new RegExp(`bar\\("${label.replace(/([()])/g, "\\$1")}", totals\\.[a-z]+, t\\.[a-zA-Z]+, "g", MACRO_COLORS\\.${color}\\)`), `${label} uses its macro color`);
  }
});

test("the day starts empty: no auto-suggest, no auto-fill, only Build creates a plan", () => {
  assert.equal(N.defaultNutritionSettings().planSubscribe, undefined, "no subscription setting anymore");
  assert.equal(N.defaultNutritionSettings().preplan, undefined, "no suggest-every-day setting anymore");
  const src = readFileSync(new URL("../views-nutrition.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(src, /data-nut-setting="planSubscribe"/, "no subscribe toggle");
  assert.doesNotMatch(src, /data-nut-setting="preplan"/, "no suggest toggle");
  assert.doesNotMatch(src, /maybeSubscriptionFill/, "no auto-fill");
  const app = readFileSync(new URL("../app.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(app, /maybeSubscriptionFill/, "sign-in fills nothing");
});

