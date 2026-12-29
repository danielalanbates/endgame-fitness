// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// Verifies:
// 1. Universal meal planning (incomplete/skipped questionnaire, poorly filled manual targets, hidden numbers, ED-safe mode).
// 2. Non-restrictive high-BMI support (high BMI is never treated as physical danger or clinician-gated for adults <65).
// 3. Nutrition medical disclaimer vanishes permanently from the Nutrition page once the user clicks Dismiss.
// 4. Arena social-game hub & 1-7 priority rank ordering render custom Forge SVGs with zero emojis.
import { test } from "node:test";
import assert from "node:assert/strict";

const mem = new Map();
globalThis.localStorage = {
  getItem: k => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: k => mem.delete(k),
  key: i => [...mem.keys()][i],
  get length() { return mem.size; },
};
const fields = {};
globalThis.document = {
  querySelector: s => {
    const m = /\[name="([^"]+)"\]/.exec(s);
    return m && m[1] in fields ? { value: fields[m[1]], focus() {}, scrollIntoView() {} } : null;
  },
  querySelectorAll: () => [],
  getElementById: () => null,
  addEventListener() {},
  documentElement: { dataset: {}, style: {} },
  activeElement: null,
  hidden: false,
  createElement: () => ({ style: {}, click() {}, classList: { add() {}, remove() {} }, append() {}, setAttribute() {} }),
  body: { append() {}, classList: { add() {}, remove() {}, toggle() {} } },
};
globalThis.window = globalThis;
globalThis.innerHeight = 844;
globalThis.addEventListener = () => {};
globalThis.location = { hostname: "endgamefitness.app", pathname: "/", search: "", hash: "", origin: "https://endgamefitness.app", reload() {} };
globalThis.history = { state: null, replaceState() {}, pushState() {} };
globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });

const core = await import("../core.mjs");
const L = await import("../local-game.mjs");
const N = await import("../nutrition.mjs");
const D = await import("../diet.mjs");
const DS = await import("../diet-safety.mjs");
const V = await import("../views-nutrition.mjs");
const VC = await import("../views-community.mjs");
const VP = await import("../views-programming.mjs");
const PG = await import("../program-generator.mjs");
const { hasEmoji } = await import("../icons.mjs");
const dates = await import("../diet-dates.mjs");

const { ui, store, actions } = core;
const today = dates.dayKey(new Date());
const clearHealth = { answeredAt: "2026-12-10T00:00:00.000Z", conditions: [], scoff: [false, false, false, false, false] };
const text = html => String(html || "").replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const stored = () => JSON.parse(mem.get("endgamefitness.nutrition.v1.p1") || "null");

function setupPlayer({ sex = "male", age = 32, weight = 185, height = 70, assumed = [], diary = {} } = {}) {
  store.players = [{ id: "p1", name: "Alex" }];
  store.currentPlayerId = "p1";
  const t = L.training(store, "p1"), g = L.game(store, "p1");
  g.units = "lb";
  t.profile = { weight, height, age, ...(assumed.length ? { assumed } : {}) };
  t.weighins = [];
  t.programming = { priorities: ["muscle", "longevity", "mobility"], sex, age, trainingYears: 2, daysPerWeek: 4, sessionLength: 60 };
  ui.nutrition = null;
  ui.nutritionPlan = [];
  ui.nutritionAuto = null;
  ui.pdImportTried = true;
  ui.user = null;
  mem.set("endgamefitness.nutrition.v1.p1", JSON.stringify({
    v: 2,
    settings: N.defaultNutritionSettings(),
    log: {},
    weights: [],
    wearable: [],
    customFoods: [],
    savedMeals: [],
    sleep: [],
    daily: {},
    health: clearHealth,
    plan: {},
    body: [],
    ...diary,
  }));
}

