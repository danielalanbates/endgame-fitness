// nutrition-units-dedup.test.mjs — unit-of-measure selectors (top + per-row) and dataset-ranked food consolidation.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { datasetTier, foodGroupKey, consolidateFoods } from "../diet-food-search.mjs";
import { NUT_UNITS, unitOptionsFor, resolveFoodMeasure, convertUnitAmount } from "../views-nutrition.mjs";

const src = f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("datasetTier ranks Custom > the basics > SR Legacy > Foundation > FNDDS Survey", () => {
  assert.deepEqual(datasetTier({ id: "custom-123", source: "custom" }), { id: "custom", label: "Custom", rank: 4 });
  assert.deepEqual(datasetTier({ id: "usda:173944", source: "usda" }), { id: "sr", label: "SR Legacy", rank: 3 });
  assert.deepEqual(datasetTier({ id: "usda:2346411", source: "usda" }), { id: "foundation", label: "Foundation", rank: 2 });
  assert.deepEqual(datasetTier({ id: "chicken-breast", source: "starter" }), { id: "curated", label: "Curated", rank: 3.5 });
  assert.ok(datasetTier("chicken-breast").rank > datasetTier("usda:173944").rank, "a basic keeps its place when the big table has the same food");
  assert.deepEqual(datasetTier({ id: "usda:2709224", source: "usda" }), { id: "survey", label: "Survey", rank: 1 });
  assert.ok(datasetTier("custom-1").rank > datasetTier("usda:173944").rank);
  assert.ok(datasetTier("usda:173944").rank > datasetTier("usda:2346411").rank);
  assert.ok(datasetTier("usda:2346411").rank > datasetTier("usda:2709224").rank);
});

test("foodGroupKey normalizes word order, notes and raw/plain qualifiers without losing cooking method", () => {
  assert.equal(foodGroupKey("Banana"), foodGroupKey("Banana, raw"));
  assert.equal(foodGroupKey("Almond oil"), foodGroupKey("Oil, almond"));
  assert.equal(foodGroupKey("Bread, French or Vienna"), foodGroupKey("Bread, french or vienna (includes sourdough)"));
  assert.equal(foodGroupKey("Eggs, whole (1 large = 50 g)"), foodGroupKey("Egg, whole"));
  assert.notEqual(foodGroupKey("Chicken breast, cooked"), foodGroupKey("Chicken breast, fried"));
  assert.notEqual(foodGroupKey("Apricots, canned, heavy syrup pack"), foodGroupKey("Apricots, canned, water pack"));
});

test("consolidateFoods picks SR Legacy Banana over Survey Banana, raw, keeps winner macros, and merges compatible portions", () => {
  const sr = {
    id: "usda:173944", name: "Banana", source: "usda", common: true,
    per100: { kcal: 89, protein: 1.1, fat: 0.3, carbs: 22.8, fiber: 2.6 },
    portions: [{ label: "1 medium banana", grams: 118 }],
  };
  const survey = {
    id: "usda:2709224", name: "Banana, raw", source: "usda", common: false,
    per100: { kcal: 97, protein: 0.7, fat: 0.3, carbs: 23, fiber: 1.7 },
    portions: [{ label: "1 medium banana", grams: 115 }, { label: "1 large banana", grams: 136 }],
  };
  const out = consolidateFoods([survey, sr]);
  assert.equal(out.length, 1);
  assert.equal(out[0].id, "usda:173944");
  assert.equal(out[0].datasetLabel, "SR Legacy");
  assert.equal(out[0].mergedCount, 2);
  assert.deepEqual(out[0].per100, sr.per100, "winner nutrients are never averaged or overwritten");
  assert.deepEqual(out[0].portions.map(p => p.label), ["1 medium banana", "1 large banana"], "dedupes matching label and adds unique compatible portion");
  assert.equal(survey.portions.length, 2, "input objects are not mutated");
  assert.equal(sr.portions.length, 1, "winner input is not mutated");
});

test("consolidateFoods keeps incompatible kcal foods separate (e.g. ground beef cooked vs raw)", () => {
  const cooked = { id: "usda:2705854", name: "Beef, ground", source: "usda", per100: { kcal: 261, protein: 25, fat: 17, carbs: 0 }, portions: [] };
  const raw = { id: "usda:2705853", name: "Beef, ground, raw", source: "usda", per100: { kcal: 213, protein: 18, fat: 15, carbs: 0 }, portions: [] };
  const out = consolidateFoods([cooked, raw]);
  assert.equal(out.length, 2, "18.4% kcal difference stays separate so cooked and raw macros never mix");
});

test("consolidateFoods keeps unique Foundation entries intact (zero good data lost)", () => {
  const fd = { id: "usda:2346411", name: "Blueberries, wild, foundation", source: "usda", per100: { kcal: 57, protein: 0.7, fat: 0.3, carbs: 14.5 }, portions: [] };
  const out = consolidateFoods([fd]);
  assert.equal(out.length, 1);
  assert.equal(out[0].datasetLabel, "Foundation");
  assert.equal(out[0].mergedCount, 1);
});

