// The calorie target, weigh-ins, planner and two-device diary: the cases that once went wrong.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as D from "../diet.mjs";
import * as N from "../nutrition.mjs";
import { swapFoods } from "../food-swaps.mjs";
import { plausible } from "../diet-trend.mjs";
import { addDays } from "../diet-dates.mjs";
import { computeTargets } from "../diet-targets.mjs";
import { stamp, mergeRemote, itemsOf, syncOf } from "../nutrition-sync.mjs";

const clear = { answeredAt: "2026-01-01T12:00:00.000Z", conditions: [], scoff: [false, false, false, false, false] };
const train = { goalId: "fat-loss", priorities: ["fatloss"], daysPerWeek: 3, hoursPerWeek: 3, trainingYears: 2, weekdays: [1, 3, 5], meso: null };
const START = "2026-01-05";
/** A person living through `days`: eats `eat(target)`, logs `log(eaten)`, and their weight follows real energy use. */
function live({ use, kg, days, body, settings = {}, eat = t => t, log = e => e, noise = () => 0, each }) {
  const doc = { settings: { ...N.defaultNutritionSettings(), ...settings }, log: {}, weights: [], health: clear, plan: {} };
  const rows = [];
  for (let i = 0; i < days; i++) {
    const day = addDays(START, i);
    doc.weights.push({ date: day, kg: Math.round((kg + noise(i)) * 10) / 10 });
    const v = D.runDiet(doc, { body: { ...body, weightKg: kg }, training: train }, day), eaten = eat(v.targets.kcal), logged = log(eaten);
    doc.log[day] = N.mealNames(doc.settings).map((meal, _, all) => ({ meal, name: "Food", grams: 100, kcal: logged / all.length, protein: 30, fat: 15, carbs: 40, fiber: 5 }));
    kg += (eaten - use) / 7700;
    rows.push({ day, i, v, kcal: v.targets.kcal, kind: v.kind, block: v.block.start });
    each?.(doc, i);
  }
  return rows;
}
const MAN = { sex: "male", age: 34, heightCm: 178 };

test("own logging counts after the two-week baseline, and stays in use", () => {
  // Auto mode: the recommendation runs the baseline measure first (an explicit fat-loss pick skips it by choice).
  const rows = live({ use: 2350, kg: 95, days: 70, body: MAN, settings: { pursue: "auto" } });
  assert.equal(rows[15].v.tdee.source === "formula", false, "the baseline measured what this person burns");
  assert.ok(rows.slice(15).every(r => r.v.tdee.source !== "formula"), "never drops back to the formula");
  assert.ok(Math.abs(rows.at(-1).v.tdee.kcal - 2350) < 200, `close to the truth: ${rows.at(-1).v.tdee.kcal}`);
});

test("a weekly review never moves the target by more than 250 kcal or 10%", () => {
  for (const log of [e => e, e => e * 0.75]) {
    const rows = live({ use: 2300, kg: 95, days: 110, body: MAN, settings: { pursue: "lose" }, log, noise: i => Math.sin(i * 1.7) * 0.6 });
    for (let i = 1; i < rows.length; i++) if (rows[i].block === rows[i - 1].block && rows[i].kind === rows[i - 1].kind)
      assert.ok(Math.abs(rows[i].kcal - rows[i - 1].kcal) <= Math.min(250, rows[i - 1].kcal * 0.1) + 10, `${rows[i].day}: ${rows[i - 1].kcal} to ${rows[i].kcal}`);
  }
});

test("reaching the goal weight holds it: water weight does not start another cut", () => {
  const rows = live({ use: 2000, kg: 72.3, days: 150, body: { sex: "female", age: 34, heightCm: 168 }, settings: { pursue: "lose", goalWeightKg: 72, skipBaseline: true }, noise: i => Math.sin(i / 3) * 0.5 });
  const first = rows.findIndex(r => r.v.block.kind === "maintain");
  assert.ok(first > 0, "the goal is reached");
  assert.ok(rows.slice(first).every(r => r.v.block.kind === "maintain"), "and kept");
});

test("a year holds at most 32 weeks of cutting", () => {
  // Auto mode keeps the pacing stops (an explicit fat-loss pick cuts past them by choice; hard vetoes still apply).
  const rows = live({ use: 2700, kg: 110, days: 364, body: { sex: "female", age: 38, heightCm: 175 }, settings: { pursue: "auto", skipBaseline: true, dietBreaks: false } });
  const weeks = rows.filter(r => r.kind === "lose").length / 7;
  assert.ok(weeks <= 32.2, `${weeks} weeks`);
  assert.ok(weeks > 20, `${weeks} weeks: still a real cut`);
});

