// foods-simple.mjs — the simplified nutrition database: everyday basics plus a
// junk-food (restaurant / store-bought) twin of every basic, each carrying the
// common phrases people actually type ("chicken wing", "oreos").
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
// Pure data plus the 0-100 daily nutrition score. Values per 100 g.

// [id, name, kcal, protein, fat, carbs, fiber, sugar, satFat, sodiumMg, portionLabel, portionGrams, phrases...]
const BASICS = [
  ["chicken-breast", "Chicken breast, cooked", 165, 31, 3.6, 0, 0, 0, 1, 70, null, 0, ["chicken breast", "chicken", "grilled chicken", "baked chicken", "plain chicken"]],
  ["chicken-wings", "Chicken wings, baked", 200, 27, 11, 0, 0, 0, 3, 80, "1 wing", 35, ["chicken wings", "chicken wing", "wings", "baked wings", "plain wings", "grilled wings"]],
  ["eggs", "Eggs, whole", 143, 13, 10, 1, 0, 0, 3, 140, "1 egg", 50, ["eggs", "egg", "fried egg", "scrambled eggs", "boiled egg", "omelet", "omelette"]],
  ["greek-yogurt", "Greek yogurt, plain", 59, 10, 0.4, 4, 0, 3, 0, 35, "1 cup", 245, ["greek yogurt", "yogurt", "yoghurt", "plain yogurt"]],
  ["milk", "Milk, whole", 61, 3.2, 3.3, 4.8, 0, 4.8, 2, 45, "1 glass", 240, ["milk", "whole milk", "glass of milk", "cow milk"]],
  ["salmon", "Salmon, cooked", 206, 22, 13, 0, 0, 0, 3, 60, null, 0, ["salmon", "baked salmon", "grilled salmon", "fish"]],
  ["tuna", "Tuna, canned in water", 86, 19.4, 1, 0, 0, 0, 0.2, 250, "1 can", 165, ["tuna", "canned tuna", "tuna fish"]],
  ["turkey-breast", "Turkey breast, cooked", 147, 30.1, 2.1, 0, 0, 0, 0.6, 100, null, 0, ["turkey breast", "turkey", "roast turkey", "deli turkey"]],
  ["ground-beef-90", "Ground beef, 90% lean", 176, 26, 8, 0, 0, 0, 3, 70, null, 0, ["ground beef", "hamburger meat", "beef", "lean beef", "burger patty"]],
  ["tofu", "Tofu, firm", 76, 8, 4.8, 2, 0.3, 0.5, 0.7, 10, null, 0, ["tofu", "firm tofu"]],
  ["lentils", "Lentils, cooked", 116, 9, 0.4, 20, 8, 2, 0.1, 5, null, 0, ["lentils", "lentil soup", "dal"]],
  ["whey", "Whey protein", 387, 77, 3, 10, 0, 3, 1, 200, "1 scoop", 31, ["whey", "whey protein", "protein powder", "protein shake"]],
  ["potato", "Potato, baked", 93, 2.5, 0.1, 21.2, 2.2, 1.2, 0, 10, "1 medium potato", 173, ["potato", "potatoes", "baked potato", "mashed potatoes", "mashed potato", "boiled potatoes"]],
  ["sweet-potato", "Sweet potato, baked", 90, 2, 0.2, 20.7, 3.3, 6.5, 0.1, 35, "1 medium potato", 114, ["sweet potato", "sweet potatoes", "yam", "yams"]],
  ["rice-cooked", "Rice, cooked", 130, 2.7, 0.3, 28, 0.4, 0.1, 0.1, 5, "1 cup", 185, ["rice", "white rice", "cooked rice", "steamed rice", "brown rice", "wild rice"]],
  ["oats", "Oats, dry", 389, 17, 7, 66, 10, 1, 1.2, 5, "1/2 cup dry", 40, ["oats", "oatmeal", "porridge", "oat"]],
  ["bread", "Bread, whole wheat", 247, 13, 4, 41, 7, 6, 1, 500, "1 slice", 32, ["bread", "whole wheat bread", "wheat bread", "toast", "slice of bread", "wholemeal bread"]],
  ["pasta", "Pasta, cooked", 158, 5.8, 0.9, 30.9, 1.8, 0.6, 0.2, 5, "1 cup", 140, ["pasta", "spaghetti", "noodles", "macaroni", "penne"]],
  ["banana", "Banana", 89, 1.1, 0.3, 23, 2.6, 12, 0.1, 1, "1 medium banana", 118, ["banana", "bananas"]],
  ["apple", "Apple", 52, 0.3, 0.2, 13.8, 2.4, 10.4, 0, 1, "1 medium apple", 182, ["apple", "apples"]],
  ["blueberries", "Blueberries", 57, 0.7, 0.3, 14.5, 2.4, 10, 0.1, 1, "1 cup", 148, ["blueberries", "blueberry"]],
  ["broccoli", "Broccoli", 34, 2.8, 0.4, 6.6, 2.6, 1.7, 0.1, 30, "1 cup chopped", 91, ["broccoli", "steamed broccoli"]],
  ["spinach", "Spinach", 23, 2.9, 0.4, 3.6, 2.2, 0.4, 0.1, 80, "1 cup", 30, ["spinach", "raw spinach", "spinach salad"]],
  ["carrots", "Carrots", 41, 0.9, 0.2, 9.6, 2.8, 4.7, 0, 70, "1 medium carrot", 61, ["carrots", "carrot", "baby carrots"]],
  ["olive-oil", "Olive oil", 884, 0, 100, 0, 0, 0, 14, 0, "1 tbsp", 14, ["olive oil", "oil", "extra virgin olive oil", "evoo"]],
  ["peanut-butter", "Peanut butter", 588, 25, 50, 20, 6, 9, 10, 400, "1 tbsp", 16, ["peanut butter", "peanutbutter", "natural peanut butter"]],
  ["almonds", "Almonds", 579, 21.2, 49.9, 21.6, 12.5, 4.4, 3.8, 1, "1 handful", 30, ["almonds", "almond"]],
  ["avocado", "Avocado", 160, 2, 14.7, 8.5, 6.7, 0.7, 2.1, 7, "1 avocado", 150, ["avocado", "guacamole"]],
  ["cheese-cheddar", "Cheddar cheese", 416, 25, 34, 0, 0, 0, 21, 650, "1 slice", 28, ["cheddar", "cheddar cheese", "cheese"]],
  ["turkey-sandwich", "Turkey sandwich, homemade", 215, 15, 6, 24, 2, 4, 2, 520, "1 sandwich", 220, ["turkey sandwich", "deli turkey sandwich", "turkey sub", "homemade turkey sandwich", "sandwich", "turkey club"]],
  ["cookies", "Cookies, chocolate chip", 490, 5, 24, 66, 2, 38, 9, 350, "1 cookie", 30, ["cookies", "cookie", "chocolate chip cookies", "homemade cookies"]],
];

