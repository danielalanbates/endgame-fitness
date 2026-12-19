// nutrition.mjs — Nutrition, merged from Portion Daily (batesai.org/portion-daily) into Endgame Fitness.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
// Pure functions: daily targets, hard dietary rules, food log totals, a simple meal planner, weight trend.
// Ported and condensed from portion-daily public/portion-daily/js/engine/{targets,rules,nutrition,planner,trend}.js.
// A banned food cannot be planned or logged: checkFood() is the single gate, used by search, planner and logging.

export const NUTRITION_VERSION = 1;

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
  { id: "gluten", label: "Gluten", terms: ["gluten", "wheat", "barley", "rye", "malt", "bread", "flour"], except: ["gluten free", "buckwheat", "rice flour", "oat flour"] },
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
    plans.push({ meal: m + 1, foodId: main.id, name: main.name, grams, ...scaleFood(main, grams) });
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
