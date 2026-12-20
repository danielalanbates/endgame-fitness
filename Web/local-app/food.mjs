// food.mjs — serving-first food logging: servings are the primary quantity, grams are derived (7.76.0). Pure, no DOM.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Daniel (Dec 20 2026): "trying to log it in endgame fitness.app … it should default to serving sizes
// as the primary quantity as well. not grams." The log entry keeps servings; grams only convert in and out.
// A food keeps its label serving ("1 bar", "1 cookie", "1/4 cup") plus servingGrams so a typed gram amount
// can still resolve to servings. Nothing here is medical advice; homemade entries are estimates.

// Macros per one serving. servingGrams is secondary: used only to convert a weighed amount into servings.
export const FOODS = [
  { id: "kirkland-protein-bar", name: "Protein Bar", brand: "Kirkland Signature", servingLabel: "1 bar", servingGrams: 60, kcal: 190, proteinG: 21, carbsG: 16, fatG: 7, fiberG: 10, sugarG: 2 },
  { id: "quest-protein-bar", name: "Protein Bar", brand: "Quest", servingLabel: "1 bar", servingGrams: 60, kcal: 190, proteinG: 20, carbsG: 18, fatG: 7, fiberG: 13, sugarG: 1 },
  { id: "coconut-milk-canned", name: "Coconut Milk (canned, full-fat)", brand: null, servingLabel: "1/4 cup", servingGrams: 60, kcal: 118, proteinG: 1.2, carbsG: 1.7, fatG: 12.8, fiberG: 0, sugarG: 0 },
  { id: "pb-cookie-homemade", name: "Peanut Butter Cookie (homemade)", brand: null, servingLabel: "1 cookie", servingGrams: 35, kcal: 170, proteinG: 5, carbsG: 16, fatG: 10, fiberG: 1, sugarG: 10, estimate: true },
  { id: "hazelnut-chocolate-treat", name: "Hazelnut Chocolate Treat", brand: null, servingLabel: "1 piece", servingGrams: 12.5, kcal: 73, proteinG: 1, carbsG: 6, fatG: 5, fiberG: 0, sugarG: 5, estimate: true },
];

export const foodById = id => FOODS.find(f => f.id === id) ?? null;

const NUM = ["kcal", "proteinG", "carbsG", "fatG", "fiberG", "sugarG"];
const round1 = n => Math.round(n * 10) / 10;

/** Shape a custom food the same way the seed foods are shaped. Returns the food, or null when invalid. */
export function customFood(input) {
  if (!input || typeof input !== "object") return null;
  const name = String(input.name ?? "").trim().slice(0, 80);
  const servingLabel = String(input.servingLabel ?? "").trim().slice(0, 24);
  if (!name || !servingLabel) return null;
  const servingGrams = Number(input.servingGrams);
  if (!(servingGrams > 0) || servingGrams > 2000) return null;
  const macros = {};
  for (const k of NUM) {
    const v = Number(input[k]);
    if (!(v >= 0) || v > 2000) return null;
    macros[k] = v;
  }
  return {
    id: "custom-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48),
    name, brand: input.brand ? String(input.brand).slice(0, 40) : null,
    servingLabel, servingGrams, ...macros, estimate: true,
  };
}

/** Clean a typed servings count. Blank -> null (clears it); nonsense or out of range -> undefined (leave as is). */
export function cleanServings(text) {
  const s = String(text ?? "").trim().replace(",", ".");
  if (!s) return null;
  if (!/^(\d+(?:\.\d+)?|\.\d+)$/.test(s)) return undefined;
  const n = Number(s);
  if (!(n > 0) || n > 99) return undefined;
  return Math.round(n * 100) / 100;
}

/** Servings from a weighed gram amount (grams are secondary input, never stored). */
export function servingsFromGrams(food, grams) {
  if (!food || !(food.servingGrams > 0)) return undefined;
  const g = Number(grams);
  if (!(g > 0) || g > 10000) return undefined;
  return Math.round((g / food.servingGrams) * 100) / 100;
}

/** Grams for a servings count (derived display only). */
export function gramsFromServings(food, servings) {
  if (!food || !(food.servingGrams > 0)) return undefined;
  const n = Number(servings);
  if (!(n > 0) || n > 99) return undefined;
  return round1(n * food.servingGrams);
}

/** A log entry: { foodId, servings, meal }. Only servings are stored — never grams. */
export function logEntry(foodId, servings, meal = "breakfast") {
  const food = typeof foodId === "string" ? foodById(foodId) : null;
  const n = Number(servings);
  if (!food || !(n > 0) || n > 99) return null;
  if (!["breakfast", "lunch", "dinner", "snack"].includes(meal)) return null;
  return { foodId: food.id, servings: Math.round(n * 100) / 100, meal };
}

/** Macros for one entry, scaled from its servings. */
export function entryMacros(entry, foods = FOODS) {
  if (!entry || typeof entry !== "object") return null;
  const food = (Array.isArray(foods) ? foods : FOODS).find(f => f.id === entry.foodId);
  const n = Number(entry.servings);
  if (!food || !(n > 0) || n > 99) return null;
  const out = {};
  for (const k of NUM) out[k] = round1(food[k] * n);
  out.grams = gramsFromServings(food, n);
  return out;
}

/** Day (or meal) totals across entries. */
export function dayTotals(entries, foods = FOODS) {
  const total = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, sugarG: 0, grams: 0 };
  for (const e of Array.isArray(entries) ? entries : []) {
    const m = entryMacros(e, foods);
    if (!m) continue;
    for (const k of Object.keys(total)) total[k] = round1(total[k] + (m[k] ?? 0));
  }
  return total;
}
