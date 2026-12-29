// Copyright (c) 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
// Food search probe: what a player sees for a query, from the same code the Nutrition page runs.
//   node scripts/food-probe.mjs "plant protein" husk "pumpkin pie"     top results for each query
//   node scripts/food-probe.mjs --top 3 --file queries.txt             one query per line
//   node scripts/food-probe.mjs --basics "quinoa"                      the basics alone (the big table not loaded)
//   node scripts/food-probe.mjs --json "kfc"                           machine-readable
// A line reads: [J] junk food, [~] part match only, then the name, calories per 100 g and the first serving.
import { readFileSync } from "node:fs";
const web = new URL("../Web/local-app/", import.meta.url);
const S = await import(new URL("diet-food-search.mjs", web));
const args = process.argv.slice(2);
const take = flag => { const i = args.indexOf(flag); if (i < 0) return null; const [, v] = args.splice(i, 2); return v ?? ""; };
const has = flag => { const i = args.indexOf(flag); if (i < 0) return false; args.splice(i, 1); return true; };
const top = Number(take("--top")) || 6, file = take("--file"), basicsOnly = has("--basics"), json = has("--json");
if (!basicsOnly) S.useFoodTable(JSON.parse(readFileSync(new URL("foods-usda.json", web), "utf8")));
const queries = [...args, ...(file ? readFileSync(file, "utf8").split("\n").map(x => x.trim()).filter(x => x && !x.startsWith("#")) : [])];
const out = [];
for (const q of queries) {
  const r = S.searchFull(q, Math.max(top, 25));
  const foods = r.foods.slice(0, top).map(f => ({ id: f.id, name: f.name, junk: !!f.junk, partial: !!f.partial, kcal: f.per100.kcal, protein: f.per100.protein, fat: f.per100.fat, carbs: f.per100.carbs, serving: f.portions[0] ? `${f.portions[0].label} = ${f.portions[0].grams} g` : "" }));
  out.push({ query: q, count: r.foods.length, corrected: r.corrected, partial: r.partial, foods });
}
if (json) console.log(JSON.stringify(out, null, 1));
else for (const r of out) {
  console.log(`\n"${r.query}"  ${r.count} found${r.corrected ? `  (read as "${r.corrected}")` : ""}${r.partial ? "  PART MATCHES ONLY" : ""}${r.count ? "" : "  NOTHING FOUND"}`);
  for (const f of r.foods) console.log(`  ${f.junk ? "[J]" : "   "}${f.partial ? "[~]" : "   "} ${f.name}  ·  ${f.kcal} kcal  P${f.protein} F${f.fat} C${f.carbs}${f.serving ? `  ·  ${f.serving}` : ""}  <${f.id}>`);
}
if (!queries.length) console.log(`Foods searched: ${S.foodCount()}. Give one or more queries.`);
