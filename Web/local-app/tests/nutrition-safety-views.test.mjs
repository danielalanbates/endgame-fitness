// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// 7.97.3: safety modes must hide numbers everywhere, not only in the Today card.
// An eating-disorder history (edSafe) and under-18 (minor) users get no calorie or
// macro numbers in the diary/search/plan tables, no photo check-in or body-fat
// estimate, no weigh-in prompt or saving, and no body markers. Adults outside
// those modes keep the full screens. Also: the miss streak only counts back to
// the first logged day, common wheat foods match the gluten preset, and the
// in-use safety monitors (low intake, rapid loss) actually run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");

const mem = new Map();
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i], get length() { return mem.size; } };
const fields = {};
globalThis.document = {
  querySelector: s => { const m = /\[name="([^"]+)"\]/.exec(s); return m && m[1] in fields ? { value: fields[m[1]], focus() {}, scrollIntoView() {} } : null; },
  querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, documentElement: { dataset: {}, style: {} }, activeElement: null, hidden: false,
  createElement: () => ({ style: {}, click() {}, classList: { add() {}, remove() {} }, append() {}, setAttribute() {} }), body: { append() {}, classList: { add() {}, remove() {}, toggle() {} } },
};
const core = await import("../core.mjs");
const L = await import("../local-game.mjs");
const N = await import("../nutrition.mjs");
const D = await import("../diet.mjs");
const V = await import("../views-nutrition.mjs");
const dates = await import("../diet-dates.mjs");
const { ui, store, actions } = core;
const today = dates.dayKey(new Date());
const clearHealth = { answeredAt: "2026-12-10T00:00:00.000Z", conditions: [], scoff: [false, false, false, false, false] };

function player({ sex = "female", age = 27, weight = 132, height = 66, diary = {} } = {}) {
  store.players = [{ id: "p1", name: "Probe" }]; store.currentPlayerId = "p1";
  const t = L.training(store, "p1"), g = L.game(store, "p1");
  g.units = "lb";
  t.profile = { ...(t.profile || {}), weight, height, age };
  t.weighins = [];
  t.programming = { priorities: ["muscle"], sex, age, trainingYears: 3, daysPerWeek: 4, sessionLength: 60 };
  ui.nutrition = null; ui.nutPhoto = null; ui.nutritionQuery = ""; ui.nutritionSearch = null; ui.nutritionPlan = []; ui.nutritionAuto = null; ui.pdImportTried = true; ui.user = null;
  mem.delete("endgamefitness.nutrition.v1.p1");
  mem.set("endgamefitness.nutrition.v1.p1", JSON.stringify({ v: 2, settings: N.defaultNutritionSettings(), log: {}, weights: [], wearable: [], customFoods: [], savedMeals: [], sleep: [], daily: {}, health: clearHealth, plan: {}, body: [], ...diary }));
}
const text = html => String(html || "").replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const stored = () => JSON.parse(mem.get("endgamefitness.nutrition.v1.p1") || "null");
const entry = (meal, name, kcal) => ({ meal, name, grams: 150, kcal, protein: 20, fat: 10, carbs: 40, fiber: 3 });
const weights = [-20, -13, -6, 0].map((n, i) => ({ date: dates.addDays(today, n), kg: 60 - i * 0.7 }));

function hiddenNumbersPlayer(age, health) {
  player({
    age,
    diary: {
      health: { ...clearHealth, ...health },
      log: { [today]: [entry("Breakfast", "Oats", 420), entry("Lunch", "Chicken rice", 610)] },
      weights, settings: { ...N.defaultNutritionSettings(), bodyFatPct: 22 },
    },
  });
  ui.nutritionQuery = "chicken";
  ui.nutritionSearch = N.searchFoods("chicken", N.defaultNutritionSettings());
}

