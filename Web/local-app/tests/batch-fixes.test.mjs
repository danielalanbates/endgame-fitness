// batch-fixes.test.mjs — water quick amounts, effort-word menus, Custom program head,
// app-chosen nutrition, Home cards, consistency dots, Equipment under Settings.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");

const mem = new Map();
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i], get length() { return mem.size; } };
globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
globalThis.location = { hostname: "localhost", pathname: "/", hash: "" };
globalThis.document = {
  querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, documentElement: { dataset: {}, style: {} }, activeElement: null, hidden: false,
  createElement: () => ({ style: {}, click() {}, classList: { add() {}, remove() {} }, append() {}, setAttribute() {} }), body: { append() {}, classList: { add() {}, remove() {}, toggle() {} } },
};
const core = await import("../core.mjs");
const L = await import("../local-game.mjs");
const N = await import("../nutrition.mjs");
const D = await import("../diet.mjs");
const V = await import("../views-nutrition.mjs");
const { ui, store } = core;
const dates = await import("../diet-dates.mjs");
const today = dates.dayKey(new Date());
const clearHealth = { answeredAt: "2026-12-10T00:00:00.000Z", conditions: [], scoff: [false, false, false, false, false] };

function player(settings = {}, profile = {}) {
  store.players = [{ id: "p1", name: "Probe" }]; store.currentPlayerId = "p1";
  const t = L.training(store, "p1"), g = L.game(store, "p1");
  g.units = "lb";
  t.profile = { weight: 180, height: 70, age: 34, ...(profile || {}) };
  t.weighins = [];
  t.programming = { priorities: ["muscle", "strength", "longevity"], sex: "male", age: 34, trainingYears: 3, daysPerWeek: 4, sessionLength: 60 };
  ui.nutrition = null; ui.nutPhoto = null; ui.nutritionQuery = ""; ui.nutritionSearch = null; ui.nutritionPlan = []; ui.nutritionAuto = null; ui.pdImportTried = true; ui.user = null;
  mem.delete("endgamefitness.nutrition.v1.p1");
  mem.set("endgamefitness.nutrition.v1.p1", JSON.stringify({ v: 2, settings: { ...N.defaultNutritionSettings(), ...settings }, log: {}, weights: [{ date: today, kg: 81.6 }], wearable: [], customFoods: [], savedMeals: [], sleep: [], daily: {}, health: clearHealth, plan: {}, body: [] }));
}
const text = html => String(html || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

test("water offers 12 and 16 fl oz (350 and 500 ml)", () => {
  player({ volumeUnit: "floz" });
  assert.match(V.waterCard(), /12 fl oz/);
  assert.match(V.waterCard(), /16 fl oz/);
  player({ volumeUnit: "ml" });
  assert.match(V.waterCard(), /350 ml/);
  assert.match(V.waterCard(), /500 ml/);
});

test("the check-in card lives on Home, not Nutrition, with no water note", () => {
  player({ trackers: { steps: true, hunger: true, water: true } });
  assert.match(text(V.checkinCard()), /Check in today/);
  assert.doesNotMatch(V.checkinCard(), /Water moved|Water lives/);
  assert.doesNotMatch(V.nutritionView(), /nut-checkin/);
  assert.match(read("app.mjs"), /dash-checkin/);
  assert.match(read("app.mjs"), /dash-sleep/);
});

test("sleep logging lives on Home with claim-under-Quests copy", () => {
  assert.match(read("views-game.mjs"), /export function sleepQuestCard/);
  assert.doesNotMatch(read("views-nutrition.mjs"), /Sleep — daily quest/);
});

test("no-goal food is chosen by the app, naming priorities and body fat", () => {
  const rec = D.recommend({ kind: "muscle", goalName: null, markers: { band: "elevated", bodyFat: 24, bmi: 27 }, profile: { resistanceTraining: true, trainingYears: 3 }, kg: 82, safety: { allow: {} }, choice: "auto", priorities: ["muscle", "strength"] });
  assert.match(rec.why[0], /You train for .*building muscle/i);
  assert.match(rec.why.join(" "), /24%/);
  assert.equal(rec.why.join(" ").match(/24%/g).length, 1, "the body figure is said once");
  assert.doesNotMatch(rec.why.join(" "), /No goal picked yet/);
  assert.match(read("diet.mjs"), /Chosen by the app \(recommended\)/);
});

test("the consistency quest shows seven day-dots plus its row (rendered in the browser probe)", () => {
  const src = read("views-game.mjs");
  assert.match(src, /export function weeklyQuests/);
  assert.match(src, /workouts_3/);
  assert.match(src, /wk-dots/);
  assert.match(src, /weeklyQuests\(qs\.filter/);
  assert.match(read("style.css"), /\.cons-card/);
  assert.match(read("style.css"), /\.wk-dot\.on/);
});

test("Equipment lives under Settings, not Train", () => {
  const app = read("app.mjs");
  assert.match(app, /"settings", "equipment"/, "phone Settings group holds Equipment");
  assert.doesNotMatch(app, /"workouts", "programs", "goals", "equipment"/, "phone Train group drops it");
  assert.match(app, /filter\(\(\[id\]\) => id !== "equipment"\)/, "desktop sidebar drops it");
  assert.match(app, /<h3>Equipment<\/h3>/, "Settings links to it");
  assert.match(app, /data-tab="equipment"/);
});

test("a priorities-built program is called a Custom program with a clear intensity", () => {
  const src = read("views-programming.mjs");
  assert.match(src, /Custom program/);
  assert.doesNotMatch(src, /Built from your own priorities/);
  assert.match(src, /Intensity: \$\{/);
});
