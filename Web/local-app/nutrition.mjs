// nutrition.mjs — Nutrition, merged from Portion Daily (batesai.org/portion-daily) into Endgame Fitness.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
// Pure functions: daily targets, hard dietary rules, food log totals, a simple meal planner, weight trend.
// Targets, diet blocks, safety rules and food rules run on the Portion Daily engine (diet.mjs and diet-*.mjs).
// A banned food cannot be planned or logged: checkFood() is the single gate, used by search, planner and logging.

import { PRESETS, checkFood as ruleCheck, activeMealRules, describeReasons } from "./diet-rules.mjs";
import { plausible } from "./diet-trend.mjs";
import { diffDays } from "./diet-dates.mjs";

export const NUTRITION_VERSION = 2;

/** Meal names, shared with Portion Daily. Anything logged outside them lands under Other. */
export const MEALS = ["Breakfast", "Lunch", "Dinner", "Snack"];
export const mealName = n => MEALS[(Number(n) || 1) - 1] || `Meal ${n}`;
/** Entries grouped for the diary: one section per meal, in meal order, then anything else. */
export function groupByMeal(entries, names = MEALS) {
  const groups = [...new Set(names), "Other"].map(name => ({ name, entries: [], totals: emptyTotals() }));
  for (const e of entries || []) {
    const g = groups.find(g => g.name === e.meal) || groups.at(-1);
    g.entries.push(e);
    addTo(g.totals, e);
  }
  return groups;
}
/** The user's own meal names, in order; blanks fall back to the usual ones. */
export function mealNames(settings) {
  const n = Math.min(8, Math.max(1, Number(settings?.mealsPerDay) || 3)), own = settings?.mealNames || [];
  const names = Array.from({ length: n }, (_, i) => String(own[i] || "").trim() || mealName(i + 1));
  if (n <= 3 && !names.includes("Snack")) names.push("Snack"); // three meals always leaves room for a snack, custom names or not
  return names;
}
/** The meal it most likely is, from the time of day. */
export function defaultMeal(date = new Date()) {
  const h = date.getHours();
  return h < 11 ? "Breakfast" : h < 15 ? "Lunch" : h < 21 ? "Dinner" : "Snack";
}

/** The table of basics (foods-simple.mjs): everyday basics plus a junk-food restaurant / store twin of every basic.
 *  Meal plans are built from these. A search also reads the pantry and the big table (diet-food-search.mjs), and
 *  users can add custom foods. */
import * as SimpleDB from "./foods-simple.mjs";
export const FOODS = SimpleDB.SIMPLE_FOODS;
export const SIMPLE_BASICS = SimpleDB.SIMPLE_BASICS;
export const SIMPLE_BY_ID = SimpleDB.SIMPLE_BY_ID;
export const isJunkFood = SimpleDB.isJunkFood;
export const basicOf = SimpleDB.basicOf;
export const nutritionScoreDay = SimpleDB.nutritionScoreDay;
export const entryFood = SimpleDB.entryFood;
export const JUNK_POINTS = SimpleDB.JUNK_POINTS;
export const BANNED_POINTS = SimpleDB.BANNED_POINTS, BANNED_CAP = SimpleDB.BANNED_CAP;

/** Dietary rule presets: allergens, diets, faith and medical lists. A match blocks the food. */
export const RULE_PRESETS = PRESETS.map(p => ({ id: p.id, label: p.label, kind: p.kind }));

export const TRACKERS = [["water", "Water"], ["fiber", "Fiber"], ["sugar", "Sugar"], ["satFat", "Saturated fat"], ["sodium", "Sodium"], ["alcohol", "Alcohol"], ["steps", "Steps"], ["hunger", "Hunger"], ["energy", "Energy level"], ["mood", "Mood"], ["sleep", "Sleep"]];

export const defaultNutritionSettings = () => ({
  // goal and pace
  pursue: "auto", goalWeightKg: 0, ratePct: 0, why: "", skipBaseline: false, dietBreaks: true,
  aims: [], then: "", trainWithFood: true, // other aims in order, the block after a cut, and whether a cut holds training sets (diet-goals.mjs)
  holidayStart: "", holidayEnd: "",
  // body
  bodyFatPct: 0, bodyFatFrom: "", waistCm: 0, activity: "light", cycle: false,
  // targets
  targetMode: "auto", manual: { kcal: 0, proteinG: 0, fatG: 0, carbsG: 0, fiberG: 0, waterMl: 0 }, manualClinician: false,
  dietStyle: "app", carbPct: 0, proteinPerKg: 0, fatPct: 0, waterMl: 0,
  weekShape: "even", highDays: [], highDeltaKcal: 300, reviewDay: 1,
  // food
  mealsPerDay: 3, mealNames: [], dayStartHour: 0, mealShare: null, // the day starts empty; shares below split it when a plan is built
  presetIds: [], allergyTerms: "", bannedTerms: "", bannedFoodIds: [], bannedFoodNames: {}, exceptions: "", mealRules: [], strictRules: true,
  // tracking and display
  tracking: "full", trackers: { water: true, sleep: true }, weighDisplay: "full", weighEvery: "daily", measures: "servings",
  energyUnit: "kcal", volumeUnit: "floz", sleepTargetHours: 8, medicalDisclaimerDismissed: false,
  healthPromptDismissed: false, clinicianPromptDismissed: false, checkinSkipWeek: "", // standing prompts the player put away
});

