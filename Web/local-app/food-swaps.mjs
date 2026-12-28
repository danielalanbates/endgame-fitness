// food-swaps.mjs: what a food in a meal plan or the diary can be swapped for. Pure, no DOM.
// Every option plays a role (protein, carbs or fat) and is rated for each meal, so breakfast offers eggs and yogurt before
// salmon, and lunch offers chicken and tuna before eggs. Foods the player's rules block never appear.
// Values per 100 g: USDA FoodData Central, taken from this app's own table (foods-usda.json).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import { FOODS, checkFood, mealName, mealNames, scaleFood } from "./nutrition.mjs";

// [id, name, kcal, protein, fat, carbs, fiber, sugar, satFat, sodium mg, unit, grams per unit, most grams offered]
const STAPLE_ROWS = [
  ["egg-white", "Egg whites", 52, 10.9, 0.2, 0.7, 0, 0.7, 0, 166, "egg white", 33, 264],
  ["cottage-cheese", "Cottage cheese, 2%", 81, 10.4, 2.3, 4.8, 0, 4, 1.2, 308, "cup", 226, 340],
  ["turkey-sausage", "Turkey sausage", 193, 19.6, 12.2, 1.1, 0, 0, 3, 705, "patty", 35, 175],
  ["canadian-bacon", "Canadian bacon, cooked", 146, 28.3, 2.8, 1.8, 0, 1.2, 1, 993, "slice", 23, 138],
  ["smoked-salmon", "Smoked salmon", 117, 18.3, 4.3, 0, 0, 0, 0.9, 672, null, 0, 150],
  ["turkey-breast", "Turkey breast, cooked", 147, 30.1, 2.1, 0, 0, 0, 0.6, 99, null, 0, 300],
  ["tuna", "Tuna, canned in water", 86, 19.4, 1, 0, 0, 0, 0.2, 247, "can", 165, 330],
  ["ground-turkey", "Ground turkey 93% lean, cooked", 213, 27.1, 11.6, 0, 0, 0, 3, 90, null, 0, 300],
  ["chicken-thigh", "Chicken thigh, cooked", 179, 24.8, 8.2, 0, 0, 0, 2.3, 106, null, 0, 300],
  ["shrimp", "Shrimp, cooked", 99, 24, 0.3, 0.2, 0, 0, 0.1, 111, null, 0, 300],
  ["cod", "Cod, cooked", 105, 22.8, 0.9, 0, 0, 0, 0.2, 78, null, 0, 350],
  ["tilapia", "Tilapia, cooked", 128, 26.2, 2.7, 0, 0, 0, 0.9, 56, null, 0, 350],
  ["pork-tenderloin", "Pork tenderloin, cooked", 143, 26.2, 3.5, 0, 0, 0, 1.2, 57, null, 0, 300],
  ["sirloin", "Sirloin steak, lean, cooked", 183, 30.6, 5.8, 0, 0, 0, 2.2, 64, null, 0, 300],
  ["tempeh", "Tempeh, cooked", 195, 19.9, 11.4, 7.6, 0, 0, 3.4, 14, null, 0, 250],
  ["edamame", "Edamame", 121, 11.9, 5.2, 8.9, 5.2, 2.2, 0.6, 6, "cup", 155, 310],
  ["mozzarella", "Mozzarella, part-skim", 254, 24.3, 15.9, 2.8, 0, 1.1, 10.1, 619, "slice", 28, 84],
  ["beef-jerky", "Beef jerky", 410, 33.2, 25.6, 11, 1.8, 9, 10.8, 1780, null, 0, 60],
  ["bagel", "Bagel, plain", 264, 10.6, 1.3, 52.4, 1.6, 8.4, 0.4, 422, "bagel", 99, 210],
  ["english-muffin", "English muffin, whole-wheat", 203, 8.8, 2.1, 40.4, 6.7, 8.1, 0.3, 364, "muffin", 66, 198],
  ["strawberries", "Strawberries", 32, 0.7, 0.3, 7.7, 2, 4.9, 0, 1, "cup", 152, 456],
  ["blueberries", "Blueberries", 57, 0.7, 0.3, 14.5, 2.4, 10, 0, 1, "cup", 148, 370],
  ["potato", "Potato, baked", 93, 2.5, 0.1, 21.2, 2.2, 1.2, 0, 10, "medium potato", 173, 519],
  ["sweet-potato", "Sweet potato, baked", 90, 2, 0.2, 20.7, 3.3, 6.5, 0.1, 36, "medium sweet potato", 114, 456],
  ["brown-rice", "Brown rice, cooked", 123, 2.7, 1, 25.6, 1.6, 0.2, 0.3, 4, "cup", 202, 505],
  ["pasta", "Pasta, cooked", 158, 5.8, 0.9, 30.9, 1.8, 0.6, 0.2, 1, "cup", 140, 420],
  ["quinoa", "Quinoa, cooked", 120, 4.4, 1.9, 21.3, 2.8, 0.9, 0.2, 7, "cup", 185, 463],
  ["corn-tortilla", "Corn tortilla", 218, 5.7, 2.9, 44.6, 6.3, 0.9, 0.5, 45, "tortilla", 24, 144],
  ["flour-tortilla", "Flour tortilla", 306, 8.2, 8, 49.4, 3.5, 3.7, 2.9, 736, "tortilla", 48, 144],
  ["black-beans", "Black beans, cooked", 132, 8.9, 0.5, 23.7, 8.7, 0.3, 0.1, 1, "cup", 172, 344],
  ["chickpeas", "Chickpeas, cooked", 164, 8.9, 2.6, 27.4, 7.6, 4.8, 0.3, 7, "cup", 164, 328],
  ["apple", "Apple", 52, 0.3, 0.2, 13.8, 2.4, 10.4, 0, 1, "medium apple", 182, 364],
  ["orange", "Orange", 47, 0.9, 0.1, 11.8, 2.4, 9.4, 0, 0, "orange", 131, 393],
  ["grapes", "Grapes", 69, 0.7, 0.2, 18.1, 0.9, 15.5, 0.1, 2, "cup", 151, 302],
  ["dates", "Dates, medjool", 277, 1.8, 0.2, 75, 6.7, 66.5, 0, 1, "date", 24, 96],
  ["popcorn", "Popcorn, air-popped", 387, 12.9, 4.5, 77.8, 14.5, 0.9, 0.6, 8, "cup", 8, 64],
  ["almond-butter", "Almond butter", 614, 21, 55.5, 18.8, 10.3, 4.4, 4.2, 7, "tbsp", 16, 48],
  ["avocado", "Avocado", 160, 2, 14.7, 8.5, 6.7, 0.7, 2.1, 7, "avocado", 200, 200],
  ["almonds", "Almonds", 579, 21.2, 49.9, 21.6, 12.5, 4.4, 3.8, 1, null, 0, 60],
  ["walnuts", "Walnuts", 654, 15.2, 65.2, 13.7, 6.7, 2.6, 6.1, 2, null, 0, 60],
  ["chia", "Chia seeds", 486, 16.5, 30.7, 42.1, 34.4, 0, 3.3, 16, "tbsp", 12, 36],
  ["cream-cheese", "Cream cheese", 350, 6.2, 34.4, 5.5, 0, 3.8, 20.2, 314, "tbsp", 14.5, 58],
  ["butter", "Butter, salted", 717, 0.9, 81.1, 0.1, 0, 0.1, 51.4, 643, "tbsp", 14.2, 43],
  ["feta", "Feta cheese", 265, 14.2, 21.5, 3.9, 0, 0, 13.3, 1140, null, 0, 80],
  // USDA SR Legacy non-starchy vegetables and additional fruits (exact values from foods-usda.json).
  ["broccoli", "Broccoli", 34, 2.8, 0.4, 6.6, 2.6, 1.7, 0.1, 33, "cup chopped", 91, 273],
  ["spinach", "Spinach", 23, 2.9, 0.4, 3.6, 2.2, 0.4, 0.1, 79, "cup", 30, 120],
  ["carrots", "Carrots", 41, 0.9, 0.2, 9.6, 2.8, 4.7, 0, 69, "medium carrot", 61, 244],
  ["bell-pepper", "Bell pepper, red", 26, 1, 0.3, 6, 2.1, 4.2, 0.1, 4, "cup chopped", 149, 298],
  ["green-beans", "Green beans", 31, 1.8, 0.2, 7, 2.7, 3.3, 0.1, 6, "cup", 100, 300],
  ["asparagus", "Asparagus", 20, 2.2, 0.1, 3.9, 2.1, 1.9, 0, 2, "cup", 134, 268],
  ["cucumber", "Cucumber", 15, 0.7, 0.1, 3.6, 0.5, 1.7, 0, 2, "half cup slices", 52, 208],
  ["zucchini", "Zucchini", 17, 1.2, 0.3, 3.1, 1, 2.5, 0.1, 8, "cup chopped", 124, 248],
  ["cauliflower", "Cauliflower", 25, 1.9, 0.3, 5, 2, 1.9, 0.1, 30, "cup chopped", 107, 321],
  ["raspberries", "Raspberries", 52, 1.2, 0.7, 11.9, 6.5, 4.4, 0, 1, "cup", 123, 246],
  ["mango", "Mango", 60, 0.8, 0.4, 15, 1.6, 13.7, 0.1, 1, "cup pieces", 165, 248],
];
export const STAPLES = STAPLE_ROWS.map(([id, name, kcal, protein, fat, carbs, fiber, sugar, satFat, sodiumMg]) => ({ id, name, kcal, protein, fat, carbs, fiber, sugar, satFat, sodiumMg }));
/** How a food is counted ("2 eggs"), and the most a swap offers. The starter foods first, then the staples. */
const UNITS = { eggs: ["egg", 50, 300], whey: ["scoop", 31, 62], bread: ["slice", 32, 160], banana: ["medium banana", 118, 236], "peanut-butter": ["tbsp", 16, 48], "olive-oil": ["tbsp", 14, 42], "cheese-cheddar": ["slice", 28, 84],
  "greek-yogurt": ["cup", 245, 490], "kirkland-protein-bar": ["bar", 60, 120], "quest-protein-bar": ["bar", 60, 120], oats: [null, 0, 120], "rice-cooked": [null, 0, 500], lentils: [null, 0, 350],
  ...Object.fromEntries(STAPLE_ROWS.map(r => [r[0], r.slice(10)])) };