for (const [label, age, health] of [["eating disorder history", 27, { edHistory: true }], ["under 18", 16, {}]]) {
  test(`no numbers, photo check-in or weigh-ins for ${label}`, () => {
    hiddenNumbersPlayer(age, health);
    const v = V.dietToday();
    assert.equal(v.safety.allow.dailyNumber, false, "safety mode hides daily numbers");
    assert.equal(v.safety.allow.weighIn, false);
    assert.equal(v.safety.allow.bodyPhoto, false);
    const t = text(V.nutritionView());
    assert.doesNotMatch(t, /Calories/, "diary/search tables show no calorie column");
    assert.doesNotMatch(t, /Day total/, "no day total with numbers");
    assert.doesNotMatch(t, /nut-checkin-week/, "no check-in card lives on the Nutrition page");
    assert.doesNotMatch(t, /Body fat 22/, "block markers show no body-fat number");
    assert.equal(text(V.weightCard()), "", "dashboard weight card is hidden");
    assert.equal(text(V.weeklyCheckinCard()), "", "the Home check-in card is hidden too");
    fields.weightKg = "118";
    actions.nutWeigh();
    assert.equal((stored().weights || []).some(w => Math.abs(w.kg - 118 / 2.20462) < 0.01), false, "weigh-in is not saved");
    ui.nutPhoto = { front: { url: "x", marks: [{ x: .5, y: .05 }, { x: .5, y: .95 }, { x: .42, y: .4 }, { x: .58, y: .4 }] }, side: { url: "x", marks: [{ x: .5, y: .05 }, { x: .5, y: .95 }, { x: .45, y: .4 }, { x: .56, y: .4 }] } };
    actions.nutSavePhoto();
    assert.notEqual(stored().settings.bodyFatPct, 34, "photo estimate does not save a body-fat figure");
    assert.equal((stored().body || []).length, 0, "photo check-in is not saved");
  });
}

test("an adult outside the safety modes keeps numbers, the Home check-in and weigh-ins", () => {
  hiddenNumbersPlayer(27, {});
  const t = text(V.nutritionView());
  assert.match(t, /Day total/);
  assert.doesNotMatch(t, /Weekly check-in/, "the check-in lives on Home, not Nutrition");
  assert.match(text(V.weeklyCheckinCard()), /Weekly check-in/);
  assert.match(text(V.weightCard()), /Weight/);
  fields.weightKg = "132";
  actions.nutWeigh();
  assert.equal((stored().weights || []).some(w => Math.abs(w.kg - 132 / 2.20462) < 0.01), true, "weigh-in saves for an adult");
});

test("miss streak counts back only to the first logged day", () => {
  assert.deepEqual(N.missRun({}, N.defaultNutritionSettings(), today), [], "no log at all: no streak");
  const log = { [dates.addDays(today, -1)]: [entry("Breakfast", "Oats", 100)] };
  assert.equal(N.missRun(log, N.defaultNutritionSettings(), today).length, 1, "one partial day yesterday is a 1-day streak, not 365");
});

test("gluten preset blocks common wheat foods by name, and passes gluten-free ones", () => {
  const s = { ...N.defaultNutritionSettings(), presetIds: ["gluten"] };
  for (const f of ["White bread", "Bagel, plain", "Pizza, cheese", "Spaghetti, cooked", "Beer", "Macaroni, cooked"]) {
    assert.equal(N.checkFood(f, s).ok, false, `${f} is blocked`);
  }
  for (const f of ["Gluten free bread", "Cornbread", "Chicken breast, cooked", "Buckwheat, cooked"]) {
    assert.equal(N.checkFood(f, s).ok, true, `${f} passes`);
  }
});

test("the Home weekly check-in takes a waist tape or photos, with full-screen marking", () => {
  hiddenNumbersPlayer(27, {});
  ui.nutPhoto = { front: { url: "x", marks: [{ x: .5, y: .05 }, { x: .5, y: .95 }] } };
  ui.nutPhotoFull = "front";
  const html = V.weeklyCheckinCard(), t = text(html);
  assert.match(t, /Weekly check-in/);
  assert.match(html, /name="homeWaist"/);
  assert.match(t, /Front:/);
  assert.match(t, /about 6 feet/);
  assert.match(t, /Side:/);
  assert.match(t, /90°/);
  assert.match(html, /nut-photo-full/);
  assert.match(html, /data-act="nutPhotoUndo"/);
  assert.match(t, /Tap the left edge of your waist \(3 of 4\)/);
});

