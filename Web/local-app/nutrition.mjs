// nutrition.mjs — Nutrition, merged from Portion Daily (batesai.org/portion-daily) into Endgame Fitness.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
// Pure functions: daily targets, hard dietary rules, food log totals, a simple meal planner, weight trend.
// Ported and condensed from portion-daily public/portion-daily/js/engine/{targets,rules,nutrition,planner,trend}.js.
// A banned food cannot be planned or logged: checkFood() is the single gate, used by search, planner and logging.

export const NUTRITION_VERSION = 1;

/** Meal names, shared with Portion Daily. Anything logged outside them lands under Other. */
export const MEALS = ["Breakfast", "Lunch", "Dinner", "Snack"];
export const mealName = n => MEALS[(Number(n) || 1) - 1] || `Meal ${n}`;
/** Entries grouped for the diary: one section per meal, in meal order, then anything else. */
export function groupByMeal(entries) {
  const groups = [...MEALS, "Other"].map(name => ({ name, entries: [], totals: { kcal: 0, protein: 0, fat: 0, carbs: 0 } }));
  for (const e of entries || []) {
    const g = groups.find(g => g.name === e.meal) || groups.at(-1);
    g.entries.push(e);
    g.totals.kcal += e.kcal || 0; g.totals.protein += e.protein || 0; g.totals.fat += e.fat || 0; g.totals.carbs += e.carbs || 0;
  }
  return groups;
}
/** The meal it most likely is, from the time of day. */
export function defaultMeal(date = new Date()) {
  const h = date.getHours();
  return h < 11 ? "Breakfast" : h < 15 ? "Lunch" : h < 21 ? "Dinner" : "Snack";
}

/** Built-in starter foods (per 100 g unless noted). Values are common USDA-style figures; users can add custom foods. */
export const FOODS = [
  { id: "chicken-breast", name: "Chicken breast, cooked", kcal: 165, protein: 31, fat: 3.6, carbs: 0, fiber: 0 },
  { id: "ground-beef-90", name: "Ground beef 90% lean, cooked", kcal: 176, protein: 26, fat: 8, carbs: 0, fiber: 0 },
  { id: "salmon", name: "Salmon, cooked", kcal: 206, protein: 22, fat: 13, carbs: 0, fiber: 0 },
  { id: "eggs", name: "Eggs, whole (1 large = 50 g)", kcal: 143, protein: 13, fat: 10, carbs: 1, fiber: 0 },
  { id: "greek-yogurt", name: "Greek yogurt, plain nonfat", kcal: 59, protein: 10, fat: 0.4, carbs: 4, fiber: 0 },
  { id: "rice-cooked", name: "Rice, white, cooked", kcal: 130, protein: 2.7, fat: 0.3, carbs: 28, fiber: 0.4 },
  { id: "oats", name: "Oats, dry", kcal: 389, protein: 17, fat: 7, carbs: 66, fiber: 10 },
  { id: "whey", name: "Whey protein (1 scoop = 31 g)", kcal: 387, protein: 77, fat: 3, carbs: 10, fiber: 0 },
  { id: "olive-oil", name: "Olive oil (1 tbsp = 14 g)", kcal: 884, protein: 0, fat: 100, carbs: 0, fiber: 0 },
  { id: "peanut-butter", name: "Peanut butter", kcal: 588, protein: 25, fat: 50, carbs: 20, fiber: 6 },
  { id: "banana", name: "Banana", kcal: 89, protein: 1.1, fat: 0.3, carbs: 23, fiber: 2.6 },
  { id: "milk", name: "Milk, whole", kcal: 61, protein: 3.2, fat: 3.3, carbs: 4.8, fiber: 0 },
  { id: "tofu", name: "Tofu, firm", kcal: 76, protein: 8, fat: 4.8, carbs: 2, fiber: 0.3 },
  { id: "lentils", name: "Lentils, cooked", kcal: 116, protein: 9, fat: 0.4, carbs: 20, fiber: 8 },
  { id: "bread", name: "Bread, whole wheat", kcal: 247, protein: 13, fat: 4, carbs: 41, fiber: 7 },
  { id: "cheese-cheddar", name: "Cheddar cheese (aged)", kcal: 416, protein: 25, fat: 34, carbs: 0, fiber: 0 },
];