export const ROLES = [["protein", "Protein"], ["carbs", "Carbs"], ["fat", "Fat"]];
const KINDS = ["breakfast", "lunch", "dinner", "snack"];
/** How well a food suits breakfast, lunch, dinner and a snack: 3 usual, 2 common, 1 now and then, 0 rarely. */
const FIT = {
  protein: { eggs: "3110", "egg-white": "3100", "greek-yogurt": "3103", "cottage-cheese": "3103", "turkey-sausage": "3010", "canadian-bacon": "3100", whey: "2003", "smoked-salmon": "2211",
    "chicken-breast": "0331", "turkey-breast": "0322", tuna: "0312", "chicken-thigh": "0230", "ground-turkey": "0230", "ground-beef-90": "0230", salmon: "0230", shrimp: "0230", cod: "0130", tilapia: "0130", "pork-tenderloin": "0130", sirloin: "0130",
    tofu: "1220", tempeh: "1220", lentils: "0220", edamame: "0112", "quest-protein-bar": "1003", "kirkland-protein-bar": "1003", mozzarella: "1103", "beef-jerky": "0003" },
  carbs: { oats: "3001", banana: "3103", bread: "3312", bagel: "3101", "english-muffin": "3101", strawberries: "3103", blueberries: "3103", raspberries: "3103", mango: "2103", apple: "2203", orange: "2103", grapes: "1103", dates: "1003", popcorn: "0003",
    "rice-cooked": "0330", "brown-rice": "0330", quinoa: "0330", potato: "1230", "sweet-potato": "1230", pasta: "0230", "corn-tortilla": "1330", "flour-tortilla": "2320", "black-beans": "1220", chickpeas: "0221", lentils: "0220" },
  fat: { "peanut-butter": "3103", "almond-butter": "3103", avocado: "3331", chia: "3001", "cream-cheese": "3101", butter: "2120", walnuts: "2213", almonds: "1213", "cheese-cheddar": "2222", feta: "1320", "olive-oil": "0330" },
};
const CAN = { protein: f => f.protein >= 8 && f.protein * 4 >= f.kcal * 0.25, carbs: f => f.carbs >= 10 && f.carbs * 4 >= f.kcal * 0.5, fat: f => f.fat >= 10 && f.fat * 9 >= f.kcal * 0.5 };

