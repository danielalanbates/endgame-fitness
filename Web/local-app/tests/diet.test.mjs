// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// 7.90.0: the training goal and body markers choose a nutrition block; blocks run in whole mesocycles.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as D from "../diet.mjs";
import * as N from "../nutrition.mjs";
import * as T from "../diet-targets.mjs";
import { PURSUIT_GOALS } from "../goals.mjs";

const TODAY = "2026-12-19";
const day = n => new Date(Date.parse(TODAY) + n * 864e5).toISOString().slice(0, 10);
const body = (over = {}) => ({ sex: "male", age: 34, heightCm: 178, weightKg: 82, ...over });
const training = (over = {}) => ({ goalId: "build-muscle", priorities: ["muscle"], daysPerWeek: 4, hoursPerWeek: 4, trainingYears: 3, meso: { week: 1, total: 5, deload: false }, weekdays: [1, 2, 4, 5], ...over });
const answered = { answeredAt: "2026-12-01T00:00:00Z", conditions: [], scoff: [false, false, false, false, false] };
const doc = (settings = {}, over = {}) => ({ settings: { ...N.defaultNutritionSettings(), ...settings }, log: {}, weights: [], health: { ...answered, conditions: [...answered.conditions], scoff: [...answered.scoff] }, plan: {}, ...over }); // cloned: a safety pause recorded on one case's screen must not leak into the next
const run = (d, b, t, on = TODAY) => D.runDiet(d, { body: b, training: t }, on);

test("every pursuit goal has something it asks of food", () => {
  for (const g of PURSUIT_GOALS) assert.ok(D.KIND_TEXT[D.goalKind(g.id)], g.id);
  assert.equal(D.goalKind("marathon"), "endurance");
  assert.equal(D.goalKind("build-muscle"), "muscle");
  assert.equal(D.goalKind("fat-loss"), "fatLoss");
  assert.equal(D.goalKind(null, ["fatloss"]), "fatLoss");
});

test("body markers: measured body fat first, then a waist estimate, then BMI marked as rough", () => {
  const measured = D.bodyMarkers({ sex: "male", heightCm: 178, weightKg: 82, bodyFatPct: 13, waistCm: 95 });
  assert.equal(measured.source, "measured");
  assert.equal(measured.band, "lean");
  const tape = D.bodyMarkers({ sex: "male", heightCm: 178, weightKg: 92, waistCm: 102 });
  assert.equal(tape.source, "waist");
  assert.equal(tape.band, "high");
  assert.ok(tape.list.some(m => m.label === "Waist ÷ height"));
  const bmi = D.bodyMarkers({ sex: "female", heightCm: 165, weightKg: 62 });
  assert.equal(bmi.rough, true);
  assert.equal(bmi.band, "middle");
  assert.equal(D.bodyMarkers({ sex: "female", heightCm: 170, weightKg: 50 }).band, "under");
});

test("the same goal gets a different block for a different body", () => {
  const pick = (bf, t = {}, b = {}) => run(doc({ bodyFatPct: bf, skipBaseline: true }), body(b), training(t)).rec.kind;
  assert.equal(pick(13), "gain", "lean lifter after muscle: surplus");
  assert.equal(pick(28), "lose", "trained lifter at high body fat: cut first");
  assert.equal(pick(28, { trainingYears: 0.3 }), "recomp", "a beginner with fat to spare can do both");
  assert.equal(pick(13, { goalId: "marathon" }), "maintain", "lean runner: fuel the training");
  assert.equal(pick(24, { goalId: "marathon" }), "lose");
  assert.equal(pick(17, { goalId: "powerlifting" }), "maintain", "trained strength athlete at middle body fat holds weight");
});