/** Dietary rule presets ported from Portion Daily. A match blocks the food. Word filters cannot see cross-contamination. */
export const RULE_PRESETS = [
  { id: "milk", label: "Milk / dairy", terms: ["milk", "cream", "butter", "cheese", "whey", "yogurt", "yoghurt", "ghee", "lactose"], except: ["oat milk", "almond milk", "soy milk", "coconut milk", "peanut butter", "cocoa butter"] },
  { id: "egg", label: "Eggs", terms: ["egg", "mayonnaise", "meringue"], except: ["eggplant", "egg free"] },
  { id: "peanut", label: "Peanuts", terms: ["peanut", "groundnut"], except: [] },
  { id: "soy", label: "Soy", terms: ["soy", "tofu", "tempeh", "edamame", "miso"], except: [] },
  { id: "gluten", label: "Gluten", terms: ["gluten", "wheat", "barley", "rye", "malt", "bread", "flour"], except: ["gluten free", "buckwheat", "rice flour", "oat flour", "almond flour", "coconut flour", "chickpea flour", "tapioca flour"] },
  { id: "vegetarian", label: "Vegetarian", terms: ["beef", "pork", "chicken", "turkey", "lamb", "bacon", "ham", "sausage", "salmon", "tuna", "fish", "meat"], except: ["meat free", "meatless", "oyster mushroom"] },
  { id: "vegan", label: "Vegan", terms: ["beef", "pork", "chicken", "turkey", "lamb", "bacon", "ham", "sausage", "salmon", "tuna", "fish", "meat", "milk", "cheese", "egg", "honey", "whey", "yogurt"], except: ["oat milk", "almond milk", "meat free", "honeydew"] },
  { id: "halal", label: "Halal-style (no pork/alcohol)", terms: ["pork", "bacon", "ham", "lard", "wine", "beer", "vodka", "whiskey"], except: ["turkey bacon", "root beer", "halal"] },
  { id: "kosher", label: "Kosher-style (no pork/shellfish)", terms: ["pork", "bacon", "ham", "lard", "shrimp", "crab", "lobster", "clam", "oyster", "scallop"], except: ["turkey bacon", "kosher"] },
  { id: "lowHistamine", label: "Lower-histamine", terms: ["aged cheese", "cheddar", "parmesan", "sauerkraut", "kimchi", "wine", "beer", "smoked", "canned tuna", "spinach", "avocado", "tomato", "fermented"], except: [] },
];

export const defaultNutritionSettings = () => ({
  goal: "maintain", // lose | maintain | gain
  dietStyle: "balanced", // balanced | highProtein | lowCarb | keto | plantBased
  mealsPerDay: 3,
  presetIds: [],
  bannedTerms: "", // comma-separated, user's own words
  customKcal: 0, // 0 = auto from body stats
  sleepTargetHours: 8,
});

/** Mifflin-St Jeor resting energy. sex: "male" | "female" | other → average of the two. */
export function bmr({ weightKg, heightCm, age, sex }) {
  if (!(weightKg > 0) || !(heightCm > 0) || !(age > 0)) return null;
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return Math.round(sex === "female" ? base - 161 : sex === "male" ? base + 5 : base - 78);
}

const ACTIVITY = { sedentary: 1.2, light: 1.375, active: 1.55, athlete: 1.725 };