const list = text => String(text || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
/** "word: allowed phrase, allowed phrase" per line → { word: [phrases] } for every listed word. */
function exceptionsOf(text) {
  const out = {};
  for (const line of String(text || "").split(/[\n;]/)) {
    const [word, rest] = line.split(":");
    if (rest && word.trim()) out[word.trim().toLowerCase()] = list(rest);
  }
  return out;
}
export const rulesOf = s => ({ presets: s.presetIds || [], allergies: list(s.allergyTerms), bannedOther: list(s.bannedTerms), except: exceptionsOf(s.exceptions) });
/** Foods the player banned by tapping Ban, as a set of ids. Custom foods keep their ids, so they stay banned. */
export const bannedIdsOf = s => new Set((s?.bannedFoodIds || []).map(String).filter(Boolean));

/** The one gate: returns { ok, blockedBy, unverified, bannedFood } for a food (or a name) against every rule that applies.
 *  A food the player banned by id is blocked even when its name matches no banned word. Blocked foods stay loggable:
 *  logging one counts as overate in the day score. */
export function checkFood(food, settings, meal = null, date = null) {
  const s = { ...defaultNutritionSettings(), ...(settings || {}) };
  const item = typeof food === "string" ? { name: food } : food;
  const bannedFood = !!item && bannedIdsOf(s).has(String(item.id || item.foodId || ""));
  if (bannedFood) return { ok: false, blockedBy: "a food you banned", unverified: false, bannedFood: true };
  const r = ruleCheck(item, rulesOf(s), meal, activeMealRules(s.mealRules, date));
  return { ok: !r.banned, blockedBy: r.banned ? describeReasons(r.reasons) : null, unverified: r.unverified, bannedFood: false };
}

const words = SimpleDB.queryWords;
/** The query names this food outright ("whey protein", "turkey sandwich"): it wins over every phrase match, twin included. */
export const exactNameHit = (food, toks) => SimpleDB.plainNameOf(food) === toks.join(" ");
/**
 * Relevance of a food for the query, or null when it does not answer it. A food answers when one of its names (its own
 * name, with its brand, or one of its common phrases) holds every query word; the phrase the query names in full ranks
 * first (foods-simple.mjs phraseScore). Shorter names win ties.
 */
export function foodScore(food, query) {
  const toks = words(query);
  if (!toks.length) return null;
  const score = SimpleDB.phraseScore(food, toks);
  return score > 0 ? score - String(food?.name || "").length / 1000 : null;
}
/** A junk twin reads before its own basic ("chicken wing", "oreos"): the pair
 *  stays adjacent with the restaurant version first, so the picker sees both.
 *  An exact name ("whey protein") keeps the plain food first. */
export function junkFirstRows(rows, toks = []) {
  const q = toks || [];
  // The query is the food's plain name, singular or plural: "egg" names "Eggs, whole".
  const named = f => { const w = SimpleDB.plainNameOf(f).split(" ").filter(Boolean); return w.length === q.length && w.every((x, k) => SimpleDB.sameWord(x, q[k])); };
  const out = [...(rows || [])];
  const at = new Map(out.map((r, i) => [r.food?.id, i]));
  for (let i = 0; i < out.length; i++) {
    const bid = out[i].food?.basicId;
    if (!out[i].food?.junk || !bid || !at.has(bid)) continue;
    const b = at.get(bid);
    // The plain food keeps the lead only when the query is its name and not the twin's ("eggs"); a shared name ("pizza") leads with the twin.
    if (b < i && (!named(out[b].food) || named(out[i].food))) {
      const [row] = out.splice(i, 1);
      out.splice(b, 0, row);
      at.clear();
      out.forEach((r, j) => at.set(r.food?.id, j));
    }
  }
  return out;
}
/** Foods that answer the query, best first, as { food, check, score } rows. A matched junk-food version brings its
 *  basic along ("oreos" also shows plain cookies), junk-food version first. */
export const searchFoods = (query, settings, foods = FOODS) => {
  const toks = words(query);
  let hits = foods.map(f => ({ food: f, check: checkFood(f, settings), score: foodScore(f, query) }))
    .filter(r => r.score != null).sort((a, b) => b.score - a.score);
  // Nothing answers the whole query ("bagel with cream cheese"): offer the foods that answer its parts, one per part first.
  if (!hits.length && toks.length > 1) {
    const parts = foods.map(f => ({ food: f, part: SimpleDB.partHit(f, toks) })).filter(r => r.part).sort((a, b) => b.part.score - a.part.score);
    const seen = new Set(), first = [], rest = [];
    for (const r of parts) (seen.has(r.part.key) ? rest : (seen.add(r.part.key), first)).push(r);
    hits = [...first, ...rest].slice(0, 12).map(r => ({ food: r.food, check: checkFood(r.food, settings), score: r.part.score - 1000 }));
  }
  const have = new Set(hits.map(r => r.food.id));
  for (const r of [...hits]) {
    const b = r.food?.basicId;
    if (r.food?.junk && b && !have.has(b)) {
      const basic = foods.find(f => f.id === b);
      // The basic rides directly behind its twin; junkFirstRows then leads with
      // whichever the query names (exact names keep the plain food first).
      if (basic) { hits.splice(hits.indexOf(r) + 1, 0, { food: basic, check: checkFood(basic, settings), score: -1 }); have.add(b); }
    }
  }
  return junkFirstRows(hits, toks);
};

/** Nutrients beyond the four columns, kept when the food data has them. */
export const EXTRAS = ["sugar", "satFat", "sodiumMg", "alcohol"];
const emptyTotals = () => ({ kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0, sugar: 0, satFat: 0, sodiumMg: 0, alcohol: 0 });
const addTo = (t, e) => { for (const k in t) t[k] += e[k] || 0; };

/** First labeled serving, if the food has one ({ label, grams }); null when it only comes by weight. */
export const servingOf = food => {
  const p = food?.portions?.[0];
  const label = p?.label ?? (Array.isArray(p) ? p[0] : null);
  const grams = Number(p?.grams ?? (Array.isArray(p) ? p[1] : NaN));
  return grams > 0 && label ? { label: String(label), grams } : null;
};
/** What one tap logs: the amount typed, else the food's serving, else 30 g of a dense food (cheese, nuts, oil) or 100 g of any other. */
export const defaultAmount = (food, typedGrams = 0) => (Number(typedGrams) > 0 ? Number(typedGrams) : servingOf(food)?.grams ?? (food?.kcal >= 250 || /\b(cheese|sauce|dressing|gravy|dip)\b/i.test(food?.name || "") ? 30 : 100));
/** A food someone typed in, per 100 g, or a sentence saying what is wrong with it. */
export function customFoodError({ kcal, protein, fat, carbs }) {
  const macros = [protein, fat, carbs];
  if (![kcal, ...macros].every(n => Number.isFinite(n) && n >= 0)) return "Enter calories, protein, fat and carbs per 100 g. Use 0 where there is none.";
  if (macros.reduce((a, b) => a + b, 0) > 101) return "Protein, fat and carbs add up to more than 100 g. Enter them per 100 g of food.";
  if (kcal > 902) return "No food has more than 900 kcal per 100 g. Check the calories.";
  if (kcal < (protein * 4 + fat * 9 + carbs * 4) * 0.5 - 20) return "Those calories are too low for that much protein, fat and carbs. Check the label.";
  return null;
}
/** The serving label when grams land exactly on a labeled serving; null otherwise. Never approximates. */
export const exactServing = (food, grams) => {
  const p = (food?.portions || []).find(p => Math.abs(Number(p?.grams ?? (Array.isArray(p) ? p[1] : NaN)) - grams) < 0.005);
  const label = p?.label ?? (Array.isArray(p) ? p[0] : null);
  return label ? String(label) : null;
};
/** Quantity text: serving labels by default, grams when the user picks grams (with the serving beside it). */
export function qtyText(row, settings) {
  const g = Math.round((Number(row?.grams) || 0) * 10) / 10;
  const s = typeof row?.serving === "string" ? row.serving : row?.serving?.label;
  if (settings?.measures === "grams") return s ? `${g} g · ${s}` : `${g} g`;
  return s ? `${s} (${g} g)` : `${g} g`;
}

/** Scale a per-100 g food to a gram amount. A pure-fiber food (psyllium husk) counts metabolizable energy only —
 *  protein and fat at Atwater values, non-fiber carbs at 4, fiber itself at ~0 — because unfermented fiber is not
 *  food energy for the body, whatever the label-style carb figure says. */
export const scaleFood = (food, grams) => {
  const k = (Number(grams) || 0) / 100;
  const kcal = food?.pureFiber
    ? (food.protein * 4 + food.fat * 9 + Math.max(0, food.carbs - (food.fiber || 0)) * 4) * k
    : food.kcal * k;
  const out = { kcal: Math.round(kcal), protein: Math.round(food.protein * k), fat: Math.round(food.fat * k), carbs: Math.round(food.carbs * k), fiber: Math.round((food.fiber || 0) * k) };
  for (const x of EXTRAS) if (food[x] > 0) out[x] = Math.round(food[x] * k * 10) / 10;
  return out;
};

export function dayTotals(entries) {
  const t = emptyTotals();
  for (const e of entries || []) addTo(t, e);
  return t;
}

/** Diary rows are one row per food per meal, whichever input logged it (search, a planned food, a saved meal, a copied meal).
 *  A food is the same row when its id matches (its name when it has none); adding it again grows that row. */
export const DIARY_NUMS = ["kcal", "protein", "fat", "carbs", "fiber", "sugar", "satFat", "sodiumMg", "alcohol"];
const DIARY_FLAGS = ["banned", "junk", "planClean"];
const foodKey = e => (e?.foodId != null && e.foodId !== "" ? `id:${e.foodId}` : `name:${String(e?.name || "").trim().toLowerCase()}`);
const sameDiaryRow = (a, b) => a.meal === b.meal && foodKey(a) === foodKey(b);
const addNum = (x, y) => Math.round(((Number(x) || 0) + (Number(y) || 0)) * 10) / 10;
/** Two entries of one food as one row. Grams and nutrients add up and flags carry over. The serving label drops out,
 *  because a count of servings cannot be read back from grams, so the row reads in grams. Junk and banned servings still
 *  add up: they come from grams. */
export function mergeDiaryRows(a, b) {
  const out = { ...a, grams: addNum(a.grams, b.grams), serving: null };
  delete out.portion;
  for (const k of DIARY_NUMS) if (a[k] != null || b[k] != null) out[k] = addNum(a[k], b[k]);
  for (const f of DIARY_FLAGS) if (a[f] || b[f]) out[f] = true;
  if (a.servingG || b.servingG) out.servingG = a.servingG || b.servingG;
  return out;
}
/** Writes one food into a day's rows: a food already in that meal grows by this amount, otherwise it becomes a new row. */
export function addDiaryRow(rows, e) {
  const i = rows.findIndex(r => sameDiaryRow(r, e));
  if (i < 0) { rows.push({ ...e }); return { row: rows.at(-1), merged: false }; }
  rows[i] = mergeDiaryRows(rows[i], e);
  return { row: rows[i], merged: true };
}
/** A day's rows with one row per food per meal. Rows that older logging left apart are added up; the day's totals do not change. */
export function consolidateDiary(rows) {
  const out = [];
  for (const e of rows || []) {
    const i = out.findIndex(r => sameDiaryRow(r, e));
    if (i < 0) out.push({ ...e }); else out[i] = mergeDiaryRows(out[i], e);
  }
  return out;
}

/** What to eat next: the protein (then calorie) gap, and the allowed food that closes it best per 100 g. */
export function nextFoodHint(entries, targets, settings, foods = FOODS) {
  if (!(targets?.kcal > 0) || !(targets.proteinG >= 0)) return null;
  const t = dayTotals(entries);
  const proteinLeft = Math.max(0, targets.proteinG - t.protein), kcalLeft = Math.max(0, targets.kcal - t.kcal);
  if (!proteinLeft && !kcalLeft) return { done: true, text: "Targets hit for today. Protein floor cleared." };
  const allowed = foods.filter(f => checkFood(f, settings).ok && !f.junk).sort((a, b) => b.protein - a.protein);
  const best = allowed[0];
  if (!proteinLeft) return { done: false, proteinLeft, kcalLeft, food: null, text: `Protein floor cleared. ${Math.round(kcalLeft)} kcal left for the day.` };
  return { done: false, proteinLeft, kcalLeft, food: best || null, text: best ? `${proteinLeft} g protein to go. Try ${best.name.toLowerCase()}.` : `${proteinLeft} g protein to go.` };
}

/** A food about to be logged, held against today's plan: which macros it pushes over, what amount
 *  would fit the calories left, and which other meal has room for the full amount. Pure.
 *  `entries` is the day BEFORE this food; `meal` is where it is going. Null when it fits. */
export function fitAdvice(food, grams, entries, targets, settings, meal) {
  if (!(targets?.kcal > 0) || !(food?.kcal > 0) || !(grams > 0)) return null;
  const names = mealNames(settings), scaled = scaleFood(food, grams);
  const before = dayTotals(entries);
  const over = [];
  for (const [key, label, unit] of [["kcal", "calories", ""], ["fat", "fat", " g"], ["carbs", "carbs", " g"]]) {
    const goal = key === "kcal" ? targets.kcal : targets[key + "G"];
    if (!(goal > 0) || !(scaled[key] > 0)) continue;
    const overBy = before[key] + scaled[key] - goal;
    if (overBy > 0) over.push({ key, label, overBy: Math.round(overBy), unit });
  }
  if (!over.length) return null;
  const roomKcal = targets.kcal - before.kcal;
  const fitGrams = roomKcal > 0 ? Math.floor((roomKcal / food.kcal) * 100 / 5) * 5 : 0;
  const groups = groupByMeal(entries, names), share = targets.kcal / Math.max(1, names.length);
  let fitMeal = null, fitRoom = 0;
  for (const g of groups) {
    if (g.name === meal || !names.includes(g.name)) continue;
    const room = share - g.totals.kcal;
    if (room > fitRoom) { fitRoom = room; fitMeal = g.name; }
  }
  if (!fitMeal || fitRoom < scaled.kcal) fitMeal = null;
  return { over, fitGrams: fitGrams >= 20 && fitGrams < grams ? fitGrams : 0, fitMeal, fitMealKcal: fitMeal ? Math.round(fitRoom) : 0 };
}

// What a meal is usually built from, best first. Foods the caller did not pass are skipped; anything allowed that fits the role is the fallback.
const PLAN_PICKS = {
  protein: { breakfast: ["greek-yogurt", "eggs", "cottage-cheese", "whey", "tofu", "egg-white", "tempeh"],
    main: ["chicken-breast", "salmon", "ground-beef-90", "turkey-breast", "cod", "tofu", "tempeh", "lentils"], snack: ["greek-yogurt", "cottage-cheese", "whey", "edamame", "tofu"] },
  carbs: { breakfast: ["oats", "banana", "bread", "potato"], main: ["rice-cooked", "potato", "bread", "quinoa", "lentils"], snack: ["banana", "apple", "bread", "oats"] },
  fat: { breakfast: ["peanut-butter", "avocado", "cheese-cheddar", "butter", "cream-cheese", "walnuts"], main: ["olive-oil", "avocado", "cheese-cheddar", "butter", "almonds", "feta"],
    snack: ["peanut-butter", "almonds", "walnuts", "cheese-cheddar", "cream-cheese", "avocado"] },
  produce: {
    breakfast: ["blueberries", "strawberries", "raspberries", "banana", "apple", "orange", "mango", "spinach"],
    main: ["broccoli", "green-beans", "asparagus", "carrots", "bell-pepper", "cauliflower", "zucchini", "spinach", "cucumber"],
    snack: ["apple", "blueberries", "strawberries", "raspberries", "orange", "carrots", "bell-pepper", "cucumber"],
  },
};
const PRODUCE_LOW_CARB = new Set(["spinach", "broccoli", "asparagus", "cucumber", "zucchini", "cauliflower", "bell-pepper", "green-beans", "raspberries", "strawberries"]);
const PRODUCE_SERVINGS = {
  broccoli: [91, "1 cup chopped"], spinach: [60, "2 cups"], carrots: [122, "2 medium carrots"], "bell-pepper": [149, "1 cup chopped"],
  "green-beans": [100, "1 cup"], asparagus: [134, "1 cup"], cucumber: [104, "1 cup slices"], zucchini: [124, "1 cup chopped"],
  cauliflower: [107, "1 cup chopped"], blueberries: [148, "1 cup"], strawberries: [152, "1 cup"], raspberries: [123, "1 cup"],
  apple: [182, "1 medium apple"], orange: [131, "1 orange"], banana: [118, "1 medium banana"], mango: [165, "1 cup pieces"],
};
const LOW_CARB_PICKS = ["strawberries", "blueberries", "avocado"];
const FITS = { protein: f => f.protein >= 8 && f.protein * 4 >= f.kcal * 0.25, carbs: f => f.carbs >= 15 && f.fat <= 10, fat: f => f.fat >= 30 };
// The most of one food a plan puts on a plate, in grams.
const PLAN_MAX = { "rice-cooked": 500, oats: 120, bread: 160, lentils: 300, banana: 236, "peanut-butter": 48, "olive-oil": 42, "cheese-cheddar": 84, eggs: 250, whey: 62, "greek-yogurt": 400, "cottage-cheese": 340,
  avocado: 200, almonds: 60, walnuts: 60, butter: 43, "cream-cheese": 58, feta: 80, strawberries: 300, blueberries: 200, apple: 364, potato: 500, quinoa: 400, edamame: 250, tempeh: 250, "egg-white": 264 };
const PLAN_STEP = { eggs: 50, whey: 15.5, "olive-oil": 7, "peanut-butter": 8 };
const PLAN_CAP = { protein: 350, carbs: 400, fat: 60 }, PLAN_ITEMS = 6;

/** Amounts that bring a list of foods closest to a meal's share, each between nothing and its most. Returns { g, miss }. */
function portionOut(foods, caps, want) {
  const keys = [["kcal", 0.04], ["protein", 0.08], ["fat", 0.18], ["carbs", 0.18]].map(([k, tol]) => [k, 1 / Math.max(want.kcal * 0.004, (k === "kcal" ? want.kcal : want[k]) * tol) ** 2]);
  const g = foods.map(() => 0);
  const gap = k => foods.reduce((n, f, i) => n - (f[k] || 0) * g[i] / 100, want[k]);
  for (let pass = 0; pass < 60; pass++) foods.forEach((f, i) => {
    let up = 0, down = 0;
    for (const [k, w] of keys) { const per = (f[k] || 0) / 100; up += w * per * (gap(k) + per * g[i]); down += w * per * per; }
    g[i] = down ? Math.min(caps[i], Math.max(0, up / down)) : 0;
  });
  return { g, miss: keys.reduce((n, [k, w]) => n + w * gap(k) ** 2, 0) };
}

/** Balanced starter meal template when body figures are incomplete or numbers are hidden, so everyone can build a well-structured meal plan. */
export function starterMealTargets(settings = null) {
  const style = settings?.dietStyle || "app";
  if (style === "keto") return { kcal: 2000, proteinG: 135, fatG: 145, carbsG: 40, fiberG: 28 };
  if (style === "lowCarb") return { kcal: 2000, proteinG: 135, fatG: 120, carbsG: 90, fiberG: 28 };
  return { kcal: 2000, proteinG: 130, fatG: 65, carbsG: 220, fiberG: 28 };
}

/** Resolve meal-planning targets for any player, filling missing macro shares or falling back to a balanced structure when setup is incomplete or numbers are hidden. */
export function resolveMealPlanTargets(targets, settings = null) {
  if (targets && Number(targets.kcal) > 0) {
    const kcal = Number(targets.kcal);
    const proteinG = Number(targets.proteinG) > 0 ? Number(targets.proteinG) : Math.max(50, Math.round((kcal * 0.25) / 4));
    const fatG = Number(targets.fatG) > 0 ? Number(targets.fatG) : Math.max(30, Math.round((kcal * 0.30) / 9));
    const carbsG = Number(targets.carbsG) >= 0 && targets.carbsG !== null ? Number(targets.carbsG) : Math.max(20, Math.round((kcal - proteinG * 4 - fatG * 9) / 4));
    return { targets: { ...targets, kcal, proteinG, fatG, carbsG }, personalized: Number(targets.proteinG) > 0 };
  }
  return { targets: starterMealTargets(settings), personalized: false };
}

const PORTION_WORDS = {
  eggs: g => `${Math.max(1, Math.round(g / 50))} large egg${Math.round(g / 50) === 1 ? "" : "s"}`,
  "egg-white": () => "1 cup egg whites",
  whey: g => `${Math.max(1, Math.round(g / 31))} scoop${Math.round(g / 31) === 1 ? "" : "s"}`,
  "whey-junk": g => `${Math.max(1, Math.round(g / 60))} bar${Math.round(g / 60) === 1 ? "" : "s"}`,
  "olive-oil": g => `${Math.max(1, Math.round(g / 14))} tbsp`,
  butter: g => `${Math.max(1, Math.round(g / 14))} tbsp`,
  "peanut-butter": g => `${Math.max(1, Math.round(g / 16))} tbsp`,
  "cream-cheese": () => "2 tbsp",
  oats: () => "1 bowl",
  "greek-yogurt": () => "1 bowl",
  "cottage-cheese": () => "1 bowl",
  "rice-cooked": () => "1 cup cooked",
  quinoa: () => "1 cup cooked",
  lentils: () => "1 cup cooked",
  edamame: () => "1 cup",
  potato: () => "1 medium potato",
  bread: g => `${Math.max(1, Math.round(g / 40))} slice${Math.round(g / 40) === 1 ? "" : "s"}`,
  almonds: () => "1 small handful",
  walnuts: () => "1 small handful",
  avocado: () => "1/2 avocado",
  "cheese-cheddar": () => "1 portion",
  feta: () => "1 portion",
};

/** Everyday portion description with zero gram weights or calorie figures (for supportive no-numbers meal structures). */
export function friendlyPortion(row, foods = FOODS) {
  const rawServing = typeof row?.serving === "string" ? row.serving : row?.serving?.label;
  const clean = s => String(s || "").replace(/\s*\([^)]*\b(?:g|oz|ml|kcal|cal)\b[^)]*\)/gi, "").replace(/\b\d+(?:\.\d+)?\s*(?:g|grams|kcal)\b/gi, "").trim();
  if (rawServing && clean(rawServing)) return clean(rawServing);
  if (row?.foodId && PRODUCE_SERVINGS[row.foodId]?.[1]) return PRODUCE_SERVINGS[row.foodId][1];
  if (row?.foodId && PORTION_WORDS[row.foodId]) return PORTION_WORDS[row.foodId](Number(row?.grams) || 100);
  const f = foods.find(x => x.id === row?.foodId || x.name === row?.name);
  const p = servingOf(f);
  if (p && clean(p.label)) {
    const count = Math.max(1, Math.round((Number(row?.grams) || p.grams) / p.grams));
    return count === 1 ? clean(p.label) : `${count} × ${clean(p.label)}`;
  }
  return row?.role === "fat" ? "1 light portion" : row?.role === "produce" ? "1 cup" : "1 plate portion";
}