test("an explicit pick keeps cutting past the pacing stops", () => {
  const rows = live({ use: 2700, kg: 110, days: 364, body: { sex: "female", age: 38, heightCm: 175 }, settings: { pursue: "lose", skipBaseline: true, dietBreaks: false } });
  const weeks = rows.filter(r => r.kind === "lose").length / 7;
  assert.ok(weeks > 32, `${weeks} weeks: the pick, not the budget, decides`);
});

test("body fat read from photos is an estimate, never a measurement", () => {
  const marks = D.bodyMarkers({ sex: "male", heightCm: 178, weightKg: 90, bodyFatPct: 24, bodyFatFrom: "photo" });
  assert.equal(marks.source, "photo");
  assert.match(marks.list[0].note, /photos/);
  assert.equal(D.bodyMarkers({ sex: "male", heightCm: 178, weightKg: 90, bodyFatPct: 24 }).source, "measured");
});

test("breastfeeding: a typed target keeps the extra energy", () => {
  const base = { settings: { ...N.defaultNutritionSettings(), skipBaseline: true, pursue: "maintain" }, log: {}, weights: [], health: { ...clear, breastfeeding: true }, plan: {} };
  const ctx = { body: { sex: "female", age: 30, heightCm: 165, weightKg: 68 }, training: train };
  const auto = D.runDiet(structuredClone(base), ctx, START).targets.kcal;
  const typed = structuredClone(base); Object.assign(typed.settings, { targetMode: "manual", manual: { kcal: 1500, proteinG: 100, fatG: 60, carbsG: 150 } });
  assert.ok(D.runDiet(typed, ctx, START).targets.kcal >= auto - 10);
});

test("custom carbs under 47% are honoured, and stay with the custom pattern", () => {
  const ctx = { body: { ...MAN, weightKg: 85 }, training: train };
  const run = s => D.runDiet({ settings: { ...N.defaultNutritionSettings(), skipBaseline: true, pursue: "maintain", ...s }, log: {}, weights: [], health: clear, plan: {} }, ctx, START).targets;
  const t = run({ dietStyle: "custom", carbPct: 35 });
  assert.ok(Math.abs(t.carbsG * 4 / t.kcal - 0.35) < 0.02, `${t.carbsG * 4 / t.kcal}`);
  assert.deepEqual(run({ dietStyle: "balanced", carbPct: 35 }), run({ dietStyle: "balanced" }));
});

test("weigh-ins: typing mistakes are left out, real change is kept", () => {
  const steady = Array.from({ length: 10 }, (_, i) => ({ date: addDays(START, i), kg: 90 }));
  assert.equal(plausible([...steady, { date: addDays(START, 10), kg: 190 }]).length, 10);
  assert.equal(plausible([...steady.slice(0, 5), { date: addDays(START, 5), kg: 45 }, ...steady.slice(6)]).length, 9);
  const moved = [...steady, { date: addDays(START, 10), kg: 108 }, { date: addDays(START, 11), kg: 108.2 }];
  assert.equal(plausible(moved).length, 12, "two readings that agree are believed");
  assert.equal(N.weightTrend([{ date: START, kg: 82 }, { date: addDays(START, 1), kg: 83 }]).kgPerWeek, null, "two readings a day apart are water");
});

test("own foods: impossible labels are refused in plain words", () => {
  assert.equal(N.customFoodError({ kcal: 165, protein: 31, fat: 4, carbs: 0 }), null);
  assert.equal(N.customFoodError({ kcal: 231, protein: 0, fat: 0, carbs: 0 }), null, "spirits: calories from alcohol");
  for (const bad of [{ kcal: -500, protein: 1, fat: 1, carbs: 1 }, { kcal: 400, protein: 90, fat: 4, carbs: 20 }, { kcal: 2000, protein: 1, fat: 90, carbs: 1 }, { kcal: 20, protein: 30, fat: 10, carbs: 10 }, { kcal: NaN, protein: 1, fat: 1, carbs: 1 }])
    assert.ok(N.customFoodError(bad), JSON.stringify(bad));
});