test("no deficit when it is not safe: underweight, pregnancy, under 18", () => {
  const thin = run(doc({ pursue: "lose", skipBaseline: true }), body({ weightKg: 55 }), training());
  assert.notEqual(thin.rec.kind, "lose");
  const pregnant = run(doc({ pursue: "lose", skipBaseline: true }, { health: { ...answered, pregnant: true } }), body({ sex: "female", weightKg: 90 }), training());
  assert.notEqual(pregnant.rec.kind, "lose");
  assert.notEqual(pregnant.block.kind, "lose");
  const minor = run(doc({ skipBaseline: true }), body({ age: 16 }), training());
  assert.equal(minor.targets.kcal, null);
});

test("numbers follow the block: a cut eats under energy use, a gain over it, protein stays high", () => {
  const cut = run(doc({ bodyFatPct: 28, skipBaseline: true }), body({ weightKg: 95 }), training());
  assert.ok(cut.targets.kcal < cut.tdee.kcal, `${cut.targets.kcal} < ${cut.tdee.kcal}`);
  assert.ok(cut.targets.proteinG >= 140);
  const gain = run(doc({ bodyFatPct: 12, skipBaseline: true }), body(), training());
  assert.ok(gain.targets.kcal > gain.tdee.kcal);
});

test("blocks run in whole training mesocycles and the road ahead is dated", () => {
  assert.equal(D.alignWeeks(12, 8, 16, 5), 10);
  assert.equal(D.alignWeeks(16, 12, 26, 6), 18);
  assert.equal(D.alignWeeks(12, 8, 16, 5, 2), 13, "two weeks into a mesocycle, the block still ends on a deload");
  const v = run(doc({ bodyFatPct: 28, skipBaseline: true }), body({ weightKg: 95 }), training());
  assert.equal(v.block.weeks % 5, 0);
  assert.equal(v.roadmap.length, 3);
  assert.equal(v.roadmap[0].mesos, v.block.weeks / 5);
  assert.equal(v.roadmap[1].kind, "maintain");
  assert.ok(v.roadmap[1].weeks >= 8);
  assert.equal(v.roadmap[1].start, v.roadmap[2] && day(v.block.weeks * 7));
});

test("a new user measures for two weeks, then the block starts; a goal change starts a new block", () => {
  const d = doc({ bodyFatPct: 28 }), b = body({ weightKg: 95 });
  assert.equal(run(d, b, training()).block.kind, "baseline");
  assert.equal(run(d, b, training(), day(13)).block.kind, "baseline");
  assert.equal(run(d, b, training(), day(14)).block.kind, "lose");
  assert.equal(d.plan.history.length, 1);
  d.settings.pursue = "gain";
  assert.equal(run(d, b, training(), day(20)).block.kind, "gain");
  d.health = { ...answered, pregnant: true };
  assert.equal(run(d, b, training(), day(21)).block.kind, "maintain", "safety ends a block at once");
});

test("a finished cut is followed by a recovery block, not another cut", () => {
  const d = doc({ bodyFatPct: 30, skipBaseline: true }), b = body({ weightKg: 100 });
  const first = run(d, b, training());
  const after = run(d, b, training(), day(first.block.weeks * 7));
  assert.equal(after.block.kind, "maintain");
  assert.ok(after.block.weeks >= Math.ceil(first.block.weeks / 2));
});

test("the diet break lands on the deload week", () => {
  const d = doc({ bodyFatPct: 30, skipBaseline: true }), b = body({ weightKg: 100 });
  const normal = run(d, b, training({ meso: { week: 1, total: 6, deload: false } }));
  const rest = run(d, b, training({ meso: { week: 6, total: 6, deload: true } }), day(35));
  assert.equal(rest.kind, "break");
  assert.ok(rest.targets.kcal > normal.targets.kcal);
  d.settings.dietBreaks = false;
  assert.equal(run(d, b, training({ meso: { week: 6, total: 6, deload: true } }), day(35)).kind, "lose");
});

