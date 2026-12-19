// views-nutrition.mjs — the Nutrition tab, merged from Portion Daily into Endgame Fitness (7.76.0).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
// Everything Portion Daily did lives here: targets, hard-rule food logging, meal planning, weight trend,
// adaptive notes, plus a one-line sleep card and wearable import/live heart rate. Data stays on this device
// (localStorage, per player), exactly like Portion Daily's MVP: exportable, no account needed.
import { icon as I } from "./icons.mjs";
import { ui, T, G, cur, esc, actions, render, note, val } from "./core.mjs";
import * as N from "./nutrition.mjs";
import * as W from "./wearable.mjs";

const key = () => "endgamefitness.nutrition.v1." + (cur()?.id || "guest");
const today = () => new Date().toISOString().slice(0, 10);

export function loadNutrition() {
  try {
    const d = JSON.parse(globalThis.localStorage?.getItem(key()) || "null");
    if (d && typeof d === "object") return { settings: { ...N.defaultNutritionSettings(), ...(d.settings || {}) }, log: d.log || {}, weights: d.weights || [], wearable: d.wearable || [], customFoods: d.customFoods || [] };
  } catch {}
  return { settings: N.defaultNutritionSettings(), log: {}, weights: [], wearable: [], customFoods: [] };
}
export function saveNutrition(d) { try { globalThis.localStorage?.setItem(key(), JSON.stringify(d)); } catch {} }
const state = () => (ui.nutrition ||= loadNutrition());

export function nutritionProfile() {
  const t = T(), g = G(), p = t.profile || {};
  const lb = Number(p.weight || p.initialWeight || g.bodyWeight) || 0;
  return {
    weightKg: lb ? lb / 2.20462 : 0, heightCm: (Number(p.height || g.heightInches) || 0) * 2.54,
    age: Number(p.age) || 35, sex: t.programming?.sex || "unspecified", activity: "active",
  };
}

const bar = (label, have, want, unitName) => {
  const pct = want > 0 ? Math.min(100, Math.round((have / want) * 100)) : 0;
  return `<div class="nut-bar"><span>${esc(label)}</span><div class="nut-track"><i style="width:${pct}%"></i></div><b>${Math.round(have)} / ${Math.round(want)} ${unitName}</b></div>`;
};

export function nutritionView() {
  const d = state(), s = d.settings, targets = N.dailyTargets(nutritionProfile(), s);
  const entries = d.log[today()] || [], totals = N.dayTotals(entries), hint = N.nextFoodHint(entries, targets, s, [...N.FOODS, ...d.customFoods]);
  const trend = N.weightTrend(d.weights);
  const lastWear = d.wearable.at(-1);
  const results = (ui.nutritionSearch || []).map(({ food, check }) => check.ok
    ? `<button class="row-btn" data-act="nutLog" data-id="${food.id}"><span>${esc(food.name)}</span><em>${food.kcal} kcal · ${food.protein} g protein /100 g</em></button>`
    : `<p class="caption blocked">${I("warning")} ${esc(food.name)} — blocked by ${esc(check.blockedBy)}</p>`).join("");
  return `<div class="page"><h1 class="page-title">Nutrition</h1>
  ${targets ? `<section class="card"><h3>${I("plate")} Today</h3>${bar("Calories", totals.kcal, targets.kcal, "kcal")}${bar("Protein (floor)", totals.protein, targets.proteinG, "g")}${bar("Fat", totals.fat, targets.fatG, "g")}${bar("Carbs", totals.carbs, targets.carbsG, "g")}
  <p class="caption">Targets from your body stats (BMR ${targets.bmr}, TDEE ~${targets.tdee}). Protein is a floor to clear, not a ceiling. ${hint ? esc(hint.text) : ""}</p></section>`
  : `<section class="card"><h3>${I("plate")} Today</h3><p class="muted">Add your age, weight and height in setup so nutrition targets can be built for you.</p></section>`}
  <section class="card form"><h3>Log food</h3><label class="field">Search foods<input name="nutQuery" type="search" placeholder="chicken, oats, yogurt…"></label>
  <div class="row-end"><span class="inline"><input name="nutGrams" type="number" value="150" min="1" max="5000"> g</span><button class="btn" data-act="nutSearch">Search</button></div>
  ${results}<div class="nut-log">${entries.map((e, i) => `<p class="row-between"><span>${esc(e.name)} · ${e.grams} g</span><b>${e.kcal} kcal · ${e.protein} g P</b><button class="btn link" data-act="nutRemove" data-i="${i}">Remove</button></p>`).join("") || `<p class="muted">Nothing logged yet today.</p>`}</div>
  <details><summary>Add a custom food (per 100 g)</summary><label class="field">Name<input name="cfName"></label><label class="field">kcal / protein / fat / carbs<input name="cfNums" placeholder="165 / 31 / 4 / 0"></label><button class="btn" data-act="nutCustom">Add food</button></details></section>
  <section class="card"><h3>${I("calendar")} Meal plan</h3><p class="caption">A day built to your targets from foods your rules allow. Blocked foods are never planned.</p><button class="btn primary" data-act="nutPlan">Build today's plan</button>
  ${(ui.nutritionPlan || []).map(m => `<p class="row-between"><span>Meal ${m.meal}: ${esc(m.name)} · ${m.grams} g</span><b>${m.kcal} kcal · ${m.protein} g P</b><button class="btn link" data-act="nutLogPlan" data-meal="${m.meal}">Log it</button></p>`).join("")}</section>
  <section class="card form"><h3>${I("chart")} Weight trend</h3><p class="caption">${trend.n ? `Latest ${trend.latestKg} kg${trend.kgPerWeek != null ? ` · ${trend.kgPerWeek > 0 ? "+" : ""}${trend.kgPerWeek} kg/week over ${trend.n} weigh-ins` : ""}` : "No weigh-ins yet."}</p>
  <span class="inline"><input name="weightKg" type="number" step="0.1" placeholder="kg"> <button class="btn" data-act="nutWeigh">Log weight</button></span></section>
  <section class="card"><h3>${I("moon")} Sleep</h3><p class="caption">${esc(N.sleepAdvice(lastWear?.sleepHours ?? null, s.sleepTargetHours))}</p></section>
  <p class="caption">Food rules are word filters: they lower the chance of logging a food you avoid, but they cannot see cross-contamination or a wrong ingredient list. Always read the label for allergies. Nutrition data stays on this device; see Settings → Nutrition for targets and rules.</p></div>`;
}