/** A meal slot's share of the day: breakfast, lunch, dinner, and all snacks together. Custom percentages, normalized. */
export const MEAL_SHARE_DEFAULT = { breakfast: 25, lunch: 30, dinner: 30, snack: 15 };
export function mealShares(settings) {
  const s = { ...MEAL_SHARE_DEFAULT, ...((settings || {}).mealShare || {}) };
  for (const k of Object.keys(MEAL_SHARE_DEFAULT)) s[k] = Math.max(0, Number(s[k]) || 0);
  const sum = s.breakfast + s.lunch + s.dinner + s.snack;
  if (!(sum > 0)) return { ...MEAL_SHARE_DEFAULT };
  for (const k of Object.keys(s)) s[k] = (s[k] / sum) * 100;
  return s;
}
/** Which share a meal slot eats from: the slot's usual name, so a renamed dinner still eats dinner's share. */
export const mealRole = m => { const u = mealName(m + 1); return u === "Breakfast" ? "breakfast" : u === "Lunch" ? "lunch" : u === "Dinner" ? "dinner" : "snack"; };
/** One meal's goal from the day targets and the shares: the same percentage of every macro. */
export function mealGoal(name, targets, settings, names) {
  if (!targets) return null;
  const list = names || [];
  const idx = list.indexOf(name);
  const role = idx >= 0 ? mealRole(idx) : /snack/i.test(name || "") ? "snack" : null;
  if (!role) return null;
  const shares = mealShares(settings);
  const total = list.length ? list.reduce((n, _, i) => n + shares[mealRole(i)], 0) : 100;
  const g = v => Math.round((v || 0) * (shares[role] / (total || 100)));
  return { kcal: g(targets.kcal), proteinG: g(targets.proteinG), fatG: g(targets.fatG), carbsG: g(targets.carbsG) };
}
/** One day built to the targets: each meal gets a protein, a carb and a fat, plus up to three more foods while it is still off its share.
 *  What one meal misses is carried to the next. One row per food: [{ meal, mealName, foodId, name, grams, role, serving, kcal, protein, fat, carbs, fiber }].
 *  Each open meal eats from its share of the day (mealShares): breakfast, lunch, dinner and all snacks together. */