test("a saved waist clears the week and lands in the diary", () => {
  hiddenNumbersPlayer(27, {});
  assert.match(text(V.weeklyCheckinCard()), /Weekly check-in/, "due with nothing logged this week");
  fields.homeWaist = "32";
  actions.homeWaist();
  const body = stored().body || [];
  assert.ok(body.some(r => Math.abs(r.waistCm - 81.3) < 0.05), "32 in saved as cm");
  assert.equal(text(V.weeklyCheckinCard()), "", "the card goes away once the waist is in");
});

test("naming and re-logging a meal lives in the Log food card, not under the day's meals", () => {
  hiddenNumbersPlayer(27, {});
  const html = V.nutritionView();
  const saveAt = html.indexOf('name="nutSaveName"'), logAt = html.indexOf("Log food"), dayAt = html.indexOf("Meals today");
  assert.ok(saveAt > logAt && saveAt < dayAt, "Name this meal sits in Log food, before Meals today");
  const afterDay = html.slice(dayAt);
  assert.doesNotMatch(afterDay, /nutSaveName/, "nothing to name under the day's meals");
});

test("the tab says Home and the dragon tab carries no active bar", () => {
  const app = read("app.mjs"), css = read("style.css");
  assert.ok(app.includes('["dashboard", "Home", "Home"'), "sidebar tab is Home");
  assert.ok(app.includes('`Welcome back, ${firstName}` : "Home"'), "untitled Home page says Home");
  assert.match(css, /\.tabbar button\.on::before \{ display: none; \}/, "no tab carries a bar, the dragon included");
});

test("Sunday prompt is due from Sunday midnight until a waist or photo check-in lands that week", () => {
  const empty = { weights: [], body: [] };
  assert.deepEqual(V.photoPromptState(empty, "2026-12-20"), { due: true, photoDue: true, weekStart: "2026-12-20", done: false }, "Sunday itself");
  const waistWed = { weights: [], body: [{ date: "2026-12-21", waistCm: 84 }] };
  assert.equal(V.photoPromptState(waistWed, "2026-12-23").due, false, "a waist measurement this week clears it");
  const waistPrevWeek = { weights: [], body: [{ date: "2026-12-19", waistCm: 84 }] };
  assert.equal(V.photoPromptState(waistPrevWeek, "2026-12-20").due, true, "last week's measurement does not carry over");
  const photoSun = { weights: [], body: [{ date: "2026-12-20", photoWhtr: 0.5 }] };
  assert.equal(V.photoPromptState(photoSun, "2026-12-20").due, false, "a photo check-in this week clears it");
  const nextWeek = V.photoPromptState(photoSun, "2026-12-27");
  assert.equal(nextWeek.due, true, "due again the next Sunday");
  assert.equal(nextWeek.photoDue, false, "but the next photo is not due for 3 weeks, so the prompt asks for a waist only");
});

test("the weekly prompt card never shows in a safety mode that hides body check-ins", () => {
  hiddenNumbersPlayer(16, {});
  assert.equal(text(V.weeklyCheckinCard()), "");
});

test("an unanswered Health check explains itself instead of hiding the check-in", () => {
  player({ age: 34, diary: { health: null } });
  const t = text(V.weeklyCheckinCard());
  assert.match(t, /Weekly check-in/);
  assert.match(t, /Health check/);
  assert.doesNotMatch(V.weeklyCheckinCard(), /homeWaist/, "no tape input until health is answered");
});

test("extra trackers hide when Show me is calories-and-protein or no numbers", () => {
  player({ diary: { settings: { ...N.defaultNutritionSettings(), tracking: "simple" } } });
  const track = () => V.nutritionSheets({ name: "nutSettings", g: "more" });
  assert.doesNotMatch(track(), /data-nut-tracker="fiber"/);
  player({ diary: { settings: { ...N.defaultNutritionSettings(), tracking: "hidden" } } });
  assert.doesNotMatch(track(), /data-nut-tracker="fiber"/);
  player({ diary: { settings: { ...N.defaultNutritionSettings(), tracking: "full" } } });
  assert.match(track(), /data-nut-tracker="fiber"/);
});