/** Settings → Wearables: connect once here; live heart rate then shows only inside an active workout. */
export function wearablesSettingsCard() {
  const d = state(), lastWear = d.wearable.at(-1), conn = ui.nutritionHr;
  return `<section class="card form"><h3>Wearables</h3><p class="caption">${W.wearableSupport().bluetooth ? "Live heart rate works in this browser. Connect a strap or watch in broadcast mode here; during a workout your heart rate shows at the top of the workout screen. Nowhere else." : "Live heart rate needs Chrome/Edge (Web Bluetooth). Everywhere else, import a health export file."} Direct phone-health sync has no web API, so it needs a future native shell.</p>
  ${conn ? `<p class="row-between"><span>${I("heart")} ${esc(conn.name)}${ui.nutritionHrBpm ? ` · <b id="nut-hr">${ui.nutritionHrBpm} bpm</b>` : ` · <span id="nut-hr">waiting…</span>`}</span><button class="btn sm" data-act="nutHrStop">Disconnect</button></p>` : `<button class="btn" data-act="nutHr">Connect heart-rate device</button>`}
  <label class="btn">Import health export / CSV…<input type="file" accept=".xml,.csv,text/xml,text/csv" hidden data-change="nutWear"></label>
  ${lastWear ? `<p class="caption">Last import: ${esc(lastWear.date)}${lastWear.steps ? ` · ${Math.round(lastWear.steps)} steps` : ""}${lastWear.restingHr ? ` · resting ${Math.round(lastWear.restingHr)} bpm` : ""}${lastWear.sleepHours ? ` · ${lastWear.sleepHours} h sleep` : ""}</p>` : ""}</section>`;
}