export function planDay(targets, settings, foods = FOODS, logged = [], { structureOnly = false, onlyMeals = null, preferIds = [] } = {}) {
  if (!(targets?.kcal > 0 && targets.proteinG > 0)) return [];
  if (onlyMeals && !onlyMeals.length) return [];
  const s = { ...defaultNutritionSettings(), ...(settings || {}) };
  const allowed = foods.filter(f => checkFood(f, settings).ok && !f.junk);
  const meals = Math.max(1, s.mealsPerDay), lowCarb = s.dietStyle === "keto" || s.dietStyle === "lowCarb", plans = [], used = {};
  // Meals already eaten stay as logged: the rest of the day is planned from what is left. A guided plan may also
  // leave chosen meals out (onlyMeals): the player handles those themselves.
  const eaten = new Set((logged || []).map(e => e.meal));
  const nameOf = m => String(s.mealNames?.[m] || "").trim() || mealName(m + 1);
  const slots = Array.from({ length: Math.max(meals, mealNames(s).length) }, (_, m) => m);
  const open = slots.filter(m => !eaten.has(nameOf(m)) && (!onlyMeals || onlyMeals.includes(nameOf(m))));
  if (!open.length) return [];
  // Every named meal is planned, including the snack a three-meal day appends: three meals means breakfast, lunch,
  // dinner and a snack. Each open meal's want is its share of what is left, renormalized over the open meals.
  const shares = mealShares(s);
  const shareTotal = open.reduce((n, m) => n + shares[mealRole(m)], 0) || 1;
  const frac = m => shares[mealRole(m)] / shareTotal;
  const openShare = open.length / slots.length;
  const left = dayTotals(logged), rem = structureOnly
    ? { kcal: targets.kcal * openShare, protein: targets.proteinG * openShare, fat: (targets.fatG || 0) * openShare, carbs: (targets.carbsG || 0) * openShare }
    : {
        kcal: Math.max(0, targets.kcal - left.kcal), protein: Math.max(0, targets.proteinG - left.protein),
        fat: Math.max(0, (targets.fatG || 0) - left.fat), carbs: Math.max(0, (targets.carbsG || 0) - left.carbs),
      };
  if (!(rem.kcal > 0 && rem.protein > 0)) return [];
  const rem0 = { ...rem }; // each open meal's want is its share of what the day started with, so snacks get real macros
  // Foods the player already eats come first when asked (preferIds): familiar foods before the defaults, same role fit.
  const prefer = (preferIds || []).map(id => allowed.find(f => f.id === id)).filter(Boolean);
  const listFor = (role, kind) => {
    const ids = [...(role === "carbs" && lowCarb ? LOW_CARB_PICKS : []), ...PLAN_PICKS[role][kind]];
    const listed = ids.map(id => allowed.find(f => f.id === id)).filter(f => f && !(role === "protein" && lowCarb && f.carbs * 4 > f.kcal * 0.3));
    const base = listed.length ? listed : allowed.filter(FITS[role]);
    if (!prefer.length) return base;
    const first = prefer.filter(f => FITS[role](f) && !(role === "protein" && lowCarb && f.carbs * 4 > f.kcal * 0.3) && !base.includes(f));
    return [...first, ...base];
  };
  open.forEach((m, at) => {
    const usual = mealName(m + 1), name = nameOf(m), kind = usual === "Breakfast" ? "breakfast" : usual === "Lunch" || usual === "Dinner" ? "main" : "snack";
    const turn = used[kind] = (used[kind] ?? -1) + 1; // lunch and dinner take different foods
    const roles = new Map(), take = (role, food) => { if (food && !roles.has(food)) roles.set(food, role); };
    // Add one real fruit or vegetable serving per meal before solving the remaining macros (kept out of the low-calorie drop rule).
    const produceIds = PLAN_PICKS.produce[kind].filter(id => (!lowCarb || PRODUCE_LOW_CARB.has(id)) && allowed.some(f => f.id === id));
    const producePick = produceIds.length && rem.kcal >= 120
      ? (() => {
          const picked = allowed.find(f => f.id === produceIds[turn % produceIds.length]);
          if (!picked) return null;
          const [pg, pLabel] = PRODUCE_SERVINGS[picked.id] || [100, exactServing(picked, 100)];
          const pRow = { meal: m + 1, mealName: name, foodId: picked.id, name: picked.name, grams: pg, role: "produce", serving: pLabel || null, ...scaleFood(picked, pg) };
          // Only subtract if the remaining carbs/calories can comfortably hold it (especially on strict keto).
          const minCarbsLeft = targets.carbsG > 0 ? rem.carbs - pRow.carbs : 0;
          if (pRow.kcal > rem.kcal * 0.45 || (lowCarb && minCarbsLeft < -2)) return null;
          return { food: picked, row: pRow };
        })()
      : null;
    if (producePick) {
      roles.set(producePick.food, "produce");
      plans.push(producePick.row);
      for (const k in rem) rem[k] -= producePick.row[k] || 0;
    }
    // The meal's budget is its share of the day, produce included: the fruit or vegetable above eats from it first.
    const want = Object.fromEntries(Object.entries(rem0).map(([k, n]) => [k, Math.max(0, Math.max(0, n) * frac(m) - (producePick?.row?.[k] || 0))]));
    const lists = { protein: listFor("protein", kind), carbs: want.carbs >= 15 ? listFor("carbs", kind) : [], fat: listFor("fat", kind) };
    take("protein", lists.protein.find(f => !roles.has(f) && lists.protein.indexOf(f) >= turn % (lists.protein.length || 1)) || lists.protein[turn % (lists.protein.length || 1)]);
    const freeCarbs = lists.carbs.filter(f => !roles.has(f));
    take("carbs", freeCarbs[turn % Math.max(1, Math.min(2, freeCarbs.length))]);
    take("fat", lists.fat.find(f => !roles.has(f)));
    const caps = list => list.map(f => PLAN_MAX[f.id] ?? PLAN_CAP[roles.get(f) || (FITS.fat(f) ? "fat" : "protein")]);
    const size = list => portionOut(list, caps(list), want);
    let items = [...roles.keys()].filter(f => roles.get(f) !== "produce"), best = size(items);
    while (items.length < PLAN_ITEMS && best.miss > 1) { // still off: add the food that helps most
      let next = null;
      for (const role of ["protein", "carbs", "fat"]) for (const f of lists[role]) {
        if (items.includes(f)) continue;
        const list = [...items, f], out = size(list);
        if (!next || out.miss < next.out.miss) next = { f, role, list, out };
      }
      if (!next || next.out.miss > best.miss * 0.8) break;
      take(next.role, next.f); items = next.list; best = next.out;
    }
    // Nobody weighs out a spoonful of yogurt: drop portions too small to serve, smallest first, and share the rest out again.
    let kept = items, amounts = best.g;
    while (kept.length > 1) {
      const small = kept.map((f, i) => ({ f, ratio: amounts[i] * f.kcal / 100 / 40, g: amounts[i] })).filter(x => x.ratio < 1 && x.g < 60).sort((a, b) => a.ratio - b.ratio)[0];
      if (!small) break;
      kept = kept.filter(f => f !== small.f); amounts = size(kept).g;
    }
    kept.forEach((food, i) => {
      const step = PLAN_STEP[food.id] ?? (roles.get(food) === "fat" && food.kcal > 250 ? 5 : 10), g = Math.min(caps([food])[0], Math.round(amounts[i] / step) * step);
      if (!(g > 0)) return;
      const row = { meal: m + 1, mealName: name, foodId: food.id, name: food.name, grams: g, role: roles.get(food), serving: exactServing(food, g), ...scaleFood(food, g) };
      plans.push(row);
      for (const k in rem) rem[k] -= row[k] || 0;
    });
  });
  return plans;
}

