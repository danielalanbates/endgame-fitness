// nutrition-goal.test.mjs — the nutrition goal is its own goal (not the training goal), off-plan
// foods are flagged with a fix at log time, and the meal plan works around what is already eaten.
import { test } from "node:test";
import assert from "node:assert/strict";

const mem = new Map();
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i], get length() { return mem.size; } };
globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
globalThis.location = { hostname: "localhost", pathname: "/", hash: "", search: "" };
globalThis.document = {
  querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, documentElement: { dataset: {}, style: {} }, activeElement: null, hidden: false,
  createElement: () => ({ style: {}, click() {}, classList: { add() {}, remove() {}, toggle() {} }, append() {}, setAttribute() {} }), body: { append() {}, classList: { add() {}, remove() {}, toggle() {} } },
};
const core = await import("../core.mjs");
const L = await import("../local-game.mjs");
const N = await import("../nutrition.mjs");
const D = await import("../diet.mjs");
const V = await import("../views-nutrition.mjs");
const { ui, store, actions } = core;
const dates = await import("../diet-dates.mjs");
const today = dates.dayKey(new Date());
const clearHealth = { answeredAt: "2026-12-10T00:00:00.000Z", conditions: [], scoff: [false, false, false, false, false] };

function player(settings = {}) {
  store.players = [{ id: "p1", name: "Probe" }]; store.currentPlayerId = "p1";
  const t = L.training(store, "p1"), g = L.game(store, "p1");
  g.units = "lb";
  t.profile = { weight: 180, height: 70, age: 34 };
  t.weighins = [];
  t.programming = { priorities: ["muscle", "strength", "longevity"], sex: "male", age: 34, trainingYears: 3, daysPerWeek: 4, sessionLength: 60 };
  ui.nutrition = null; ui.nutPhoto = null; ui.nutritionQuery = ""; ui.nutritionSearch = null; ui.nutritionPlan = []; ui.nutritionAuto = null; ui.pdImportTried = true; ui.user = null; ui.sheet = null;
  mem.delete("endgamefitness.nutrition.v1.p1");
  mem.set("endgamefitness.nutrition.v1.p1", JSON.stringify({ v: 2, settings: { ...N.defaultNutritionSettings(), ...settings }, log: {}, weights: [{ date: today, kg: 81.6 }], wearable: [], customFoods: [], savedMeals: [], sleep: [], daily: {}, health: clearHealth, plan: {}, body: [] }));
}
const text = html => String(html || "").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const DONUT = { id: "donut", name: "Glazed Donut", kcal: 450, protein: 5, fat: 25, carbs: 52, fiber: 1 };
const CHICKEN = { id: "chicken-breast", name: "Chicken Breast", kcal: 165, protein: 31, fat: 3.6, carbs: 0, fiber: 0 };
const T = { kcal: 2400, proteinG: 160, fatG: 80, carbsG: 270 };
const SET = { mealsPerDay: 3, mealNames: [], dietStyle: "balanced" };

test("a food that fits gets no warning; one that blows the plan names the over, a smaller amount, and another meal", () => {
  assert.equal(N.fitAdvice(CHICKEN, 150, [], T, SET, "Lunch"), null, "chicken fits an empty day");
  const adv = N.fitAdvice(DONUT, 100, [{ meal: "Breakfast", kcal: 2000, protein: 100, fat: 60, carbs: 220 }], T, SET, "Lunch");
  assert.ok(adv, "a donut after a big breakfast is flagged");
  assert.ok(adv.over.some(o => o.key === "kcal"), "calories over is named");
  assert.ok(adv.fitGrams > 0 && adv.fitGrams < 100, "a smaller amount that fits is suggested");
  assert.equal(adv.fitMeal, "Dinner", "dinner has room for it");
  assert.equal(N.fitAdvice(CHICKEN, 400, [], { ...T, proteinG: 100 }, SET, "Lunch"), null, "protein over the floor alone is not a warning");
  assert.equal(N.fitAdvice(DONUT, 100, [], null, SET, "Lunch"), null, "no targets, no warning");
});

