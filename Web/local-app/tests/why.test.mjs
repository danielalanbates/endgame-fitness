// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// In-depth coaching: every movement of a built program and every food of a planned day has a reason, in plain words, and only when the player asked for it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as PG from "../program-generator.mjs";
import * as N from "../nutrition.mjs";
import * as WHY from "../why.mjs";

const src = f => readFileSync(new URL(f, import.meta.url), "utf8");
const plain = s => !/undefined|NaN|null|\[object|\.\.|  /.test(s) && /[.]$/.test(s) && s.length >= 20 && s.length <= 260;

test("every movement of a built program has a reason that reads as a sentence", () => {
  let n = 0;
  for (const equipment of ["Full Gym", "Home Gym", "Bodyweight"]) for (const top of PG.PRIORITY_IDS) for (const age of [15, 30, 62]) {
    const p = PG.generateProgram({ ...PG.defaultAnswers(), priorities: [top, ...PG.PRIORITY_IDS.filter(x => x !== top)], equipment, age, daysPerWeek: 4, sessionsPerDay: 2, trainingYears: 3, injuries: age === 62 ? ["Knee"] : [] });
    p.days.forEach((d, di) => d.items.forEach((it, i) => {
      const why = WHY.movementWhy(WHY.itemFor(p, di, { name: it.name, kind: it.kind }, i), { program: p, day: d });
      assert.ok(plain(why), `${equipment} ${top} ${age}: ${it.kind} "${it.name}" → "${why}"`); n++;
    }));
  }
  assert.ok(n > 1500, `${n} movements read`);
});

test("the reason names what the lift is for, the age rule that shaped it, and the player's own ranking", () => {
  const build = more => PG.generateProgram({ ...PG.defaultAnswers(), equipment: "Full Gym", daysPerWeek: 4, trainingYears: 3, ...more });
  const whys = p => p.days.flatMap((d, di) => d.items.map((it, i) => [it, WHY.movementWhy(WHY.itemFor(p, di, it, i), { program: p, day: d })]));
  const adult = whys(build({ priorities: ["strength", "muscle"], age: 30 }));
  assert.ok(adult.some(([it, w]) => it.essential && /^Today's main (push|pull|leg) lift, for your /.test(w)), "the main lift is named as the main lift");
  assert.ok(adult.some(([it, w]) => it.kind === "lift" && /builds strength fastest/.test(w)), "low reps are explained on a strength program");
  const older = whys(build({ priorities: ["muscle"], age: 62 }));
  assert.ok(older.some(([, w]) => /from 55, every lift stays at 8 reps or more/.test(w)));
  assert.ok(!older.some(([, w]) => /builds strength fastest/.test(w)));
  const young = whys(build({ priorities: ["muscle"], age: 15 }));
  assert.ok(young.some(([, w]) => /under 18, lifts with weight on them stay at 8 reps or more/.test(w)));
  const grow = whys(build({ priorities: ["muscle"], age: 30 }));
  assert.ok(grow.some(([it, w]) => !it.essential && /It brings your [a-z]+ to \d+ sets this week\./.test(w)), "an accessory says what it adds up to");
  assert.ok(grow.some(([, w]) => /Without it your (chest|back|core) would fall under the least it needs in a week\./.test(w) || /Without it your [a-z]+ would fall under the least they need in a week\./.test(w)), "a lift that holds a weekly minimum says so");
  // A movement the player added or swapped in has no program item: only a true note is shown, never an invented reason.
  assert.equal(WHY.movementWhy(null), "");
  assert.equal(WHY.movementWhy(null, { note: "Your substitute for Back Squats today." }), "Your substitute for Back Squats today.");
  assert.equal(WHY.itemFor(build({}), 0, { name: "Not A Lift In Any Program" }), null);
  assert.match(WHY.movementWhy(adult[0][0], { note: "One set fewer while the pain settles." }), /^One set fewer while the pain settles\. /);
});

test("every food of a planned day has a reason with its own numbers", () => {
  const targets = { kcal: 2400, proteinG: 170, fatG: 75, carbsG: 260 };
  for (const dietStyle of ["standard", "lowCarb", "vegetarian"]) {
    const settings = { ...N.defaultNutritionSettings(), dietStyle }, rows = N.planDay(targets, settings);
    assert.ok(rows.length >= 6, dietStyle);
    for (const r of rows) { const why = WHY.foodWhy(r, { rows, targets, settings }); assert.ok(plain(why), `${dietStyle}: ${r.name} → "${why}"`); }
    const protein = rows.find(r => r.role === "protein");
    assert.match(WHY.foodWhy(protein, { rows, targets, settings }), new RegExp(`The protein of this meal: ${Math.round(protein.protein)} g toward your 170 g for the day\\.`));
  }
  const low = N.planDay(targets, { ...N.defaultNutritionSettings(), dietStyle: "lowCarb" }).find(r => r.role === "carbs");
  if (low) assert.match(WHY.foodWhy(low, { settings: { dietStyle: "lowCarb" } }), /kept low for the way you eat/);
  assert.match(WHY.foodWhy({ name: "Olive oil", fat: 10, kcal: 90 }, { rows: [{ meal: 1, fat: 10 }] }), /^Added /);
  assert.equal(WHY.foodWhy(null), "");
});

test("the reasons show only when In-depth coaching is switched on in Settings, and the module ships with the app", () => {
  const app = src("../app.mjs"), train = src("../views-train.mjs"), food = src("../views-nutrition.mjs");
  assert.match(app, /<h3>Coaching<\/h3><label class="toggle"><span>In-depth coaching<\/span><input type="checkbox" name="deepCoaching" \$\{s\.deepCoaching \? "checked" : ""\} data-change="setting">/);
  assert.match(train, /const deepCoaching = \(\) => !!T\(\)\.settings\?\.deepCoaching;/);
  assert.equal(train.match(/\$\{deepCoaching\(\) \? whyLine\(whyText\(e, /g)?.length, 2, "above each exercise card in a running workout, the one-line warm-up cards included");
  assert.match(train, /\$\{deep \? whyLine\(whyText\(p, e\.w\.dayIndex, idx, /, "above each movement in the day's plan");
  assert.match(train, /\$\{deep \? whyLine\(\{ \.\.\.whyText\(p, e\.w\.dayIndex, wi\), fit: "" \}\) : ""\}/, "above each warm-up drill, with the reason for the warm-up once at the top");
  assert.match(train, /coachingFor\(ex,/, "the lines come from coachingFor");
  assert.match(train, /"fit", "why"/, "the card carries why-for-you and why, never the tempo sentence (the speed chip says it)");
  assert.match(food, /T\(\)\.settings\?\.deepCoaching \? m => foodWhy\(m, /, "above each food in the meal plan");
  assert.match(food, /<tr class="why-row"><td colspan="\$\{columns\(settings\)\.length \+ 3\}"><span class="why-line">/, "on a row of its own, the width of the table");
  assert.match(src("../../../scripts/build-web.mjs"), /"why\.mjs"/); assert.match(src("../sw.js"), /'why\.mjs'/);
  assert.match(src("../../../scripts/build-web.mjs"), /"tempo\.mjs"/); assert.match(src("../sw.js"), /'tempo\.mjs'/);
});