/** Days ending yesterday that were never fully logged, newest first. A day counts when every named
 *  meal has at least one entry — a day missing a meal counts as missed, and missed days are treated
 *  as over target for fat and carbs. Pure. */
/** The first day with any food logged, or null for a diary that has never logged. Days
 *  before this are before the diary began: never misses, never over target. */
export function logStart(log) {
  const days = Object.keys(log || {}).filter(k => (log[k] || []).length).sort();
  return days.length ? days[0] : null;
}
export function missRun(log, settings, todayKey) {
  const names = mealNames(settings);
  const covered = rows => names.every(n => (rows || []).some(e => e.meal === n));
  // The streak only counts days since logging began: with no log at all there is no
  // streak, and a new diary's first partial day is a 1-day streak, not a year of misses.
  const first = logStart(log);
  if (!first) return [];
  const out = [];
  const d = new Date(todayKey + "T12:00:00");
  d.setDate(d.getDate() - 1);
  for (let i = 0; i < 365; i++) {
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (key < first || covered(log[key])) break;
    out.push(key);
    d.setDate(d.getDate() - 1);
  }
  return out;
}
/** Why a day comes out empty: which rules block the most foods. Pure. */
export function planBlockers(settings, foods = FOODS) {
  const tally = new Map();
  let blocked = 0;
  for (const f of foods) {
    const c = checkFood(f, settings);
    if (c.ok || !c.blockedBy) continue;
    blocked++;
    for (const part of String(c.blockedBy).split(";")) {
      const k = part.trim();
      if (k) tally.set(k, (tally.get(k) || 0) + 1);
    }
  }
  return { blocked, total: foods.length, top: [...tally.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3) };
}
/** Weight trend: least-squares kg/week over the last four weeks of [{date:"YYYY-MM-DD", kg}]. Needs three weigh-ins over a week:
 *  two readings a day apart are only water. */