test("the plan skips eaten meals and sizes the rest to what is left", () => {
  const full = N.planDay(T, SET, [CHICKEN, DONUT, ...N.FOODS]);
  assert.ok(full.length > 0 && full.some(r => r.mealName === "Breakfast"));
  const logged = [{ meal: "Breakfast", kcal: 700, protein: 40, fat: 25, carbs: 80 }];
  const rest = N.planDay(T, SET, [CHICKEN, ...N.FOODS], logged);
  assert.ok(rest.length > 0, "the rest of the day still plans");
  assert.ok(rest.every(r => r.mealName !== "Breakfast"), "breakfast is left as logged");
  const ate = logged.reduce((n, e) => n + e.kcal, 0), planned = rest.reduce((n, r) => n + r.kcal, 0);
  assert.ok(Math.abs(ate + planned - T.kcal) < T.kcal * 0.25, `logged plus planned lands near target (got ${ate + planned} vs ${T.kcal})`);
  const allEaten = [{ meal: "Breakfast", kcal: 800, protein: 50, fat: 25, carbs: 90 }, { meal: "Lunch", kcal: 800, protein: 60, fat: 25, carbs: 90 }, { meal: "Dinner", kcal: 800, protein: 50, fat: 30, carbs: 90 }];
  assert.deepEqual(N.planDay(T, SET, N.FOODS, allEaten), [], "a fully eaten day plans nothing");
});

