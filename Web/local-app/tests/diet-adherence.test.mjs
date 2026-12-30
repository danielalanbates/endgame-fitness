// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// 8.14.0: the Nutrition tab shows when a fat-loss block ends at 100% adherence, and every log that goes over the day's
// calorie target says how many days it sets the block back and the new end date.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as A from "../diet-adherence.mjs";

const block = { kind: "lose", start: "2026-12-01", weeks: 12 };
const now = { goalKcal: 2000, deficitKcal: 500 };
const meals = (...kcal) => kcal.map((k, i) => ({ meal: `Meal ${i + 1}`, name: "Food", kcal: k }));

test("setback days are calories over target divided by the daily deficit", () => {
  assert.equal(A.setbackFor(500, 500), 1);
  assert.equal(A.setbackFor(250, 500), 0.5);
  assert.equal(A.setbackFor(0, 500), 0);
  assert.equal(A.setbackFor(-300, 500), 0, "under target never pulls the date forward");
  assert.equal(A.setbackFor(500, 0), 0, "no deficit, no setback");
});

test("with every day on target the end date is the block's planned last day", () => {
  const end = A.adherenceEnd({ log: { "2026-12-02": meals(900, 1100), "2026-12-03": meals(1500) }, block, today: "2026-12-03", now });
  assert.equal(end.planned, "2027-02-22", "12 weeks from Dec 1 ends on Feb 22");
  assert.equal(end.end, end.planned);
  assert.equal(end.setbackDays, 0);
  assert.deepEqual(end.overDays, []);
});

test("days over target push the end date back by the deficit they cancelled", () => {
  const log = { "2026-12-02": meals(1500, 1000), "2026-12-03": meals(2000, 750) }; // 500 and 750 over
  const end = A.adherenceEnd({ log, block, today: "2026-12-03", now });
  assert.equal(end.setbackDays, 2.5);
  assert.equal(end.end, "2027-02-25", "2.5 days round to 3 days after Feb 22");
  assert.deepEqual(end.overDays.map(o => [o.date, o.overKcal, o.days]), [["2026-12-02", 500, 1], ["2026-12-03", 750, 1.5]]);
});

test("each day counts against the target and deficit saved on that day", () => {
  const log = { "2026-12-02": meals(2400), "2026-12-03": meals(2400) };
  const daily = { "2026-12-02": { goalKcal: 2200, deficitKcal: 400 }, "2026-12-03": { goalKcal: 2400, deficitKcal: 0 } }; // the 3rd was a diet-break day
  const end = A.adherenceEnd({ log, daily, block, today: "2026-12-03", now });
  assert.equal(end.setbackDays, 0.5, "200 over a 400 deficit; a day with no deficit costs nothing");
});

test("only days inside the block, up to today, count", () => {
  const log = { "2026-11-30": meals(5000), "2026-12-04": meals(5000), "2026-12-02": meals(2500) };
  const end = A.adherenceEnd({ log, block, today: "2026-12-02", now });
  assert.equal(end.setbackDays, 1);
});

test("blocks without a deficit or an end have no adherence date", () => {
  assert.equal(A.adherenceEnd({ log: {}, block: { ...block, kind: "gain" }, today: "2026-12-03", now }), null);
  assert.equal(A.adherenceEnd({ log: {}, block: { ...block, kind: "maintain" }, today: "2026-12-03", now }), null);
  assert.equal(A.adherenceEnd({ log: {}, block: { ...block, weeks: null }, today: "2026-12-03", now }), null);
  assert.ok(A.adherenceEnd({ log: {}, block: { ...block, kind: "recomp" }, today: "2026-12-03", now }), "recomposition runs on a deficit too");
});