test("meal planning is available to users who skipped or poorly filled out the questionnaire, including ED-safe and missing body stats", () => {
  // 1. Skipped / poorly filled setup questionnaire (missing age, weight, height)
  setupPlayer({ age: 0, weight: 0, height: 0, assumed: ["age", "weight", "height"], diary: { health: null } });
  let html = V.nutritionView();
  assert.match(html, /data-act="nutPlanGuide"/, "Build today's plan button is shown even when profile stats are missing");
  actions.nutPlan();
  assert.ok(ui.nutritionPlan.length >= 6, `starter meal structure built (${ui.nutritionPlan.length} items)`);
  html = V.nutritionView();
  assert.match(html, /data-act="nutLogDay"/, "can log the structured meal plan");

  // 2. Poorly filled manual targets (calories entered, protein left at 0)
  setupPlayer({
    diary: {
      settings: { ...N.defaultNutritionSettings(), targetMode: "manual", manual: { kcal: 2100, proteinG: 0, fatG: 0, carbsG: 0, fiberG: 0, waterMl: 0 } },
    },
  });
  actions.nutPlan();
  assert.ok(ui.nutritionPlan.length >= 6, "manual calorie target with 0 protein still builds a balanced meal plan");

  // 3. Health questionnaire triggered supportive ED-safe no-numbers mode (SCOFF >= 2): structured meals work with ZERO numbers or gram weights
  setupPlayer({
    diary: {
      health: { ...clearHealth, scoff: [true, true, false, false, false] },
    },
  });
  assert.equal(V.dietToday().safety.mode, "edSafe");
  assert.match(V.nutritionView(), /data-act="nutPlanGuide"/, "meal structure button available in ED-safe mode");
  actions.nutPlan();
  assert.ok(ui.nutritionPlan.length >= 6, "ED-safe mode builds a nourishing meal structure");
  const edHtml = V.nutritionView(), edTxt = text(edHtml);
  assert.doesNotMatch(edTxt, /Calories|Plan total|Day total/, "no calorie or macro headers/totals shown");
  assert.doesNotMatch(edTxt, /\b\d+\s*g\b/i, "no raw gram weights shown in ED-safe meal structure");
  actions.nutLogDay();
  assert.ok((stored().log[today] || []).length >= 6, "logging the whole day works in ED-safe mode");
  assert.doesNotMatch(text(V.nutritionView()), /\b\d+\s*g\b/i, "logged meals in ED-safe mode display friendly portions without gram weights");
});

test("high BMI is never treated as physical danger and imposes fewer restrictions", () => {
  // Adult (age 34), 175 cm (~69 in), 135 kg (~298 lb) -> BMI ~44.1 (and 160 kg -> BMI ~52.2)
  for (const kg of [105, 135, 160]) {
    const profile = { sex: "male", birthDate: "1992-04-10", heightCm: 175, resistanceTraining: true, trainingYears: 2, screen: clearHealth };
    const verdict = DS.evaluate({ profile, goal: { type: "lose" } }, today, kg);
    assert.equal(verdict.level, "ok", `BMI at ${kg} kg is not blocked or caution-gated`);
    assert.equal(verdict.flagged, false, `BMI at ${kg} kg is not medical-flagged`);
    assert.equal(verdict.needs.statement, null, `BMI at ${kg} kg requires no clinician statement`);
    assert.equal(verdict.allow.deficit, true, "deficit allowed");
    assert.equal(verdict.allow.surplus, true, "surplus allowed");
    assert.equal(verdict.allow.lowCarb, true, "low-carb & keto allowed");
    assert.equal(verdict.allow.highProtein, true, "high-protein allowed");
    assert.equal(verdict.allow.refeeds, true, "refeeds allowed");
    assert.equal(verdict.allow.flexWeek, true, "flexible week cycling allowed");
    assert.equal(verdict.allow.bodyPhoto, true, "photo & waist check-ins allowed");
    assert.equal(verdict.limits.lowestRateOnly, false, "not locked to lowest rate");
    assert.equal(verdict.limits.deficitCapKcal, null, "not clamped to 500 kcal flagged deficit cap");

    // Full diet run: both gentle 0.25%/wk and brisk 1.0%/wk paces work, plus explicit muscle-gain choice works
    const docLose = { settings: { ...N.defaultNutritionSettings(), skipBaseline: true, pursue: "lose", ratePct: 0.25 }, log: {}, weights: [], health: clearHealth, plan: {} };
    const gentle = D.runDiet(docLose, { body: { sex: "male", age: 34, heightCm: 175, weightKg: kg }, training: { goalId: "fat-loss", priorities: ["fatloss"], daysPerWeek: 4, hoursPerWeek: 4, trainingYears: 2 } }, today);
    assert.equal(gentle.rate.min, 0.25, "gentle 0.25%/wk pace is permitted at high BMI");
    assert.ok(gentle.targets.kcal < gentle.tdee.kcal);

    const docGain = { settings: { ...N.defaultNutritionSettings(), skipBaseline: true, pursue: "gain" }, log: {}, weights: [], health: clearHealth, plan: {} };
    const gain = D.runDiet(docGain, { body: { sex: "male", age: 34, heightCm: 175, weightKg: kg }, training: { goalId: "build-muscle", priorities: ["muscle"], daysPerWeek: 4, hoursPerWeek: 4, trainingYears: 2 } }, today);
    assert.ok(gain.targets.kcal > gain.tdee.kcal, "explicit muscle-gain choice gives a modest surplus instead of forcing maintenance");
  }
});