test("calories hold between weekly reviews", () => {
  const d = doc({ bodyFatPct: 28, skipBaseline: true, reviewDay: -1 }), b = body({ weightKg: 95 });
  const first = run(d, b, training());
  d.weights = [{ date: TODAY, kg: 93 }, { date: day(2), kg: 92.6 }];
  assert.equal(run(d, b, training(), day(3)).targets.kcal, first.targets.kcal);
});

test("losing too fast puts the week at maintenance", () => {
  const d = doc({ bodyFatPct: 30, skipBaseline: true }), b = body({ weightKg: 100 });
  run(d, b, training(), day(-28));
  d.weights = Array.from({ length: 15 }, (_, i) => ({ date: day(i - 14), kg: 100 - i * 0.6 }));
  const v = run(d, b, training());
  assert.equal(v.rapid, true);
  assert.equal(v.kind, "maintain");
  assert.match(v.plan.notes[0].text, /1\.5%/);
});

test("own numbers, eating pattern and higher training days reach the targets", () => {
  const manual = run(doc({ skipBaseline: true, targetMode: "manual", manual: { kcal: 2600, proteinG: 180 } }), body(), training());
  assert.equal(manual.targets.kcal, 2600);
  assert.equal(manual.targets.proteinG, 180);
  const keto = run(doc({ skipBaseline: true, dietStyle: "keto" }), body(), training());
  assert.ok(keto.targets.carbsG <= 50);
  const shaped = run(doc({ skipBaseline: true, weekShape: "training" }), body(), training(), "2026-12-21");
  assert.equal(shaped.highDay, true);
  assert.ok(shaped.targets.kcal > shaped.weekTargets.kcal);
});

test("missing height, weight or age asks for them and shows no numbers", () => {
  const v = run(doc(), body({ age: 0, weightKg: 0 }), training());
  assert.deepEqual(v.missing, ["age", "weight"]);
  assert.equal(v.targets, undefined);
});

test("settings stored before 7.90.0 keep their meaning", () => {
  assert.equal(N.migrateSettings({ goal: "lose", customKcal: 0 }).pursue, "lose");
  assert.equal(N.migrateSettings({ goal: "maintain" }).pursue, "auto");
  const typed = N.migrateSettings({ goal: "maintain", customKcal: 2800 });
  assert.deepEqual([typed.targetMode, typed.manual.kcal], ["manual", 2800]);
  assert.equal(N.migrateSettings({ customKcal: 2800 }, true).targetMode, "auto");
});

test("a Portion Daily diary brings every setting across, once, without overwriting local edits", () => {
  const pd = {
    profile: { bodyFatPct: 21, activity: "light", cycle: true, units: { energy: "kJ" }, screen: { answeredAt: "2026-11-01", conditions: ["glp1"] } },
    goal: { type: "lose", targetWeightKg: 75, ratePctPerWeek: 0.5, why: "keep up with my kids" },
    plan: { custom: { proteinPerKg: 2 }, cycling: { enabled: true, kind: "refeed", highDays: [6, 0] } },
    prefs: { diet: { style: "mediterranean" }, meals: { names: ["Early", "Late"] }, rules: { presets: ["shellfish"], allergies: ["kiwi"] }, mealRules: [{ meal: "Late", term: "coffee" }], trackers: { water: true, sodium: true }, ui: { dayStartHour: 3 }, coach: { checkInWeekday: 5 } },
    foods: { custom: [{ name: "House bread", per100: { kcal: 250, protein: 9, fat: 3, carbs: 48 } }], savedMeals: [{ name: "Usual", items: [{ name: "Eggs", grams: 100, per100: { kcal: 143, protein: 13, fat: 10, carbs: 1 } }] }] },
    days: { "2026-12-18": { entries: [{ name: "Banana", grams: 100, meal: "Early", per100: { kcal: 89 } }], waterMl: 500 } }, weights: [{ date: "2026-12-18", kg: 80 }],
  };
  const stale = doc({ pursue: "gain" }, { health: null, weights: [], autoImportedAt: "2026-12-19", v: 1, sleep: [], customFoods: [], savedMeals: [] });
  const merged = N.autoImportNutrition(stale, pd, TODAY);
  const s = merged.settings;
  assert.equal(s.pursue, "gain", "a setting changed here wins");
  assert.deepEqual([s.goalWeightKg, s.ratePct, s.why, s.bodyFatPct, s.activity, s.cycle], [75, 0.5, "keep up with my kids", 21, "light", true]);
  assert.deepEqual([s.dietStyle, s.proteinPerKg, s.weekShape, s.reviewDay, s.dayStartHour, s.energyUnit], ["mediterranean", 2, "refeed", 5, 3, "kj"]);
  assert.deepEqual(s.mealNames, ["Early", "Late"]);
  assert.equal(s.trackers.sodium, true);
  assert.equal(N.checkFood("Grilled shrimp", s).ok, false);
  assert.equal(N.checkFood("Kiwi smoothie", s).ok, false);
  assert.equal(N.checkFood("Iced coffee", s, "Late", TODAY).ok, false);
  assert.equal(N.checkFood("Iced coffee", s, "Early", TODAY).ok, true);
  assert.equal(merged.health.conditions[0], "glp1");
  assert.equal(merged.savedMeals[0].items[0].kcal, 143);
  assert.equal(merged.customFoods[0].name, "House bread");
  assert.equal(merged.daily["2026-12-18"].waterMl, 500);
  assert.equal(N.autoImportNutrition(merged, pd, TODAY), merged, "second run is a no-op");
});