test("the day planner lands on its targets, whatever the eating pattern", () => {
  const foods = swapFoods(), days = [];
  for (const presetIds of [[], ["vegan"], ["vegetarian"], ["milk"], ["gluten"], ["lowHistamine"]]) for (const mealsPerDay of [2, 3, 5]) for (const [style, t] of [
    ["app", { kcal: 1700, proteinG: 130, fatG: 55, carbsG: 170 }], ["app", { kcal: 2800, proteinG: 170, fatG: 90, carbsG: 330 }], ["lowCarb", { kcal: 2000, proteinG: 130, fatG: 125, carbsG: 90 }], ["keto", { kcal: 2000, proteinG: 130, fatG: 145, carbsG: 45 }]]) {
    const s = { ...N.defaultNutritionSettings(), presetIds, mealsPerDay, dietStyle: style }, plan = N.planDay(t, s, foods), sum = N.dayTotals(plan);
    for (const row of plan) assert.ok(N.checkFood(row.name, s).ok, `${row.name} with ${presetIds}`);
    days.push(Math.abs(sum.kcal / t.kcal - 1));
    assert.ok(Math.abs(sum.kcal / t.kcal - 1) < 0.12, `${style} ${presetIds} ${mealsPerDay} meals: ${sum.kcal} of ${t.kcal}`);
    assert.ok(sum.protein > t.proteinG * 0.9, `${style} ${presetIds}: ${sum.protein} g protein of ${t.proteinG}`);
  }
  assert.ok(days.filter(x => x > 0.05).length <= days.length * 0.1, "nearly always within 5%");
});

test("two devices: each keeps what the other changed", () => {
  const blank = () => ({ settings: N.defaultNutritionSettings(), log: {}, weights: [], wearable: [], customFoods: [], savedMeals: [], sleep: [], daily: {}, health: null, plan: {} });
  const day = "2026-12-21", food = name => ({ meal: "Lunch", name, kcal: 100 });
  const synced = d => { const s = syncOf(d); s.since = 1000; for (const k of itemsOf(d).keys()) s.stamps[k] = s.pushed[k] = 1000; return d; };
  const mine0 = synced({ ...blank(), health: { ...clear }, log: { [day]: [food("Oats"), food("Eggs")] } });
  const mine = structuredClone(mine0); mine.health.unwell = false; mine.log[day] = [food("Oats"), food("Rice")]; stamp(mine0, mine, 5000);
  mergeRemote(mine, [{ k: "health", v: { ...clear, pregnant: true, edHistory: true }, t: 4000 }, { k: "log:" + day, v: [food("Oats"), food("Eggs"), food("Salmon")], t: 4000 }], false);
  assert.equal(mine.health.pregnant, true, "an older copy never erases a health answer");
  assert.equal(mine.health.edHistory, true);
  assert.deepEqual(mine.log[day].map(x => x.name).sort(), ["Oats", "Rice", "Salmon"], "eggs removed here, salmon added there");
  // A day this device had nothing for when the other one logged breakfast.
  const b0 = synced(blank()), b = structuredClone(b0); b.log[day] = [food("Rice bowl")]; stamp(b0, b, 5000);
  mergeRemote(b, [{ k: "log:" + day, v: [food("Oats")], t: 4000 }], false);
  assert.deepEqual(b.log[day].map(x => x.name), ["Oats", "Rice bowl"]);
});

test("someone avoiding gluten is never served ordinary oats, and may have the gluten-free kind", () => {
  const s = { ...N.defaultNutritionSettings(), presetIds: ["gluten"] };
  for (const name of ["Oats, dry", "Oatmeal, cooked", "Granola", "Oat flour", "Muesli"]) assert.equal(N.checkFood({ name }, s).ok, false, name);
  for (const name of ["Gluten free oats", "Oats, dry, gluten free", "Gluten free rolled oats", "Gluten free granola", "Goat cheese", "Rice, white, cooked"]) assert.equal(N.checkFood({ name }, s).ok, true, name);
  for (const mealsPerDay of [2, 3, 5]) for (const r of N.planDay({ kcal: 2200, proteinG: 150, fatG: 70, carbsG: 240 }, { ...s, mealsPerDay })) assert.equal(N.checkFood({ name: r.name }, s).ok, true, r.name);
});
test("every planned portion is big enough to put on a plate", () => {
  for (const kcal of [1500, 1900, 2400, 3200]) for (const mealsPerDay of [2, 3, 4, 5]) for (const dietStyle of ["app", "keto", "lowCarb", "mediterranean"]) for (const presetIds of [[], ["vegan"], ["milk"]]) {
    const plan = N.planDay({ kcal, proteinG: Math.round(kcal * 0.07), fatG: Math.round(kcal * (dietStyle === "keto" ? 0.08 : 0.032)), carbsG: dietStyle === "keto" ? 40 : Math.round(kcal * 0.11) }, { ...N.defaultNutritionSettings(), mealsPerDay, dietStyle, presetIds });
    for (const r of plan) assert.ok(r.kcal >= 30 || r.grams >= 55, `${kcal} kcal, ${mealsPerDay} meals, ${dietStyle} ${presetIds}: ${r.grams} g ${r.name} (${Math.round(r.kcal)} kcal)`);
  }
});