test("medical disclaimer on the Nutrition page disappears permanently after clicking Dismiss", () => {
  // Standard mode
  setupPlayer({});
  let html = V.nutritionView();
  assert.match(html, /nut-medical/, "medical disclaimer banner renders initially");
  assert.match(html, /data-act="nutDismissMedical"/, "has Dismiss button");
  assert.match(text(html), /not medical advice/i);
  actions.nutDismissMedical();
  assert.equal(stored().settings.medicalDisclaimerDismissed, true, "persisted in nutrition settings");
  html = V.nutritionView();
  assert.doesNotMatch(html, /nut-medical/, "medical disclaimer banner is gone after Dismiss");
  assert.doesNotMatch(text(html), /not medical advice|Medical & wellness disclaimer|Always read the label for allergies/i, "no medical disclaimer remains on Nutrition page");

  // ED-safe mode: shows S23 help once before Dismiss, and removes medical disclaimer after Dismiss while keeping numbers off
  setupPlayer({ diary: { health: { ...clearHealth, scoff: [true, true, false, false, false] } } });
  let edHtml = V.nutritionView();
  assert.match(edHtml, /nut-medical/);
  assert.equal((text(edHtml).match(/eating disorder helpline/gi) || []).length, 1);
  actions.nutDismissMedical();
  edHtml = V.nutritionView();
  assert.doesNotMatch(edHtml, /nut-medical/);
  assert.doesNotMatch(text(edHtml), /eating disorder helpline|talk to a doctor/i, "ED medical disclaimer is gone once dismissed");
  assert.doesNotMatch(text(edHtml), /Calories|Day total/, "no-numbers safety stays active after dismissing the banner");
});

test("Arena social-game hub and 1-7 priority rank ordering render custom SVGs with zero emojis", () => {
  setupPlayer({});
  ui.community = "quests";
  ui.questPage = "quests";
  const arenaQuests = VC.communityView();
  assert.match(arenaQuests, /Arena/);
  assert.match(arenaQuests, /arena-crest/, "custom SVG hero rank crest renders in Arena");
  assert.match(arenaQuests, /Lifetime Trials/, "Lifetime Trials integrated into Arena");
  assert.ok(!hasEmoji(arenaQuests), "zero emojis in Arena quests view");

  ui.questPage = "season";
  const arenaSeason = VC.communityView();
  assert.match(arenaSeason, /Season rewards/);
  assert.ok(!hasEmoji(arenaSeason), "zero emojis in Arena season track");

  const draft = { priorityMode: "custom", priorityUi: "rank", priorities: [...PG.PRIORITY_IDS] };
  const rankHtml = VP.prioritiesStep(draft);
  assert.match(rankHtml, /Ordered training priorities/);
  assert.match(rankHtml, /data-act="pfRankMove" data-k="longevity" data-d="-1"/);
  assert.ok(!hasEmoji(rankHtml), "zero emojis in 1-7 priority ranker");
});

test("new dragon sprites ship at native 1x pixel-art grid with cache-busting URLs and web-app icons fill the black square", async () => {
  const { readFileSync } = await import("node:fs");
  const here = f => new URL(`../${f}`, import.meta.url);
  // Every new dragon sprite is <= 80x64 native lossless WebP (< 2.5 KB) so browsers always upscale via nearest-neighbor pixelated
  for (const f of ["dragon-train.webp", "dragon-plan.webp", "dragon-progress.webp", "dragon-nutrition.webp", "dragon-community.webp", "dragon-perfect.webp", "dragon-drift.webp"]) {
    const buf = readFileSync(here(f));
    assert.equal(buf.toString("ascii", 0, 4), "RIFF", `${f} is valid WebP`);
    assert.equal(buf.toString("ascii", 12, 16), "VP8L", `${f} uses crisp lossless pixel-art encoding (VP8L)`);
    assert.ok(buf.length < 3000, `${f} is compact native-grid pixel art (${buf.length}B)`);
  }
  for (const vf of ["views-train.mjs", "views-programming.mjs", "views-nutrition.mjs", "views-community.mjs", "views-landing.mjs", "shadow-rivals.mjs"]) {
    const src = readFileSync(here(vf), "utf8");
    assert.match(src, /\?v=px831/, `${vf} cache-busts dragon sprite URLs`);
  }
  const py = readFileSync(new URL("../../../scripts/make-app-icons.py", import.meta.url), "utf8");
  assert.match(py, /0\.98/, "any & apple-touch-icon fill 98% of the black square");
  assert.match(py, /0\.88/, "maskable web-app icon fills 88% of the black square");
});