// [basicId, junk name, extra phrases people type for the restaurant / store version, optional serving override [label, grams]]
const TWINS = [
  ["chicken-breast", "Chicken nuggets, fast food", ["chicken nuggets", "nuggets", "mcnuggets", "fast food chicken", "fried chicken", "chicken tenders", "popcorn chicken", "kfc chicken", "chicken sandwich"], [["6 nuggets", 96]]],
  ["chicken-wings", "Chicken wings, fast food (fried)", ["fast food wings", "buffalo wings", "buffalo wild wings", "wingstop", "fried wings", "takeout wings", "restaurant wings", "hot wings"]],
  ["eggs", "Eggs, fast-food breakfast", ["fast food eggs", "egg mcmuffin", "breakfast sandwich eggs", "mcdonalds breakfast"]],
  ["greek-yogurt", "Yogurt, sweetened store cup", ["flavored yogurt", "yoplait", "chobani flip", "store yogurt", "sweet yogurt", "fruit yogurt", "parfait"], [["1 cup", 170]]],
  ["milk", "Milkshake, fast food", ["milkshake", "wendys frosty", "frosty", "fast food shake", "chocolate milk", "flavored milk", "mcdonalds shake"], [["1 shake", 300]]],
  ["salmon", "Salmon, restaurant (butter sauce)", ["restaurant salmon", "salmon with butter", "creamy salmon"], [["1 fillet", 170]]],
  ["tuna", "Tuna melt, deli", ["tuna melt", "tuna salad sandwich", "subway tuna", "deli tuna"], [["1 sandwich", 200]]],
  ["turkey-breast", "Deli turkey, processed", ["deli meat", "processed turkey", "lunch meat", "cold cuts", "deli slices"], [["3 slices", 60]]],
  ["ground-beef-90", "Burger, fast food", ["burger", "hamburger", "big mac", "whopper", "cheeseburger", "fast food burger", "mcdonalds", "burger king", "wendys", "five guys"], [["1 burger", 210]]],
  ["tofu", "Tofu, fried restaurant-style", ["fried tofu", "restaurant tofu"]],
  ["lentils", "Lentils, restaurant (oily)", ["restaurant dal", "creamy lentils"]],
  ["whey", "Protein bar, store-bought", ["protein bar", "clif bar", "quest bar", "kirkland protein bar", "premier protein", "kind bar", "granola bar", "protein cookie"], [["1 bar", 60]]],
  ["potato", "French fries, fast food", ["french fries", "fries", "potato chips", "mcdonalds fries", "fast food fries", "chips", "loaded fries", "hash browns", "tater tots", "loaded baked potato", "potato wedges", "crisps"], [["1 serving", 117]]],
  ["sweet-potato", "Sweet potato fries", ["sweet potato fries", "candied yams", "marshmallow yams"], [["1 serving", 117]]],
  ["rice-cooked", "Fried rice, restaurant", ["fried rice", "restaurant rice", "hibachi rice", "panda express", "takeout rice"]],
  ["oats", "Oatmeal, instant flavored", ["instant oatmeal", "quaker oatmeal", "flavored oatmeal", "maple oatmeal"], [["1 packet", 35]]],
  ["bread", "Bread, white store-bought", ["white bread", "wonder bread", "store bread", "texas toast", "garlic bread", "dinner rolls", "hawaiian rolls"]],
  ["pasta", "Pasta, restaurant alfredo", ["alfredo", "fettuccine alfredo", "mac and cheese", "kraft dinner", "olive garden", "restaurant pasta", "carbonara", "lasagna", "baked ziti"]],
  ["banana", "Banana bread / fried banana", ["banana bread", "fried banana", "banana chips"], [["1 slice", 60]]],
  ["apple", "Apple pie, fast food", ["apple pie", "mcdonalds apple pie", "apple fritter", "caramel apple", "apple turnover"], [["1 pie", 80]]],
  ["blueberries", "Blueberry muffin, store", ["blueberry muffin", "blueberry pie", "store muffins", "bakery muffin"], [["1 muffin", 110]]],
  ["broccoli", "Broccoli, cheesy / fried", ["cheesy broccoli", "broccoli cheese", "broccoli cheddar", "fried broccoli", "broccoli cheddar soup"]],
  ["spinach", "Spinach dip, creamy", ["spinach dip", "spinach artichoke dip", "creamed spinach"], [["1/4 cup", 60]]],
  ["carrots", "Carrots, glazed / cake", ["glazed carrots", "honey carrots", "carrot cake", "carrot fries"]],
  ["olive-oil", "Cooking oil, fast-food fryer", ["vegetable oil", "fryer oil", "canola oil", "fast food oil"]],
  ["peanut-butter", "Peanut butter, sugary store", ["jif", "skippy", "sweet peanut butter", "nutella", "peanut butter cups", "reeses"]],
  ["almonds", "Nuts, flavored / chocolate", ["flavored almonds", "chocolate almonds", "honey roasted nuts", "trail mix", "candied nuts"]],
  ["avocado", "Avocado, fried / loaded", ["fried avocado", "loaded guacamole", "bacon avocado"]],
  ["cheese-cheddar", "Cheese, processed fast food", ["american cheese", "velveeta", "nacho cheese", "cheese sauce", "kraft singles", "fast food cheese", "queso"], [["1 slice", 21]]],
  ["turkey-sandwich", "Sandwich, fast-food deli", ["subway sandwich", "subway", "fast food sandwich", "deli sub", "panera", "jimmy johns", "club sandwich", "blt", "philly cheesesteak", "sandwich shop"]],
  ["cookies", "Cookies, store-bought", ["oreos", "oreo", "chips ahoy", "store bought cookies", "store cookies", "bakery cookies", "mcdonalds cookies", "frosted cookies", "double stuf"]],
];