/** Daily targets. Protein is a floor to clear, never a ceiling (Portion Daily rule). */
export function dailyTargets(profile, settings) {
  const s = { ...defaultNutritionSettings(), ...(settings || {}) };
  const rest = bmr(profile || {});
  if (!rest) return null;
  const tdee = Math.round(rest * (ACTIVITY[profile.activity] || ACTIVITY.active));
  const adj = s.goal === "lose" ? -450 : s.goal === "gain" ? 300 : 0;
  const kcal = Math.max(1200, s.customKcal > 0 ? s.customKcal : tdee + adj);
  const kg = profile.weightKg;
  const proteinG = Math.round(kg * (s.goal === "lose" ? 2.2 : 1.8));
  const fatShare = s.dietStyle === "keto" ? 0.7 : s.dietStyle === "lowCarb" ? 0.4 : 0.3;
  const fatG = Math.round((kcal * fatShare) / 9);
  const carbCap = s.dietStyle === "keto" ? 50 : s.dietStyle === "lowCarb" ? 130 : Infinity;
  const carbsG = Math.min(carbCap, Math.max(0, Math.round((kcal - proteinG * 4 - fatG * 9) / 4)));
  return { kcal, proteinG, fatG, carbsG, fiberG: Math.round(kcal / 1000 * 14), waterMl: Math.round(kg * 35), tdee, bmr: rest };
}