test("calories-and-protein shows no fiber, limit or alcohol extras on the Today card", () => {
  const settings = { ...N.defaultNutritionSettings(), tracking: "simple", trackers: { water: true, fiber: true, sugar: true, alcohol: true } };
  player({ diary: { settings, log: { [today]: [entry("Breakfast", "Oats", 420)] } } });
  const simple = text(V.nutritionView());
  assert.doesNotMatch(simple, /Fiber/);
  assert.doesNotMatch(simple, /Sugar/);
  assert.doesNotMatch(simple, /Alcohol today/);
  player({ diary: { settings: { ...settings, tracking: "full" } , log: { [today]: [entry("Breakfast", "Oats", 420)] } } });
  const full = text(V.nutritionView());
  assert.match(full, /Fiber/);
  assert.match(full, /Sugar/);
  assert.match(full, /Alcohol today/);
});

test("days before the diary began are hollow dots: never misses, never over target", () => {
  const count = (html, cls) => (String(html).match(new RegExp(`class="${cls}"`, "g")) || []).length;
  player({ diary: { log: { [today]: [entry("Breakfast", "Oats", 420)] } } });
  const fresh = V.nutritionView();
  assert.equal(count(fresh, "miss"), 0, "a brand-new diary shows no misses");
  assert.equal(count(fresh, "pre"), 6, "the six days before the first log are hollow");
  assert.doesNotMatch(text(fresh), /over target/);
  const twoAgo = dates.addDays(today, -2), oneAgo = dates.addDays(today, -1);
  player({ diary: { log: { [twoAgo]: [entry("Breakfast", "Oats", 100), entry("Lunch", "Soup", 200), entry("Dinner", "Fish", 300), entry("Snack", "Apple", 80)], [oneAgo]: [entry("Breakfast", "Oats", 100)] } } });
  const older = V.nutritionView();
  assert.equal(count(older, "pre"), 4, "days before logging began stay hollow");
  assert.equal(count(older, "miss"), 1, "only the partial day since logging began counts");
});