test("eating pattern: the app's pick follows the goal", () => {
  assert.equal(T.resolveDietStyle("keto", {}), "keto", "an explicit pattern is untouched");
  assert.equal(T.resolveDietStyle("app", { trained: true }), "highProtein");
  assert.equal(T.resolveDietStyle("app", { inDeficit: true }), "highProtein");
  assert.equal(T.resolveDietStyle("app", { phaseKind: "gain" }), "highProtein");
  assert.equal(T.resolveDietStyle("app", {}), "balanced", "an idle maintainer gets the balanced split");
  assert.equal(T.resolveDietStyle(undefined, {}), "balanced");
});

test("the app's pick raises protein while building or dieting", () => {
  const lifter = { sex: "male", birthYear: 1992, heightCm: 178, resistanceTraining: true, activity: "moderate", screen: { conditions: [] } };
  const args = { profile: lifter, kg: 82, today: "2026-12-20", phaseKind: "loss", inDeficit: true, safety: { limits: {}, allow: {} } };
  const app = T.proteinTarget({ ...args, dietStyle: "app" });
  const high = T.proteinTarget({ ...args, dietStyle: "highProtein" });
  const bal = T.proteinTarget({ ...args, dietStyle: "balanced" });
  assert.equal(app.perKg, high.perKg);
  assert.ok(app.perKg > bal.perKg, "a dieting lifter gets the higher end");
  assert.ok(app.notes.some(n => /app's pick/i.test(n.text)), "the pick says why");
  const couch = { ...lifter, resistanceTraining: false, activity: "light" };
  const idleArgs = { profile: couch, kg: 82, today: "2026-12-20", phaseKind: "maintenance", inDeficit: false, safety: { limits: {}, allow: {} } };
  assert.equal(T.proteinTarget({ ...idleArgs, dietStyle: "app" }).perKg, T.proteinTarget({ ...idleArgs, dietStyle: "balanced" }).perKg);
});

test("the app's pick splits fat like a balanced pattern", () => {
  const split = T.macroSplit({ kcal: 2500, proteinG: 160, basisKg: 82, profile: { resistanceTraining: true }, inDeficit: true, diet: { style: "app" }, safety: { allow: {} } });
  assert.equal(split.pattern, "balanced");
});

test("recommended defaults: the app's pick is the eating pattern", () => {
  assert.equal(N.defaultNutritionSettings().dietStyle, "app");
});
