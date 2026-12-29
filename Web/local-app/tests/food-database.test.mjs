// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// The food search answers from two tables: Endgame's own everyday basics, and the 12,881 foods of USDA FoodData Central.
// The big table was dropped once (130 foods were left, and "plant protein" and "husk" found nothing); these tests keep it
// in place, shipped, searched in a sensible order, and marked as junk food only where that is clear.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const repo = f => readFileSync(new URL("../../../" + f, import.meta.url), "utf8");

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
const F = await import("../foods-simple.mjs");
const S = await import("../diet-food-search.mjs");
const J = await import("../food-junk.mjs");
const V = await import("../views-nutrition.mjs");
const dates = await import("../diet-dates.mjs");
const { ui, store, actions } = core;

const DATA = JSON.parse(read("foods-usda.json"));
const at = Object.fromEntries(DATA.fields.map((f, i) => [f, i]));
const withBig = () => assert.equal(S.useFoodTable(DATA), true);
const names = (q, n = 6) => S.searchFull(q, 25).foods.slice(0, n).map(f => f.name);
const ids = (q, n = 6) => S.searchFull(q, 25).foods.slice(0, n).map(f => String(f.id));
const first = q => S.searchFull(q, 25).foods[0];
const usda = name => { const row = DATA.foods.find(r => r[at.name] === name); assert.ok(row, `the table has "${name}"`); return S.toBigFood(row, DATA.fields); };
const junk = name => { const row = DATA.foods.find(r => r[at.name] === name); assert.ok(row, `the table has "${name}"`); return J.junkRule(Object.fromEntries(DATA.fields.map((f, i) => [f, row[i]]))); };

test("the big table is in the app: over 12,000 well-formed foods", () => {
  assert.ok(DATA.foods.length >= 12000, `${DATA.foods.length} foods`);
  assert.deepEqual(DATA.fields, ["id", "name", "kcal", "protein", "fat", "carbs", "fiber", "sugar", "satFat", "sodiumMg", "alcohol", "portions", "common"]);
  assert.match(DATA.source, /USDA FoodData Central/);
  const seen = new Set();
  for (const row of DATA.foods) {
    assert.equal(row.length, DATA.fields.length);
    assert.ok(Number.isInteger(row[at.id]) && !seen.has(row[at.id]), `id ${row[at.id]} is a whole number, used once`);
    seen.add(row[at.id]);
    assert.ok(typeof row[at.name] === "string" && row[at.name].length > 1);
    for (const k of ["kcal", "protein", "fat", "carbs"]) assert.ok(Number.isFinite(row[at[k]]) && row[at[k]] >= 0, `${row[at.name]}: ${k}`);
    assert.ok(row[at.kcal] <= 910, `${row[at.name]}: ${row[at.kcal]} kcal per 100 g`);
    assert.ok(Array.isArray(row[at.portions]));
    for (const p of row[at.portions]) assert.ok(typeof p[0] === "string" && p[1] > 0, `${row[at.name]}: portion ${p}`);
  }
});