const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const r1 = v => Math.round(v * 10) / 10;

function basicFood(row) {
  const [id, name, kcal, protein, fat, carbs, fiber, sugar, satFat, sodiumMg, portionLabel, portionGrams, phrases] = row;
  return {
    id, name, kcal, protein, fat, carbs, fiber, sugar, satFat, sodiumMg,
    portions: portionLabel && portionGrams > 0 ? [{ label: portionLabel, grams: portionGrams }] : [],
    phrases, junk: false, basicId: null,
  };
}

/** The restaurant / store version: more calories, fat, carbs and sugar, less protein and fiber.
 *  Store-bought food comes in servings, not scoops or cans: an override portion replaces the basic's. */
function junkTwin(basic, junkName, junkPhrases, portions) {
  const kcal = Math.round(basic.kcal * 1.6);
  const fat = r1(basic.fat * 2.2);
  const carbs = r1(basic.carbs * 1.25);
  const sugar = Math.max(r1(num(basic.sugar)), r1(carbs * 0.35));
  return {
    id: `${basic.id}-junk`, name: junkName, kcal,
    protein: r1(basic.protein * 0.8), fat, carbs,
    fiber: r1(basic.fiber * 0.4), sugar,
    satFat: r1(num(basic.satFat, basic.fat * 0.35) * 2.5), sodiumMg: Math.round(num(basic.sodiumMg, 450) * 3),
    portions: portions ? portions.map(([label, grams]) => ({ label, grams })) : basic.portions.map(p => ({ ...p })),
    phrases: [...basic.phrases, ...junkPhrases], junk: true, basicId: basic.id,
  };
}