test("the daily deficit is energy use minus the week's average target, in deficit weeks only", () => {
  const v = { missing: [], block: { kind: "lose" }, kind: "lose", tdee: { kcal: 2600 }, weekTargets: { kcal: 2100 }, targets: { kcal: 2400 } };
  assert.equal(A.dailyDeficit(v), 500, "a higher day's target does not change the week's deficit");
  assert.equal(A.dailyDeficit({ ...v, kind: "break" }), 0, "diet-break week");
  assert.equal(A.dailyDeficit({ ...v, kind: "maintain" }), 0, "a safety pause or a fast-loss week");
  assert.equal(A.dailyDeficit({ ...v, block: { kind: "gain" }, kind: "gain" }), 0);
  assert.equal(A.dailyDeficit({ ...v, weekTargets: { kcal: 2700 } }), 0, "a hand-set target above energy use");
  assert.equal(A.dailyDeficit({ ...v, missing: ["age"] }), 0);
});

test("one log's setback and whether the date moved", () => {
  const before = { setbackDays: 0.2, end: "2027-02-22" };
  assert.deepEqual(A.setbackFromLog(before, { setbackDays: 1.7, end: "2027-02-24" }), { days: 1.5, end: "2027-02-24", moved: true });
  const small = A.setbackFromLog(before, { setbackDays: 0.4, end: "2027-02-22" });
  assert.ok(Math.abs(small.days - 0.2) < 1e-9);
  assert.equal(small.moved, false, "a small setback can leave the rounded date where it was");
  assert.equal(A.setbackFromLog(before, before), null, "a log that stayed under target");
  assert.equal(A.setbackFromLog(null, before), null);
});

test("days read plainly", () => {
  assert.equal(A.daysText(1), "1 day");
  assert.equal(A.daysText(1.46), "1.5 days");
  assert.equal(A.daysText(0.04), "less than 0.1 days");
  assert.equal(A.daysText(12.4), "12 days");
});

// ---- the Nutrition tab ----
const mem = new Map();
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i], get length() { return mem.size; } };
const notice = { textContent: "", classList: { toggle() {}, remove() {} } };
globalThis.document = {
  querySelector: () => null, querySelectorAll: () => [], getElementById: id => (id === "notice" ? notice : null), addEventListener() {}, documentElement: { dataset: {}, style: {} }, activeElement: null, hidden: false,
  createElement: () => ({ style: {}, click() {}, classList: { add() {}, remove() {} }, append() {}, setAttribute() {} }), body: { append() {}, classList: { add() {}, remove() {}, toggle() {} } },
};
const core = await import("../core.mjs");
const L = await import("../local-game.mjs");
const N = await import("../nutrition.mjs");
const V = await import("../views-nutrition.mjs");
const dates = await import("../diet-dates.mjs");
const { ui, store, actions } = core;
const today = dates.dayKey(new Date());
const clearHealth = { answeredAt: "2026-12-10T00:00:00.000Z", conditions: [], scoff: [false, false, false, false, false] };
const text = html => String(html || "").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const stored = () => JSON.parse(mem.get("endgamefitness.nutrition.v1.p1") || "null");

function cutter({ health = {}, pursue = "lose", savedKcal = 1500, goalWeightKg = 0 } = {}) {
  store.players = [{ id: "p1", name: "Probe" }]; store.currentPlayerId = "p1";
  const t = L.training(store, "p1"), g = L.game(store, "p1");
  g.units = "lb";
  t.profile = { ...(t.profile || {}), weight: 230, height: 70, age: 38 };
  t.weighins = [];
  t.programming = { priorities: ["muscle"], sex: "male", age: 38, trainingYears: 3, daysPerWeek: 4, sessionLength: 60 };
  ui.nutrition = null; ui.nutritionPlan = []; ui.nutritionAuto = null; ui.pdImportTried = true; ui.user = null;
  notice.textContent = "";
  mem.set("endgamefitness.nutrition.v1.p1", JSON.stringify({ v: 2, settings: { ...N.defaultNutritionSettings(), pursue, skipBaseline: true, bodyFatPct: 30, ...(goalWeightKg ? { goalWeightKg } : {}) }, log: {}, weights: [], wearable: [], customFoods: [],
    savedMeals: [{ name: "Big dinner", items: [{ name: "Pizza", grams: 600, kcal: savedKcal, protein: 60, fat: 70, carbs: 160, fiber: 8 }] }], sleep: [], daily: {}, health: { ...clearHealth, ...health }, plan: {}, body: [] }));
}