export function weightTrend(points) {
  const all = plausible((points || []).filter(p => p.kg > 0)), last = all.at(-1);
  const pts = all.filter(p => diffDays(p.date, last.date) <= 28);
  if (pts.length < 3 || diffDays(pts[0].date, last.date) < 7) return { n: pts.length, kgPerWeek: null, latestKg: last?.kg || null };
  const t0 = Date.parse(pts[0].date), xs = pts.map(p => (Date.parse(p.date) - t0) / 6048e5), ys = pts.map(p => p.kg);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
  const slope = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / (xs.reduce((a, x) => a + (x - mx) ** 2, 0) || 1);
  return { n: pts.length, kgPerWeek: Math.round(slope * 100) / 100, latestKg: pts.at(-1).kg };
}

/** Sleep guidance (one card, not a tab — Daniel 2026-12-19: a full sleep section would be wasted space). */
export const sleepAdvice = (hours, target = 8) =>
  hours == null ? `Aim for about ${target} hours tonight. Sleep is when training adapts.` :
  hours >= target ? `${hours} h logged — at or above your ${target} h target.` :
  `${hours} h logged — ${(target - hours).toFixed(1)} h short of ${target} h. An earlier lights-out beats a harder session tomorrow.`;

/** Portion Daily preset ids → Endgame Fitness preset ids (wheat folds into gluten; both were in his list). */
const PD_PRESET_MAP = { milk: "milk", egg: "egg", peanut: "peanut", soy: "soy", wheat: "gluten", gluten: "gluten", lowhistamine: "lowHistamine", vegetarian: "vegetarian", vegan: "vegan", halal: "halal", kosher: "kosher" };