test("the table ships: the build copies it, the app saves it for offline, and the page credits it", () => {
  const build = repo("scripts/build-web.mjs"), sw = read("sw.js");
  for (const f of ["foods-usda.json", "food-junk.mjs", "foods-simple.mjs", "diet-food-search.mjs"]) {
    assert.ok(build.includes(`"${f}"`), `scripts/build-web.mjs copies ${f}`);
    assert.ok(sw.includes(`'${f}'`), `sw.js saves ${f}`);
  }
  assert.match(read("views-nutrition.mjs"), /Food values: USDA FoodData Central and Endgame's own table of everyday foods\./);
  assert.match(read("diet-food-search.mjs"), /foods-usda\.json/);
});

test("without the big table the basics still answer, and say they are all there is", async () => {
  S.dropFoodTable();
  assert.equal(S.genericLoaded(), false);
  assert.equal(await S.loadGeneric(), false, "no file to fetch under Node: the load reports it");
  assert.equal(S.genericFailed(), true);
  assert.equal(first("chicken breast").id, "chicken-breast");
  assert.equal(first("plant protein").id, "plant-protein", "the pantry foods need no download");
  assert.ok(S.foodCount() < 400);
  withBig();
  assert.equal(S.genericLoaded(), true);
  assert.equal(S.genericFailed(), false);
  assert.ok(S.foodCount() > 12000);
});

test("what the owner typed: plant protein and husk find food", () => {
  withBig();
  assert.equal(first("plant protein").id, "plant-protein");
  assert.equal(first("plant protein").junk, false);
  assert.equal(first("husk").id, "psyllium-husk");
  assert.equal(first("psyllium").id, "psyllium-husk");
  assert.equal(S.searchFull("husk").corrected, null, "husk is a word of the table now, not a misspelling of hush");
  for (const [q, id] of [["pea protein", "plant-protein"], ["vegan protein powder", "plant-protein"], ["creatine", "creatine"], ["collagen", "collagen-peptides"], ["casein", "casein-protein"], ["metamucil", "psyllium-husk"], ["kirkland protein bar", "kirkland-protein-bar"]]) {
    assert.equal(first(q)?.id, id, `"${q}" finds ${id}`);
  }
});

test("pantry foods are searchable but never planned or suggested", () => {
  assert.ok(F.PANTRY_FOODS.length >= 11);
  const basicIds = new Set(F.SIMPLE_FOODS.map(f => f.id));
  for (const f of F.PANTRY_FOODS) {
    assert.ok(!basicIds.has(f.id), `${f.id} is not in the planner's list`);
    assert.equal(F.SIMPLE_BY_ID.get(f.id), f, `${f.id} resolves by id for the diary and the score`);
    assert.ok(f.portions?.[0]?.grams > 0, `${f.id} has a serving`);
    // Energy agrees with the macros, counting fiber at 2 kcal a gram.
    const p = f, calc = 4 * p.protein + 4 * Math.max(0, p.carbs - (p.fiber || 0)) + 2 * (p.fiber || 0) + 9 * p.fat + 7 * (p.alcohol || 0);
    assert.ok(Math.abs(calc - p.kcal) <= Math.max(25, p.kcal * 0.12), `${f.id}: ${p.kcal} kcal against ${Math.round(calc)} from its macros`);
    assert.ok(p.protein + p.fat + p.carbs <= 100.5, `${f.id}: macros fit in 100 g`);
    assert.ok((p.fiber || 0) <= p.carbs + 0.01 && (p.sugar || 0) <= p.carbs + 0.01 && (p.satFat || 0) <= p.fat + 0.01, `${f.id}: parts fit their wholes`);
  }
  const ids = new Set(); for (const f of F.SEARCH_FOODS) { assert.ok(!ids.has(f.id), `${f.id} is used once`); ids.add(f.id); }
  assert.ok(!N.FOODS.some(f => f.id === "creatine" || f.id === "psyllium-husk"), "the meal planner's foods hold no supplements");
});

test("order: the basics a query names, then the big table, then basics matched by an alias", () => {
  withBig();
  assert.deepEqual(names("pumpkin pie", 3).slice(0, 2).every(n => /pumpkin pie/i.test(n)), true, "both of our own pumpkin pies lead");
  assert.ok(names("pumpkin pie", 6).includes("Pie, pumpkin"), "the USDA pie follows");
  assert.ok(ids("quinoa", 3).every(id => id.startsWith("usda:")), "a food only the big table has is not buried under an alias match");
  assert.match(names("quinoa", 1)[0], /quinoa/i);
  assert.ok(ids("kfc", 3).every(id => id.startsWith("usda:")), "chain foods come from the big table");
  assert.equal(first("banana").id, "banana");
  assert.ok(!names("banana", 8).some(n => /ice cream/i.test(n)), "an alias only counts when the whole query is that alias (banana split)");
  assert.ok(!names("coke", 6).some(n => /cocktail/i.test(n)), "rum and coke does not answer coke");
  assert.equal(first("ham").name, "Ham", "a food whose whole name is the query leads its longer cousins");
  assert.equal(first("chicken breast").id, "chicken-breast", "the curated basic leads its USDA duplicates");
  assert.deepEqual(ids("protein powder", 3), ["whey", "plant-protein", "casein-protein"], "the usual powder leads, the other two follow");
  assert.ok(ids("apple juice", 3).every(id => id.startsWith("usda:")), "an alias that shares a word with another food's name does not lead (orange juice for apple juice)");
  for (const q of ["almond milk", "oat milk", "tofu", "lentils", "salmon", "avocado", "cottage cheese", "greek yogurt", "hummus", "tortilla", "oatmeal", "peanut butter", "sweet potato", "black beans"]) {
    const r = S.searchFull(q, 25);
    assert.ok(r.foods.length > 0 && !r.partial, `"${q}" finds whole matches`);
  }
});

test("a plain word finds the plain food: whole names lead, plurals match, a stem is not a prefix", () => {
  withBig();
  assert.equal(first("olives").name, "Olives", "the food named so leads the oil that holds the word");
  assert.match(first("peanuts").name, /^Peanuts/, "peanuts before peanut butter");
  assert.equal(first("nachos").name, "Nachos", "a word in another food's qualifier does not lead (processed cheese, nacho)");
  assert.equal(first("egg").id, "eggs", "singular finds the plural basic, ahead of its fast-food twin");
  assert.equal(first("eggs").id, "eggs");
  assert.equal(first("blueberry").id, "blueberries", "berry and berries are one word");
  assert.equal(first("strawberry").name, "Strawberries");
  assert.match(first("roasted potatoes").name, /^Potato, roasted/, "potato and potatoes are one word");
  assert.ok(names("peas", 8).every(n => /\bpeas?\b/i.test(n) || /vegetables/i.test(n)), `peas finds peas, not peach, pear or peanut: ${names("peas", 8).join(" | ")}`);
  assert.ok(!names("frozen peas", 8).some(n => /peach/i.test(n)));
  assert.match(first("bbq chicken").name, /barbecue chicken/i, "bbq reads as barbecue");
  assert.equal(first("oreos").id, "cookies-junk", "a brand the basics know leads rows that only mention it");
  assert.equal(first("lays").id, "popcorn-junk");
  assert.match(first("quinoa").name, /^Quinoa/, "the food itself leads the basic it was once filed under");
  assert.deepEqual(ids("fettuccine", 2).sort(), ["pasta", "pasta-junk"], "a word inside a longer phrase still answers when nothing else does");
});

test("the drink leads its powder, and a list of part matches is not led by a fast-food twin", () => {
  withBig();
  assert.ok(names("lemonade", 3).every(n => !/concentrate|powder/i.test(n)), `lemonade is the drink first: ${names("lemonade", 3).join(" | ")}`);
  assert.ok(names("protein powder", 3).every(n => /powder/i.test(n)), "a powder asked for by name is not pushed down");
  const tikka = S.searchFull("chicken tikka masala", 25);
  assert.equal(tikka.partial, false);
  assert.equal(tikka.foods[0].id, "chicken-tikka-masala", "the dish itself answers");
  assert.equal(tikka.foods[0].junk, true, "restaurant-made, so it counts in the day score");
});

test("an unknown brand is not rewritten into another food; a slip of the keys still is", () => {
  withBig();
  for (const q of ["huel", "bang", "swerve", "zoodles", "nigiri", "barbacoa"]) {
    const r = S.searchFull(q, 25);
    assert.equal(r.corrected, null, `"${q}" is not read as another word`);
  }
  for (const [typed, read] of [["bananna", "banana"], ["brocoli", "broccoli"], ["chiken wings", "chicken wings"], ["mlik", "milk"], ["yogert", "yogurt"], ["avacado", "avocado"]]) {
    assert.equal(S.searchFull(typed, 25).corrected, read, `"${typed}" reads as "${read}"`);
  }
  assert.equal(S.fixSpelling(["larabar"], new Map([["malabar", 3]])), null, "a slip keeps the first letter");
  assert.equal(S.fixSpelling(["huel"], new Map([["heel", 3]])), null, "a four-letter word is only fixed when two letters are swapped");
  assert.deepEqual(S.fixSpelling(["mlik"], new Map([["milk", 3]])), ["milk"]);
});

test("a query no food holds whole gives part matches, flagged, and a misspelling is said out loud", () => {
  withBig();
  const part = S.searchFull("bagel with cream cheese and lox", 25);
  assert.equal(part.partial, true);
  assert.ok(part.foods.length > 0 && part.foods.every(f => f.partial === true));
  const fixed = S.searchFull("brocoli", 25);
  assert.equal(fixed.corrected, "broccoli");
  assert.match(fixed.foods[0].name, /broccoli/i);
  assert.deepEqual(S.searchFull("", 25), { foods: [], corrected: null, partial: false });
  assert.deepEqual(S.searchFull("zzzzqqqq", 25).foods, []);
});

test("junk food in the big table is marked by clear rules only", () => {
  for (const [name, rule] of [["Beverages, carbonated, cola, regular", "drink"], ["Alcoholic beverage, beer, light", "alcohol"], ["Pork, cured, bacon, pre-sliced, cooked, pan-fried", "meat"],
    ["Snacks, potato chips, plain, salted", "snack"], ["Candies, milk chocolate", "sweet"], ["Fast foods, cheeseburger; single, large patty; plain", "restaurant"], ["Orange juice, 100%", "drink"]]) {
    const r = junk(name);
    assert.equal(r.junk, true, `${name} is junk`);
    assert.equal(r.why, rule, `${name}: ${r.why}`);
  }
  for (const name of ["Egg, whole, cooked, fried", "Popcorn, air-popped", "Turkey, retail parts, breast, meat only, cooked, roasted", "Milk, whole, 3.25% milkfat, with added vitamin D",
    "Banana", "Olive oil", "Honey", "Rice, brown, cooked", "Almonds", "Beverages, coffee, brewed, breakfast blend", "Yogurt, plain, whole milk",
    "Beverages, carbonated, low calorie, cola or pepper-type, with aspartame, contains caffeine", "Cocoa, dry powder, unsweetened"]) {
    assert.equal(junk(name).junk, false, `${name} is not junk (${junk(name).why})`);
  }
  assert.equal(J.junkRule({ name: "Babyfood, dessert, banana pudding, strained", kcal: 68, sugar: 9 }).junk, false, "baby food is never junk food");
  assert.equal(J.junkRule({ name: "Protein powder, chocolate cookie flavor", kcal: 380, sugar: 6 }).junk, false, "nor a protein powder, whatever its flavor");
  const marked = DATA.foods.filter(r => J.isJunkByRule(Object.fromEntries(DATA.fields.map((f, i) => [f, r[i]])))).length;
  assert.ok(marked > 2500 && marked < 4500, `${marked} of ${DATA.foods.length} foods marked junk`);
});

test("a food of the big table reads like the others: id, source, a real serving first, junk mark", () => {
  const cola = usda("Beverages, carbonated, cola, regular");
  assert.match(cola.id, /^usda:\d+$/);
  assert.equal(cola.source, "usda");
  assert.equal(cola.junk, true);
  assert.equal(cola.basicId, null);
  assert.ok(cola.per100.kcal > 30 && cola.per100.kcal < 50);
  assert.deepEqual(S.servingFirst([{ label: "1 fl oz", grams: 30.8 }, { label: "1 can (12 fl oz)", grams: 370 }]).map(p => p.label), ["1 can (12 fl oz)", "1 fl oz"], "a can leads the fluid ounce");
  assert.deepEqual(S.servingFirst([{ label: "1 cup", grams: 240 }]).map(p => p.label), ["1 cup"]);
  assert.deepEqual(S.servingFirst([]), []);
});

test("junk from the big table costs the day score by its own serving size", () => {
  const targets = { kcal: 2400, protein: 160, fat: 80, carbs: 260 };
  const entry = (grams, extra) => ({ meal: "Lunch", name: "Cola", grams, kcal: grams * 0.4, protein: 0, fat: 0, carbs: grams * 0.1, foodId: "usda:1", junk: true, ...extra });
  const one = F.nutritionScoreDay([entry(370, { servingG: 370 })], targets, new Map(), { final: false });
  const byHundred = F.nutritionScoreDay([entry(370, {})], targets, new Map(), { final: false });
  assert.equal(one.junkServings, 1, "one can is one serving");
  assert.ok(byHundred.junkServings > one.junkServings, "without a serving size the fallback is 100 g a serving");
});

function player() {
  store.players = [{ id: "p1", name: "Probe" }]; store.currentPlayerId = "p1";
  const t = L.training(store, "p1"), g = L.game(store, "p1");
  g.units = "lb";
  t.profile = { ...(t.profile || {}), weight: 180, height: 70, age: 34 };
  t.programming = { priorities: ["muscle"], sex: "male", age: 34, trainingYears: 3, daysPerWeek: 4, sessionLength: 60 };
  ui.nutrition = null; ui.nutritionQuery = ""; ui.nutritionSearch = null; ui.nutritionFound = null; ui.nutritionPlan = []; ui.nutritionAuto = null; ui.pdImportTried = true; ui.user = null;
  mem.set("endgamefitness.nutrition.v1.p1", JSON.stringify({ v: 2, settings: N.defaultNutritionSettings(), log: {}, weights: [], wearable: [], customFoods: [], savedMeals: [], sleep: [], daily: {}, health: { answeredAt: "2026-12-10T00:00:00.000Z", conditions: [] }, plan: {}, body: [] }));
}
const text = html => String(html || "").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const diary = () => JSON.parse(mem.get("endgamefitness.nutrition.v1.p1")).log[dates.dayKey(new Date())] || [];
async function search(q) { Object.assign(fields, { nutQuery: q, nutMeal: "Lunch", nutGrams: "", nutUnit: "serving" }); await actions.nutSearch(); return ui.nutritionFound || []; }

test("on the Nutrition page: typing plant protein or husk lists the food, and it logs", async () => {
  withBig(); player();
  const found = await search("plant protein");
  assert.equal(found[0].id, "plant-protein");
  const page = text(V.nutritionView());
  assert.match(page, /Plant protein powder/);
  assert.doesNotMatch(page, /No food matches/);
  actions.nutLog({ dataset: { id: "plant-protein" } });
  assert.equal(diary().length, 1);
  assert.equal(diary()[0].foodId, "plant-protein");
  assert.ok(diary()[0].protein > 15, "a scoop of protein powder");
  assert.equal((await search("husk"))[0].id, "psyllium-husk");
  assert.match(text(V.nutritionView()), /Psyllium husk/);
});

test("on the Nutrition page: a USDA food lists with its source, logs, and a junk one carries its serving size", async () => {
  withBig(); player();
  const found = await search("quinoa");
  assert.ok(String(found[0].id).startsWith("usda:"));
  assert.match(V.nutritionView(), />USDA</, "the row is labeled USDA");
  const cola = (await search("cola")).find(f => String(f.id).startsWith("usda:") && f.junk);
  assert.ok(cola, "a USDA cola is listed and marked junk");
  actions.nutLog({ dataset: { id: String(cola.id) } });
  const e = diary().at(-1);
  assert.equal(e.junk, true);
  assert.ok(e.servingG > 0, "the serving size rides on the entry for the score");
});

test("on the Nutrition page: the wording for a corrected, a part-matched and an unknown search", async () => {
  withBig(); player();
  await search("brocoli");
  assert.match(text(V.nutritionView()), /No food is called "brocoli"\. Showing "broccoli"\./);
  await search("bagel with cream cheese and lox");
  assert.match(text(V.nutritionView()), /No food matches all of "bagel with cream cheese and lox"\. These match part of it:/);
  await search("zzzzqqqq");
  assert.match(text(V.nutritionView()), /No food matches "zzzzqqqq"\. Add it as your own food below\./);
});

test("a banned food of the big table keeps its name after the search is gone", async () => {
  withBig(); player();
  const cola = (await search("cola")).find(f => String(f.id).startsWith("usda:"));
  actions.nutBan({ dataset: { id: String(cola.id) } });
  const s = JSON.parse(mem.get("endgamefitness.nutrition.v1.p1")).settings;
  assert.ok(s.bannedFoodIds.includes(String(cola.id)));
  assert.equal(s.bannedFoodNames[String(cola.id)], cola.name);
  ui.nutritionFound = null; ui.nutritionSearch = null; ui.nutritionQuery = "";
  assert.ok(text(V.nutritionSheets({ name: "nutSettings", g: "foods" })).includes(cola.name.split(",")[0]), "the banned list still names it");
  actions.nutUnban({ dataset: { id: String(cola.id) } });
  assert.equal(JSON.parse(mem.get("endgamefitness.nutrition.v1.p1")).settings.bannedFoodNames[String(cola.id)], undefined);
});