test("the Nutrition tab shows the fat-loss end date, labeled as based on 100% adherence", () => {
  cutter();
  const v = V.dietToday();
  assert.equal(v.block.kind, "lose");
  assert.ok(A.dailyDeficit(v) > 0, "a fat-loss week has a deficit");
  const t = text(V.nutritionGoalCard());
  assert.match(t, /Ends \w{3}, \w{3} \d+, 20\d\d/);
  assert.match(t, /Based on 100% adherence/);
  assert.equal(stored().daily[today].goalKcal, Math.round(v.targets.kcal), "today's target is kept on the day");
  assert.equal(stored().daily[today].deficitKcal, A.dailyDeficit(v));
});

test("a log over today's target says how many days it sets you back and the new date", () => {
  cutter();
  const v = V.dietToday(), deficit = A.dailyDeficit(v), target = Math.round(v.targets.kcal);
  actions.nutLogSaved({ dataset: { i: "0" } }); // 1,500 kcal: under the target
  assert.doesNotMatch(notice.textContent, /set you back/, "a log under target says nothing about the date");
  actions.nutLogSaved({ dataset: { i: "0" } }); // 3,000 kcal in the day
  const over = 3000 - target, days = over / deficit;
  assert.ok(over > 0, "the second dinner goes over");
  assert.match(notice.textContent, new RegExp(`This will set you back ${A.daysText(days).replace(".", "\\.")}`));
  if (Math.round(days) >= 1) assert.match(notice.textContent, /to the new date of \w{3}, \w{3} \d+, 20\d\d\./);
  const t = text(V.nutritionGoalCard());
  assert.match(t, /Today is [\d,]+ kcal over target, which sets you back/);
  assert.doesNotMatch(t, /Days over your calorie target have added/, "with only today over, the line is not said twice");
});

test("a log after the day is already over counts only the new calories", () => {
  cutter();
  const v = V.dietToday(), deficit = A.dailyDeficit(v), target = Math.round(v.targets.kcal);
  actions.nutLogSaved({ dataset: { i: "0" } });
  actions.nutLogSaved({ dataset: { i: "0" } });
  actions.nutLogSaved({ dataset: { i: "0" } }); // the third 1,500 is all over target
  assert.ok(3000 > target);
  assert.match(notice.textContent, new RegExp(`set you back ${A.daysText(1500 / deficit).replace(".", "\\.")}`));
});

test("no setbacks outside a deficit, or when the safety screen hides numbers", () => {
  cutter({ pursue: "maintain" });
  actions.nutLogSaved({ dataset: { i: "0" } }); actions.nutLogSaved({ dataset: { i: "0" } });
  assert.doesNotMatch(notice.textContent, /set you back/);
  assert.doesNotMatch(text(V.nutritionGoalCard()), /100% adherence/);
  cutter({ health: { edHistory: true } });
  actions.nutLogSaved({ dataset: { i: "0" } }); actions.nutLogSaved({ dataset: { i: "0" } });
  assert.doesNotMatch(notice.textContent, /set you back/, "an eating-disorder history gets no setback messages");
  assert.doesNotMatch(text(V.nutritionGoalCard()), /100% adherence/);
});

// ---- 8.18.0: a second date from the weigh-in trend ----
test("with a goal weight, a new block says when the weigh-in trend will give a date", () => {
  cutter({ goalWeightKg: 90 });
  const t = text(V.nutritionGoalCard());
  assert.match(t, /Based on 100% adherence/);
  assert.match(t, /From \w{3} \d+, your weigh-in trend will also give a date for 198 lb\./, "90 kg read in pounds");
});

test("no trend line without a goal weight, or when the safety screen hides numbers", () => {
  cutter();
  assert.doesNotMatch(text(V.nutritionGoalCard()), /weigh-in trend/);
  cutter({ goalWeightKg: 90, health: { edHistory: true } });
  assert.doesNotMatch(text(V.nutritionGoalCard()), /weigh-in trend/);
});