export const SIMPLE_BASICS = BASICS.map(basicFood);
const byId = new Map(SIMPLE_BASICS.map(f => [f.id, f]));
export const SIMPLE_FOODS = [...SIMPLE_BASICS, ...TWINS.map(([id, name, phrases, portions]) => junkTwin(byId.get(id), name, phrases, portions))];
export const SIMPLE_BY_ID = new Map(SIMPLE_FOODS.map(f => [f.id, f]));
export const isJunkFood = f => !!(f && (f.junk || (typeof f === "string" && f.endsWith("-junk"))));
export const basicOf = f => {
  const id = typeof f === "string" ? f : f?.basicId || f?.id;
  if (!id) return null;
  const food = typeof f === "object" && f?.id ? f : SIMPLE_BY_ID.get(id);
  if (food?.basicId) return byId.get(food.basicId) || null;
  return byId.get(id) || null;
};

/**
 * The daily nutrition score, 0-100. Starts at 100: junk-food servings deduct 8
 * points each (capped at 40), and missing the day's macro and calorie targets
 * deducts up to 45 more. Without targets only junk food and heavy sugar count.
 * Entries carry grams; servings come from the food's labeled serving or 100 g.
 * `lookup` resolves a food id to its food (junk twins flag themselves).
 * Returns { score, deductions: [{ points, reason }], junkServings }.
 */