/** Settings → Nutrition: every Portion Daily setting, in Endgame Fitness (goal, style, meals, rules, banned list, sleep). */
export function nutritionSettingsCard() {
  const s = state().settings;
  return `<section class="card form"><h3>Nutrition</h3>
  <label class="field">Goal<select name="nutGoal" data-nut-setting="goal">${[["lose", "Lose fat"], ["maintain", "Maintain"], ["gain", "Gain muscle"]].map(([v, l]) => `<option value="${v}" ${s.goal === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
  <label class="field">Eating style<select name="nutStyle" data-nut-setting="dietStyle">${[["balanced", "Balanced"], ["highProtein", "Higher protein"], ["lowCarb", "Lower carb"], ["keto", "Ketogenic"], ["plantBased", "Plant-based"]].map(([v, l]) => `<option value="${v}" ${s.dietStyle === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
  <label class="field">Meals per day<input type="number" name="nutMeals" min="1" max="8" value="${s.mealsPerDay}" data-nut-setting="mealsPerDay"></label>
  <label class="field">Custom calories (0 = automatic)<input type="number" name="nutKcal" min="0" max="10000" value="${s.customKcal}" data-nut-setting="customKcal"></label>
  <label class="field">Sleep target (hours)<input type="number" name="nutSleep" min="4" max="12" step="0.5" value="${s.sleepTargetHours}" data-nut-setting="sleepTargetHours"></label>
  <fieldset class="field"><legend>Food rules (a match blocks the food)</legend>${N.RULE_PRESETS.map(p => `<label class="toggle"><span>${esc(p.label)}</span><input type="checkbox" name="nutPreset" value="${p.id}" ${s.presetIds.includes(p.id) ? "checked" : ""} data-nut-preset></label>`).join("")}</fieldset>
  <label class="field">Your own banned foods (comma-separated)<input name="nutBanned" value="${esc(s.bannedTerms)}" data-nut-setting="bannedTerms" placeholder="canned tuna, smoked salmon"></label>
  <button class="btn primary" data-act="nutSaveSettings">Save nutrition settings</button>
  <p class="caption">Ported from Portion Daily: exact targets, protein as a floor, and hard rules enforced at search, plan and log time.</p></section>`;
}

Object.assign(actions, {
  nutSearch() {
    const d = state();
    ui.nutritionSearch = N.searchFoods(val("nutQuery"), d.settings, [...N.FOODS, ...d.customFoods]);
    ui.nutritionGrams = Math.max(1, Number(val("nutGrams")) || 100);
    render();
  },
  nutLog(el) {
    const d = state(), food = [...N.FOODS, ...d.customFoods].find(f => f.id === el.dataset.id);
    if (!food) return;
    const check = N.checkFood(food.name, d.settings);
    if (!check.ok) return note(`Blocked — ${check.blockedBy}. It was not logged.`);
    const grams = ui.nutritionGrams || 150;
    (d.log[today()] ||= []).push({ name: food.name, grams, ...N.scaleFood(food, grams) });
    saveNutrition(d); note(`${food.name} logged.`); render();
  },
  nutLogPlan(el) {
    const d = state(), m = (ui.nutritionPlan || []).find(x => x.meal === Number(el.dataset.meal));
    if (!m) return;
    (d.log[today()] ||= []).push({ name: m.name, grams: m.grams, kcal: m.kcal, protein: m.protein, fat: m.fat, carbs: m.carbs, fiber: m.fiber });
    saveNutrition(d); note(`Meal ${m.meal} logged.`); render();
  },
  nutRemove(el) { const d = state(); d.log[today()]?.splice(Number(el.dataset.i), 1); saveNutrition(d); render(); },
  nutCustom() {
    const d = state(), name = val("cfName").trim(), [kcal, protein, fat, carbs] = val("cfNums").split("/").map(x => Number(x));
    if (!name || ![kcal, protein, fat, carbs].every(Number.isFinite)) return note("Enter a name and kcal / protein / fat / carbs per 100 g.");
    const check = N.checkFood(name, d.settings);
    if (!check.ok) return note(`Blocked — ${check.blockedBy}. Rename it or change your rules in Settings.`);
    d.customFoods.push({ id: "custom-" + Date.now(), name, kcal, protein, fat, carbs, fiber: 0 });
    saveNutrition(d); note(`${name} added.`); render();
  },
  nutPlan() {
    const d = state();
    ui.nutritionPlan = N.planDay(N.dailyTargets(nutritionProfile(), d.settings), d.settings, [...N.FOODS, ...d.customFoods]);
    if (!ui.nutritionPlan.length) note("No allowed foods to plan from — check your rules in Settings.");
    render();
  },
  nutWeigh() {
    const d = state(), kg = Number(val("weightKg"));
    if (!(kg > 20 && kg < 500)) return note("Enter your weight in kilograms.");
    d.weights = [...d.weights.filter(w => w.date !== today()), { date: today(), kg }];
    saveNutrition(d); note("Weight logged."); render();
  },
  nutSaveSettings() {
    const d = state();
    document.querySelectorAll("[data-nut-setting]").forEach(el => {
      const k = el.dataset.nutSetting;
      d.settings[k] = ["mealsPerDay", "customKcal", "sleepTargetHours"].includes(k) ? Number(el.value) || 0 : el.value;
    });
    d.settings.presetIds = [...document.querySelectorAll("[data-nut-preset]:checked")].map(el => el.value);
    saveNutrition(d); note("Nutrition settings saved."); render();
  },
  async nutHr() {
    try {
      const conn = await W.connectHeartRate(bpm => { ui.nutritionHrBpm = bpm; ui.nutritionHrAt = Date.now(); const e = document.getElementById("live-hr"); if (e) e.textContent = `${bpm} bpm`; const s = document.getElementById("nut-hr"); if (s) s.textContent = `${bpm} bpm`; });
      ui.nutritionHr?.disconnect?.(); ui.nutritionHr = conn; ui.nutritionHrBpm = null;
      note(`${conn.name} connected. Your heart rate will show during workouts.`);
      render();
    } catch (e) { note(e.message || "Could not connect."); }
  },
  nutHrStop() { ui.nutritionHr?.disconnect?.(); ui.nutritionHr = null; ui.nutritionHrBpm = null; note("Heart-rate device disconnected."); render(); },
});

globalThis.__changes = Object.assign(globalThis.__changes || {}, {
  nutWear(input) {
    const file = input.files?.[0]; if (!file) return;
    file.text().then(text => {
      const rows = file.name.endsWith(".xml") ? W.parseAppleHealthXml(text) : W.parseWearableCsv(text);
      if (!rows.length) return note("No wearable rows found in that file.");
      const d = state(), byDate = new Map(d.wearable.map(r => [r.date, r]));
      rows.forEach(r => byDate.set(r.date, r));
      d.wearable = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
      rows.filter(r => r.kg).forEach(r => { if (!d.weights.some(w => w.date === r.date)) d.weights.push({ date: r.date, kg: r.kg }); });
      saveNutrition(d); note(`Imported ${rows.length} day(s) from your wearable export.`); render();
    }).catch(() => note("That file could not be read."));
  },
});