export const swapFoods = (customFoods = []) => [...customFoods, ...FOODS, ...STAPLES];
/** Breakfast, lunch, dinner or snack, from the meal's name, else from its place in the day. */
export function mealKind(meal, settings) {
  const n = String(meal || "").toLowerCase();
  const said = /break|morning/.test(n) ? "breakfast" : /lunch|midday|noon/.test(n) ? "lunch" : /dinner|supper|evening/.test(n) ? "dinner" : /snack|shake|workout/.test(n) ? "snack" : null;
  if (said) return said;
  const usual = mealName(mealNames(settings).findIndex(x => x === meal) + 1).toLowerCase();
  return KINDS.includes(usual) ? usual : "lunch";
}
/** The food behind a plan row or a diary entry, or null when the app does not know it. */
export const foodOf = (row, foods) => foods.find(f => row?.foodId && f.id === row.foodId) || foods.find(f => f.name === row?.name) || null;
/** What a food mostly brings to a meal. */
export function roleOf(food, row = null) {
  if (row?.role === "produce") return "carbs";
  if (row?.role && CAN[row.role]) return row.role;
  if (!food) return null;
  return ["protein", "carbs", "fat"].find(r => FIT[r][food.id]) || ["protein", "carbs", "fat"].find(r => CAN[r](food)) || null;
}
/** Can this diary entry be swapped? Yes for whatever the planner placed, and for any food the app knows the role of. */
export const canSwap = (row, foods) => !!(row?.kcal > 0 && (row.role || roleOf(foodOf(row, foods))));