export function nutritionScoreDay(entries, targets, lookup) {
  const deductions = [];
  const servingGrams = f => {
    const p = f?.portions?.[0];
    const g = Number(p?.grams ?? (Array.isArray(p) ? p[1] : NaN));
    return g > 0 ? g : 100;
  };
  let junkServings = 0;
  const totals = { kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0, sugar: 0 };
  for (const e of entries || []) {
    const grams = Number(e?.grams) || 0;
    for (const k in totals) totals[k] += Number(e?.[k]) || 0;
    const food = typeof lookup === "function" ? lookup(e?.foodId) : lookup?.get?.(e?.foodId);
    if (isJunkFood(food)) junkServings += grams / servingGrams(food);
  }
  junkServings = Math.round(junkServings * 10) / 10;
  if (junkServings > 0) {
    const points = Math.min(40, Math.round(junkServings * 8));
    deductions.push({ points, reason: `${junkServings} junk-food serving${junkServings === 1 ? "" : "s"}` });
  }
  const t = targets || {};
  if (t.kcal > 0) {
    const dev = (got, want) => (want > 0 ? Math.abs(got - want) / want : 0);
    if (t.proteinG > 0 && totals.protein < t.proteinG) {
      const short = (t.proteinG - totals.protein) / t.proteinG;
      deductions.push({ points: Math.min(15, Math.round(short * 15)), reason: "protein short of target" });
    }
    for (const [got, want, name] of [[totals.fat, t.fatG, "fat"], [totals.carbs, t.carbsG, "carbs"]]) {
      if (want > 0) {
        const d = dev(got, want);
        if (d > 0.3) deductions.push({ points: Math.min(10, Math.round(((d - 0.3) / 0.7) * 10)), reason: `${name} off target` });
      }
    }
    const kd = dev(totals.kcal, t.kcal);
    if (kd > 0.2) deductions.push({ points: Math.min(10, Math.round(((kd - 0.2) / 0.8) * 10)), reason: totals.kcal < t.kcal ? "under calorie target" : "over calorie target" });
    if (totals.fiber < 15) deductions.push({ points: 5, reason: "low fiber" });
    if (totals.sugar > 50) deductions.push({ points: Math.min(10, Math.round((totals.sugar - 50) / 5)), reason: "high sugar" });
    const macro = deductions.filter(d => d.reason !== `${junkServings} junk-food serving${junkServings === 1 ? "" : "s"}`);
    const macroCap = 45, macroSum = macro.reduce((s, d) => s + d.points, 0);
    if (macroSum > macroCap) {
      const keep = macro.filter(d => d.points > 0);
      let over = macroSum - macroCap;
      for (let i = keep.length - 1; i >= 0 && over > 0; i--) { const cut = Math.min(keep[i].points, over); keep[i].points -= cut; over -= cut; }
    }
  } else if (totals.sugar > 60) {
    deductions.push({ points: Math.min(10, Math.round((totals.sugar - 60) / 6)), reason: "high sugar" });
  }
  const live = deductions.filter(d => d.points > 0);
  return { score: Math.max(0, Math.min(100, 100 - live.reduce((s, d) => s + d.points, 0))), deductions: live, junkServings };
}

/** Row layout for diet-food-search's generic table: names plus every common phrase, so "oreos" finds junk cookies. */
export const SIMPLE_FIELDS = ["id", "name", "kcal", "protein", "fat", "carbs", "fiber", "sugar", "satFat", "sodiumMg", "portions", "common", "phrases"];
export function simpleTable() {
  return {
    fields: SIMPLE_FIELDS,
    foods: SIMPLE_FOODS.map(f => [f.id, f.name, f.kcal, f.protein, f.fat, f.carbs, f.fiber ?? 0, f.sugar ?? 0, f.satFat ?? 0, f.sodiumMg ?? 0,
      (f.portions || []).map(p => [p.label, p.grams]), f.junk ? 0 : 1, (f.phrases || []).join(" ")]),
  };
}