/** The one gate: returns { ok, blockedBy } for a food name against presets + the user's own banned terms. */
export function checkFood(name, settings) {
  const s = { ...defaultNutritionSettings(), ...(settings || {}) };
  const text = " " + String(name || "").toLowerCase() + " ";
  const hit = (terms, except) => {
    if ((except || []).some(e => text.includes(e))) {
      const cleaned = (except || []).reduce((t, e) => t.split(e).join(" "), text);
      return terms.find(t => cleaned.includes(t)) || null;
    }
    return terms.find(t => text.includes(t)) || null;
  };
  for (const id of s.presetIds || []) {
    const p = RULE_PRESETS.find(x => x.id === id);
    if (p) { const t = hit(p.terms, p.except); if (t) return { ok: false, blockedBy: `${p.label}: “${t}”` }; }
  }
  const own = String(s.bannedTerms || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
  const ownHit = hit(own, []);
  if (ownHit) return { ok: false, blockedBy: `Your banned list: “${ownHit}”` };
  return { ok: true, blockedBy: null };
}

export const searchFoods = (query, settings, foods = FOODS) =>
  foods.filter(f => f.name.toLowerCase().includes(String(query || "").toLowerCase())).map(f => ({ food: f, check: checkFood(f.name, settings) }));

/** Scale a per-100 g food to a gram amount. */
export const scaleFood = (food, grams) => {
  const k = (Number(grams) || 0) / 100;
  return { kcal: Math.round(food.kcal * k), protein: Math.round(food.protein * k), fat: Math.round(food.fat * k), carbs: Math.round(food.carbs * k), fiber: Math.round((food.fiber || 0) * k) };
};

export function dayTotals(entries) {
  const t = { kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0 };
  for (const e of entries || []) { t.kcal += e.kcal || 0; t.protein += e.protein || 0; t.fat += e.fat || 0; t.carbs += e.carbs || 0; t.fiber += e.fiber || 0; }
  return t;
}

/** What to eat next: the protein (then calorie) gap, and the allowed food that closes it best per 100 g. */
export function nextFoodHint(entries, targets, settings, foods = FOODS) {
  if (!targets) return null;
  const t = dayTotals(entries);
  const proteinLeft = Math.max(0, targets.proteinG - t.protein), kcalLeft = Math.max(0, targets.kcal - t.kcal);
  if (!proteinLeft && !kcalLeft) return { done: true, text: "Targets hit for today. Protein floor cleared." };
  const allowed = foods.filter(f => checkFood(f.name, settings).ok).sort((a, b) => b.protein - a.protein);
  const best = allowed[0];
  return { done: false, proteinLeft, kcalLeft, food: best || null, text: best ? `${proteinLeft} g protein to go — ${best.name} gives ${best.protein} g per 100 g.` : `${proteinLeft} g protein to go.` };
}

/** Greedy one-day planner: fills meals from allowed foods toward the targets. Swap-friendly by construction. */
export function planDay(targets, settings, foods = FOODS) {
  if (!targets) return [];
  const s = { ...defaultNutritionSettings(), ...(settings || {}) };
  const allowed = foods.filter(f => checkFood(f.name, settings).ok);
  if (!allowed.length) return [];
  const perMealKcal = targets.kcal / Math.max(1, s.mealsPerDay);
  const byProtein = [...allowed].sort((a, b) => b.protein - a.protein);
  const plans = [];
  for (let m = 0; m < Math.max(1, s.mealsPerDay); m++) {
    const main = byProtein[m % byProtein.length];
    const grams = Math.max(50, Math.round((perMealKcal * 0.7 / (main.kcal / 100)) / 10) * 10);
    plans.push({ meal: m + 1, mealName: mealName(m + 1), foodId: main.id, name: main.name, grams, ...scaleFood(main, grams) });
  }
  return plans;
}

/** Weight trend: least-squares kg/week from [{date:"YYYY-MM-DD", kg}]. */
export function weightTrend(points) {
  const pts = (points || []).filter(p => p.kg > 0).sort((a, b) => a.date.localeCompare(b.date));
  if (pts.length < 2) return { n: pts.length, kgPerWeek: null, latestKg: pts.at(-1)?.kg || null };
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
  const rules = pd.prefs?.rules || {}, meals = pd.prefs?.meals?.names?.length || 3;
  const presetIds = [...new Set((rules.presets || []).map(id => PD_PRESET_MAP[String(id).toLowerCase()]).filter(Boolean))];
  const banned = [...(rules.bannedOther || []), ...(rules.allergies || []), ...(rules.histamine || []), ...(rules.notKosher || [])];
  const settings = {
    goal: pd.goal?.type === "lose" ? "lose" : pd.goal?.type === "gain" ? "gain" : "maintain",
    dietStyle: pd.prefs?.diet?.style || "balanced",
    mealsPerDay: Math.min(8, Math.max(1, meals)),
    presetIds, bannedTerms: banned.join(", "),
    customKcal: Number(pd.plan?.committed?.kcal) || 0,
    sleepTargetHours: 8,
  };
  const day = pd.days?.[date] || {};
  const entries = (day.entries || []).map(e => ({
    meal: e.meal || "Other",
    name: e.brand ? `${e.name} (${e.brand})` : e.name, grams: Number(e.grams) || 0,
    ...scaleFood({ kcal: e.per100?.kcal || 0, protein: e.per100?.protein || 0, fat: e.per100?.fat || 0, carbs: e.per100?.carbs || 0, fiber: e.per100?.fiber || 0 }, Number(e.grams) || 0),
  })).filter(e => e.grams > 0);
  const weights = (pd.weights || []).filter(w => w.date && w.kg > 0).map(w => ({ date: w.date, kg: w.kg }));
  const sleep = Object.entries(pd.days || {}).filter(([, v]) => v.sleepH > 0).map(([d, v]) => ({ date: d, hours: v.sleepH, source: "portion-daily" }));
  return { settings, entries, weights, sleep };
}

/**
 * Backend sleep estimate (pure logic, shared by the Quests screen and the coach context):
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
    verdict: !known.length ? `No sleep claimed in ${windowDays} days — estimating short nights (about ${missedHours} h) until you claim the quest.`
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
  const fresh = JSON.stringify(d.settings || {}) === JSON.stringify(defaultNutritionSettings())
    && !Object.keys(d.log || {}).length && !(d.weights || []).length;
  if (!fresh) return d;
  const conv = convertPortionDaily(pd, date);
  if (!conv) return d;
  return {
    ...d, settings: { ...defaultNutritionSettings(), ...conv.settings },
    log: conv.entries.length ? { ...d.log, [date]: conv.entries } : d.log,
    weights: [...(d.weights || []), ...conv.weights].sort((a, b) => a.date.localeCompare(b.date)),
    sleep: [...(d.sleep || []), ...conv.sleep].sort((a, b) => a.date.localeCompare(b.date)),
    autoImportedAt: date,
  };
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