/**
 * Convert a Portion Daily state document (localStorage `portiondaily.v2`, same batesai.org origin)
 * into Endgame Fitness nutrition data: all settings, one day's food, weigh-ins and logged sleep.
 * Pure: pass the parsed document. Blocked-by-current-rules foods are still copied — Portion Daily
 * already enforced the user's rules when they were logged; the report says how many came over.
 */
/** Pull a food-diary document out of a .json file: either a move file (diary under
 * keys["portiondaily.v2"]) or the raw diary document itself. Returns null when it is neither. */
const isDiary = d => !!d && typeof d === "object" && !Array.isArray(d) && !!d.days && typeof d.days === "object" && !Array.isArray(d.days);
/** Pull a food-diary document out of a .json file: either a move file (diary under
 * keys["portiondaily.v2"]) or the raw diary document itself. Returns null when it is neither. */
export function extractFoodDiary(doc) {
  if (isDiary(doc)) return doc;
  if (!doc || typeof doc !== "object") return null;
  const raw = doc.keys?.["portiondaily.v2"];
  if (typeof raw !== "string") return null;
  try {
    const parsed = JSON.parse(raw);
    return isDiary(parsed) ? parsed : null;
  } catch { return null; }
}

export function convertPortionDaily(pd, date) {
  if (!pd || typeof pd !== "object") return null;
  const profile = pd.profile || {}, goal = pd.goal || {}, plan = pd.plan || {}, prefs = pd.prefs || {}, rules = prefs.rules || {};
  const d = defaultNutritionSettings(), pos = v => (Number(v) > 0 ? Number(v) : 0);
  const presets = new Set(RULE_PRESETS.map(p => p.id));
  const known = id => presets.has(id) ? id : PD_PRESET_MAP[String(id).toLowerCase()];
  const trackers = prefs.trackers ? Object.fromEntries(TRACKERS.map(([id]) => [id, !!prefs.trackers[id]])) : d.trackers;
  const cycling = plan.cycling || {};
  const settings = {
    ...d,
    pursue: ["lose", "gain", "recomp", "maintain", "habits"].includes(goal.type) ? goal.type : "auto",
    goalWeightKg: pos(goal.targetWeightKg), ratePct: pos(goal.ratePctPerWeek), why: String(goal.why || ""),
    dietBreaks: plan.dietBreaks !== false,
    bodyFatPct: pos(profile.bodyFatPct), activity: profile.activity || d.activity, cycle: !!profile.cycle,
    targetMode: plan.mode === "manual" && plan.manualTargets?.kcal > 0 ? "manual" : "auto",
    manual: { ...d.manual, ...Object.fromEntries(Object.keys(d.manual).map(k => [k, pos(plan.manualTargets?.[k])])) },
    manualClinician: !!plan.manualClinician,
    dietStyle: prefs.diet?.style || "balanced", carbPct: pos(prefs.diet?.carbPct),
    proteinPerKg: pos(plan.custom?.proteinPerKg), fatPct: pos(plan.custom?.fatPct), waterMl: pos(plan.custom?.waterMl),
    weekShape: cycling.enabled ? (cycling.kind === "refeed" ? "refeed" : "days") : "even",
    highDays: cycling.highDays || [], highDeltaKcal: pos(cycling.highDeltaKcal) || d.highDeltaKcal,
    reviewDay: prefs.coach?.checkInWeekday ?? d.reviewDay,
    mealsPerDay: Math.min(8, Math.max(1, prefs.meals?.names?.length || 3)), mealNames: [...(prefs.meals?.names || [])],
    dayStartHour: Number(pd.prefs?.ui?.dayStartHour) || 0,
    presetIds: [...new Set((rules.presets || []).map(known).filter(Boolean))],
    allergyTerms: [...(rules.allergies || []), ...(rules.histamine || [])].join(", "),
    bannedTerms: [...(rules.bannedOther || []), ...(rules.notKosher || [])].join(", "),
    exceptions: Object.entries(rules.except || {}).map(([k, v]) => `${k}: ${(v || []).join(", ")}`).join("\n"),
    mealRules: Array.isArray(pd.prefs?.mealRules) ? pd.prefs.mealRules : [],
    tracking: prefs.hideNumbers ? "hidden" : prefs.trackingMode === "habits" ? "hidden" : prefs.trackingMode && prefs.trackingMode !== "full" ? "simple" : "full",
    trackers,
    weighDisplay: prefs.weighing?.display || "full", weighEvery: prefs.weighing?.frequency || "daily",
    energyUnit: profile.units?.energy === "kJ" || profile.units?.energy === "kj" ? "kj" : "kcal",
    volumeUnit: profile.units?.volume === "floz" || profile.units?.volume === "flOz" ? "floz" : "ml",
  };
  const entry = e => ({
    meal: e.meal || "Other", name: e.brand ? `${e.name} (${e.brand})` : e.name, grams: Number(e.grams) || 0,
    ...scaleFood({ kcal: 0, protein: 0, fat: 0, carbs: 0, ...(e.per100 || {}) }, Number(e.grams) || 0),
  });
  const log = {}, sleep = [], daily = {};
  for (const [day, v] of Object.entries(pd.days || {}).sort().slice(-120)) {
    const rows = (v.entries || []).map(entry).filter(e => e.grams > 0);
    if (rows.length) log[day] = rows;
    if (v.sleepH > 0) sleep.push({ date: day, hours: v.sleepH, source: "portion-daily" });
    const kept = Object.fromEntries(["waterMl", "steps", "hunger", "energy", "mood"].filter(k => v[k] > 0).map(k => [k, v[k]]));
    if (Object.keys(kept).length) daily[day] = kept;
  }
  const customFoods = (pd.foods?.custom || []).filter(f => f?.name).map((f, i) => ({ id: f.id || `custom-pd-${i}`, name: f.name, fiber: 0, ...(f.per100 || {}) }));
  const savedMeals = (pd.foods?.savedMeals || []).filter(m => m?.name).map(m => ({ name: m.name, items: (m.items || []).map(entry).filter(e => e.grams > 0) })).filter(m => m.items.length);
  const weights = (pd.weights || []).filter(w => w.date && w.kg > 0).map(w => ({ date: w.date, kg: w.kg }));
  const health = profile.screen && profile.screen.answeredAt ? { ...profile.screen } : null;
  return { settings, entries: log[date] || [], log, daily, weights, sleep, customFoods, savedMeals, health };
}

/**
 * Backend sleep estimate (pure logic, shared by the Trials screen and the coach context):
 * logged nights count at face value; nights with no claim count as probably short — the longer
 * the silence, the more the estimate assumes the target is being missed, never the reverse.
 * nights: [{date, hours, source}]. Returns null with no data at all.
 */