const half = n => { const w = Math.floor(n), h = n - w >= 0.5; return h ? `${w || ""}½` : `${w}`; };
const many = (unit, n) => (n > 1 && !/^(tbsp|egg whites)$/.test(unit) ? unit.replace(/potato$/, "potatoe").replace(/patty$/, "pattie") + "s" : unit);
/**
 * How much of `food` takes the place of `row`: the same protein when a protein replaces a protein, else the same calories. A protein that
 * is richer than the one it replaces stops at a quarter more calories. Counted foods land on whole or half units.
 */
export function swapAmount(food, row, matchProtein = false) {
  const [unit, each, most] = UNITS[food.id] || [null, 0, 400];
  let g = (row.kcal / food.kcal) * 100;
  if (matchProtein && row.protein >= 5 && food.protein > 0) g = Math.min((row.protein / food.protein) * 100, g * 1.25);
  g = Math.min(g, most || 400);
  if (!unit) return { grams: Math.max(5, Math.round(g / 5) * 5), serving: null };
  const whole = /^(egg|egg white|bar|slice|patty|tortilla|muffin|date)$/.test(unit), step = whole ? 1 : 0.5;
  const n = Math.max(step, Math.round(g / each / step) * step);
  return { grams: Math.round(n * each * 10) / 10, serving: `${half(n)} ${many(unit, n)}` };
}

/**
 * Everything that can take a row's place, best first: [{ food, fit, grams, serving, values }]. `role` is the kind of food wanted
 * (the row's own kind by default). How usual the food is at that meal decides first, then what the player logs at that meal, then
 * how close the calories land. `log` is the diary by day.
 */
export function swapOptions(row, { settings, role = null, foods = swapFoods(), log = {}, others = [], date = null } = {}) {
  if (!(row?.kcal > 0)) return [];
  const meal = row.mealName || (typeof row.meal === "string" ? row.meal : mealName(row.meal)), kind = KINDS.indexOf(mealKind(meal, settings));
  const own = foodOf(row, foods), want = FIT[role] ? role : roleOf(own, row) || "protein", taken = new Set(others.map(o => foodOf(o, foods)?.id).filter(Boolean));
  const eaten = {}; // how often each food was logged at this meal lately
  for (const day of Object.keys(log).sort().slice(-60)) for (const e of log[day] || []) if (e.meal === meal) eaten[e.name] = (eaten[e.name] || 0) + 1;
  const order = Object.keys(FIT[want]), seen = new Set(), out = [];
  for (const food of foods) {
    if (food.id === own?.id || food.name === row.name || seen.has(food.id) || !(food.kcal > 0)) continue;
    const known = FIT[want][food.id];
    if (!known && !(String(food.id).startsWith("custom") && CAN[want](food))) continue;
    if (!checkFood(food, settings, meal, date).ok) continue;
    seen.add(food.id);
    const fit = known ? Number(known[kind]) : 1, { grams, serving } = swapAmount(food, row, want === "protein" && roleOf(own, row) === "protein"), values = scaleFood(food, grams);
    const off = Math.min(1, Math.abs(values.kcal - row.kcal) / row.kcal);
    out.push({ food, fit, grams, serving, values, score: fit * 100 + Math.min(4, eaten[food.name] || 0) * 40 - off * 40 - (known ? order.indexOf(food.id) : order.length) - (taken.has(food.id) ? 50 : 0) });
  }
  return out.sort((a, b) => b.score - a.score || a.food.name.localeCompare(b.food.name));
}
/** The row with another food in it. Its meal, and any mark the diary keeps on it, stay. */
export function swapRow(row, option, role) {
  const { kcal, protein, fat, carbs, fiber, sugar, satFat, sodiumMg, alcohol, ...keep } = row;
  return { ...keep, name: option.food.name, foodId: option.food.id, role, grams: option.grams, serving: option.serving, ...option.values };
}