test("the goal card shows one goal: the block the food is set for", () => {
  player({ pursue: "auto" });
  assert.match(text(V.nutritionGoalCard()), /Your nutrition goal/);
  assert.match(text(V.nutritionGoalCard()), /Two weeks at maintenance first/);
  assert.equal(text(V.nutritionGoalCard()).split("Your nutrition goal").length - 1, 1); assert.doesNotMatch(text(V.nutritionGoalCard()), /Your nutrition block/);
  assert.doesNotMatch(text(V.nutritionGoalCard()), /App's pick: /);
  assert.doesNotMatch(text(V.nutritionView()), /Your nutrition goal/, "the diary tab carries no goal card");
  player({ pursue: "lose" });
  assert.match(text(V.nutritionGoalCard()), /fat loss/i);
  assert.match(text(V.nutritionGoalCard()), /your pick/);
});

test("a fresh block that matches the pick shows no switch; one that disagrees offers it", () => {
  const withBlock = kind => {
    player({ pursue: "auto" });
    const key = "endgamefitness.nutrition.v1.p1", doc = JSON.parse(mem.get(key));
    doc.plan = { block: { kind, start: today, weeks: kind === "lose" ? 12 : 4, key: "muscle|auto" } };
    mem.set(key, JSON.stringify(doc));
    ui.nutrition = null;
  };
  withBlock("gain"); // this profile's pick is a slow gain, so they agree
  assert.doesNotMatch(text(V.nutritionGoalCard()), /Use suggestion/);
  withBlock("maintain"); // holding weight while the app leans gain: offered as a switch
  const html = text(V.nutritionGoalCard());
  assert.match(html, /Maintenance/);
  assert.match(html, /Use suggestion: Lean gain/);
});

test("the Switch button's handler swaps the block to the fresh pick", () => {
  player({ pursue: "auto", bodyFatPct: 12 }); // lean: a surplus is allowed
  const key = "endgamefitness.nutrition.v1.p1";
  const before = JSON.parse(mem.get(key));
  before.plan = { block: { kind: "maintain", start: today, weeks: 4, key: "muscle|auto" } };
  mem.set(key, JSON.stringify(before));
  ui.nutrition = null;
  actions.nutPursue({ dataset: { v: "gain" } });
  V.dietToday(); // the rebuild the thinking overlay triggers in the browser
  const saved = JSON.parse(mem.get(key));
  assert.equal(saved.settings.pursue, "gain");
  assert.equal(saved.plan.block.kind, "gain", "a fresh block starts for the pick");
});

test("picking a goal in the sheet saves it as the nutrition goal", () => {
  player({ pursue: "auto" });
  actions.nutGoalPick({ dataset: { v: "gain" } });
  const saved = JSON.parse(mem.get("endgamefitness.nutrition.v1.p1"));
  assert.equal(saved.settings.pursue, "gain");
  assert.match(text(V.nutritionGoalCard()), /lean gain/i);
});

test("the goal sheet lists every choice with a reason", () => {
  player({});
  const sheets = V.nutSheets({ name: "nutGoal" });
  for (const label of ["Suggested by the app", "Lose fat", "Build muscle", "Recomposition", "Maintain", "Habits only"]) assert.match(text(sheets), new RegExp(label));
  assert.match(text(sheets), /Separate from your training goal/);
  assert.equal(V.nutSheets({ name: "other" }), "");
});

test("How this was worked out says each thing once, and the health check is asked for once", () => {
  for (const pursue of ["auto", "lose", "gain", "maintain"]) {
    player({ pursue });
    const key = "endgamefitness.nutrition.v1.p1", doc = JSON.parse(mem.get(key)); delete doc.health; mem.set(key, JSON.stringify(doc)); ui.nutrition = null;
    const card = V.nutritionGoalCard(), lines = [...card.matchAll(/<li>(.*?)<\/li>/g)].map(m => m[1]);
    assert.ok(lines.length >= 2, pursue); assert.equal(new Set(lines).size, lines.length, "no line twice: " + lines.join(" | "));
    assert.ok(card.split(/health (?:check|questions)/i).length - 1 <= 2, "one sentence and its button");
    assert.ok((card.match(/BMI/g) || []).length <= 1, "BMI once");
  }
});

test("an explicit fat-loss pick beats the yearly rest cap; auto does not", () => {
  const ago = n => { const d = new Date(); d.setDate(d.getDate() - n); return dates.dayKey(d); };
  const data = () => ({ plan: { block: { kind: "maintain", reason: "rest", start: ago(10), weeks: 4, key: "old" }, history: [{ kind: "lose", start: ago(220), end: ago(10), weeks: 30, key: "x" }] } });
  const args = { rec: { kind: "lose" }, markers: {}, want: "fatLoss", meso: 4, into: 0, today, safety: {}, skipBaseline: true, key: "muscle|lose" };
  const auto = data();
  D.tickPlan(auto, args);
  assert.equal(auto.plan.block.kind, "maintain", "auto respects the spent year and holds maintenance");
  const picked = data();
  D.tickPlan(picked, { ...args, explicit: true });
  assert.equal(picked.plan.block.kind, "lose", "the explicit pick starts the cut anyway");
});

test("a pick made days ago still restarts a resting block: the key already matches", () => {
  const ago = n => { const d = new Date(); d.setDate(d.getDate() - n); return dates.dayKey(d); };
  // The pick has been lose for a week, but the block is still maintenance: the key matches, so only
  // the explicit-mismatch rule can restart the cut.
  const data = () => ({ plan: { block: { kind: "maintain", reason: "rest", start: ago(10), weeks: 4, key: "muscle|lose" }, history: [{ kind: "lose", start: ago(220), end: ago(10), weeks: 30, key: "x" }] } });
  const args = { rec: { kind: "lose" }, markers: {}, want: "fatLoss", meso: 4, into: 0, today, safety: {}, skipBaseline: true, key: "muscle|lose" };
  const auto = data();
  D.tickPlan(auto, args);
  assert.equal(auto.plan.block.kind, "maintain", "auto with a matching key leaves the rest block alone");
  const picked = data();
  D.tickPlan(picked, { ...args, explicit: true });
  assert.equal(picked.plan.block.kind, "lose", "the explicit pick restarts the cut the next day too");
  assert.equal(picked.plan.history.length, 2, "the resting block is filed once into history, nothing more");
  assert.equal(picked.plan.history.at(-1).kind, "maintain", "filed block is the rest that just ended");
  const next = D.tickPlan(picked, { ...args, explicit: true, key: picked.plan.block.key });
  assert.equal(next, false, "already cutting: nothing restarts");
});