test("consolidateFoods merges a basic and its SR Legacy twin preferring Custom > the basic > SR Legacy", () => {
  const starter = { id: "chicken-breast", name: "Chicken breast, cooked", source: "starter", kcal: 165, protein: 31, fat: 3.6, carbs: 0, portions: [] };
  const sr = { id: "usda:171477", name: "Chicken breast, cooked", source: "usda", common: true, kcal: 165, protein: 31, fat: 3.6, carbs: 0, portions: [{ label: "1 breast", grams: 172 }] };
  const custom = { id: "custom-1", name: "Chicken breast, cooked", source: "custom", kcal: 160, protein: 30, fat: 3, carbs: 0, portions: [{ label: "1 pack", grams: 140 }] };
  const kept = consolidateFoods([starter, sr]);
  assert.equal(kept.length, 1, "one row for one food");
  assert.equal(kept[0].id, "chicken-breast", "the basic keeps its name, numbers and id");
  assert.deepEqual(kept[0].portions, [{ label: "1 breast", grams: 172 }], "and gains the big table's portions");
  assert.equal(consolidateFoods([starter, sr, custom])[0].id, "custom-1");
});

test("food unit options and conversions cover top and per-row units accurately", () => {
  const ids = NUT_UNITS.map(u => u.id);
  for (const need of ["serving", "g", "oz", "lb", "ml", "floz", "cup", "tbsp", "tsp"]) assert.ok(ids.includes(need), need);

  const banana = { id: "usda:173944", name: "Banana", kcal: 89, protein: 1.1, fat: 0.3, carbs: 23, portions: [{ label: "1 medium banana", grams: 118 }, { label: "1 cup, sliced", grams: 150 }] };
  const opts = unitOptionsFor(banana);
  assert.equal(opts[0].value, "p:0");
  assert.equal(opts[0].label, "1 medium banana");
  assert.equal(opts[1].label, "1 cup, sliced");
  assert.ok(opts.some(o => o.value === "oz"));

  const def = resolveFoodMeasure(banana, { qty: 0, unit: "serving" });
  assert.equal(def.grams, 118);
  assert.equal(def.label, "1 medium banana");
  assert.equal(def.unitValue, "p:0");

  const oz4 = resolveFoodMeasure(banana, { qty: 4, unit: "oz" });
  assert.equal(oz4.grams, 113.4);
  assert.equal(oz4.label, "4 oz");

  const twoCups = resolveFoodMeasure(banana, { qty: 2, unit: "p:1" });
  assert.equal(twoCups.grams, 300);
  assert.equal(twoCups.label, "2 × 1 cup, sliced");

  const tbsp2 = resolveFoodMeasure(banana, { qty: 2, unit: "tbsp" });
  assert.equal(tbsp2.grams, 30);
  assert.equal(tbsp2.label, "2 tbsp");

  const conv = convertUnitAmount(1, "lb", "oz");
  assert.ok(Math.abs(conv - 16) < 0.05, `1 lb -> ${conv} oz`);
  assert.equal(convertUnitAmount(2, "serving", "oz"), null);
});

test("views-nutrition renders no top serving box, one unit picker per row, and dataset badge", () => {
  const v = src("views-nutrition.mjs");
  assert.doesNotMatch(v, /name="nutGrams"|name="nutUnit"|nut-top-qty/, "the serving box beside search is gone: each row carries its own");
  assert.match(v, /class="nut-row-qty"/);
  assert.match(v, /data-change="nutRowAmt"/);
  assert.match(v, /data-change="nutRowUnit"/);
  assert.match(v, /nut-ds-badge/);
  assert.match(v, /consolidateFoods\(\[\.\.\.own, \.\.\.tables\]\)/, "the player's own foods merge with the basics and the big table");
  assert.doesNotMatch(v, /nut-table">\$\{tableHead\("Search result"/, "search results use a dedicated single-control row layout");
  assert.doesNotMatch(v, /nut-row-ban/, "no Ban/Unban buttons on search rows: banning lives in Settings");
  assert.doesNotMatch(v, /blocked, \$\{esc\(check\.blockedBy\)\}\$\{check\.bannedFood \? ` <button/, "blocked lines point at Settings instead of an inline Unban");
  assert.match(v, /data-act="nutBanFind"/, "banning starts from Settings: find the food there");
  assert.match(v, /name="nutBanQuery"/, "Settings has a food-to-ban finder");
  assert.match(v, /Loading food database/);
  assert.match(v, /Could not load the food database/);
  assert.match(v, /Food values: USDA FoodData Central and Endgame's own table of everyday foods\./, "the page says where its food values come from");
  assert.match(src("sw.js"), /'foods-usda\.json'/, "the service worker saves the big food table for offline search");
});

test("cookies and plurals resolve cleanly from the basics alone", async () => {
  const dfs = await import("../diet-food-search.mjs");
  await dfs.loadGeneric(); // the big table cannot be fetched under Node: the basics answer without it
  const hits = dfs.searchGeneric("cookies", 10).map(f => f.id);
  assert.ok(hits.includes("cookies-junk"), "finds the store-bought twin");
  assert.ok(hits.includes("cookies"), "the plain cookie rides along");
  assert.ok(dfs.searchGeneric("cookie", 10).some(f => /cookie/i.test(f.name)), "singular matches too");
  assert.ok(dfs.searchGeneric("oreos", 5).some(f => f.id === "cookies-junk"), "brand names land on the junk twin");
});