test("nothing is planned or logged until the player presses Build", () => {
  player({});
  const src = readFileSync(new URL("../views-nutrition.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(src, /data-nut-setting="planSubscribe"/, "no subscribe toggle");
  assert.doesNotMatch(src, /data-nut-setting="preplan"/, "no suggest toggle");
  assert.doesNotMatch(src, /maybeSubscriptionFill/, "no automatic fill");
  const t = text(V.nutritionSheets({ name: "nutSettings", g: "meals" }));
  assert.match(t, /Nothing is planned until you press Build today's plan/, "the meals card says the day starts empty");
});

// runDiet monitor fixtures (same shape as tests/diet.test.mjs).
const day = n => dates.addDays(today, n);
const body = (over = {}) => ({ sex: "male", age: 34, heightCm: 178, weightKg: 82, ...over });
const training = (over = {}) => ({ goalId: "build-muscle", priorities: ["muscle"], daysPerWeek: 4, hoursPerWeek: 4, trainingYears: 3, meso: { week: 1, total: 5, deload: false }, weekdays: [1, 2, 4, 5], ...over });
const doc = (settings = {}, over = {}) => ({ settings: { ...N.defaultNutritionSettings(), bodyFatPct: 28, skipBaseline: true, pursue: "lose", ...settings }, log: {}, weights: [], health: { ...clearHealth, conditions: [], scoff: [...clearHealth.scoff] }, plan: {}, ...over });

test("logging far below the calorie floor all week raises the low-intake warning", () => {
  const log = {};
  for (let i = 7; i >= 1; i--) log[day(-i)] = [entry("Breakfast", "Oats", 170), entry("Lunch", "Soup", 170), entry("Dinner", "Salad", 160)];
  const out = D.runDiet(doc({}, { log }), { body: body(), training: training() }, today);
  assert.ok((out.monitors || []).some(m => m.code === "lowIntake"), `monitors: ${JSON.stringify(out.monitors)}`);
  assert.match(JSON.stringify(out.plan?.notes || []), /below \d+ kcal/);
});

test("a crash in the first days of a cut pauses the deficit at maintenance", () => {
  const start = day(-6);
  const weights = [];
  for (let i = 0; i <= 6; i++) weights.push({ date: day(-6 + i), kg: 82 - i * 0.9 }); // 82 -> 76.6 kg in a week
  const d = doc({}, { weights, plan: { block: { kind: "lose", start, weeks: 8 } } });
  const out = D.runDiet(d, { body: body({ weightKg: 76.6 }), training: training() }, today);
  assert.ok((out.monitors || []).some(m => m.action === "pause"), `monitors: ${JSON.stringify(out.monitors)}`);
  assert.equal(d.health.paused?.since, today, "the pause is recorded on the health screen");
  assert.equal(out.kind, "maintain");
  assert.equal(out.safety.allow.deficit, false);
});

test("a clinician's review is asked for when it is needed, recorded once, and lets the gentlest cut start", () => {
  const sheet = () => V.nutritionSheets({ name: "nutSettings", g: "health" }), input = checked => ({ name: "", type: "checkbox", checked, value: "on", dataset: { nutClinician: "reviewed" }, hasAttribute: () => false, closest: () => null });
  player({ age: 34, weight: 190, diary: { health: clearHealth, settings: { ...N.defaultNutritionSettings(), pursue: "lose", skipBaseline: true } } });
  assert.doesNotMatch(sheet(), /data-nut-clinician/, "nobody without a reason is asked");
  player({ age: 34, weight: 260, diary: { health: { ...clearHealth, conditions: ["t2d"] }, settings: { ...N.defaultNutritionSettings(), pursue: "lose", skipBaseline: true } } });
  const before = V.dietToday();
  if (!before.safety.needs?.statement) { player({ age: 67, weight: 200, diary: { health: clearHealth, settings: { ...N.defaultNutritionSettings(), pursue: "lose", skipBaseline: true } } }); }
  const kind = V.dietToday().safety.needs.statement;
  assert.ok(kind, "this player needs a clinician first");
  assert.match(sheet(), new RegExp(`data-nut-clinician="${kind}"`));
  globalThis.__changes.nutSetting({ ...input(true), dataset: { nutClinician: kind } });
  const after = V.dietToday();
  assert.equal(after.safety.needs?.statement || null, null);
  assert.ok(after.safety.reasons.some(r => r.code === "statementOk"));
  assert.match(sheet(), /Recorded /);
  globalThis.__changes.nutSetting({ ...input(false), dataset: { nutClinician: kind } });
  assert.equal(V.dietToday().safety.needs.statement, kind, "taking it back asks again");
});

test("answering 2+ 'You and food' (SCOFF) items turns on full ED-safe no-numbers mode everywhere", async () => {
  const safety = await import("../diet-safety.mjs");
  const coach = await import("../views-coach.mjs");
  hiddenNumbersPlayer(29, { scoff: [true, true, false, false, false] });
  const v = V.dietToday();
  assert.equal(v.safety.mode, "edSafe");
  assert.equal(v.safety.allow.dailyNumber, false);
  assert.equal(v.safety.allow.weighIn, false);
  assert.equal(v.safety.allow.bodyPhoto, false);
  assert.equal(v.safety.allow.chat, false);
  assert.equal(v.safety.allow.streaks, false);
  const nv = V.nutritionView(), nt = text(nv);
  assert.doesNotMatch(nt, /Calories/, "no calorie column");
  assert.doesNotMatch(nt, /Day total/, "no day total");
  assert.doesNotMatch(nt, /150 g/, "no gram weight shown in diary rows");
  assert.doesNotMatch(nv, /name="nutGrams"/, "top numeric amount/unit picker hidden in ED-safe mode");
  assert.doesNotMatch(nv, /nut-g-eq/, "no gram-equivalent badge in search results");
  assert.match(nt, /eating-disorder service/i, "shows professional support text");
  assert.equal((nt.match(/eating disorder helpline/gi) || []).length, 1, "shows S23 help resources once on the Nutrition page, not duplicated");
  assert.equal(text(V.weightCard()), "", "weight card hidden");
  assert.equal(text(V.weeklyCheckinCard()), "", "Home check-in card hidden");
  assert.doesNotMatch(V.nutritionSheets({ name: "nutSettings", g: "more" }), /data-nut-setting="tracking"/, "Food numbers picker replaced with safety notice");
  assert.match(text(V.nutritionSheets({ name: "nutSettings", g: "health" })), /No-numbers mode is on/);
  assert.doesNotMatch(V.nutSheets({ name: "nutGoal" }), /data-v="lose"/, "goal sheet does not offer fat loss");
  const cv = coach.coachView();
  assert.doesNotMatch(cv, /name="coachMsg"/, "generative AI coach chat disabled (rule N7)");
  assert.match(text(cv), /Coach chat is paused/);
  assert.match(text(cv), /eating disorder helpline/i);
  // 1 'yes' on SCOFF keeps numbers on with caution group guardrails (no stakes/fasting).
  hiddenNumbersPlayer(29, { scoff: [true, false, false, false, false] });
  const one = V.dietToday();
  assert.notEqual(one.safety.mode, "edSafe");
  assert.equal(one.safety.caution, true);
  assert.equal(one.safety.allow.dailyNumber, true);
  assert.equal(one.safety.allow.stakes, false);
  assert.equal(one.safety.allow.fasting, false);
  // Second pause within 90 days enters non-permanent ED-safe no-numbers mode; clear 5-item SCOFF lifts it.
  const sc = { answeredAt: "2026-12-01T00:00:00.000Z", conditions: [], scoff: [false, false, false, false, false], pauses: ["2026-11-20"] };
  assert.equal(safety.startPause(sc, "2026-12-10", ["rapidLoss"]), "edSafe");
  assert.equal(sc.edSafe?.via, "repeatPause");
  assert.equal(sc.edSafe?.permanent, false);
  assert.equal(safety.evaluate({ profile: { birthDate: "1995-01-01", heightCm: 170, screen: sc }, goal: {} }, "2026-12-10", 70).mode, "edSafe");
  assert.equal(safety.edSafeReview(sc, "2026-12-10", { scoff: [false, false, false] }).ends, false, "incomplete re-screen does not lift");
  assert.equal(safety.edSafeReview(sc, "2026-12-10", { scoff: [false, false, false, false, false] }).ends, true, "clear 5-item re-screen lifts non-permanent entry");
  // Permanent entry (diagnosis history or compensatory) never lifts on clean SCOFF.
  const perm = { answeredAt: "2026-12-01T00:00:00.000Z", conditions: [], scoff: [false, false, false, false, false] };
  safety.enterEdSafe(perm, "2026-12-10", "compensatory");
  assert.equal(safety.edSafeReview(perm, "2026-12-10", { scoff: [false, false, false, false, false] }).eligible, false);
});

test("Nutrition top tip rotates and never shows 'log before you eat' or pre-meal water cues in ED-safe, caution, minor, or hidden modes", () => {
  // General adult (outside caution): gets general pool including 'Log before you eat'.
  hiddenNumbersPlayer(34, {});
  const gen = V.dietToday();
  assert.ok(V.NUTRITION_TIPS_GENERAL.some(t => /log before you eat/i.test(t)));
  assert.equal(V.pickNutritionTip(stored(), gen, 0), V.NUTRITION_TIPS_GENERAL[0]);
  assert.match(text(V.nutritionView()), /Tip:/);

  // ED-safe, SCOFF=1 caution, under-18, and hidden numbers always get gentle pool only.
  for (const [label, age, health, tracking] of [
    ["edSafe SCOFF>=2", 29, { scoff: [true, true, false, false, false] }, "full"],
    ["edSafe history", 29, { edHistory: true }, "full"],
    ["caution SCOFF=1", 29, { scoff: [true, false, false, false, false] }, "full"],
    ["minor", 16, {}, "full"],
    ["hidden preference", 34, {}, "hidden"],
  ]) {
    hiddenNumbersPlayer(age, { ...health });
    const d = stored();
    d.settings.tracking = tracking;
    mem.set("endgamefitness.nutrition.v1.p1", JSON.stringify(d));
    ui.nutrition = null;
    const v = V.dietToday();
    for (let i = 0; i < V.NUTRITION_TIPS_GENTLE.length; i++) {
      const tip = V.pickNutritionTip(d, v, i);
      assert.ok(V.NUTRITION_TIPS_GENTLE.includes(tip), `${label}: uses gentle tip`);
      assert.doesNotMatch(tip, /log before you eat|glass of water when you get hungry|oils, sauces|off-target/i, `${label}: safe wording`);
    }
  }
});