const pad2 = n => String(n).padStart(2, "0");
const dayKeyLocal = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export function sleepEstimate(nights, targetHours = 8, todayStr, windowDays = 14) {
  const logged = new Map((nights || []).filter(n => n.hours > 0).map(n => [n.date, n]));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(todayStr || "")) return null;
  const [Y, M, D] = todayStr.split("-").map(Number), noon = new Date(Y, M - 1, D, 12);
  const days = [];
  for (let i = windowDays - 1; i >= 0; i--) {
    const d = new Date(noon); d.setDate(d.getDate() - i);
    const key = dayKeyLocal(d), hit = logged.get(key);
    days.push({ date: key, hours: hit ? hit.hours : null, source: hit ? (hit.source || "logged") : "unclaimed", past: key < todayStr });
  }
  const known = days.filter(d => d.hours != null), missed = days.filter(d => d.hours == null && d.past);
  if (!known.length && !missed.length) return null;
  const knownAvg = known.length ? known.reduce((a, d) => a + d.hours, 0) / known.length : null;
  // An unclaimed night is estimated short: two hours under target, or an hour under the known average, whichever is kinder.
  const missedHours = Math.max(4, Math.min(targetHours - 2, knownAvg != null ? knownAvg - 1 : targetHours - 2));
  const total = days.filter(d => d.past || d.hours != null);
  const est = total.length ? total.reduce((a, d) => a + (d.hours ?? missedHours), 0) / total.length : knownAvg;
  const hitRate = known.length ? known.filter(d => d.hours >= targetHours).length / known.length : 0;
  return {
    hours: Math.round(est * 10) / 10, targetHours, knownNights: known.length, missedNights: missed.length,
    hitRate: Math.round(hitRate * 100) / 100,
    verdict: !known.length ? "Log your sleep to see your average."
      : missed.length >= 3 ? `${known.length} night(s) logged, ${missed.length} unclaimed — unclaimed nights count as short, so the estimate assumes the ${targetHours} h target is usually missed.`
      : `${known.length} night(s) logged averaging ${Math.round(knownAvg * 10) / 10} h; ${Math.round(hitRate * 100)}% hit ${targetHours} h.`,
  };
}

/**
 * One-time auto-import from a Portion Daily document (same batesai.org origin): fills settings,
 * weigh-ins, logged sleep and one day's food into fresh Endgame Fitness nutrition data.
 * Pure: returns the merged data. Only fires on fresh data so it never overwrites the user's edits.
 */
export function autoImportNutrition(current, pd, date) {
  const d = current && typeof current === "object" ? current : null;
  if (!d || !pd || typeof pd !== "object") return d;
  const fresh = !Object.keys(d.log || {}).length && !(d.weights || []).length
    && JSON.stringify(migrateSettings(d.settings)) === JSON.stringify(defaultNutritionSettings());
  if (!fresh && !(d.autoImportedAt && !(d.v >= NUTRITION_VERSION))) return d;
  const merged = mergeFoodDiary(d, convertPortionDaily(pd, date), { keepChanged: !fresh });
  return { ...merged, autoImportedAt: d.autoImportedAt || date, v: NUTRITION_VERSION };
}

/** Merge a converted diary into stored data without duplicating anything. keepChanged: settings the user has set here win. */
export function mergeFoodDiary(current, conv, { keepChanged = false } = {}) {
  if (!conv) return current;
  const d = { ...current }, base = defaultNutritionSettings(), mine = migrateSettings(d.settings);
  d.settings = keepChanged
    ? Object.fromEntries(Object.keys(base).map(k => [k, JSON.stringify(mine[k]) === JSON.stringify(base[k]) ? conv.settings[k] : mine[k]]))
    : conv.settings;
  d.log = { ...(d.log || {}) };
  for (const [day, rows] of Object.entries(conv.log)) {
    const have = new Set((d.log[day] || []).map(e => `${e.meal}|${e.name}|${e.grams}`));
    d.log[day] = [...(d.log[day] || []), ...rows.filter(e => !have.has(`${e.meal}|${e.name}|${e.grams}`))];
  }
  const byDate = (mineRows, theirs) => { const have = new Set(mineRows.map(x => x.date)); return [...mineRows, ...theirs.filter(x => !have.has(x.date))].sort((a, b) => a.date.localeCompare(b.date)); };
  d.weights = byDate(d.weights || [], conv.weights);
  d.sleep = byDate(d.sleep || [], conv.sleep);
  d.daily = { ...conv.daily, ...(d.daily || {}) };
  const byName = (mineRows, theirs) => { const have = new Set(mineRows.map(x => x.name)); return [...mineRows, ...theirs.filter(x => !have.has(x.name))]; };
  d.customFoods = byName(d.customFoods || [], conv.customFoods);
  d.savedMeals = byName(d.savedMeals || [], conv.savedMeals);
  if (conv.health && !d.health) d.health = conv.health;
  return d;
}

/** Settings stored by 7.76-7.89 (goal, customKcal) in today's shape. `imported`: customKcal was copied from the diary, not typed. */
export function migrateSettings(raw, imported = false) {
  const base = defaultNutritionSettings(), r = raw || {};
  const s = { ...base, ...r, manual: { ...base.manual, ...(r.manual || {}) }, trackers: { ...(r.trackers || base.trackers) } };
  if (!Array.isArray(s.bannedFoodIds)) s.bannedFoodIds = [];
  if (r.pursue === undefined && (r.goal === "lose" || r.goal === "gain")) s.pursue = r.goal;
  if (r.targetMode === undefined && r.customKcal > 0 && !imported) { s.targetMode = "manual"; s.manual.kcal = r.customKcal; }
  delete s.goal; delete s.customKcal;
  return s;
}

/**
 * Body stats from a Portion Daily document for targets when the training profile
 * is missing them. Read-only: nothing here writes to the training answers.
 */
export function pdBodyStats(pd) {
  try {
    const prof = pd?.profile || {};
    const w = (pd?.weights || []).filter(x => x.date && x.kg > 0).sort((a, b) => a.date.localeCompare(b.date)).at(-1);
    let age = null;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(prof.birthDate || "");
    if (m) {
      const t = new Date();
      age = t.getFullYear() - Number(m[1]) - ((t.getMonth() + 1 < Number(m[2]) || (t.getMonth() + 1 === Number(m[2]) && t.getDate() < Number(m[3]))) ? 1 : 0);
    }
    return { weightKg: w?.kg || null, heightCm: Number(prof.heightCm) || null, age, sex: prof.sex || null };
  } catch { return { weightKg: null, heightCm: null, age: null, sex: null }; }
}

/**
 * A clean-fuel pick: protein or fiber all-star per 100 g (a whole-food signal from
 * the macros the diary tracks). Rewards only — no food is ever labeled junk.
 */
export const isCleanPick = food => (Number(food?.protein) || 0) >= 15 || (Number(food?.fiber) || 0) >= 6;
