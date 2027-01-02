// views-nutrition.mjs — the Nutrition tab and its settings. Portion Daily's diary, rules, targets and diet
// planning, inside Endgame Fitness and driven by the training goal (7.90.0; merged in 7.76.0).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
// Data is stored on the device (localStorage, per player) and, when signed in, kept in that account (nutrition-sync.mjs).
// Signing in is optional.
import { icon as I } from "./icons.mjs";
import { ui, T, G, cur, esc, actions, render, note, val, unit, store, persist, saveSoon, now, api, openSheet, closeSheet, bannerOff, bannerDismiss } from "./core.mjs";
import * as L from "./local-game.mjs";
import * as N from "./nutrition.mjs";
import { swapFoods, swapOptions, swapRow, foodOf, roleOf, canSwap, ROLES } from "./food-swaps.mjs";
import * as D from "./diet.mjs";
import { adherenceEnd, dailyDeficit, daysText, setbackFromLog, trendEnd, DEFICIT_KINDS } from "./diet-adherence.mjs";
import { AIMS, aimLabel, normalizeAims, normalizeThen } from "./diet-goals.mjs";
import * as W from "./wearable.mjs";
import * as NS from "./nutrition-sync.mjs";
import { CONDITIONS, SCOFF_ITEMS, HELP_RESOURCES, MESSAGES, edSafeReview } from "./diet-safety.mjs";
import { DIET_STYLES, waterWhy, waterContextFor } from "./diet-targets.mjs";
import * as DB from "./diet-body.mjs";
import { ACTIVITY_LEVELS } from "./diet-energy.mjs";
import { dayKey as engineDay } from "./diet-dates.mjs";
import { loadGeneric, searchFull, genericLoaded, consolidateFoods, datasetTier, usedFirst } from "./diet-food-search.mjs";
import { G_PER_OZ, LB_PER_KG, ML_PER_FLOZ } from "./diet-units.mjs";
import { normalizeAnswers, trainingDays } from "./program-generator.mjs";
import { mesoPosition } from "./program-model.mjs";
import { thinking } from "./thinking.mjs";
import { foodWhy } from "./why.mjs"; // In-depth coaching (Settings): the reason above each planned food

const key = () => "endgamefitness.nutrition.v1." + (cur()?.id || "guest");
/** The meal the player last logged to, kept while this tab visit lasts (a reload or a purged phone tab forgets nothing). */
const lastMealKey = () => `endgamefitness.lastMeal.v1.${cur()?.id || "guest"}`;
const readLastMeal = () => { try { return globalThis.localStorage?.getItem(lastMealKey()) || null; } catch { return null; } };
const setMeal = m => { ui.nutritionMeal = m || null; try { const k = lastMealKey(); if (m) globalThis.localStorage?.setItem(k, m); else globalThis.localStorage?.removeItem(k); } catch { /* private mode */ } };
/** Leaving the tab forgets the sticky meal: the next visit starts from the time of day again. */
export function clearStickyMeal() { ui.nutritionMeal = null; try { globalThis.localStorage?.removeItem(lastMealKey()); } catch { /* private mode */ } }
if (globalThis.document?.addEventListener && !globalThis.__efMealLeave) { globalThis.__efMealLeave = true; globalThis.document.addEventListener("visibilitychange", () => { if (globalThis.document.hidden) clearStickyMeal(); }); }
const pad2 = n => String(n).padStart(2, "0");
const dayKey = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
// Local day, and the hour a new day starts (late-night food counts toward the day before).
const today = () => engineDay(new Date(), ui.nutrition?.data.settings.dayStartHour || 0);
const blank = () => ({ v: N.NUTRITION_VERSION, settings: N.defaultNutritionSettings(), log: {}, weights: [], wearable: [], customFoods: [], savedMeals: [], sleep: [], daily: {}, health: null, plan: {}, body: [] });

export function loadNutrition() {
  let d = null;
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(key()) || "null");
    if (raw && typeof raw === "object") d = { ...blank(), ...raw, v: raw.v || 1, settings: N.migrateSettings(raw.settings, !!raw.autoImportedAt && !(raw.v >= 2)) };
  } catch {}
  if (!d) d = blank();
  try {
    const pd = JSON.parse(globalThis.localStorage?.getItem("portiondaily.v2") || "null");
    const merged = N.autoImportNutrition(d, pd, today());
    if (merged !== d) { d = merged; saveNutrition(d); }
  } catch {}
  return d;
}
const writeDoc = (k, d) => { try { globalThis.localStorage?.setItem(k, JSON.stringify(d)); } catch {} };
export function saveNutrition(d) {
  let prev = null;
  try { prev = JSON.parse(globalThis.localStorage?.getItem(key()) || "null"); } catch {}
  // A tab opened before the health check was answered still holds the old record: it must not write that back over the answer.
  if (prev?.health?.answeredAt && String(prev.health.answeredAt) > String(d.health?.answeredAt || "")) d.health = prev.health;
  writeDoc(key(), NS.stamp(prev, d, Date.now()));
  if (NS.pending(d).length) queueSync();
}
const state = () => (ui.nutrition?.owner === key() ? ui.nutrition : (ui.nutrition = { owner: key(), data: loadNutrition() })).data;
const put = data => { ui.nutrition = { owner: key(), data }; saveNutrition(data); };
const commit = () => saveNutrition(state());

// ---------- Account sync ----------
let syncing = null, again = false, syncTimer = 0;
/** The signed-in account this player's diary belongs to, or null (signed out, or someone else's player on a shared device). */
function syncAccount() {
  const account = ui.user && (ui.user.membership_user_id || ui.user.id);
  return account && cur() && store.membershipLinks[account] === cur().id ? account : null;
}
function queueSync() {
  if (!syncAccount()) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(syncFood, 800);
}
/** Pull, merge and push this player's diary. Safe to call at any time. */
export function syncFood() {
  const account = syncAccount(), k = key();
  if (!account) return Promise.resolve(false);
  if (syncing) { again = true; return syncing; }
  syncing = NS.syncNutrition({
    account, send: api,
    doc: () => state(), write: d => writeDoc(k, d),
    alive: () => key() === k && syncAccount() === account,
  }).then(r => {
    ui.foodSync = { owner: k, state: r.state, at: Date.now() };
    if (r.changed || ui.tab === "settings" || ui.tab === "nutrition") redraw();
    return r.state === "synced";
  }).catch(() => { ui.foodSync = { owner: k, state: "pending" }; return false; })
    .finally(() => { syncing = null; if (again) { again = false; queueSync(); } });
  return syncing;
}
/** Redraw, unless someone is in the middle of typing (the next redraw shows it). */
const redraw = () => { if (!/^(INPUT|TEXTAREA|SELECT)$/.test(globalThis.document?.activeElement?.tagName || "")) render(); };
/** One line saying where the diary is kept. */
export function syncLine() {
  if (!ui.user) return "Saved on this device only. Sign in with Google or Apple to keep it in your account.";
  if (!syncAccount()) return "Saved on this device only: this player is not the signed-in account's own.";
  const s = ui.foodSync?.owner === key() ? ui.foodSync : null;
  if (s?.state === "other-account") return "Saved on this device only: this diary belongs to a different account.";
  if (s?.state === "synced") return `Saved to your account. Last synced ${new Date(s.at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}.`;
  return s?.state === "pending" ? "Saved on this device; it goes to your account when the connection is back." : "Saving to your account…";
}

const dispWeight = kg => kg == null ? "" : unit() === "kg" ? `${Math.round(kg * 10) / 10} kg` : `${Math.round(kg * 2.20462 * 10) / 10} lb`;
export function nutritionProfile() {
  const t = T(), g = G(), p = t.profile || {};
  // Numbers a skipped setup made up are not this person's: they count as missing, so the page asks for them (8.0.0).
  const guess = k => !!p.assumed?.includes(k);
  const lb = guess("weight") ? 0 : Number(p.weight || p.initialWeight || g.bodyWeight) || 0;
  const out = {
    weightKg: lb ? lb / 2.20462 : 0, heightCm: guess("height") ? 0 : (Number(p.height || g.heightInches) || 0) * 2.54,
    age: guess("age") ? 0 : Number(p.age || t.programming?.age) || 0, sex: t.programming?.sex || "unspecified", activity: "light",
  };
  try {
    const fb = N.pdBodyStats(JSON.parse(globalThis.localStorage?.getItem("portiondaily.v2") || "null"));
    if (!(out.weightKg > 0) && fb.weightKg) out.weightKg = fb.weightKg;
    if (!(out.heightCm > 0) && fb.heightCm) out.heightCm = fb.heightCm;
    if (!(out.age > 0) && fb.age) out.age = fb.age;
    if (out.sex === "unspecified" && fb.sex) out.sex = fb.sex;
  } catch {}
  return out;
}

/** What training says about food: the goal, the week, the mesocycle. */
export function trainingContext() {
  const t = T(), a = normalizeAnswers(t.programming || {}), has = !!t.programming?.priorities;
  const pos = mesoPosition(t);
  const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const days = has ? a.daysPerWeek || 3 : 3;
  return {
    goalId: has ? a.pursuitGoal?.id || a.trackedGoal?.id || null : null, priorities: has ? a.priorities : [],
    daysPerWeek: days, hoursPerWeek: days * (Number(a.sessionLength) || 60) / 60, trainingYears: has ? Number(a.trainingYears) || 0 : 0, intensity: has ? a.intensity : null,
    meso: pos ? { week: pos.week, total: pos.total, deload: pos.deload } : null,
    weekdays: has ? (trainingDays(a) || []).map(n => names.indexOf(n)).filter(n => n >= 0) : [1, 3, 5],
  };
}
/** Weigh-ins from the Nutrition tab and from the Weight Trend tool, one per day. */
function allWeights(d) {
  const by = new Map((T().weighins || []).filter(w => w.d).map(w => [w.d, { date: w.d, kg: w.lb > 0 ? w.lb / 2.20462 : 0, at: w.at || 0 }]));
  for (const w of d.weights) if (!(by.get(w.date)?.at > (w.at || 0))) by.set(w.date, w); // the same day in both: the later entry counts
  return [...by.values()].filter(w => w.kg > 0).sort((a, b) => a.date.localeCompare(b.date));
}
/** Today's diet: recommendation, block and targets. Stores the block when it moves. */
export function dietToday() {
  const d = state();
  d.plan ||= {};
  if (d.settings.bodyFatPct > 0 && !d.settings.bodyFatFrom) { // a figure saved from a photo check-in before its source was kept
    const shot = (d.body || []).filter(b => b.photoWhtr > 0).at(-1), sex = nutritionProfile().sex, r = shot && (sex === "male" || sex === "female") ? DB.bodyFatRange(shot.photoWhtr, sex, "photo") : null;
    d.settings.bodyFatFrom = r && Math.round((r.low + r.high) / 2) === d.settings.bodyFatPct ? "photo" : "typed";
  }
  const docArg = { ...d, weights: allWeights(d), plan: d.plan };
  const out = D.runDiet(docArg, { body: nutritionProfile(), training: trainingContext() }, today());
  if (docArg.health !== d.health) d.health = docArg.health; // a safety pause recorded on a fresh health screen
  if (out.changed) commit();
  markEnergy(d, out);
  if (markDayGoal(d, out)) commit();
  return out;
}
/** Saves today's calorie target and deficit on the day, so days over target later count against what the target was then. */
function markDayGoal(d, v) {
  if (v.missing?.length || !DEFICIT_KINDS.includes(v.block?.kind) || !(v.targets?.kcal > 0)) return false;
  const tk = today(), was = d.daily?.[tk] || {}, goalKcal = Math.round(v.targets.kcal), deficitKcal = dailyDeficit(v);
  if (was.goalKcal === goalKcal && was.deficitKcal === deficitKcal) return false;
  d.daily = { ...(d.daily || {}), [tk]: { ...was, goalKcal, deficitKcal } };
  return true;
}
/** Setbacks are shown only where calorie numbers are, and never where the safety screen turns streaks off. */
const setbacksOn = (d, v) => !!v && !v.missing?.length && !numbersOff(d, v) && v.safety?.allow?.streaks !== false;
/** The fat-loss block's end date at 100% adherence, or null. */
function dietEnd(d, v) {
  if (!setbacksOn(d, v)) return null;
  return adherenceEnd({ log: d.log, daily: d.daily, block: v.block, today: today(), now: { goalKcal: v.targets?.kcal, deficitKcal: dailyDeficit(v) } });
}
/** Read-only countdown input for Home: returns { kind, end } for an active deficit block when health rules permit, else null. */
export function dietCountdown() {
  try {
    const d = state();
    if (!d?.plan?.block || !DEFICIT_KINDS.includes(d.plan.block.kind)) return null;
    const docArg = structuredClone({ ...d, weights: allWeights(d), plan: d.plan });
    const v = D.runDiet(docArg, { body: nutritionProfile(), training: trainingContext() }, today());
    const end = dietEnd(d, v);
    return end ? { kind: v.block.kind, end: end.end } : null;
  } catch { return null; }
}
/** The sentence after a log that went over today's target: how many days it costs and the new end date. Empty when it cost none. */
function setbackNote(d, v, before) {
  const hit = setbackFromLog(before, before && dietEnd(d, v));
  if (!hit) return "";
  return hit.moved ? ` This will set you back ${daysText(hit.days)}, to the new date of ${longDate(hit.end)}.`
    : ` This will set you back ${daysText(hit.days)}. Your end date is still ${longDate(hit.end)}.`;
}
/** Tells training what food is doing this week (program-model.mjs energyHold): written while a cut is being followed, cleared when it is not. */
function markEnergy(d, v) {
  if (!cur()) return;
  const t = T(), e = d.settings.trainWithFood !== false && !v.missing?.length ? v.energy : null, has = t.energy || null;
  const want = e ? { state: e.state, ramp: e.ramp, day: today() } : null;
  if (!want && !has || want && has && has.state === want.state && has.ramp === want.ramp && has.day === want.day) return;
  if (want) t.energy = want; else delete t.energy;
  persist(); saveSoon();
}
/** Targets to plan and hint against, or null when there are none to show. */
const goalsOf = v => (v && !v.missing.length && v.targets.kcal > 0 ? v.targets : null);
const numbersOff = (d, v) => d.settings.tracking === "hidden" || v?.safety?.allow?.dailyNumber === false || v?.kind === "habits";
/** Weigh-ins follow the safety verdict (off under 18 and in ED-safe mode), whatever the display settings say. */
export function weighInAllowed() { return !cur() || dietToday().safety?.allow?.weighIn !== false; }
/** Current nutrition safety verdict for other tabs (e.g. Coach chat enforces rule N7). */
export function nutritionSafety() { return cur() ? dietToday()?.safety || null : null; }
const bodyCheckinsAllowed = v => v?.safety?.allow?.bodyCheckins !== false;
const isEdSafe = v => v?.safety?.mode === "edSafe";
const useGentleTips = (d, v) => {
  const s = v?.safety;
  return isEdSafe(v)
    || d?.settings?.tracking === "hidden"
    || !!s?.caution
    || ["minor", "pregnant", "clinician", "paused", "unwell", "minimums"].includes(s?.mode)
    || s?.allow?.deficit === false
    || s?.allow?.preMealWater === false;
};
export const NUTRITION_TIPS_GENERAL = Object.freeze([
  "Log before you eat when you can — it helps with portion awareness and saves guessing later.",
  "Aim for a source of protein and some fruit or vegetables at most meals.",
  "Keep logging simple: consistent rough entries beat chasing perfection once a week.",
  "Cooking oils, sauces, and drinks add up quietly — include them when you want accurate totals.",
  "Sleep and daily steps support recovery right alongside what you eat.",
  "One off-target meal does not undo a week. Just log your next meal normally.",
  "Prep one easy breakfast or lunch ahead so busy days stay effortless.",
  "A glass of water when you get hungry helps separate thirst from appetite.",
]);
export const NUTRITION_TIPS_GENTLE = Object.freeze([
  "Regular meals and snacks every 3 to 4 hours help keep energy and mood steady.",
  "No food needs to be earned or paid back with exercise.",
  "Logging is optional — eat first if that feels calmer and easier.",
  "Hunger and fullness can shift from day to day; noticing them gently is enough.",
  "Aim for variety and foods you enjoy alongside steady sleep and hydration.",
  "One day looks different from the next, and that is completely normal.",
  "Keeping a gentle meal routine makes fueling your training simpler.",
  "If food feels stressful today, pause logging and reach out to someone you trust.",
]);
export function pickNutritionTip(d, v, seed = 0) {
  const pool = useGentleTips(d, v) ? NUTRITION_TIPS_GENTLE : NUTRITION_TIPS_GENERAL;
  return pool[Math.abs(Math.floor(Number(seed) || 0)) % pool.length];
}
const edHelpHtml = () => `<ul class="nut-why nut-help">${HELP_RESOURCES.map(r => `<li>${esc(r)}</li>`).join("")}</ul>`;
const edServingOnly = row => (typeof row?.serving === "string" ? row.serving : row?.serving?.label) || "";

/** Portion Daily, same origin: the localStorage mirror first, then its IndexedDB durable copy. */
function readPortionDaily() {
  return new Promise(resolve => {
    try {
      const ls = globalThis.localStorage?.getItem("portiondaily.v2");
      if (ls) { resolve(JSON.parse(ls)); return; }
    } catch {}
    try {
      if (typeof indexedDB === "undefined") return resolve(null);
      const req = indexedDB.open("portion-daily", 1);
      req.onsuccess = () => {
        try {
          const get = req.result.transaction("kv", "readonly").objectStore("kv").get("state");
          get.onsuccess = () => resolve(get.result || null);
          get.onerror = () => resolve(null);
        } catch { resolve(null); }
      };
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}

// ---------- units ----------
const energy = (kcal, s) => Math.round((Number(kcal) || 0) * (s?.energyUnit === "kj" ? 4.184 : 1));
const eu = s => (s?.energyUnit === "kj" ? "kJ" : "kcal");
const volume = (ml, s) => (s?.volumeUnit === "floz" ? `${Math.round(ml / 29.5735)} fl oz` : `${Math.round(ml)} ml`);
const shortDate = key => new Date(key + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" });
const longDate = key => new Date(key + "T12:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });

const G_PER_LB = 1000 / LB_PER_KG;
export const NUT_UNITS = Object.freeze([
  { id: "serving", label: "serving", grams: null },
  { id: "g", label: "g", grams: 1 },
  { id: "oz", label: "oz", grams: G_PER_OZ },
  { id: "lb", label: "lb", grams: G_PER_LB },
  { id: "ml", label: "ml", grams: 1 },
  { id: "floz", label: "fl oz", grams: ML_PER_FLOZ },
  { id: "cup", label: "cup", grams: 240 },
  { id: "tbsp", label: "tbsp", grams: 15 },
  { id: "tsp", label: "tsp", grams: 5 },
]);
const UNIT_BY_ID = Object.fromEntries(NUT_UNITS.map(u => [u.id, u]));
const trimNum = n => { const r = Math.round(n * 100) / 100; return Number.isInteger(r) ? String(r) : String(r); };
const stdUnitDefault = id => (id === "g" || id === "ml" ? 100 : 1);

/** Convert a typed quantity when switching between concrete units (g, oz, lb, cup, etc.). Returns null if incompatible. */
export function convertUnitAmount(qty, fromUnit, toUnit) {
  const n = Number(qty);
  if (!(n > 0) || fromUnit === toUnit) return null;
  const from = UNIT_BY_ID[fromUnit], to = UNIT_BY_ID[toUnit];
  if (!from?.grams || !to?.grams) return null;
  const grams = n * from.grams;
  return Math.max(0.1, Math.round((grams / to.grams) * 100) / 100);
}

/** Dropdown options for one food row: named portions first, then standard weight/volume units. */
export function unitOptionsFor(food) {
  const portions = (food?.portions || [])
    .map((p, i) => ({ value: `p:${i}`, label: String(p?.label || ""), grams: Number(p?.grams) || 0 }))
    .filter(p => p.label && p.grams > 0);
  const std = NUT_UNITS.filter(u => u.id !== "serving").map(u => ({ value: u.id, label: u.label, grams: u.grams }));
  return portions.length ? [...portions, ...std] : [{ value: "serving", label: "serving", grams: N.defaultAmount(food, 0) }, ...std];
}

/** Resolve a food + { qty, unit } selection into exact grams, display label, and normalized control values. */
export function resolveFoodMeasure(food, { qty = 0, unit = "serving" } = {}) {
  const rawQty = Number(qty) || 0;
  const uId = unit || "serving";
  const portions = (food?.portions || []).filter(p => p?.label && Number(p?.grams) > 0);
  if (uId.startsWith("p:")) {
    const p = portions[Number(uId.slice(2))];
    if (p) {
      const q = rawQty > 0 ? Math.min(200, rawQty) : 1;
      const grams = Math.max(0.1, Math.min(10000, Math.round(q * Number(p.grams) * 10) / 10));
      return { grams, label: q === 1 ? p.label : `${trimNum(q)} × ${p.label}`, unitValue: uId, qtyValue: q };
    }
  }
  if (uId === "serving") {
    const s = portions[0] ? { label: String(portions[0].label), grams: Number(portions[0].grams) } : null;
    const q = rawQty > 0 ? Math.min(200, rawQty) : 1;
    if (s) {
      const grams = Math.max(0.1, Math.min(10000, Math.round(q * s.grams * 10) / 10));
      return { grams, label: q === 1 ? s.label : `${trimNum(q)} × ${s.label}`, unitValue: "p:0", qtyValue: q };
    }
    const base = N.defaultAmount(food, 0);
    const grams = Math.max(0.1, Math.min(10000, Math.round(q * base * 10) / 10));
    return { grams, label: `${trimNum(grams)} g`, unitValue: "g", qtyValue: grams };
  }
  const u = UNIT_BY_ID[uId] || UNIT_BY_ID.g;
  const q = rawQty > 0 ? Math.min(10000, rawQty) : stdUnitDefault(u.id);
  const grams = Math.max(0.1, Math.min(10000, Math.round(q * u.grams * 10) / 10));
  return { grams, label: `${trimNum(q)} ${u.label}`, unitValue: u.id, qtyValue: q };
}

// ---------- food tables ----------
// Every food on this page uses the same columns, in the same order, so numbers line up down the page.
const MACROS = [["kcal", "Calories", "Cal"], ["protein", "Protein g", "Pro"], ["fat", "Fat g", "Fat"], ["carbs", "Carbs g", "Carb"]];
/** "Eggs, whole (1 large = 50 g)" without its serving note: the amount beside it already says that. */
const plainName = name => String(name).replace(/ \([^)]*=[^)]*\)$/, "");
/** Name of a banned food id for the Banned list: the catalog name, a custom food name, else the id. */
/** A banned food's name: from the player's foods or the basics, else the name kept when it was banned (a food of the big table). */
const bannedName = id => { const d = state?.() || null; const f = (d?.customFoods || []).find(x => String(x.id) === String(id)) || N.SIMPLE_BY_ID.get(String(id)); return f ? plainName(f.name) : d?.settings?.bannedFoodNames?.[String(id)] || "A food you banned"; };
const columns = s => (s?.tracking === "hidden" ? [] : s?.tracking === "simple" ? MACROS.slice(0, 2) : MACROS);
const numCells = (v, s) => columns(s).map(([k]) => `<td class="n${k === "kcal" ? " kcal" : ""}">${k === "kcal" ? energy(v?.[k], s) : Math.round(Number(v?.[k]) || 0)}</td>`).join("");
/** Protein, fat and carbs on one muted line under a food or a meal: the phone diary shows it, the table hides it. */
const macroLine = (v, s) => (columns(s).length ? `<small class="mac" title="Protein, fat and carbs">P ${Math.round(Number(v?.protein) || 0)} · F ${Math.round(Number(v?.fat) || 0)} · C ${Math.round(Number(v?.carbs) || 0)}</small>` : "");
const tableHead = (first, s, amount = "Amount") => `<colgroup><col><col class="c-amt">${columns(s).map(() => `<col class="c-n">`).join("")}<col class="c-act"></colgroup><thead><tr><th scope="col">${first}</th><th scope="col" class="amt">${amount}</th>${columns(s).map(([k, long, short]) => `<th scope="col" class="n"><span class="w">${k === "kcal" && s?.energyUnit === "kj" ? "Energy kJ" : long}</span><span class="s">${k === "kcal" && s?.energyUnit === "kj" ? "kJ" : short}</span></th>`).join("")}<th scope="col"><span class="sr-only">Action</span></th></tr></thead>`;
const foodRow = (name, amount, values, s, action = "", cls = "", extra = "", amtOverride = null) => { const banned = !!values?.banned || (s && N.bannedIdsOf(s).has(String(values?.foodId || ""))); return `<tr class="${cls}"><td class="food"><span>${esc(plainName(name))}</span>${banned ? ` <span class="nut-ds-badge ds-junk">Banned</span>` : values?.junk || N.isJunkFood(N.entryFood(values)) ? ` <span class="nut-ds-badge ds-junk">Junk food</span>` : ""}<small>${amount}</small>${extra}</td><td class="amt">${amtOverride ?? amount}</td>${numCells(values, s)}<td class="act">${action}</td></tr>`; };

const swapButton = (from, i, name) => `<button class="nut-swap" data-act="nutSwapOpen" data-from="${from}" data-i="${i}" aria-label="Swap ${esc(name)}">${I("swap")}<span class="lbl"> Swap</span></button>`;
/** Today's food: one table for the whole day, a row group per meal, with meal subtotals, the day total and the target.
 *  copyFrom ({ date, short, byMeal }) offers each meal's copy of that day, exactly as it was logged. */
/** A logged row's amount, editable in place: its logged portion first, then the serving matched to a portion, else plain grams. */
const logMeasure = (e, i, over) => {
  const def = N.entryFood(e) || null;
  if (def) {
    if (over) return resolveFoodMeasure(def, over);
    if (typeof e.portion === "string" && e.portion.startsWith("p:")) {
      const p = def.portions?.[Number(e.portion.slice(2))];
      if (p && p.grams > 0) return resolveFoodMeasure(def, { qty: Math.round(e.grams / p.grams * 100) / 100, unit: e.portion });
    }
    if (e.serving && def.portions) {
      const pi = def.portions.findIndex(p => p.label === e.serving);
      if (pi >= 0 && def.portions[pi].grams > 0) return resolveFoodMeasure(def, { qty: Math.round(e.grams / def.portions[pi].grams * 100) / 100, unit: "p:" + pi });
    }
    return resolveFoodMeasure(def, { qty: e.grams, unit: "g" });
  }
  if (over) return resolveFoodMeasure({ portions: [] }, over);
  return { grams: e.grams, label: `${trimNum(e.grams)} g`, unitValue: "g", qtyValue: e.grams };
};
/** A search row's live inputs, read at tap time: tapping + does not reliably blur the box first, so the committed
 *  row state can lag what the player typed. Null outside a browser page. */
const liveRowMeasure = id => {
  try {
    const doc = globalThis.document;
    if (!doc?.querySelector) return null;
    const q = s => { try { return globalThis.CSS?.escape ? globalThis.CSS.escape(s) : String(s).replace(/([!"#$%&'()*+,./:;<=>?@[\\\]^`{|}~])/g, "\\$1"); } catch { return s; } };
    const inp = doc.querySelector(`input[data-change="nutRowAmt"][data-id="${q(id)}"]`);
    if (!inp) return null;
    const sel = doc.querySelector(`select[data-change="nutRowUnit"][data-id="${q(id)}"]`);
    return { qty: Number(inp.value) || 0, unit: sel?.value || "g" };
  } catch { return null; }
};
/** A logged row's new measure, written through to the entry: exact grams, the serving label, and scaled macros. */
function applyLogQty(i, qty, unit) {
  const d = state(), log = d.log[today()] || [], e = log[i];
  if (!e) return;
  const def = N.entryFood(e) || null;
  const r = resolveFoodMeasure(def || { portions: [] }, { qty, unit });
  if (def) Object.assign(e, N.scaleFood(def, r.grams));
  else if (e.grams > 0) { const k = r.grams / e.grams; for (const m of N.DIARY_NUMS) if (typeof e[m] === "number") e[m] = Math.round(e[m] * k * 10) / 10; }
  e.grams = r.grams;
  e.serving = r.unitValue === "g" ? null : r.label;
  if (r.unitValue.startsWith("p:")) e.portion = r.unitValue; else delete e.portion;
  commit();
}
/** The inline quantity editor for a logged row (numbers visible only): its own amount and unit, changed in place. */
const logQtyCtl = (e, i, def) => {
  const over = ui.logRowQty?.[i], r = logMeasure(e, i, over);
  const opts = def ? unitOptionsFor(def) : NUT_UNITS.filter(u => u.id !== "serving").map(u => ({ value: u.id, label: u.label }));
  return `<div class="nut-row-qty" role="group" aria-label="Amount for ${esc(e.name)}"><input type="number" inputmode="decimal" min="0.1" max="10000" step="any" value="${esc(trimNum(r.qtyValue))}" data-id="log:${i}" data-change="nutLogQty" aria-label="Quantity for ${esc(e.name)}"><select data-id="log:${i}" data-change="nutLogUnit" aria-label="Unit for ${esc(e.name)}">${opts.map(o => `<option value="${esc(o.value)}"${o.value === r.unitValue ? " selected" : ""}>${esc(o.label)}</option>`).join("")}</select></div>`;
};
export function mealsTable(entries, targets, settings = null, copyFrom = null, edMode = false) {
  const names = settings ? N.mealNames(settings) : N.MEALS, width = columns(settings).length + 3, foods = swapFoods(ui.nutrition?.data?.customFoods);
  const editable = !edMode && columns(settings).length > 0;
  // Each meal's goal from the day targets and the meal shares, as its own row under the meal's totals.
  const goalRow = name => {
    if (!columns(settings).length || !targets) return "";
    const mg = N.mealGoal(name, targets, settings, names);
    if (!mg || !(mg.kcal > 0)) return "";
    return `<tr class="meal-goal"><th scope="row" colspan="2">Meal goal</th>${numCells({ kcal: mg.kcal, protein: mg.proteinG, fat: mg.fatG, carbs: mg.carbsG }, settings)}<td class="act"></td></tr>`;
  };
  const groups = N.groupByMeal(entries, names).filter(g => g.name !== "Other" || g.entries.length);
  const body = groups.map(g => `<tbody><tr class="meal"><th scope="rowgroup" colspan="2"><button class="meal-pick" data-act="nutMealFocus" data-meal="${esc(g.name)}" aria-label="Log food to ${esc(g.name)}" title="Log food to ${esc(g.name)}">${esc(g.name)}</button>${copyFrom?.byMeal?.[g.name]?.length && !g.entries.length ? ` <button class="nut-swap" data-act="nutCopyDay" data-meal="${esc(g.name)}" data-date="${copyFrom.date}" aria-label="Copy ${copyFrom.short}'s ${esc(g.name)}, exactly as logged">Copy ${copyFrom.short}</button>` : ""}${g.entries.length ? ` <button class="nut-swap" data-act="nutSaveMeal" data-meal="${esc(g.name)}" aria-label="Save ${esc(g.name)} as a custom meal" title="Save this meal to load again">Save</button>` : ""} <button class="nut-swap" data-act="nutLoadMeal" data-meal="${esc(g.name)}" aria-label="Load a saved meal into ${esc(g.name)}, replacing what is there" title="Load a saved meal here (replaces this meal)">Load</button>${g.entries.length ? ` <button class="nut-swap" data-act="nutClearMeal" data-meal="${esc(g.name)}" aria-label="Remove everything logged to ${esc(g.name)}" title="Remove everything logged to this meal">Clear</button>` : ""}${g.entries.length ? macroLine(g.totals, settings) : ""}</th>${g.entries.length ? numCells(g.totals, settings) : columns(settings).map((_, i) => `<td class="n none${i === 0 ? " kcal" : ""}">–</td>`).join("")}<td class="act"><button class="nut-act add" data-act="nutMealFocus" data-meal="${esc(g.name)}" aria-label="Log food to ${esc(g.name)}" title="Log here">${I("plus")}</button></td></tr>${goalRow(g.name)}${
    g.entries.map(e => { const i = entries.indexOf(e), def = N.entryFood(e) || null;
      return foodRow(e.name, edMode ? edServingOnly(e) : N.qtyText(e, settings), e, settings, `<button class="nut-act" data-act="nutRemove" data-i="${i}" aria-label="Remove ${esc(e.name)}" title="Remove">${I("close")}</button>`, "item", canSwap(e, foods) ? swapButton("log", i, e.name) : "", editable ? logQtyCtl(e, i, def) + macroLine(e, settings) : null); }).join("")
    || `<tr class="empty"><td colspan="${width}">Nothing logged yet.</td></tr>`}</tbody>`).join("");
  const goal = targets ? { kcal: targets.kcal, protein: targets.proteinG, fat: targets.fatG, carbs: targets.carbsG } : null;
  const foot = columns(settings).length ? `<tfoot><tr class="total"><th scope="row" colspan="2">Day total</th>${numCells(N.dayTotals(entries), settings)}<td></td></tr><tr class="day-mac"><th scope="row" colspan="${width}">${macroLine(N.dayTotals(entries), settings)}</th></tr>${goal ?`<tr class="target"><th scope="row" colspan="2">Target</th>${numCells(goal, settings)}<td></td></tr>` : ""}</tfoot>` : "";
  return `<table class="nut-table meals diary${settings?.energyUnit === "kj" ? " kj" : ""}">${tableHead("Food", settings)}${body}${foot}</table>`;
}

/** A planned day, grouped and columned like what has been eaten, with meal subtotals and the day total. */
export function planTable(plan, settings = null, why = null, { hideGrams = false, foods = null } = {}) {
  const noNums = hideGrams || settings?.tracking === "hidden";
  const amountOf = m => (noNums ? N.friendlyPortion(m, foods || N.FOODS) : N.qtyText(m, settings));
  // In-depth coaching: the reason for a food is a row of its own above it, the full width of the table.
  const above = m => { const text = why ? why(m) : ""; return text ? `<tr class="why-row"><td colspan="${columns(settings).length + 3}"><span class="why-line">${esc(text)}</span></td></tr>` : ""; };
  const body = [...new Set(plan.map(m => m.meal))].map(n => {
    const rows = plan.filter(m => m.meal === n);
    return `<tbody><tr class="meal"><th scope="rowgroup" colspan="2">${esc(rows[0].mealName || N.mealName(n))}${macroLine(N.dayTotals(rows), settings)}</th>${numCells(N.dayTotals(rows), settings)}<td></td></tr>${rows.map(m =>
      above(m) + foodRow(m.name, amountOf(m), m, settings, `<button class="nut-act add" data-act="nutLogPlan" data-i="${plan.indexOf(m)}" aria-label="Log ${esc(m.name)}" title="Log it">${I("plus")}</button>`, "item", swapButton("plan", plan.indexOf(m), m.name), `${esc(amountOf(m))}${macroLine(m, settings)}`)).join("")}</tbody>`;
  }).join("");
  const foot = columns(settings).length ? `<tfoot><tr class="total"><th scope="row" colspan="2">Plan total</th>${numCells(N.dayTotals(plan), settings)}<td></td></tr><tr class="day-mac"><th scope="row" colspan="${columns(settings).length + 3}">${macroLine(N.dayTotals(plan), settings)}</th></tr></tfoot>` : "";
  return `<table class="nut-table meals diary${settings?.energyUnit === "kj" ? " kj" : ""}">${tableHead("Planned food", settings)}${body}${foot}</table>`;
}

// ---------- cards ----------
/** Ring of eaten against target; theme tokens only. */
const nutRing = (eaten, target, s) => {
  const pct = target > 0 ? Math.min(1, eaten / target) : 0, r = 52, c = 2 * Math.PI * r, left = target - eaten;
  const center = left >= 0 ? `${energy(left, s)}` : `+${energy(-left, s)}`, sub = left >= 0 ? `${eu(s)} left` : `${eu(s)} over`;
  return `<div class="nut-hero"><svg viewBox="0 0 140 140" role="img" aria-label="${energy(eaten, s)} of ${energy(target, s)} ${eu(s)} eaten"><circle cx="70" cy="70" r="${r}" class="nut-ring-bg"/><circle cx="70" cy="70" r="${r}" class="nut-ring-fg" stroke-dasharray="${(pct * c).toFixed(1)} ${c.toFixed(1)}"/></svg><div><b>${center}</b><small>${sub} · ${energy(eaten, s)} of ${energy(target, s)}</small></div></div>`;
};
const bar = (label, have, want, unitName, color = null) => {
  if (!(want > 0)) return "";
  const pct = Math.min(100, Math.round((have / want) * 100));
  return `<div class="nut-bar"${color ? ` style="--c:${color}"` : ""}><span>${esc(label)}</span><div class="nut-track"><i style="width:${pct}%"></i></div><b>${Math.round(have)} / ${Math.round(want)} ${unitName}</b></div>`;
};
/** Each macro gets its own color everywhere amounts are shown. */
export const MACRO_COLORS = Object.freeze({ protein: "var(--blue)", fat: "var(--orange)", carbs: "var(--green)", fiber: "var(--cyan)" });
// Food tables list all sugar, fruit and milk included, so the line is the 90 g per 2,000 kcal used on food labels (EU 1169/2011), not the added-sugar limit.
const LIMITS = { sugar: ["Sugar", "sugar", kcal => kcal * 0.18 / 4, "g"], satFat: ["Saturated fat", "satFat", kcal => kcal * 0.1 / 9, "g"], sodium: ["Sodium", "sodiumMg", () => 2300, "mg"] };

/** Standing prompts a player can put away for good (nutDismissPrompt). Each is a nutrition setting, so it follows the account. */
const PROMPT_KEYS = ["healthPromptDismissed", "clinicianPromptDismissed"];
/** Dismissible medical & wellness disclaimer banner on the Nutrition page. Once dismissed, it never renders on the Nutrition page again. */
function medicalDisclaimerBanner(d, v) {
  if (d.settings.medicalDisclaimerDismissed) return "";
  if (isEdSafe(v)) {
    return `<section class="card banner nut-medical nut-ed-safe" role="note"><div><b>Supportive mode: numbers are off</b><p>${esc(MESSAGES.edSafe)}</p>${edHelpHtml()}</div><div class="row-end"><button class="btn sm" data-act="nutHealthOpen">Health check</button><button class="btn sm" data-act="nutDismissMedical">Dismiss</button></div></section>`;
  }
  return `<section class="card banner nut-medical" role="note"><div><b>Medical &amp; wellness disclaimer</b><small>Nutrition targets and meal structures are AI-built general wellness guidance — not medical advice and not a real doctor, dietitian or nutritionist. Consult a qualified clinician for medical conditions, and always verify food labels for allergies. <a href="./terms.html">Terms of use</a></small></div><div class="row-end"><button class="btn sm" data-act="nutDismissMedical">Dismiss</button></div></section>`;
}

/** Your nutrition goal: its own goal, not your training goal. Train for strength while cutting, or any mix.
 *  One goal only: the block your food is set for. When the app's fresh pick disagrees, it is offered
 *  as a switch, never shown as a second goal.
 *  Lives on the Goal tab, not the Nutrition tab: food numbers stay with the diary, the goal stays with the goals. */
export function goalCard(d, v) {
  const s = d.settings, head = more => `<div class="row-between"><h3>${I("target")} Your nutrition goal</h3>${more}</div>`;
  if (isEdSafe(v)) {
    return `<section class="card nut-goal">${head(`<button class="btn sm" data-act="nutHealthOpen">Health check</button>`)}
    <p class="nut-headline">Steady meals and snacks</p>
    <p class="muted">Build a steady daily rhythm of balanced meals, variety and hydration to fuel your training and recovery.</p></section>`;
  }
  if (!v || v.missing?.length) return `<section class="card nut-goal">${head("")}<p class="muted">Add your ${(v?.missing?.length ? v.missing : ["age", "height", "weight"]).join(", ")} and the app picks a goal, or pick one yourself.</p><div class="row-end"><button class="btn sm primary" data-act="nutGoalOpen">Pick a goal</button></div></section>`;
  const b = v.block, rec = v.rec, off = numbersOff(d, v), auto = (s.pursue || "auto") === "auto", base = b.kind === "baseline";
  const title = v.rapid ? "Slow down: maintenance this week" : v.kind === "break" ? "Diet break this week" : v.kind === "holiday" ? "Time off: eat at maintenance" : base ? "Two weeks at maintenance first" : b.kind === rec.kind ? rec.headline : D.BLOCK_NAMES[b.kind];
  // The pace the calories really give, not the one that was asked for.
  const pace = !off && (v.kind === "lose" || v.kind === "gain") && v.pace != null ? Math.round(Math.abs(v.pace) * 10) / 10 : null, slow = v.kind === "lose" && pace !== null && v.pace > -0.15;
  const next = v.kind === "break" ? "A week at maintenance. Fat loss picks up again next week."
    : base ? `This measures what you burn. Then: ${D.BLOCK_NAMES[rec.kind].toLowerCase()}.`
    : b.kind === "maintain" && b.reason === "rest" ? "You have spent enough of this year in a calorie cut. Hold here for a few weeks, then the next one can start."
    : b.kind === "maintain" && rec.kind !== "maintain" ? "This holds your new weight before the next push."
    : v.held ? "At your size, strength training builds muscle without extra calories, so your target stays at what you burn."
    : slow && !off ? "The lowest safe target is close to what you burn, so your weight will move slowly. More daily steps help more than eating less." : "";
  const rate = pace >= 0.1 && !slow ? ` · ${v.kind} about ${pace}% a week` : "";
  const alerts = off ? [] : [...new Set((v.monitors || []).filter(m => m.action === "pause" || m.action === "edSafe").map(m => m.message))];
  const urgent = alerts.filter(m => !bannerOff(T(), "nutMonitor", m)), putAway = alerts.filter(m => !urgent.includes(m)); // a dismissed alert moves into the list below
  // The health check prompt has its own line below, until the player dismisses it: then the same fact stays in the list under
  // "How this was worked out", so a careful target is never left unexplained.
  const screen = !!v.safety.needs?.screen && !s.healthPromptDismissed, review = !v.safety.needs?.screen && !!v.safety.needs?.statement && !s.clinicianPromptDismissed, seen = new Set(urgent);
  const also = v.aims || { aims: [], notes: [], tensions: [] };
  const facts = [...rec.why, ...also.tensions.slice(1).map(x => x.text), ...also.notes.map(x => x.text), ...(off ? [] : [`You burn about ${energy(v.tdee.kcal, s)} ${eu(s)} a day, ${v.tdee.source === "formula" ? "estimated from your body figures. Two or three weeks of logging makes it more accurate" : `measured from your food and weight over ${v.tdee.loggedDays} logged days`}.`]),
    ...putAway, ...(v.safety.reasons || []).filter(r => !(screen && r.code === "unscreened")).map(r => r.message), ...(off ? [] : (v.plan.notes || []).filter(n => !(screen && UNSCREENED.test(n.text))).map(n => n.text))]
    .filter(x => x && !seen.has(x) && seen.add(x));
  const marks = v.markers.list.filter(m => !facts.some(f => f.includes(`${m.label} ${m.value}`))); // a figure already in the text is not listed again
  const endLine = endDateLine(d, v);
  return `<section class="card nut-goal">${head(`<span class="inline">${auto && !base && rec.kind !== v.kind && rec.kind !== b.kind ? `<button class="btn sm primary" data-act="nutPursue" data-v="${rec.kind}">Use suggestion: ${esc(D.BLOCK_NAMES[rec.kind])}</button> ` : ""}<button class="btn sm" data-act="nutGoalOpen">Change</button></span>`)}
  <p class="nut-headline">${esc(title)}</p>
  ${endLine ? `<p class="caption">Week ${v.weeksIn} of ${b.weeks}${rate}${auto ? "" : " · your pick"}</p>${endLine}` : `<p class="caption">Week ${v.weeksIn}${b.weeks ? ` of ${b.weeks} · to ${shortDate(v.roadmap[0].end)}` : ""}${rate}${auto ? "" : " · your pick"}</p>`}
  ${also.aims.length ? `<p class="caption">Also: ${esc(also.aims.map(aimLabel).join(", "))}</p>` : ""}
  ${next ? `<p>${esc(next)}</p>` : ""}${urgent.map(m => `<div class="nut-prompt" role="note"><p>${esc(m)}</p><span class="inline">${bannerDismiss("nutMonitor", m, "Dismiss", "btn link sm")}</span></div>`).join("")}${also.tensions[0] ? `<p>${esc(also.tensions[0].text)}</p>` : ""}
  ${v.review && !off ? `<p class="nut-review">${I("chart")} Weekly review: ${energy(v.review.from, s)} to ${energy(v.review.to, s)} ${eu(s)}, from your intake and weight trend.</p>` : ""}
  <ol class="nut-road">${v.roadmap.map(r => `<li class="${r.now ? "now" : ""}"><b>${esc(r.name)}</b><span>${r.weeks ? `${r.weeks} wk` : "ongoing"}</span><small>${r.now ? "now" : `from ${shortDate(r.start)}`}</small></li>`).join("")}</ol>
  ${base ? `<button class="btn sm" data-act="nutSkipBaseline">Skip and start now</button>` : ""}
  ${screen ? `<div class="nut-prompt" role="note"><p class="caption">Your targets stay extra careful until you answer the health check.</p><span class="inline"><button class="btn sm" data-act="nutHealthOpen">Answer the health check</button><button class="btn sm" data-act="nutHealthNone">None apply to me</button><button class="btn link sm" data-act="nutDismissPrompt" data-k="healthPromptDismissed">Dismiss</button></span></div>` : review ? `<div class="nut-prompt" role="note"><span class="inline"><button class="btn sm" data-act="nutHealthOpen">Record a clinician's review</button><button class="btn link sm" data-act="nutDismissPrompt" data-k="clinicianPromptDismissed">Dismiss</button></span></div>` : ""}
  <details><summary>How this was worked out</summary><ul class="nut-why">${facts.map(w => `<li>${esc(w)}</li>`).join("")}</ul>
  ${!off && marks.length ? `<dl class="nut-markers">${marks.map(m => `<div><dt>${esc(m.label)}</dt><dd>${esc(m.value)}<small>${esc(m.note)}</small></dd></div>`).join("")}</dl>` : ""}
  ${!off && bodyCheckinsAllowed(v) && (v.markers.source === "bmi" || v.markers.source === "none") ? `<div class="nut-measure"><p class="caption">A waist measurement makes this more accurate.</p><button class="btn sm" data-act="nutWaistOpen">Open weekly check-in</button></div>` : ""}</details></section>`;
}
/** A fat-loss or recomposition block's end date, said as "based on 100% adherence", and what days over target have added. */
function endDateLine(d, v) {
  const end = dietEnd(d, v);
  if (!end) return "";
  const s = d.settings, todayOver = end.overDays.find(o => o.date === today());
  const added = end.setbackDays > 0 && !(todayOver && end.overDays.length === 1) ? `Days over your calorie target have added ${daysText(end.setbackDays)} to ${longDate(end.planned)}.` : "";
  const now = todayOver ? `Today is ${energy(todayOver.overKcal, s)} ${eu(s)} over target, which sets you back ${daysText(todayOver.days)}.` : "";
  const trend = trendLine(d, v, end);
  return `<div class="nut-end"><p class="nut-end-date">${I("calendar")} Ends ${esc(longDate(end.end))}</p><p class="caption">Based on 100% adherence: every day from here at your calorie target.</p>${added || now ? `<p class="caption">${esc([added, now].filter(Boolean).join(" "))}</p>` : ""}${trend ? `<p class="caption">${esc(trend)}</p>` : ""}</div>`;
}
/** A goal weight as the person reads weights: "82.5 kg" or "182 lb". */
const weightText = kg => (unit() === "kg" ? `${Math.round(kg * 10) / 10} kg` : `${Math.round(kg * 2.20462)} lb`);
/** When the weigh-in trend reaches the goal weight at its current pace (rule A10). Empty with no goal weight, or where weigh-ins or weight targets are off. */
function trendLine(d, v, end) {
  const goalKg = Number(d.settings.goalWeightKg) || 0;
  if (!goalKg || v.safety?.allow?.weighIn === false || v.safety?.allow?.weightTargets === false) return "";
  const t = trendEnd({ weights: allWeights(d), block: v.block, today: today(), goalKg });
  if (!t || t.state === "reached") return "";
  const goal = weightText(goalKg);
  if (t.state === "early") return `From ${shortDate(t.from)}, your weigh-in trend will also give a date for ${goal}.`;
  if (t.state === "few") return `Weigh in at least twice a week for three weeks to get a date for ${goal} from your trend.`;
  if (t.state === "flat") return `Your weigh-in trend is not falling yet, so it cannot give a date for ${goal}.`;
  if (t.state === "far") return `At your weigh-in trend's current pace, ${goal} is more than 8 weeks away.`;
  return `If your weigh-in trend keeps its pace, you reach ${goal} on ${longDate(t.date)}.${t.date > end.end ? " That is after this block ends, so it would take another block." : t.date < end.end ? " The plan moves on when your trend gets there." : ""}`;
}
const UNSCREENED = /not answered the health questions|until you answer the health check/i;
const GOAL_BLURBS = {
  auto: "The app suggests from your training, priorities and body figures, and says why. Your pick always wins.",
  lose: "A steady deficit. The first 5 to 10% of bodyweight is the block that counts.",
  gain: "A small surplus, about 0.25% of bodyweight a week, with high protein.",
  recomp: "Trade fat for muscle at a small deficit. Works best in your first year of lifting.",
  maintain: "Hold your weight and fuel the training.",
  habits: "No numbers. Steps, sleep and protein habits only.",
};
/** Every eating-goal choice: a vetoed one names its blocker and opens the health check instead of picking. */
function nutritionGoalRows() {
  const s = state().settings, cur = s.pursue || "auto", v = dietToday();
  const noDeficit = v.safety?.allow?.deficit === false, noSurplus = v.safety?.allow?.surplus === false;
  const vetoMsg = v.safety?.reasons?.[0]?.message || "Not available right now.";
  return D.PURSUE.map(([id, label]) => {
    const veto = ((id === "lose" || id === "recomp") && noDeficit) || (id === "gain" && noSurplus) ? vetoMsg : null;
    if (veto) return `<button class="row-btn" data-act="nutHealthOpen"><div><b>${esc(label)}</b><small>Not available: ${esc(veto)} — review the health check.</small></div></button>`;
    return `<button class="row-btn${cur === id ? " on" : ""}" data-act="nutGoalPick" data-v="${id}" aria-pressed="${cur === id}"><div><b>${esc(label)}</b><small>${esc(GOAL_BLURBS[id] || "")}</small></div></button>`;
  }).join("");
}
/** The Goal tab's eating-goal block: the current goal card first, then the picker with the same choices as the sheet. */
export function nutritionGoalCard() {
  if (!cur()) return "";
  const d = state(), v = dietToday();
  return goalCard(d, v);
}
/** The eating goal where training goals live too: the Goal tab carries the same picker as the Nutrition sheet. */
function nutGoalSheet() {
  const v = dietToday();
  if (isEdSafe(v)) {
    return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Nutrition goal</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
    <p>${esc(MESSAGES.edSafe)}</p>${edHelpHtml()}
    <div class="row-end"><button class="btn primary" data-act="closeSheet">Done</button></div></div></div>`;
  }
  return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Nutrition goal</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
  <p class="caption">Separate from your training goal: you can train for strength while eating to cut, or any mix. The app's pick follows your training, priorities and body figures.</p>
  ${nutritionGoalRows()}
  <button class="btn" data-act="nutSheet" data-g="goal">Other aims, pace and what comes next</button></div></div>`;
}
function aimsChanged() { ui.nutritionPlan = []; ui.nutritionAuto = null; commit(); render(); }
/** The rows being swapped in: today's diary, or the plan on screen. */
const swapRows = from => (from === "log" ? state().log[today()] || [] : ui.nutritionPlan?.length ? ui.nutritionPlan : ui.nutritionAuto?.plan || []);
const SWAPS_SHOWN = 6;
function nutSwapSheet(sh) {
  const d = state(), rows = swapRows(sh.from), row = rows[sh.i], foods = swapFoods(d.customFoods);
  if (!row) return "";
  const v = dietToday(), noNums = numbersOff(d, v) || isEdSafe(v), s = noNums ? { ...d.settings, tracking: "hidden" } : d.settings, meal = row.mealName || (typeof row.meal === "string" ? row.meal : N.mealName(row.meal));
  const role = sh.role || roleOf(foodOf(row, foods), row) || "protein", all = swapOptions(row, { settings: d.settings, role, foods, log: d.log, others: rows.filter(r => r !== row && (r.mealName || r.meal) === (row.mealName || row.meal)), date: today() });
  const usual = all.filter(o => o.fit > 0), first = (usual.length ? usual : all).slice(0, SWAPS_SHOWN), list = sh.more ? all : first;
  const amtText = item => (noNums ? N.friendlyPortion(item, foods) : N.qtyText(item, s));
  const numbers = o => (s.tracking === "hidden" ? "" : ` · ${energy(o.values.kcal, s)} ${eu(s)}${s.tracking === "simple" && role !== "protein" ? "" : ` · ${o.values[role]} g ${role === "carbs" ? "carbs" : role}`}`);
  return `<div class="sheet-wrap"><div class="sheet small nut-swaps"><header><h2>Swap ${esc(plainName(row.name))}</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
  <p class="caption">${esc(meal)} · ${esc(amtText(row))}${s.tracking === "hidden" ? "" : ` · ${energy(row.kcal, s)} ${eu(s)}`}</p>
  <div class="chips" role="group" aria-label="Swap for">${ROLES.map(([id, label]) => `<button class="chip ${id === role ? "on" : ""}" data-act="nutSwapRole" data-v="${id}" aria-pressed="${id === role}">${label}</button>`).join("")}</div>
  <div class="nut-swap-list">${list.map(o => `<button class="row-btn" data-act="nutSwapPick" data-id="${esc(o.food.id)}"><div><b>${esc(plainName(o.food.name))}</b><small>${esc(amtText(o))}${numbers(o)}</small></div></button>`).join("") || `<p class="muted">Nothing else fits your food rules here.</p>`}</div>
  ${!sh.more && all.length > first.length ? `<button class="btn" data-act="nutSwapMore">Show ${all.length - first.length} more</button>` : ""}</div></div>`;
}
export function nutSheets(s) {
  if (s?.name === "nutGoal") return nutGoalSheet();
  if (s?.name === "nutSwap") return nutSwapSheet(s);
  if (s?.name === "nutLoadMeal") return nutLoadMealSheet(s);
  if (s?.name === "nutPlanGuide") return nutPlanGuideSheet();
  return "";
}
/** Load a saved custom meal into one of today's meals: each saved plate, logged as-is into that meal. */
function nutLoadMealSheet(sh) {
  const d = state(), meal = sh.meal, list = d.savedMeals || [];
  return `<div class="sheet-wrap"><div class="sheet small nut-swaps"><header><h2>Load into ${esc(meal)}</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
  <div class="nut-swap-list">${list.map((m, i) => `<button class="row-btn" data-act="nutLogSavedMeal" data-i="${i}"><div><b>${esc(m.name)}</b><small>${esc((m.items || []).map(e => plainName(e.name)).join(", ").slice(0, 120))}</small></div></button>`).join("") || `<p class="muted">No saved meals yet. Log foods to ${esc(meal)}, then tap Save on its row.</p>`}</div></div>`;
}
/** Three questions before the plan is built: which meals, familiar foods first, eating style. The sheet writes nothing
 *  until Build: planning stays a choice, and logging each row (or the whole day) stays a second choice after that. */
function nutPlanGuideSheet() {
  const d = state(), s = d.settings, meals = N.mealNames(s), logged = new Set((d.log[today()] || []).map(e => e.meal));
  const hasHistory = Object.values(d.log || {}).some(rows => (rows || []).length);
  return `<div class="sheet-wrap"><div class="sheet small form nut-sheet"><header><h2>Build today's plan</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
  <p class="caption">Three quick choices, then your plan is built. Nothing is logged until you tap it.</p>
  <div class="field"><span>Meals to fill in</span>${meals.map(m => `<label class="check"><input type="checkbox" name="pgMeal" value="${esc(m)}"${logged.has(m) ? "" : " checked"}${logged.has(m) ? " disabled" : ""}>${esc(m)}${logged.has(m) ? " (already logged)" : ""}</label>`).join("")}</div>
  ${hasHistory ? `<label class="check"><input type="checkbox" name="pgFav" checked>Start from foods I already eat</label>` : ""}
  <div class="field"><span>Eating style</span><div class="chips" role="radiogroup" aria-label="Eating style">${DIET_STYLES.map((x, i) => `<label class="chip${s.dietStyle === x.id ? " on" : ""}"><input type="radio" name="pgStyle" value="${esc(x.id)}"${s.dietStyle === x.id ? " checked" : ""}>${esc(x.label)}</label>`).join("")}</div></div>
  <footer class="row-end"><button class="btn primary" data-act="nutPlanGuided">Build my plan</button></footer></div></div>`;
}

/** The 0-100 score of one day's entries. An open day (`final: false`) loses points only for what cannot be undone. */
function dayScore(d, entries, t, final) {
  const byId = new Map(allFoods(d).map(f => [String(f.id), f]));
  return N.nutritionScoreDay(entries, t, id => byId.get(String(id)), { final, bannedIds: d.settings?.bannedFoodIds || [] });
}
const yesterday = () => engineDay(new Date(Date.now() - 864e5), ui.nutrition?.data.settings.dayStartHour || 0);
/** The day's score in words: the number, what took points off, what is still to eat for a full score, and yesterday's final number. */
export function scoreText(d, t, entries) {
  const before = d.log?.[yesterday()] || [], was = before.length ? `Yesterday finished at ${dayScore(d, before, t, true).score}/100.` : "";
  if (!entries?.length) return { score: null, lead: "Nutrition score", detail: "Starts at 100 with your first food today. Junk food and going over your targets take points off.", was };
  const sc = dayScore(d, entries, t, false);
  const off = sc.deductions.map(x => `${x.points} off for ${x.reason}`).join(", ");
  const left = sc.toGo.slice(0, 3).map(x => (x.unit === "kcal" ? `${energy(x.amount, d.settings)} ${eu(d.settings)}` : `${x.amount} ${x.unit}`)).join(", ");
  const overate = sc.overate ? " Overate today: a banned food was logged or the day is over its calorie target." : "";
  return { score: sc.score, lead: "Nutrition score so far", detail: `${off ? `${off}.` : "Nothing taken off."}${overate}${left ? ` Still to eat today for a full score: ${left}.` : ""}`, was };
}
function scoreLine(d, v, t, entries) {
  const x = scoreText(d, t, entries);
  return `<p class="nut-score" role="status">${x.lead} <b>${x.score == null ? "" : `${x.score}/100`}</b><span class="muted"> ${esc(x.detail)}${x.was ? ` ${esc(x.was)}` : ""}</span></p>`;
}
function todayCard(d, v, totals, entries) {
  const s = d.settings, t = goalsOf(v), tr = s.trackers || {};
  if (isEdSafe(v)) {
    return `<section class="card nut-today nut-ed-safe"><h3>${I("plate")} Today</h3><p class="muted">Regular meals and snacks matter more than numbers. Log foods by name whenever it helps you keep a steady routine — calorie, macro and weight numbers stay off.</p></section>`;
  }
  if (numbersOff(d, v)) {
    const safetyOff = v?.safety?.allow?.dailyNumber === false && d.settings.tracking !== "hidden" && v?.kind !== "habits";
    return `<section class="card nut-today"><h3>${I("plate")} Today</h3><p class="muted">${safetyOff ? "Numbers are off because of your health answers. You can still log what you eat." : "Numbers are hidden. You can still log what you eat."}</p></section>`;
  }
  if (!t) return `<section class="card nut-today"><h3>${I("plate")} Today</h3><p class="muted">${v?.missing?.length ? `Add your ${v.missing.join(", ")} to get daily targets.` : esc(v?.plan?.notes?.[0]?.text || "No calorie target right now. You can still log what you eat.")}</p>${scoreLine(d, v, null, entries)}</section>`;
  const overate = dayScore(d, entries, t, false).overate;
  return `<section class="card nut-today"><h3>${I("plate")} Today${v.highDay ? ` <span class="chip">Higher day</span>` : ""}</h3>
  <div class="nut-hero-wrap">${nutRing(totals.kcal, t.kcal, s)}<div class="nut-macros">${bar("Protein (floor)", totals.protein, t.proteinG, "g", MACRO_COLORS.protein)}${s.tracking === "full" ? bar("Fat", totals.fat, t.fatG, "g", MACRO_COLORS.fat) + bar("Carbs", totals.carbs, t.carbsG, "g", MACRO_COLORS.carbs) : ""}</div></div>
  ${overate ? `<p class="nut-miss">${I("warning")} Overate today: a food you banned was logged, or the day is over its calorie target.</p>` : ""}
  ${scoreLine(d, v, t, entries)}
  ${s.tracking === "full" && tr.fiber ? bar("Fiber", totals.fiber, t.fiberG, "g", MACRO_COLORS.fiber) : ""}${s.tracking === "full" ? Object.entries(LIMITS).map(([id, [label, field, cap, u]]) => tr[id] && !(id === "sodium" && v.safety?.allow?.sodiumCoaching === false) ? bar(`${label} (limit)`, totals[field], cap(t.kcal), u) : "").join("") : ""}${s.tracking === "full" && tr.alcohol ? `<p class="caption">Alcohol today: ${Math.round(totals.alcohol)} g</p>` : ""}${tr.water && t.waterMl ? `<p class="caption">${volume((d.daily?.[today()] || {}).waterMl || 0, s)} of ${volume(t.waterMl, s)} today. ${esc(waterWhy(waterContextFor(trainingContext().weekdays, v.kind, today())))}</p>` : ""}</section>`;
}

const CHECKS = [["hunger", "Hunger"], ["energy", "Energy"], ["mood", "Mood"]];
/** Today's check-in (steps, hunger, energy, mood). Lives on Home. */
export function checkinCard(d = state()) {
  const tr = d.settings.trackers || {}, day = d.daily?.[today()] || {}, scales = CHECKS.filter(([k]) => tr[k]);
  if (!(tr.steps || scales.length)) return "";
  return `<section class="card form nut-checkin"><h3>${I("check")} Check-in</h3>
  ${tr.steps ? `<label class="field">Steps today<input name="nutSteps" type="number" min="0" max="100000" value="${day.steps || ""}" data-change="nutSteps"></label>` : ""}
  ${scales.map(([k, label]) => `<div class="nut-scale"><span>${label}</span>${[1, 2, 3, 4, 5].map(n => `<button class="btn sm ${day[k] === n ? "primary" : ""}" data-act="nutScale" data-k="${k}" data-n="${n}" aria-label="${label} ${n} of 5" aria-pressed="${day[k] === n}">${n}</button>`).join("")}</div>`).join("")}</section>`;
}

const allFoods = d => [...d.customFoods, ...N.FOODS];
const planFoods = d => swapFoods(d.customFoods); // the planner also cooks with the staples a swap offers
/** What the log-time warning says: which macros went over, what fits, and where else it fits. */
const fitNote = a => {
  const bits = [`That is ${a.over.map(o => `${o.overBy}${o.unit} over on ${o.label}`).join(" and ")}.`];
  if (a.fitGrams) bits.push(`${a.fitGrams} g would fit today's plan.`);
  if (a.fitMeal) bits.push(`Or have it at ${a.fitMeal} (${a.fitMealKcal} kcal room).`);
  else if (!a.fitGrams) bits.push("Tomorrow's plan has room for the full amount.");
  return bits.join(" ");
};
function searchResults(d, s = d.settings, edMode = false) {
  const found = ui.nutritionSearch || [];
  const topUnit = ui.nutritionUnit || "serving", topQty = Number(ui.nutritionGrams) || 0;
  const hideGrams = edMode || s.tracking === "hidden";
  // A food the player banned logs with a warning instead of hiding behind a block: it keeps its row and its + button.
  // A food outside the player's rules logs the same way, with its reason in the row: nothing matching a search is un-loggable.
  // Ten results a page: the list replaces itself instead of growing into a wall.
  const allHits = found;
  const pages = Math.max(1, Math.ceil(allHits.length / 10)), page = Math.min(Math.max(0, Number(ui.nutritionPage) || 0), pages - 1);
  ui.nutritionPage = page;
  const hits = allHits.slice(page * 10, page * 10 + 10);
  if (!ui.nutritionQuery) return "";
  const rows = hits.map(({ food, check }) => {
    const idKey = String(food.id);
    const over = ui.nutritionRowQty?.[idKey];
    const resolved = resolveFoodMeasure(food, over || { qty: topQty, unit: topUnit });
    const opts = unitOptionsFor(food);
    const dsId = food.dataset || datasetTier(food).id;
    // One plain word for where the numbers come from: the three USDA datasets all read "USDA".
    const dsLabel = ["sr", "foundation", "survey"].includes(dsId) ? "USDA" : dsId === "curated" ? "Basics" : food.datasetLabel || datasetTier(food).label;
    const mergedNote = food.mergedCount > 1 ? ` · ${food.mergedCount} merged` : "";
    const badge = `<span class="nut-ds-badge ds-${dsLabel === "USDA" ? "usda" : esc(dsId)}" title="${dsLabel === "USDA" ? "Values from USDA FoodData Central" : dsLabel === "Basics" ? "Endgame's own table of everyday foods" : "Where these values come from"}${food.mergedSources?.length > 1 ? `: ${esc(food.mergedSources.join(", "))}` : ""}">${esc(dsLabel)}${esc(mergedNote)}</span>`;
    const junkTag = food.junk ? ` <span class="nut-ds-badge ds-junk" title="Junk food: ${N.JUNK_POINTS} points off the day's score for each serving">Junk food</span>` : "";
    const isBanned = check.bannedFood || N.bannedIdsOf(s).has(idKey);
    const bannedTag = isBanned ? ` <span class="nut-ds-badge ds-junk" title="You banned this food: logging it counts as overate, ${N.BANNED_POINTS} points off for each serving">Banned</span>` : "";
    const flag = check.ok ? (check.unverified ? " (label not checked)" : "") : check.bannedFood ? " (banned: logging counts as overate)" : ` (outside your rules: ${check.blockedBy})`;
    const portionOpts = opts.filter(o => o.value.startsWith("p:"));
    const qtyCtl = edMode
      ? (portionOpts.length ? `<div class="nut-row-qty" role="group" aria-label="Serving for ${esc(plainName(food.name))}"><select data-id="${esc(idKey)}" data-change="nutRowUnit" aria-label="Serving for ${esc(plainName(food.name))}">${portionOpts.map(o => `<option value="${esc(o.value)}"${o.value === resolved.unitValue ? " selected" : ""}>${esc(o.label)}</option>`).join("")}</select></div>` : `<div class="nut-row-qty"></div>`)
      : `<div class="nut-row-qty" role="group" aria-label="Amount for ${esc(plainName(food.name))}"><input type="number" inputmode="decimal" min="0.1" max="10000" step="any" value="${esc(trimNum(resolved.qtyValue))}" data-id="${esc(idKey)}" data-change="nutRowAmt" aria-label="Quantity for ${esc(plainName(food.name))}"><select data-id="${esc(idKey)}" data-change="nutRowUnit" aria-label="Unit for ${esc(plainName(food.name))}">${opts.map(o => `<option value="${esc(o.value)}"${o.value === resolved.unitValue ? " selected" : ""}>${esc(o.label)}</option>`).join("")}</select>${!hideGrams && resolved.unitValue !== "g" ? `<small class="nut-g-eq">${Math.round(resolved.grams)} g</small>` : ""}</div>`;
    const logLabel = edMode ? (resolved.unitValue.startsWith("p:") ? resolved.label : "") : resolved.label;
    const act = `<button class="nut-act add" data-act="nutLog" data-id="${esc(idKey)}" data-g="${resolved.grams}" data-serving="${esc(logLabel)}" aria-label="Log ${logLabel ? esc(logLabel) + " of " : ""}${esc(food.name)}" title="Log ${logLabel ? esc(logLabel) : esc(food.name)}">${I("plus")}</button>`;
    const scaled = N.scaleFood(food, resolved.grams);
    return `<tr class="item ${check.ok ? "" : "flag"} nut-res-row"><td class="food nut-res-food" colspan="2"><span>${esc(plainName(food.name) + flag)}</span>${junkTag}${bannedTag} ${badge}${qtyCtl}${macroLine(scaled, s)}</td>${numCells(scaled, s)}<td class="act">${act}</td></tr>`;
  }).join("");
  const head = `<colgroup><col><col class="c-amt">${columns(s).map(() => `<col class="c-n">`).join("")}<col class="c-act"></colgroup><thead><tr><th scope="col" colspan="2">Search result</th>${columns(s).map(([k, long, short]) => `<th scope="col" class="n"><span class="w">${k === "kcal" && s?.energyUnit === "kj" ? "Energy kJ" : long}</span><span class="s">${k === "kcal" && s?.energyUnit === "kj" ? "kJ" : short}</span></th>`).join("")}<th scope="col"><span class="sr-only">Action</span></th></tr></thead>`;
  const asked = esc(String(ui.nutritionQuery).slice(0, 60));
  const retry = `<button class="btn link sm" data-act="nutSearch">Retry</button>`;
  // What the search did, said plainly: a typo it read another way, or no food that holds every word.
  const readAs = ui.nutritionRead && hits.length ? `<p class="caption">No food is called "${asked}". Showing "${esc(ui.nutritionRead)}".</p>` : "";
  const partOnly = hits.length && hits.every(r => r.food.partial) ? `<p class="caption">No food matches all of "${asked}". These match part of it:</p>` : "";
  // The basics answer at once; the full list follows on a first search, and says so when it cannot load.
  const fullList = !hits.length ? "" : ui.nutritionLoading ? `<p class="caption">Loading the full food list…</p>` : ui.nutritionLoadFailed && !genericLoaded() ? `<p class="caption blocked">${I("warning")} Only the everyday basics are showing: the full food list did not load. ${retry}</p>` : "";
  const emptyState = hits.length ? "" : ui.nutritionLoading ? `<p class="caption">Loading food database…</p>` : ui.nutritionLoadFailed && !genericLoaded() ? `<p class="caption blocked">${I("warning")} Could not load the food database right now, and the everyday basics have no "${asked}". ${retry}</p>` : `<p class="caption">No food matches "${asked}". Add it as your own food below.</p>`;
  const pager = allHits.length > 10 ? `<div class="row-between"><span class="caption">${page * 10 + 1}–${Math.min(allHits.length, page * 10 + 10)} of ${allHits.length}</span><span>${page > 0 ? `<button class="btn sm" data-act="nutPageBack">Back</button>` : ""} ${page < pages - 1 ? `<button class="btn sm" data-act="nutPageNext">Next</button>` : ""}</span></div>` : "";
  return `${readAs}${partOnly}${rows ? `<table class="nut-table nut-results diary${s?.energyUnit === "kj" ? " kj" : ""}">${head}<tbody>${rows}</tbody></table>${pager}` : ""}${fullList}${emptyState}`;
}

export function nutritionView() {
  if (!ui.pdImportTried && !((state().log[today()] || []).length)) {
    ui.pdImportTried = true;
    readPortionDaily().then(pd => {
      if (!pd) return;
      const merged = N.autoImportNutrition(state(), pd, today());
      if (merged !== state()) { put(merged); render(); }
    }).catch(() => {});
  }
  const d = state(), s = d.settings, v = dietToday(), edMode = isEdSafe(v), hideNums = numbersOff(d, v) || edMode, targets = hideNums ? null : goalsOf(v);
  // One row per food per meal: rows that earlier logging left apart are added up once and saved (totals do not change).
  const todays = d.log[today()] || [], tidy = N.consolidateDiary(todays);
  if (tidy.length !== todays.length) { d.log[today()] = tidy; commit(); }
  const planSpec = N.resolveMealPlanTargets(targets, s), planTargets = planSpec.targets;
  const sEff = hideNums ? { ...s, tracking: "hidden" } : s; // hidden numbers hide in every table, not only the Today card
  const entries = d.log[today()] || [], totals = N.dayTotals(entries), hint = targets ? N.nextFoodHint(entries, targets, s, allFoods(d)) : null;
  const meals = N.mealNames(s), current = N.defaultMeal();
  const lastMeal = readLastMeal(), stickyMeal = ui.nutritionMeal || (meals.includes(lastMeal) ? lastMeal : current); // the meal of the last log, until the tab is left
  // Yesterday, for per-meal copy: each meal copies exactly as it was logged.
  const ydt = new Date(today() + "T12:00:00"); ydt.setDate(ydt.getDate() - 1);
  const yKey = `${ydt.getFullYear()}-${String(ydt.getMonth() + 1).padStart(2, "0")}-${String(ydt.getDate()).padStart(2, "0")}`;
  const yLog = d.log[yKey] || [];
  const copyFrom = yLog.length ? { date: yKey, short: shortDate(yKey), byMeal: Object.fromEntries(meals.map(m => [m, yLog.filter(e => e.meal === m)])) } : null;
  // The day starts empty: a plan exists only after the player presses Build today's plan.
  ui.nutritionAuto = null;
  let plan = ui.nutritionPlan || [];
  const planIntro = hideNums
    ? `<p class="caption">Balanced meal structure across your day — protein, produce, grains and healthy fats at every meal.</p>`
    : !planSpec.personalized
      ? `<p class="caption">Balanced everyday meal structure. Add your ${(v?.missing?.length ? v.missing : ["age", "height", "weight"]).join(", ")} any time to tailor portion sizes to your body.</p>`
      : "";
  const curTab = ui.tab || "nutrition";
  if (ui.nutTipVisit !== curTab) { ui.nutTipVisit = curTab; ui.nutTipIdx = (Number.isInteger(ui.nutTipIdx) ? ui.nutTipIdx + 1 : Math.floor(Math.random() * 100)); }
  const tip = pickNutritionTip(d, v, ui.nutTipIdx);
  return `<div class="page nutrition"><div class="page-head-art"><img class="page-art" src="./dragon-nutrition.webp?v=px831" alt="" width="61" height="64" loading="lazy" decoding="async"><h1 class="page-title">Nutrition</h1></div>
  ${medicalDisclaimerBanner(d, v)}
  <p class="nut-tip" role="note">${I("bulb", { size: 16 })} <span><b>Tip:</b> ${esc(tip)}</span></p>
  <div class="nut-layout"><div class="nut-side">
  ${todayCard(d, v, totals, entries)}
  ${hint ? `<section class="card coach-line"><span>${I("chat")}</span><p>${esc(hint.text)}</p></section>` : ""}
  </div><div class="nut-main">
  <section class="card form nut-log"><h3>Log food</h3>
  <div class="nut-search"><input name="nutQuery" type="search" value="${esc(ui.nutritionQuery || "")}" data-results="foodResults" data-enter="nutSearch" enterkeyhint="search" aria-label="Search foods" placeholder="Search foods: chicken wings, oreos, turkey sandwich…"><select name="nutMeal" aria-label="Meal">${meals.map(m => `<option ${m === stickyMeal ? "selected" : ""}>${esc(m)}</option>`).join("")}</select><button class="btn primary" data-act="nutSearch">Search</button></div>
  <div id="foodResults">${searchResults(d, sEff, edMode)}</div>
  <details><summary>Add your own food</summary><label class="field">Name<input name="cfName" maxlength="80"></label>${sEff.tracking === "hidden" ? "" : `<p class="caption">From the label, per 100 g</p><div class="nut-own">${[["cfKcal", "Calories"], ["cfProtein", "Protein g"], ["cfFat", "Fat g"], ["cfCarbs", "Carbs g"], ["cfServing", "One serving g"]].map(([n, l]) => `<label class="field">${l}<input name="${n}" type="number" inputmode="decimal" min="0" step="0.1"${n === "cfServing" ? ` placeholder="Optional"` : ""}></label>`).join("")}</div>`}<button class="btn" data-act="nutCustom">Add food</button></details>
  ${entries.length ? `<div class="nut-save"><span class="inline"><input name="nutSaveName" placeholder="Name this meal" aria-label="Name for a saved meal"><select name="nutSaveFrom" aria-label="Meal to save">${meals.filter(m => entries.some(e => e.meal === m)).map(m => `<option>${esc(m)}</option>`).join("")}</select><button class="btn sm" data-act="nutSaveMeal">Save meal</button></span></div>` : ""}
  ${d.savedMeals.length ? `<div class="nut-saved"><h4>Saved meals</h4>${d.savedMeals.map((m, i) => `<span class="nut-chip"><button class="btn sm" data-act="nutLogSaved" data-i="${i}">${esc(m.name)}</button><button class="nut-act" data-act="nutDropSaved" data-i="${i}" aria-label="Delete saved meal ${esc(m.name)}">${I("close")}</button></span>`).join("")}</div>` : ""}</section>
  <section class="card nut-day"><h3>${I("plate")} Meals today</h3>${missLine(d, s, v)}${mealsTable(entries, targets, sEff, copyFrom, edMode)}</section>
  <section class="card nut-plan"><h3>${I("calendar")} Meal plan</h3>${planIntro}<button class="btn primary" data-act="nutPlanGuide">Build today's plan</button>${plan.length ? `${planTable(plan, sEff, T().settings?.deepCoaching ? m => foodWhy(m, { rows: plan, targets: planTargets, settings: sEff }) : null, { hideGrams: hideNums, foods: planFoods(d) })}${targets ? planGap(plan, entries, targets, sEff) : ""}<div class="row-end"><button class="btn sm primary" data-act="nutLogDay">Log the whole day</button></div>` : ""}</section>
  </div></div>
  <p class="caption">${s.medicalDisclaimerDismissed ? "" : "Always read the label for allergies. "}Food values: USDA FoodData Central and Endgame's own table of everyday foods.</p></div>`;
}

/** When the foods a player's rules leave cannot reach the target, the plan says so instead of looking complete. */
function planGap(plan, entries, targets, s) {
  const short = targets.kcal - N.dayTotals([...entries, ...plan]).kcal;
  if (!columns(s).length || short < targets.kcal * 0.1) return "";
  return `<p class="caption">This plan is ${energy(short, s)} ${eu(s)} under your target. Add a snack, or save more foods you can eat with Add your own food.</p>`;
}

/** Miss streak: days ending yesterday without every meal logged, with a 7-day strip.
 *  Missed days count as over target for fat and carbs — the strip is the accountability. */
function missLine(d, s, v) {
  if (v?.safety?.allow?.streaks === false) return "";
  const tk = today(), names = N.mealNames(s), first = N.logStart(d.log);
  const full = rows => names.every(n => (rows || []).some(e => e.meal === n));
  const keyOf = dt => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
  if (!first) return `<p class="caption">Log every meal for a day and your 7-day run starts here.</p>`;
  const dots = [];
  for (let i = 6; i >= 0; i--) {
    const dt = new Date(tk + "T12:00:00"); dt.setDate(dt.getDate() - i);
    const key = keyOf(dt);
    // Before the diary began there is nothing to miss: hollow dots, never counted.
    if (first && key < first) { dots.push(`<i class="pre" title="${key}: before you started logging"></i>`); continue; }
    const done = full(d.log[key]);
    const st = done ? "on" : i === 0 ? "today" : "miss";
    const words = done ? "fully logged" : i === 0 ? "today, in progress" : "not fully logged";
    dots.push(`<i class="${st}" title="${key}: ${words}"></i>`);
  }
  const miss = N.missRun(d.log, s, tk);
  return `<div class="nut-week" role="img" aria-label="Last 7 days: ${miss.length ? `${miss.length}-day miss streak` : "no missed days"}">${dots.join("")}<small>${miss.length ? `${miss.length}-day miss streak` : "No missed days"}</small></div>${miss.length ? `<p class="nut-miss">${I("warning")} ${miss.length} day${miss.length === 1 ? "" : "s"} not fully logged.</p>` : ""}`;
}

const PHOTO_MARKS = [["top", "the top of your head"], ["bottom", "the floor under your heels"], ["left", "the left edge of your waist"], ["right", "the right edge of your waist"]];
/** The visual estimate from the marks sitting in ui.nutPhoto right now. Pure read; null until 8 marks. */
function photoEstimate() {
  const p = ui.nutPhoto || {}, f = p.front?.marks || [], q = p.side?.marks || [];
  if (f.length !== 4 || q.length !== 4) return null;
  const calc = DB.waistFromMarks({ top: f[0].y, bottom: f[1].y, left: f[2].x, right: f[3].x }, { top: q[0].y, bottom: q[1].y, left: q[2].x, right: q[3].x });
  if (calc.error) return { error: calc.error };
  return calc;
}
function photoSide(p, side, label) {
  const cur = p[side] || {};
  if (!cur.url) return `<label class="btn">${label} photo…<input type="file" accept="image/*" hidden data-change="nutPhoto" data-side="${side}"></label>`;
  const done = cur.marks?.length || 0;
  return `<div class="nut-mark-wrap"><img src="${cur.url}" alt="${label} photo preview: shown once, never stored">${(cur.marks || []).map((m, i) => `<i class="nut-mark" style="left:${(m.x * 100).toFixed(1)}%;top:${(m.y * 100).toFixed(1)}%"><b>${i + 1}</b></i>`).join("")}
  <p class="caption">${done === 4 ? "All four marks set." : `${done} of 4 marks set.`} <button class="btn link sm" data-act="nutPhotoFull" data-side="${side}">Mark points full screen</button> <button class="btn link sm" data-act="nutPhotoReset" data-side="${side}">Start over</button></p></div>`;
}
/** Full-screen marking: the photo fills the screen so a tap lands where the finger is, not near it. */
function photoFull(p, side, label) {
  const cur = p[side] || {};
  if (ui.nutPhotoFull !== side || !cur.url) return "";
  const done = cur.marks?.length || 0, next = PHOTO_MARKS[done];
  return `<div class="nut-photo-full" role="dialog" aria-modal="true" aria-label="Mark points on your ${label.toLowerCase()} photo">
  <p class="nut-photo-full-top"><b>${label} photo.</b> ${next ? `Tap ${next[1]} (${done + 1} of 4).` : "All four marks set. Tap Done."}</p>
  <div class="nut-mark-wrap full"><img src="${cur.url}" alt="Your ${label.toLowerCase()} photo, full screen for marking" data-act="nutMark" data-side="${side}">${(cur.marks || []).map((m, i) => `<i class="nut-mark" style="left:${(m.x * 100).toFixed(1)}%;top:${(m.y * 100).toFixed(1)}%"><b>${i + 1}</b></i>`).join("")}</div>
  <div class="nut-photo-full-btns"><button class="btn sm" data-act="nutPhotoUndo" data-side="${side}">Undo tap</button><button class="btn sm" data-act="nutPhotoReset" data-side="${side}">Start over</button><button class="btn sm primary" data-act="nutPhotoFullClose">Done</button></div></div>`;
}
/** Photo check-in: front + side photos, marked on this device, never stored or uploaded.
 *  Only the marks' numbers are kept, and only when the estimate is saved. */
/** Home: this week's body check-in. A waist tape measurement or a photo check-in — either clears it for the week.
 *  The number feeds the body-fat estimate on the Nutrition page. Photos open every 3 weeks; the tape works weekly. */
export function weeklyCheckinCard() {
  if (!cur()) return "";
  const d = state(), v = dietToday();
  if (v.safety?.allow?.bodyPhoto === false) {
    // The usual reason is a Health check that was never answered: the app cannot tell what is safe yet.
    // Say so and open it, instead of hiding the check-in with no explanation.
    if (!d.health?.answeredAt && !d.settings.healthPromptDismissed) return `<section class="card form nut-checkin-week"><h3>${I("camera")} Weekly check-in</h3><p class="caption">One waist measurement or photo check-in a week feeds your body-fat estimate. First, answer the 30-second Health check so the app knows what is safe for you.</p><span class="inline"><button class="btn sm primary" data-act="nutHealthOpen">Answer the Health check</button><button class="btn sm" data-act="nutHealthNone">None apply to me</button><button class="btn link sm" data-act="nutDismissPrompt" data-k="healthPromptDismissed">Dismiss</button></span></section>`;
    return "";
  }
  const st = photoPromptState(d);
  if (!st.due || d.settings.checkinSkipWeek === st.weekStart) return ""; // "Not this week" puts the card away until next Sunday
  const p = ui.nutPhoto || {}, est = photoEstimate(), sex = nutritionProfile().sex, metric = unit() === "kg";
  const rows = DB.bodyRows(d);
  const last = [...rows].reverse().find(r => Number.isFinite(r.photoWhtr));
  const next = DB.nextPhotoDay(rows, today());
  const errText = { height: "Tap the four points again.", front: "The front marks look off. Tap them again.", side: "The side marks look off. Tap them again.", ratio: "Those marks don't look right. Tap them again." };
  const range = est && !est.error && (sex === "male" || sex === "female") ? DB.bodyFatRange(est.whtr, sex, "photo") : null;
  return `<section class="card form nut-photo nut-checkin-week"><h3>${I("camera")} Weekly check-in</h3>
  <p class="caption">Measure your waist or take a photo once a week to keep your body-fat estimate current.</p>
  <span class="inline"><input name="homeWaist" type="number" step="0.5" min="40" max="250" aria-label="Waist in ${metric ? "centimeters" : "inches"}" placeholder="Waist (${metric ? "cm" : "in"})"> <button class="btn sm primary" data-act="homeWaist">Save waist</button><button class="btn link sm" data-act="nutCheckinSkip" data-w="${esc(st.weekStart)}">Not this week</button></span>
  ${st.photoDue ? `<p class="caption"><b>Or a photo check-in${last ? ` (last ${last.date})` : ""}.</b> <b>Your photos are never saved or uploaded.</b></p>
  <p class="caption"><b>Front:</b> face the camera from about 6 feet, camera at chest height, midriff bare, whole body in frame, arms slightly out. <b>Side:</b> turn 90° in the same spot, arms and stomach relaxed.</p>
  <div class="nut-photos">${photoSide(p, "front", "Front")}${photoSide(p, "side", "Side")}</div>
  ${photoFull(p, "front", "Front")}${photoFull(p, "side", "Side")}
  ${est && !est.error ? `<p class="nut-est">Waist-to-height ${est.whtr}.${range ? ` Visual estimate: <b>${range.low}–${range.high}% body fat</b> (rough, ±6 points).` : " Add your sex in Build Your Program and the body-fat range appears."} <button class="btn sm primary" data-act="nutSavePhoto">Save estimate</button></p>`
    : est ? `<p class="nut-miss">${I("warning")} ${errText[est.error] || "Those marks didn't work. Tap them again."}</p>` : ""}
  ${p.saved ? `<p class="caption">Saved ${p.saved.date}: ${p.saved.low != null ? `${p.saved.low}–${p.saved.high}% body fat` : `waist-to-height ${p.saved.whtr}`}.</p>` : ""}`
    : `<p class="caption">${next ? `Your next photo check-in opens ${next}.` : ""}</p>`}</section>`;
}

/** Dashboard: today's block and target, so the training goal and the food goal are seen together. */
export function fuelCard() {
  if (!cur()) return "";
  const d = state(), v = dietToday();
  if (v.missing.length) return "";
  const t = numbersOff(d, v) ? null : goalsOf(v);
  return `<section class="card nut-fuel"><h3>${I("plate")} Fuel for your goal</h3><p class="nut-headline">${esc(D.BLOCK_NAMES[v.kind])}${v.block.weeks ? ` · week ${v.weeksIn} of ${v.block.weeks}` : ""}</p><p class="caption">${t ? `${energy(t.kcal, d.settings)} ${eu(d.settings)} · ${t.proteinG} g protein today` : esc(v.rec.headline)}</p>${t ? scoreLine(d, v, t, d.log[today()] || []) : ""}<button class="btn sm" data-act="nutOpen">Open Nutrition</button></section>`;
}

/** Dashboard water card: the only water check-in. A cup that fills as the day's goal fills,
 *  with a goal-based prescription (training days and active goal phases run higher). */
export function waterCard() {
  if (!cur()) return "";
  const d = state(), s = d.settings, tr = s.trackers || {};
  if (!tr.water) return "";
  const v = dietToday(), t = goalsOf(v);
  if (!t?.waterMl) return "";
  const day = d.daily?.[today()] || {}, have = day.waterMl || 0;
  const pct = Math.min(100, Math.round((have / t.waterMl) * 100));
  const ctx = waterContextFor(trainingContext().weekdays, v.kind, today());
  const floz = s.volumeUnit === "floz", stepMl = floz ? Math.round(8 * 29.5735) : 250; // one glass: 8 fl oz or 250 ml
  const quick = (floz ? [12, 16] : [350, 500]).map(oz => ({ ml: Math.round(oz * (floz ? 29.5735 : 1)), label: floz ? `${oz} fl oz` : `${oz} ml` }));
  return `<section class="card nut-water"><div class="row-between"><h3>Water</h3><small class="muted">${volume(t.waterMl, s)} today</small></div>
  <div class="cup-wrap"><div class="cup" role="img" aria-label="${volume(have, s)} of ${volume(t.waterMl, s)} drunk"><i style="height:${pct}%"></i></div>
  <div class="cup-side"><b>${volume(have, s)} / ${volume(t.waterMl, s)}</b><small class="muted">${pct}% · ${esc(waterWhy(ctx))}</small>
  <span><button class="btn sm" data-act="nutWater" data-ml="-${stepMl}" aria-label="Remove ${volume(stepMl, s)}">−</button> <button class="btn sm" data-act="nutWater" data-ml="${stepMl}">+ ${volume(stepMl, s)}</button></span>
  <span>${quick.map(q => `<button class="btn sm" data-act="nutWater" data-ml="${q.ml}">+ ${q.label}</button>`).join("")}</span></div></div></section>`;
}

/** Dashboard weight card: trend + log a weigh-in, in the player's unit. */
export function weightCard() {
  const d = state(), s = d.settings;
  if (s.weighDisplay === "hidden" || s.weighEvery === "off") return "";
  if (!weighInAllowed()) return "";
  const all = allWeights(d), trend = N.weightTrend(all), show = s.weighDisplay !== "trendOnly";
  return `<section class="card form"><h3>${I("chart")} Weight</h3><p class="caption">${trend.n ? `${s.weighDisplay === "trendOnly" ? "" : `Latest ${dispWeight(trend.latestKg)}`}${trend.kgPerWeek != null ? `${s.weighDisplay === "trendOnly" ? "" : " · "}${trend.kgPerWeek > 0 ? "+" : ""}${unit() === "kg" ? `${trend.kgPerWeek} kg` : `${Math.round(trend.kgPerWeek * 22.0462) / 10} lb`}/week over ${trend.n} weigh-ins` : `${show ? " · " : ""}your weekly pace shows after a week of weigh-ins`}` : "No weigh-ins yet. Log one to start your trend."}</p>
  <span class="inline"><input name="weightKg" type="number" step="0.1" placeholder="${unit()}"> <button class="btn" data-act="nutWeigh">Log weight in ${unit()}</button></span>
  ${all.length ? `<details><summary>Recent weigh-ins</summary>${all.slice(-7).reverse().map(w => `<p class="row-between"><span>${shortDate(w.date)}${show ? ` · ${dispWeight(w.kg)}` : ""}</span><button class="btn sm" data-act="nutWeighDrop" data-date="${w.date}" aria-label="Remove the weigh-in from ${shortDate(w.date)}">Remove</button></p>`).join("")}</details>` : ""}</section>`;
}

/** The Sunday check-in prompt: due from Sunday midnight until a waist measurement or a photo check-in lands that week. */
export function photoPromptState(d, day = today()) {
  const start = new Date(day + "T12:00:00");
  start.setDate(start.getDate() - start.getDay());
  const weekStart = dayKey(start);
  const rows = DB.bodyRows(d);
  const done = rows.some(r => r.date >= weekStart && r.date <= day && (Number.isFinite(r.waistCm) || Number.isFinite(r.photoWhtr)));
  return { due: !done, photoDue: !DB.nextPhotoDay(rows, day), weekStart, done };
}



/** Settings → Wearables: connect once here; live heart rate then shows only inside an active workout. */
export function wearablesSettingsCard() {
  const d = state(), lastWear = d.wearable.at(-1), conn = ui.nutritionHr;
  return `<section class="card form"><h3>Wearables</h3><p class="caption">${W.wearableSupport().bluetooth ? "Connect a strap or watch to see your heart rate during workouts." : "For live heart rate, use Chrome or Edge. You can still import a health export."}</p>
  ${conn ? `<p class="row-between"><span>${I("heart")} ${esc(conn.name)}${ui.nutritionHrBpm ? ` · <b id="nut-hr">${ui.nutritionHrBpm} bpm</b>` : ` · <span id="nut-hr">waiting…</span>`}</span><button class="btn sm" data-act="nutHrStop">Disconnect</button></p>` : `<button class="btn" data-act="nutHr">Connect heart-rate device</button>`}
  <label class="btn">Import health export / CSV…<input type="file" accept=".xml,.csv,text/xml,text/csv" hidden data-change="nutWear"></label>
  ${lastWear ? `<p class="caption">Last import: ${esc(lastWear.date)}${lastWear.steps ? ` · ${Math.round(lastWear.steps)} steps` : ""}${lastWear.restingHr ? ` · resting ${Math.round(lastWear.restingHr)} bpm` : ""}${lastWear.sleepHours ? ` · ${lastWear.sleepHours} h sleep` : ""}</p>` : ""}</section>`;
}

// ---------- settings ----------
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** Segmented buttons instead of a dropdown: every choice visible, one tap to pick. Same keys as the old selects. */
const seg = (label, k, list, sel) => `<div class="field"><span>${label}</span><div class="seg" role="radiogroup" aria-label="${esc(label)}">${list.map(([v, l]) => `<label><input type="radio" data-change="nutSetting" data-nut-setting="${k}" name="nutseg_${k}" value="${esc(String(v))}" ${String(sel) === String(v) ? "checked" : ""}><span>${esc(l)}</span></label>`).join("")}</div></div>`;
const numField = (label, k, value, attrs = "") => `<label class="field">${label}<input type="number" name="nut_${k}" data-change="nutSetting" data-nut-setting="${k}" data-num value="${value || ""}" ${attrs}></label>`;
const textField = (label, k, value, placeholder = "") => `<label class="field">${label}<input name="nut_${k}" data-change="nutSetting" data-nut-setting="${k}" value="${esc(value)}" placeholder="${esc(placeholder)}"></label>`;
const toggle = (label, attrs, on) => `<label class="toggle"><span>${esc(label)}</span><input type="checkbox" data-change="nutSetting" ${attrs} ${on ? "checked" : ""}></label>`;
/** GUI idea 43: a short choice (up to 4 short labels) shows as segmented buttons; longer lists keep the drop-down. */
const pick = (label, k, list, sel) => list.length <= 4 && list.every(([, l]) => String(l).length <= 18) ? seg(label, k, list, sel) : `<label class="field">${label}<select data-change="nutSetting" data-nut-setting="${k}" name="nut_${k}">${list.map(([v, l]) => `<option value="${esc(String(v))}" ${String(sel) === String(v) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
const group = (id, title, body) => `<details class="nut-set" data-group="${id}" ${ui.nutOpen === id ? "open" : ""}><summary>${title}</summary>${body}</details>`;
const hintOf = (list, id) => { const h = list.find(x => x.id === id)?.hint; return h ? `<p class="caption">${esc(h)}</p>` : ""; };

/** What each row in Settings says right now, and which sheet it opens. */
const listed = names => names.length > 2 ? `${names.slice(0, 2).join(", ")} +${names.length - 2}` : names.join(", ");
const NUT_ROWS = [
  ["goal", "Goal", ({ s }) => ((s.pursue || "auto") === "auto" ? "Suggested by the app" : D.PURSUE.find(([v]) => v === s.pursue)?.[1] || "") + (normalizeAims(s.aims).length ? ` + ${normalizeAims(s.aims).length} more` : "")],
  ["targets", "Daily targets", ({ s }) => s.targetMode === "manual" ? "My own numbers" : "Automatic"],
  ["meals", "Meals", ({ s }) => `${s.mealsPerDay} a day`],
  ["foods", "Foods to avoid", ({ s }) => {
    const words = String(`${s.allergyTerms || ""},${s.bannedTerms || ""}`).split(",").map(x => x.trim()).filter(Boolean);
    return listed([...N.RULE_PRESETS.filter(p => s.presetIds.includes(p.id)).map(p => p.label), ...words, ...s.mealRules.map(r => r.term)]) || "None";
  }],
  ["health", "Health check", ({ d }) => d.health?.answeredAt && !d.health.declined ? "Answered" : "Not answered"],
  ["more", "More options", () => ""],
];

/** Settings → Nutrition: six rows. Each opens its own short sheet (nutritionSheets). */
export function nutritionSettingsCard() {
  const d = state(), ctx = { d, s: d.settings };
  return `<section class="card form nut-settings"><h3>Nutrition</h3>${NUT_ROWS.map(([id, label, value]) => `<button type="button" class="row-btn" data-act="nutSheet" data-g="${id}">${label}<em>${esc(value(ctx))}</em></button>`).join("")}</section>`;
}

const SHEET_BODY = {
  goal({ s, metric }) {
    const goalW = s.goalWeightKg ? Math.round((metric ? s.goalWeightKg : s.goalWeightKg * 2.20462) * 10) / 10 : "";
    const mine = normalizeAims(s.aims), rest = AIMS.filter(a => !mine.includes(a.id)), then = normalizeThen(s.then, s.pursue) || "";
    return `${pick("Work toward", "pursue", D.PURSUE, s.pursue || "auto")}
    <label class="field">Goal weight (${unit()}, optional)<input type="number" name="nut_goalW" data-change="nutSetting" data-nut-weight value="${goalW}" step="0.5" min="30" max="700"></label>
    ${s.pursue === "lose" ? `${pick("When I reach my goal weight", "then", [["", "Hold it"], ["gain", "Build muscle"], ["recomp", "Recomposition"]], then)}${then && !s.goalWeightKg ? `<p class="caption">Add a goal weight above and the switch happens by itself.</p>` : ""}` : ""}
    <h4>Also matters to me</h4>
    <p class="caption">Separate from your training goal. Add what matters, most important first. Each one adjusts your targets, and your goal card says how.</p>
    ${mine.length ? `<ol class="rank-list" aria-label="Your other aims, most important first">${mine.map((id, i) => `<li class="rank-item ${i === 0 ? "top" : ""}"><span class="rank-n">${i + 1}</span><b>${esc(aimLabel(id))}</b>
      <span class="rank-btns"><button type="button" class="btn sm" data-act="nutAimMove" data-v="${id}" data-d="-1" ${i === 0 ? "disabled" : ""} aria-label="Move ${esc(aimLabel(id))} up">${I("chevup")}</button><button type="button" class="btn sm" data-act="nutAimMove" data-v="${id}" data-d="1" ${i === mine.length - 1 ? "disabled" : ""} aria-label="Move ${esc(aimLabel(id))} down">${I("chevdown")}</button><button type="button" class="btn sm" data-act="nutAimDrop" data-v="${id}" aria-label="Remove ${esc(aimLabel(id))}">${I("close")}</button></span></li>`).join("")}</ol>` : ""}
    ${rest.map(a => `<button type="button" class="row-btn" data-act="nutAimAdd" data-v="${a.id}" aria-label="Add ${esc(a.label)}"><div><b>${esc(a.label)}</b><small>${esc(a.blurb)}</small></div>${I("plus")}</button>`).join("")}
    ${group("pace", "Pace and breaks", `
      ${numField("Pace, % of bodyweight a week", "ratePct", s.ratePct, `step="0.05" min="0.1" max="1" placeholder="Automatic"`)}
      ${toggle("Hold training sets steady while I eat in a deficit", `data-nut-setting="trainWithFood"`, s.trainWithFood !== false)}
      ${toggle("Eat at maintenance on deload weeks", `data-nut-setting="dietBreaks"`, s.dietBreaks !== false)}
      ${toggle("Skip the two-week baseline", `data-nut-setting="skipBaseline"`, s.skipBaseline)}
      <div class="row2"><label class="field">Time off from<input type="date" name="nut_hs" data-change="nutSetting" data-nut-setting="holidayStart" value="${esc(s.holidayStart)}"></label><label class="field">to<input type="date" name="nut_he" data-change="nutSetting" data-nut-setting="holidayEnd" value="${esc(s.holidayEnd)}"></label></div>
      ${textField("Your reason", "why", s.why)}`)}`;
  },
  targets({ s }) {
    const manual = s.targetMode === "manual", shape = s.weekShape || "even";
    return `${seg("Set by", "targetMode", [["auto", "The app"], ["manual", "Me"]], s.targetMode)}
    ${manual ? `<div class="nut-manual">${[["kcal", "Calories"], ["proteinG", "Protein g"], ["fatG", "Fat g"], ["carbsG", "Carbs g"], ["fiberG", "Fiber g"], ["waterMl", "Water ml"]].map(([k, l]) => numField(l, `manual.${k}`, s.manual[k], `min="0"`)).join("")}</div>
    ${toggle("These came from a clinician", `data-nut-setting="manualClinician"`, s.manualClinician)}`
    : `${pick("Eating style", "dietStyle", DIET_STYLES.map(x => [x.id, x.label]), s.dietStyle)}${hintOf(DIET_STYLES, s.dietStyle)}
    ${s.dietStyle === "custom" ? numField("Carbs, % of calories", "carbPct", s.carbPct, `min="5" max="70"`) : ""}`}
    ${group("shape", "Higher and lower days", `
      ${pick("Week", "weekShape", [["even", "Same every day"], ["training", "More on training days"], ["days", "More on days I pick"], ["refeed", "Two refeed days in a row"]], shape)}
      ${shape === "days" || shape === "refeed" ? `<fieldset class="field nut-days"><legend>Higher days</legend>${DAYS.map((n, i) => `<label><input type="checkbox" data-change="nutSetting" data-nut-list="highDays" value="${i}" ${(s.highDays || []).map(Number).includes(i) ? "checked" : ""}>${n}</label>`).join("")}</fieldset>` : ""}
      ${shape === "even" ? "" : numField("Extra calories on those days", "highDeltaKcal", s.highDeltaKcal, `min="50" max="1000" step="50"`)}`)}
    ${manual ? "" : group("fine", "Fine-tune", `
      ${numField("Protein, g per kg", "proteinPerKg", s.proteinPerKg, `step="0.1" min="0.8" max="3" placeholder="Automatic"`)}
      ${numField("Fat, % of calories", "fatPct", s.fatPct, `min="20" max="35" placeholder="Automatic"`)}
      ${numField("Water, ml a day", "waterMl", s.waterMl, `min="1000" max="4000" step="100" placeholder="Automatic"`)}
      ${pick("Weekly review", "reviewDay", DAYS.map((n, i) => [i, n]), s.reviewDay)}`)}`;
  },
  meals({ s }) {
    const sh = N.mealShares(s);
    const shareField = (role, label) => `<label class="field">% to ${label}<input name="mealShare${role[0].toUpperCase() + role.slice(1)}" type="number" inputmode="decimal" min="0" max="100" step="1" value="${Math.round(sh[role])}" data-change="nutSetting" data-nut-setting="mealShare${role[0].toUpperCase() + role.slice(1)}" aria-label="Percent of the day to ${label}"></label>`;
    return `${numField("Meals per day", "mealsPerDay", s.mealsPerDay, `min="1" max="8"`)}
    <p class="caption">Three meals plans breakfast, lunch and dinner plus a snack. Four or more adds extra snacks. Nothing is planned until you press Build today's plan.</p>
    <div class="row4" role="group" aria-label="Calories and macros per meal, as percent of the day">${shareField("breakfast", "breakfast")}${shareField("lunch", "lunch")}${shareField("dinner", "dinner")}${shareField("snack", "snacks")}</div>
    ${group("names", "Meal names and day start", `
      ${Array.from({ length: s.mealsPerDay }, (_, i) => `<label class="field">Meal ${i + 1}<input name="nut_meal${i}" data-change="nutSetting" data-nut-meal="${i}" value="${esc(s.mealNames[i] || "")}" placeholder="${esc(N.mealName(i + 1))}"></label>`).join("")}
      ${pick("A new day starts at", "dayStartHour", [0, 1, 2, 3, 4, 5].map(n => [n, n ? `${n}:00 am` : "Midnight"]), s.dayStartHour)}`)}`;
  },
  foods({ s }) {
    const presets = kind => N.RULE_PRESETS.filter(p => p.kind === kind).map(p => toggle(p.label, `data-nut-list="presetIds" value="${p.id}"`, s.presetIds.includes(p.id))).join("");
    return `<fieldset class="field rules"><legend>Allergies</legend>${presets("allergen")}</fieldset>
    ${textField("Other allergies", "allergyTerms", s.allergyTerms, "kiwi, buckwheat")}
    ${textField("Foods you don't eat", "bannedTerms", s.bannedTerms, "canned tuna, olives")}
    <fieldset class="field rules"><legend>Banned foods${(s.bannedFoodIds || []).length ? ` (${s.bannedFoodIds.length})` : ""}</legend><p class="caption">Foods that don't work with your body. Logging one counts as overate: ${N.BANNED_POINTS} points off for each serving.</p>${(s.bannedFoodIds || []).map(id => `<p class="row-between"><span>${esc(bannedName(String(id)))}</span><button class="btn sm" data-act="nutUnban" data-id="${esc(String(id))}">Unban</button></p>`).join("")}<span class="inline"><input name="nutBanQuery" value="${esc(ui.banQuery || "")}" placeholder="Food to avoid entirely" aria-label="Food to ban"><button class="btn sm" data-act="nutBanFind">Find</button></span>${(ui.banCandidates || []).map(f => `<p class="row-between"><span>${esc(f.name)}</span><button class="btn sm" data-act="nutBan" data-id="${esc(String(f.id))}">Ban</button></p>`).join("")}</fieldset>
    <p class="caption safety-note">${I("warning")} Always read the label. This checks food names, not ingredients or cross-contamination.</p>
    ${group("diet", "Diet, faith and medical", `${[["diet", "Diet"], ["faith", "Faith"], ["medical", "Medical"]].map(([kind, label]) => `<fieldset class="field rules"><legend>${label}</legend>${presets(kind)}</fieldset>`).join("")}`)}
    ${group("rules", "Rules for one meal", `
      ${s.mealRules.map((r, i) => `<p class="row-between"><span>No ${esc(r.term)}${r.meal ? ` at ${esc(r.meal)}` : ""}</span><button class="btn sm" data-act="nutDropRule" data-i="${i}">Remove</button></p>`).join("")}
      <span class="inline"><input name="nutRuleWord" placeholder="Food" aria-label="Food to avoid"><select name="nutRuleMeal" aria-label="Which meal"><option value="">Any meal</option>${N.mealNames(s).map(m => `<option>${esc(m)}</option>`).join("")}</select><button class="btn sm" data-act="nutAddRule">Add</button></span>
      ${textField("Exceptions", "exceptions", s.exceptions, "butter: peanut butter")}
      ${toggle("Hide foods I avoid", `data-nut-setting="strictRules"`, s.strictRules)}`)}`;
  },
  health({ d }) {
    const h = d.health || {}, conds = new Set(h.conditions || []), v = dietToday(), edMode = isEdSafe(v), need = v.safety?.needs?.statement || null, signed = !need && h.statement?.date ? h.statement : null;
    const edBanner = edMode ? `<div class="card soft nut-ed-safe"><b>No-numbers mode is on</b><p>${esc(MESSAGES.edSafe)}</p>${edHelpHtml()}</div>` : "";
    const review = need || signed ? `<fieldset class="field rules"><legend>Your clinician</legend>${toggle((need || signed.kind) === "advised" ? "A clinician advised me to lose weight" : "A clinician has reviewed my eating plan", `data-nut-clinician="${need || signed.kind}"`, !!signed)}<p class="caption">${signed ? `Recorded ${esc(shortDate(signed.date))}. ` : ""}Needed for a calorie cut. Lasts six months.</p></fieldset>` : "";
    const open = !h.answeredAt || h.declined;   // not answered yet: the one-tap answer leads, since for most people nothing applies
    return `${edBanner}<p class="caption">Keeps your targets safe for you. Private, and not medical advice.</p>
    ${open ? `<button class="btn primary" data-act="nutHealthNone">None of these apply</button><p class="caption">Or switch on any that do, then press Done.</p>` : ""}
    ${[["pregnant", "I am pregnant"], ["breastfeeding", "I am breastfeeding"], ["postnatal8w", "I gave birth in the last eight weeks"], ["edHistory", "I have had an eating disorder"], ["unwell", "I am unwell right now"]].map(([k, l]) => toggle(l, `data-nut-health="${k}"`, h[k])).join("")}
    <fieldset class="field rules"><legend>Conditions</legend>${CONDITIONS.map(c => toggle(c.label, `data-nut-condition value="${c.id}"`, conds.has(c.id))).join("")}</fieldset>
    <fieldset class="field rules"><legend>You and food</legend>${SCOFF_ITEMS.map((q, i) => toggle(q, `data-nut-scoff="${i}"`, h.scoff?.[i])).join("")}</fieldset>
    ${review}
    ${open ? `<p class="caption">Done saves your answers as they stand. Close the sheet with the X to leave it unanswered.</p>` : `<p class="caption">Answered ${esc(new Date(h.answeredAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }))}.</p>`}`;
  },
  more({ d, s, metric }) {
    const waist = s.waistCm ? Math.round((metric ? s.waistCm : s.waistCm / 2.54) * 10) / 10 : "";
    const edMode = isEdSafe(dietToday());
    return `${group("body", "Body and activity", `
      ${pick("Activity outside training", "activity", ACTIVITY_LEVELS.map(a => [a.id, a.label]), s.activity)}${hintOf(ACTIVITY_LEVELS, s.activity)}
      ${edMode ? `<p class="caption">Body fat and waist check-ins are off while no-numbers mode is active.</p>` : `${numField("Body fat %", "bodyFatPct", s.bodyFatPct, `step="0.5" min="3" max="70" placeholder="Optional"`)}
      <label class="field">Waist (${metric ? "cm" : "in"})<input type="number" name="nut_waist" data-change="nutSetting" data-nut-waist value="${waist}" step="0.5" placeholder="Optional"></label>`}
      ${toggle("I track a menstrual cycle", `data-nut-setting="cycle"`, s.cycle)}`)}
    ${group("track", "What you see", `
      ${edMode ? `<p class="caption">Food numbers and weigh-ins are off for your safety right now.</p>` : `${pick("Food numbers", "tracking", [["full", "Calories and all macros"], ["simple", "Calories and protein"], ["hidden", "No numbers"]], s.tracking)}
      ${pick("Body weight", "weighDisplay", [["full", "Readings and trend"], ["trendOnly", "Trend only"], ["hidden", "Hidden"]], s.weighDisplay)}
      ${pick("Weigh in", "weighEvery", [["daily", "Most days"], ["weekly", "Weekly"], ["off", "Not at all"]], s.weighEvery)}
      ${s.tracking === "full" ? `<fieldset class="field rules"><legend>Also track</legend>${N.TRACKERS.map(([id, l]) => toggle(l, `data-nut-tracker="${id}"`, s.trackers[id])).join("")}</fieldset>` : ""}`}
      ${numField("Sleep target (hours)", "sleepTargetHours", s.sleepTargetHours, `min="4" max="12" step="0.5"`)}`)}
    ${group("units", "Units", `
      ${seg("Energy", "energyUnit", [["kcal", "kcal"], ["kj", "kJ"]], s.energyUnit)}
      ${seg("Drinks", "volumeUnit", [["ml", "ml"], ["floz", "fl oz"]], s.volumeUnit)}
      ${seg("Amounts", "measures", [["servings", "Servings"], ["grams", "Grams"]], s.measures || "servings")}`)}
    ${group("data", "Your foods and files", `
      ${d.customFoods.map((f, i) => `<p class="row-between"><span>${esc(f.name)}</span><button class="btn sm" data-act="nutDropFood" data-i="${i}">Delete</button></p>`).join("")}
      <button class="btn" data-act="nutCsv" data-what="food">Export food log</button>
      <button class="btn" data-act="nutCsv" data-what="weight">Export weigh-ins</button>
      <label class="btn">Import a food diary…<input type="file" accept="application/json,.json" hidden data-change="nutImportFile"></label>
      <button class="btn" data-act="nutImportPd">Import from Portion Daily</button>
      <p class="caption nut-sync">${esc(syncLine())}</p>`)}`;
  },
};
/** The sheet behind one Nutrition row in Settings. Every control saves as it changes. */
export function nutritionSheets(sheet) {
  if (sheet.name !== "nutSettings" || !SHEET_BODY[sheet.g]) return null;
  const d = state(), title = NUT_ROWS.find(([id]) => id === sheet.g)[1];
  return `<div class="sheet-wrap"><div class="sheet small form nut-sheet"><header><h2>${title}</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
  ${SHEET_BODY[sheet.g]({ d, s: d.settings, metric: unit() === "kg" })}
  <footer class="row-end"><button class="btn primary" data-act="${sheet.g === "health" ? "nutHealthDone" : "closeSheet"}">Done</button></footer></div></div>`;
}

/**
 * Read whatever nutrition controls are on screen into the stored settings. Only what is on screen is written: each sheet shows a few
 * controls, and a list that is not there (allergens, higher days, trackers, meal names) must keep its saved value.
 */
export function readSettings(d, doc = document) {
  const s = d.settings, q = sel => [...doc.querySelectorAll(sel)];
  q("[data-nut-setting]").forEach(el => {
    if (el.type === "radio" && !el.checked) return;
    const k = el.dataset.nutSetting, numeric = el.hasAttribute("data-num") || k === "dayStartHour" || k === "reviewDay";
    const value = el.type === "checkbox" ? el.checked : numeric ? Math.max(0, Number(el.value) || 0) : el.value;
    if (k.startsWith("manual.")) s.manual[k.slice(7)] = value; else s[k] = value;
  });
  s.mealsPerDay = Math.min(8, Math.max(1, Math.round(s.mealsPerDay) || 3));
  const presets = q('[data-nut-list="presetIds"]'), high = q('[data-nut-list="highDays"]');
  if (presets.length) s.presetIds = presets.filter(el => el.checked).map(el => el.value);
  if (high.length) s.highDays = high.filter(el => el.checked).map(el => Number(el.value));
  q("[data-nut-tracker]").forEach(el => { s.trackers = { ...s.trackers, [el.dataset.nutTracker]: el.checked }; });
  q("[data-nut-meal]").forEach(el => { s.mealNames[Number(el.dataset.nutMeal)] = el.value.trim(); });
  const metric = unit() === "kg", goalEl = q("[data-nut-weight]")[0], waistEl = q("[data-nut-waist]")[0];
  if (goalEl) { const v = Number(goalEl.value) || 0; s.goalWeightKg = v ? (metric ? v : v / 2.20462) : 0; }
  if (waistEl) { const v = Number(waistEl.value) || 0; s.waistCm = v ? (metric ? v : v * 2.54) : 0; }
}

/** Copy a food-diary document (this browser's copy or a .json file): settings, history, foods and weigh-ins. */
export function importFoodDiary(pd) {
  const conv = N.convertPortionDaily(pd, today());
  if (!conv) return note("That food diary data could not be read.");
  // File imports add rows, never replace: your settings here always win (Dec 20 2026: importing a small
  // breakfast file must not wipe the targets). Fresh diaries still take the file's settings, since every
  // one of theirs reads as the default (see mergeFoodDiary keepChanged).
  put({ ...N.mergeFoodDiary(state(), conv, { keepChanged: true }), v: N.NUTRITION_VERSION });
  note(`Food diary added: ${Object.keys(conv.log).length} day(s) of food and ${conv.weights.length} weigh-in(s). Your settings were kept.`);
  render();
}

const download = (name, text) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
const csvCell = v => { const t = String(v ?? ""); return /[",\n]|^[=+\-@]/.test(t) ? `"${(/^[=+\-@]/.test(t) ? "'" : "") + t.replace(/"/g, '""')}"` : t; };
export const toCsv = rows => rows.map(r => r.map(csvCell).join(",")).join("\n");

const dayOf = d => ((d.daily ||= {})[today()] ||= {});
const rebuild = why => { ui.nutritionPlan = []; render(); thinking("Rebuilding your nutrition plan", { steps: [why, "Setting your targets", "Lining up your training weeks"] }); };
/** Typing a quantity re-renders its row, which would drop the caret mid-word: focus and caret stay where the player typed. */
const keepTyping = input => {
  const start = typeof input.selectionStart === "number" ? input.selectionStart : null, end = typeof input.selectionEnd === "number" ? input.selectionEnd : start;
  const change = input.getAttribute && input.getAttribute("data-change"), id = input.dataset?.id, name = input.name;
  render();
  const doc = globalThis.document;
  if (!doc) return;
  let el = null;
  try {
    if (change && id) el = doc.querySelector(`[data-change="${CSS.escape(change)}"][data-id="${CSS.escape(id)}"]`);
    else if (name) el = doc.querySelector(`[name="${CSS.escape(name)}"]`);
  } catch { el = null; }
  if (!el) return;
  el.focus({ preventScroll: true });
  if (start != null && el.setSelectionRange) { try { el.setSelectionRange(start, end ?? start); } catch { /* number inputs take focus only */ } }
};

Object.assign(actions, {
  nutOpen() { ui.tab = "nutrition"; render(); },
  nutDismissMedical() { state().settings.medicalDisclaimerDismissed = true; commit(); render(); },
  nutSheet(el) { ui.nutOpen = null; openSheet("nutSettings", { g: el.dataset.g }); },
  nutHealthOpen() { ui.nutOpen = null; openSheet("nutSettings", { g: "health" }); },
  /** "None of these apply": the health check counts as answered with nothing ticked. */
  nutHealthNone() { const d = state(); d.health = { ...(d.health || {}), answeredAt: new Date().toISOString(), declined: false }; ui.nutritionPlan = []; ui.nutritionAuto = null; commit(); note("Health check saved."); closeSheet(); },
  /** Done on the Health check: the switches as they stand are the answer. Reading the list and pressing Done with nothing on means none apply. */
  nutHealthDone() {
    const d = state(), h = d.health || {};
    if (!h.answeredAt || h.declined) { d.health = { ...h, answeredAt: new Date().toISOString(), declined: false }; ui.nutritionPlan = []; ui.nutritionAuto = null; commit(); note("Health check saved."); }
    closeSheet();
  },
  /** Put a standing prompt away for good. What it explained stays under "How this was worked out" and in Settings. */
  nutDismissPrompt(el) {
    const k = el.dataset.k;
    if (!PROMPT_KEYS.includes(k)) return;
    state().settings[k] = true; commit(); render();
  },
  /** "Not this week" on the Home weekly check-in: the card comes back next Sunday. */
  nutCheckinSkip(el) { const d = state(); d.settings.checkinSkipWeek = String(el.dataset.w || photoPromptState(d).weekStart); commit(); render(); },
  nutGoalOpen() { openSheet("nutGoal"); },
  nutAimAdd(el) {
    const s = state().settings, id = el.dataset.v;
    s.aims = normalizeAims([...(s.aims || []), id]);
    // Fuel my training puts more of the week's food on training days, unless the week already has a shape of its own.
    if (id === "perform" && (s.weekShape || "even") === "even") { s.weekShape = "training"; note("More of the week's food now lands on training days. Change it under Targets."); }
    aimsChanged();
  },
  nutAimDrop(el) { const s = state().settings; s.aims = normalizeAims(s.aims).filter(id => id !== el.dataset.v); aimsChanged(); },
  nutAimMove(el) {
    const s = state().settings, list = normalizeAims(s.aims), i = list.indexOf(el.dataset.v), j = i + Number(el.dataset.d);
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    s.aims = list; aimsChanged();
  },
  nutGoalPick(el) {
    const d = state();
    actions.setPursue(d, el.dataset.v || "auto");
    commit(); closeSheet(); note("Nutrition goal updated.");
  },
  /** One path for every "eat toward this" choice: the pick wins over the two-week baseline measure and over hand-typed maintenance targets. */
  setPursue(d, v) {
    d.settings.pursue = v;
    // An explicit fat-loss, gain or recomp pick skips the baseline measure outright: the engine restarts
    // the block for the pick at once (diet.mjs), so the flag only records that the measure was waived by choice.
    if (v === "lose" || v === "gain" || v === "recomp") d.settings.skipBaseline = true;
    if (v !== "auto" && d.settings.targetMode === "manual" && !d.settings.manualClinician) d.settings.targetMode = "auto";
    ui.nutritionPlan = [];
  },
  nutMealFocus(el) {
    const sel = document.querySelector('select[name="nutMeal"]');
    if (sel) sel.value = el.dataset.meal || sel.value;
    setMeal(el.dataset.meal);
    document.querySelector('input[name="nutQuery"]')?.focus();
  },
  async nutSearch() {
    ui.nutritionQuery = val("nutQuery").trim();
    ui.nutritionPage = 0;
    setMeal(val("nutMeal"));
    ui.nutritionGrams = Math.max(0, Math.min(10000, Number(val("nutGrams")) || 0));
    ui.nutritionUnit = val("nutUnit") || ui.nutritionUnit || "serving";
    ui.nutritionRowQty = {};
    const run = () => {
      const d = state(), s = d.settings;
      // The player's own foods lead; the basics and the big table follow, already in order (diet-food-search.mjs searchFull).
      const own = N.searchFoods(ui.nutritionQuery, s, d.customFoods).map(r => ({ ...r.food, source: r.food.source || "custom" }));
      const mine = new Set(own.map(f => String(f.id)));
      const full = searchFull(ui.nutritionQuery, 30);
      const tables = full.foods.filter(f => !mine.has(String(f.id)) && !(own.length && f.partial)).map(f => ({
        id: f.id, name: f.name, source: f.source, common: !!f.common,
        dataset: f.dataset, datasetLabel: f.datasetLabel,
        mergedCount: f.mergedCount || 1, mergedSources: f.mergedSources || [f.datasetLabel],
        junk: !!f.junk, basicId: f.basicId || null, ...(f.partial ? { partial: true } : {}),
        ...(f.pureFiber ? { pureFiber: true } : {}),
        fiber: 0, ...f.per100, portions: f.portions,
      }));
      // Foods already logged come first (most recent, then most used), before the list is cut to 25.
      const combined = usedFirst(consolidateFoods([...own, ...tables]), d.log).slice(0, 25);
      ui.nutritionFound = combined;
      ui.nutritionRead = full.corrected && tables.some(f => !f.partial) ? full.corrected : null;
      ui.nutritionSearch = combined.map(food => ({ food, check: N.checkFood(food, s) }));
      render();
    };
    if (!ui.nutritionQuery) { ui.nutritionLoading = false; ui.nutritionLoadFailed = false; return run(); }
    if (!genericLoaded()) {
      ui.nutritionLoading = true;
      ui.nutritionLoadFailed = false;
      run();
      const ok = await loadGeneric();
      ui.nutritionLoading = false;
      ui.nutritionLoadFailed = !ok;
      run();
      return;
    }
    ui.nutritionLoading = false;
    ui.nutritionLoadFailed = false;
    run();
  },
  nutBanFind() {
    const d = state(), q = val("nutBanQuery").trim();
    ui.banQuery = q;
    // The same universe the Nutrition search answers: the user's own foods plus the basics and the big table.
    const banned = new Set((d.settings.bannedFoodIds || []).map(String));
    const mine = q ? N.searchFoods(q, d.settings, d.customFoods).map(r => ({ id: r.food.id, name: r.food.name })) : [];
    if (q) loadGeneric();
    const generic = q ? searchFull(q, 12).foods.filter(f => !f.partial).map(f => ({ id: f.id, name: f.name })) : [];
    const seen = new Set(), found = [];
    for (const f of [...mine, ...generic]) if (!seen.has(String(f.id)) && !banned.has(String(f.id))) { seen.add(String(f.id)); found.push(f); }
    ui.banCandidates = found.slice(0, 6);
    if (!ui.banCandidates.length && q) note(`No food matches "${q.slice(0, 60)}".`);
    else commit();
    render();
  },
  nutBan(el) {
    const d = state(), id = String(el.dataset.id || "");
    if (!id) return;
    const ids = new Set((d.settings.bannedFoodIds || []).map(String));
    ids.add(id); d.settings.bannedFoodIds = [...ids];
    const food = (ui.nutritionFound || []).find(f => String(f.id) === id);
    if (food?.name) d.settings.bannedFoodNames = { ...(d.settings.bannedFoodNames || {}), [id]: String(food.name).slice(0, 120) };
    ui.nutritionSearch = (ui.nutritionSearch || []).map(r => ({ food: r.food, check: N.checkFood(r.food, d.settings) }));
    commit(); note("Banned. Logging it will count as overate."); render();
  },
  nutUnban(el) {
    const d = state(), id = String(el.dataset.id || "");
    d.settings.bannedFoodIds = (d.settings.bannedFoodIds || []).filter(x => String(x) !== id);
    if (d.settings.bannedFoodNames?.[id]) { const { [id]: _gone, ...rest } = d.settings.bannedFoodNames; d.settings.bannedFoodNames = rest; }
    ui.nutritionSearch = (ui.nutritionSearch || []).map(r => ({ food: r.food, check: N.checkFood(r.food, d.settings) }));
    commit(); note("Unbanned."); render();
  },
  nutLog(el) {
    const d = state(), food = [...(ui.nutritionFound || []), ...allFoods(d)].find(f => String(f.id) === el.dataset.id);
    if (!food) return;
    const meal = val("nutMeal") || N.defaultMeal();
    const check = N.checkFood(food, d.settings, meal, today());
    const ruleWarn = !check.ok && !check.bannedFood; // a food outside the rules logs with a warning, never a block
    const bannedWarn = !check.ok && check.bannedFood; // banned foods log with a warning, never a block
    // What the player typed wins over what the button was drawn with: read the row's live inputs first (tapping + does not
    // reliably blur the box first), then the committed row state, then the render-time button data.
    const live = liveRowMeasure(String(food.id));
    if (live) ui.nutritionRowQty = { ...(ui.nutritionRowQty || {}), [String(food.id)]: live };
    const over = live || ui.nutritionRowQty?.[String(food.id)];
    const fallback = resolveFoodMeasure(food, over || { qty: ui.nutritionGrams, unit: ui.nutritionUnit || "serving" });
    const grams = over ? fallback.grams : (Number(el.dataset.g) || fallback.grams);
    const serving = over ? (fallback.unitValue === "g" ? null : fallback.label) : (el.dataset.serving || (fallback.unitValue === "g" ? null : fallback.label));
    const v = dietToday(), targets = goalsOf(v), before = dietEnd(d, v);
    const advice = targets ? N.fitAdvice(food, grams, d.log[today()] || [], targets, d.settings, meal) : null;
    setMeal(meal);
    const dayLog = (d.log[today()] ||= []);
    const p = cur(), counts = !!(p && !check.bannedFood && N.isCleanPick(food) && !dayLog.some(e => e.meal === meal && e.planClean)); // one Clean Fuel step per meal, like plan logging; banned food never counts
    // A food of the big table is not in the player's own lists, so its serving size rides on the entry: junk and banned servings are counted from it.
    const servingG = (food.junk || check.bannedFood) && String(food.id).startsWith("usda:") ? Number(food.portions?.[0]?.grams) || 0 : 0;
    const { row: logged, merged } = N.addDiaryRow(dayLog, { meal, name: food.name, grams, serving: serving || null, ...(fallback.unitValue.startsWith("p:") ? { portion: fallback.unitValue } : {}), ...N.scaleFood(food, grams), foodId: String(food.id), ...(food.junk ? { junk: true } : {}), ...(servingG ? { servingG } : {}), ...(check.bannedFood ? { banned: true } : {}), ...(counts ? { planClean: true } : {}) });
    if (counts) { L.advanceQuests(store, p.id, { cleanMeals: 1 }, now()); persist(); }
    let extra = "";
    if (ui.nutritionPlan?.length && targets) {
      ui.nutritionPlan = N.planDay(targets, d.settings, planFoods(d), d.log[today()] || []);
      if (ui.nutritionPlan.length) extra = " The rest of the day is re-planned around it.";
    }
    commit(); note((bannedWarn ? "Warning: banned food. " : ruleWarn ? `Warning: outside your rules (${check.blockedBy}). ` : "") + (merged ? `${food.name} added to ${meal}: ${Math.round(logged.grams)} g in one row.` : `${food.name}${numbersOff(d, v) ? "" : serving ? ` (${serving})` : ` (${Math.round(grams)} g)`} logged.`) + (counts ? " Clean fuel, quest progress." : "") + (advice ? ` ${fitNote(advice)}` : "") + setbackNote(d, v, before) + extra); render();
  },
  nutLogPlan(el) {
    const d = state(), plan = ui.nutritionPlan?.length ? ui.nutritionPlan : ui.nutritionAuto?.plan || [], m = plan[Number(el.dataset.i)];
    if (!m) return;
    const v = dietToday(), hideNums = numbersOff(d, v) || isEdSafe(v), before = dietEnd(d, v), foods = swapFoods(d.customFoods);
    const meal = m.mealName || N.mealName(m.meal), log = (d.log[today()] ||= []);
    const p = cur(), f = foods.find(x => x.id === m.foodId);
    const counts = !!(p && f && N.isCleanPick(f)) && !log.some(e => e.meal === meal && e.planClean); // one quest step per planned meal
    const serving = hideNums ? N.friendlyPortion(m, foods) : (m.serving || null);
    const { row: logged, merged } = N.addDiaryRow(log, { meal, name: m.name, grams: m.grams, serving, kcal: m.kcal, protein: m.protein, fat: m.fat, carbs: m.carbs, fiber: m.fiber, role: m.role, foodId: m.foodId, ...(counts ? { planClean: true } : {}) });
    ui.nutritionPlan = plan.filter((_, j) => j !== Number(el.dataset.i)); // a logged food leaves the plan, so it cannot be logged twice
    commit();
    const back = setbackNote(d, v, before);
    if (counts) { L.advanceQuests(store, p.id, { cleanMeals: 1 }, now()); persist(); note(`${m.name} logged: clean fuel, quest progress.${back}`); }
    else note(merged ? `${m.name} added to ${meal}: ${Math.round(logged.grams)} g in one row.${back}` : `${m.name} logged.${back}`);
    render();
  },
  /** Removing a food re-plans the rest of the day around what's left, and slides later rows' pending amounts down: they are keyed by row, so a delete above must not move them onto the wrong food. */
  nutRemove(el) { const d = state(), idx = Number(el.dataset.i); d.log[today()]?.splice(idx, 1); if (ui.logRowQty) { const next = {}; for (const [k, v] of Object.entries(ui.logRowQty)) { const n = Number(k); if (!Number.isInteger(n)) continue; if (n < idx) next[n] = v; else if (n > idx) next[n - 1] = v; } ui.logRowQty = next; } commit(); const v = dietToday(), targets = goalsOf(v); if (targets && ui.nutritionPlan?.length) ui.nutritionPlan = N.planDay(targets, d.settings, planFoods(d), d.log[today()] || []); render(); },
  nutSaveMeal(el) {
    const d = state(), from = el?.dataset?.meal || val("nutSaveFrom"), items = (d.log[today()] || []).filter(e => e.meal === from).map(({ planClean, meal, ...e }) => e);
    if (!items.length) return note("Log food to a meal first.");
    const name = el?.dataset?.meal || val("nutSaveName").trim() || `${from} ${shortDate(today())}`;
    d.savedMeals = [...d.savedMeals.filter(m => m.name !== name), { name, items }];
    commit(); note(`${name} saved.`); render();
  },
  nutLogSaved(el) {
    const d = state(), m = d.savedMeals[Number(el.dataset.i)], meal = val("nutMeal") || N.defaultMeal();
    if (!m) return;
    const ok = m.items;
    const v = dietToday(), before = dietEnd(d, v);
    const warned = ok.filter(e => !N.checkFood({ id: e.foodId, name: e.name }, d.settings, meal, today()).ok).length;
    const saved = (d.log[today()] ||= []);
    for (const e of ok) N.addDiaryRow(saved, { ...e, meal, ...(N.checkFood({ id: e.foodId, name: e.name }, d.settings, meal, today()).bannedFood ? { banned: true } : {}) });
    commit(); note(`${m.name} logged to ${meal}${warned ? `; ${warned} outside your rules (logged with a warning)` : ""}.${setbackNote(d, v, before)}`); render();
  },
  nutLoadMeal(el) {
    const meal = el?.dataset?.meal;
    if (!(state().savedMeals || []).length) return note(`No saved meals yet. Log foods to ${meal || "a meal"}, then tap Save on its row.`);
    openSheet("nutLoadMeal", { meal });
  },
  /** A saved custom meal, logged as-is into the meal its Load button sits on, replacing what that meal holds. */
  nutLogSavedMeal(el) {
    const d = state(), sh = ui.sheet, meal = sh?.meal, m = (d.savedMeals || [])[Number(el.dataset.i)];
    if (!m || !meal) return;
    const ok = m.items;
    const warned = ok.filter(e => !N.checkFood({ id: e.foodId, name: e.name }, d.settings, meal, today()).ok).length;
    const v = dietToday(), targets = goalsOf(v), before = dietEnd(d, v);
    d.log[today()] = [...(d.log[today()] || []).filter(e => e.meal !== meal), ...N.consolidateDiary(ok.map(e => ({ ...e, meal, ...(N.checkFood({ id: e.foodId, name: e.name }, d.settings, meal, today()).bannedFood ? { banned: true } : {}) })))];
    setMeal(meal);
    let extra = "";
    if (ui.nutritionPlan?.length && targets) {
      ui.nutritionPlan = N.planDay(targets, d.settings, planFoods(d), d.log[today()] || []);
      if (ui.nutritionPlan.length) extra = " The rest of the day is re-planned around it.";
    }
    commit(); closeSheet(); note(`${m.name} loaded into ${meal}, replacing what was there${warned ? `; ${warned} outside your rules (logged with a warning)` : ""}.${setbackNote(d, v, before)}` + extra); render();
  },
  /** Empty one meal: every entry logged to it goes, the rest of the day stays. */
  nutClearMeal(el) {
    const d = state(), meal = el?.dataset?.meal;
    if (!meal) return;
    const n = (d.log[today()] || []).filter(e => e.meal === meal).length;
    if (!n) return note(`Nothing logged to ${meal}.`);
    d.log[today()] = (d.log[today()] || []).filter(e => e.meal !== meal);
    setMeal(meal);
    const v = dietToday(), targets = goalsOf(v);
    if (ui.nutritionPlan?.length && targets) ui.nutritionPlan = N.planDay(targets, d.settings, planFoods(d), d.log[today()] || []);
    commit(); note(`${meal} cleared (${n} item${n === 1 ? "" : "s"} removed).`); render();
  },
  nutPageBack() { ui.nutritionPage = Math.max(0, (Number(ui.nutritionPage) || 0) - 1); render(); },
  nutPageNext() { ui.nutritionPage = (Number(ui.nutritionPage) || 0) + 1; render(); },
  nutDropSaved(el) { state().savedMeals.splice(Number(el.dataset.i), 1); commit(); render(); },
  nutDropFood(el) { ui.nutOpen = "data"; state().customFoods.splice(Number(el.dataset.i), 1); commit(); render(); },
  nutCustom() {
    const d = state(), name = val("cfName").trim(), num = k => { const t = String(val(k)).trim(); return t === "" ? NaN : Number(t); };
    const plain = d.settings.tracking === "hidden" || numbersOff(d, dietToday()); // numbers hidden: a name is enough
    const [kcal, protein, fat, carbs] = plain ? [0, 0, 0, 0] : ["cfKcal", "cfProtein", "cfFat", "cfCarbs"].map(num), serving = plain ? NaN : num("cfServing");
    if (!name) return note("Give the food a name.");
    const wrong = N.customFoodError({ kcal, protein, fat, carbs });
    if (wrong) return note(wrong);
    if (!Number.isNaN(serving) && !(serving > 0 && serving <= 2000)) return note("A serving is between 1 and 2,000 g.");
    const check = N.checkFood(name, d.settings), warn = !check.ok ? ` Warning: outside your rules (${check.blockedBy}).` : "";
    d.customFoods.push({ id: "custom-" + Date.now(), name, kcal, protein, fat, carbs, fiber: 0, ...(serving > 0 ? { portions: [{ label: "1 serving", grams: serving }] } : {}) });
    commit(); note(`${name} added.${warn}`); render();
  },
  /** Guided meal plan: which meals to fill, familiar foods first, eating style. Nothing is logged until the player taps it. */
  nutPlanGuide() { openSheet("nutPlanGuide"); },
  nutPlanBack() { openSheet("nutGoal"); },
  nutPlanGuided() {
    const d = state(), doc = globalThis.document;
    const meals = doc ? [...doc.querySelectorAll('input[name="pgMeal"]:checked')].map(e => e.value) : null;
    const fav = doc ? !!doc.querySelector('input[name="pgFav"]')?.checked : true;
    const style = doc ? doc.querySelector('input[name="pgStyle"]:checked')?.value : null;
    if (style) d.settings.dietStyle = style;
    // Familiar foods first: the foods this player actually logs, most-logged first.
    let preferIds = [];
    if (fav) {
      const count = {};
      for (const rows of Object.values(d.log || {})) for (const e of rows || []) if (e.foodId) count[e.foodId] = (count[e.foodId] || 0) + 1;
      preferIds = Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([id]) => id);
    }
    ui.planGuideChoices = { meals, preferIds };
    commit(); closeSheet();
    actions.nutPlan();
  },
  nutPlan() {
    const d = state(), v = dietToday(), hideNums = numbersOff(d, v) || isEdSafe(v);
    const spec = N.resolveMealPlanTargets(hideNums ? null : goalsOf(v), d.settings);
    const g = ui.planGuideChoices || {};
    const opts = { structureOnly: hideNums || !spec.personalized };
    if (g.meals) opts.onlyMeals = g.meals;
    if (g.preferIds?.length) opts.preferIds = g.preferIds;
    ui.nutritionPlan = N.planDay(spec.targets, d.settings, planFoods(d), d.log[today()] || [], opts);
    if (!ui.nutritionPlan.length && (ui.planGuideChoices || {}).meals?.length === 0) note("No meals chosen: tick at least one meal to fill in.");
    else if (!ui.nutritionPlan.length) {
      const b = N.planBlockers(d.settings, [...N.FOODS, ...d.customFoods]);
      note(b.blocked ? `No allowed foods to plan from: ${b.blocked} of ${b.total} foods blocked${b.top.length ? ` — biggest blockers: ${b.top.map(([t, c]) => `${t} (${c})`).join(", ")}` : ""}. Loosen a rule in Settings → Nutrition.` : "All meals for today are already logged, or loosen a food rule in Settings → Nutrition.");
    }
    render();
    if (ui.nutritionPlan.length) thinking("Building your meal plan", { steps: [spec.personalized ? "Reading your targets" : "Building a balanced meal structure", "Choosing allowed foods", "Sizing each meal"] });
  },
  nutSwapOpen(el) { openSheet("nutSwap", { from: el.dataset.from, i: Number(el.dataset.i) }); },
  nutSwapRole(el) { ui.sheet = { ...ui.sheet, role: el.dataset.v, more: false }; render(); },
  nutSwapMore() { ui.sheet = { ...ui.sheet, more: true }; render(); },
  nutSwapPick(el) {
    const d = state(), sh = ui.sheet, foods = swapFoods(d.customFoods);
    if (sh?.name !== "nutSwap") return;
    if (sh.from === "plan" && !ui.nutritionPlan?.length && ui.nutritionAuto?.plan?.length) ui.nutritionPlan = ui.nutritionAuto.plan.map(r => ({ ...r })); // an automatic plan becomes the player's own once they change it
    const rows = swapRows(sh.from), old = rows[sh.i], role = sh.role || roleOf(foodOf(old, foods), old) || "protein";
    const pick = old && swapOptions(old, { settings: d.settings, role, foods, date: today() }).find(o => String(o.food.id) === el.dataset.id);
    if (!pick) return closeSheet();
    const v = sh.from === "log" ? dietToday() : null, before = v && dietEnd(d, v);
    rows[sh.i] = swapRow(old, pick, role);
    if (sh.from === "log") commit();
    closeSheet(); note(`${plainName(old.name)} swapped for ${plainName(pick.food.name)}.${v ? setbackNote(d, v, before) : ""}`);
  },
  nutLogDay() {
    const d = state(), plan = ui.nutritionPlan?.length ? ui.nutritionPlan : ui.nutritionAuto?.plan || [];
    if (!plan.length) return;
    const v = dietToday(), hideNums = numbersOff(d, v) || isEdSafe(v), before = dietEnd(d, v), foods = swapFoods(d.customFoods);
    const log = (d.log[today()] ||= []);
    for (const m of plan) {
      const meal = m.mealName || N.mealName(m.meal);
      const serving = hideNums ? N.friendlyPortion(m, foods) : (m.serving || null);
      N.addDiaryRow(log, { meal, name: m.name, grams: m.grams, serving, kcal: m.kcal, protein: m.protein, fat: m.fat, carbs: m.carbs, fiber: m.fiber, role: m.role, foodId: m.foodId });
    }
    ui.nutritionPlan = []; ui.nutritionAuto = null;
    commit(); note(`${plan.length} planned foods logged.${setbackNote(d, v, before)}`); render();
  },
  nutCopyDay(el) {
    const d = state(), date = el.dataset.date, meal = el.dataset.meal;
    const rows = (d.log[date] || []).filter(e => e.meal === meal);
    if (!rows.length) return;
    const v = dietToday(), before = dietEnd(d, v);
    const copied = (d.log[today()] ||= []);
    for (const { planClean, ...e } of rows) N.addDiaryRow(copied, { ...e });
    commit(); note(`${meal} copied from ${date}, exactly as logged.${setbackNote(d, v, before)}`); render();
  },
  nutMark(el, ev) {
    const side = el.dataset.side, p = (ui.nutPhoto ||= {});
    const cur = (p[side] ||= {});
    if (!cur.url || (cur.marks || []).length >= 4 || !ev) return;
    const r = el.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) return;
    const x = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), y = Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height));
    cur.marks = [...(cur.marks || []), { x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 }];
    render();
  },
  nutPhotoReset(el) {
    const p = ui.nutPhoto || {}, side = el.dataset.side;
    if (p[side]?.url) { try { URL.revokeObjectURL(p[side].url); } catch {} }
    p[side] = null; delete p.saved;
    if (ui.nutPhotoFull === side) ui.nutPhotoFull = null;
    render();
  },
  nutPhotoFull(el) { ui.nutPhotoFull = el.dataset.side; render(); },
  nutPhotoFullClose() { ui.nutPhotoFull = null; render(); },
  nutPhotoUndo(el) {
    const p = ui.nutPhoto || {}, side = el.dataset.side;
    if (p[side]) p[side].marks = (p[side].marks || []).slice(0, -1);
    render();
  },
  nutWaistOpen() {
    ui.tab = "dashboard"; render();
    setTimeout(() => globalThis.document?.querySelector(".nut-checkin-week")?.scrollIntoView(), 0);
  },
  nutPhotoOpen() {
    ui.tab = "dashboard"; render();
    setTimeout(() => globalThis.document?.querySelector(".nut-checkin-week")?.scrollIntoView(), 0);
  },
  homeWaist() {
    if (!bodyCheckinsAllowed(dietToday())) return note("Body measurements are off right now.");
    const d = state(), s = d.settings, metric = unit() === "kg", v = Number(val("homeWaist"));
    if (!(v > 0)) return note("Enter your waist to save it.");
    s.waistCm = Math.round((metric ? v : v * 2.54) * 10) / 10;
    DB.putCheckin(d, today(), { waistCm: s.waistCm });
    commit(); render(); note("Waist saved — your body-fat estimate is on the Nutrition page.");
  },
  nutSavePhoto() {
    if (dietToday().safety?.allow?.bodyPhoto === false) return note("Photo check-in is not available right now.");
    const est = photoEstimate();
    if (!est || est.error) return note("Mark both photos first: four taps on each.");
    const d = state(), sex = nutritionProfile().sex;
    const range = (sex === "male" || sex === "female") ? DB.bodyFatRange(est.whtr, sex, "photo") : null;
    DB.putCheckin(d, today(), { photoWhtr: est.whtr });
    if (range && !(d.settings.bodyFatPct > 0 && d.settings.bodyFatFrom === "typed")) Object.assign(d.settings, { bodyFatPct: Math.round((range.low + range.high) / 2), bodyFatFrom: "photo" }); // a real measurement stays
    const p = ui.nutPhoto || {};
    for (const side of ["front", "side"]) { try { p[side]?.url && URL.revokeObjectURL(p[side].url); } catch {} delete p[side]; }
    p.saved = range ? { date: today(), low: range.low, high: range.high, whtr: est.whtr } : { date: today(), low: null, high: null, whtr: est.whtr };
    commit(); note(range ? `Photo estimate saved: ${range.low}–${range.high}% body fat.` : `Waist-to-height ${est.whtr} saved.`);
    render();
  },
  nutPursue(el) { const d = state(); actions.setPursue(d, el.dataset.v); commit(); rebuild("Weighing your goal and your markers"); },
  nutSkipBaseline() { state().settings.skipBaseline = true; commit(); rebuild("Starting your block"); },
  nutWater(el) { const d = state(), day = dayOf(d); day.waterMl = Math.max(0, (day.waterMl || 0) + Number(el.dataset.ml)); commit(); render(); },
  nutScale(el) { dayOf(state())[el.dataset.k] = Number(el.dataset.n); commit(); render(); },
  nutWeigh() {
    if (!weighInAllowed()) return note("Weigh-ins are off right now.");
    const d = state(), typed = Number(val("weightKg")), kg = unit() === "kg" ? typed : typed / 2.20462;
    if (!(kg >= 25 && kg <= 450)) return note(`Enter your weight in ${unit()}.`);
    const last = allWeights(d).filter(w => w.date !== today() && (Date.parse(today()) - Date.parse(w.date)) / 864e5 <= 30).at(-1);
    if (last && Math.abs(kg - last.kg) / last.kg > 0.08 && ui.weighAgain !== kg) { ui.weighAgain = kg; return note(`${dispWeight(kg)} is ${dispWeight(Math.abs(kg - last.kg))} from your last weigh-in. Tap Log weight again if it is right.`); }
    ui.weighAgain = null;
    d.weights = [...d.weights.filter(w => w.date !== today()), { date: today(), kg, at: Date.now() }];
    commit(); note("Weight logged."); render();
  },
  /** Removes one day's weigh-in, wherever it was logged. */
  nutWeighDrop(el) {
    const d = state(), date = el.dataset.date, t = T();
    d.weights = d.weights.filter(w => w.date !== date);
    if ((t.weighins || []).some(w => w.d === date && w.lb > 0)) { t.weighins = t.weighins.map(w => (w.d === date ? { d: date, lb: 0, at: Date.now(), x: 1 } : w)); persist(); saveSoon(); }
    commit(); note(`Weigh-in from ${shortDate(date)} removed.`); render();
  },
  async nutImportPd() {
    const pd = await readPortionDaily().catch(() => null);
    if (!pd) return note("No diary found here. Download it from batesai.org/portion-daily, then import the file.");
    importFoodDiary(pd);
  },
  nutCsv(el) {
    const d = state();
    if (el.dataset.what === "weight") return download("weigh-ins.csv", toCsv([["date", "kg"], ...allWeights(d).map(w => [w.date, Math.round(w.kg * 100) / 100])]));
    download("food-log.csv", toCsv([["date", "meal", "food", "grams", "kcal", "protein_g", "fat_g", "carbs_g", "fiber_g"], ...Object.entries(d.log).sort().flatMap(([date, rows]) => rows.map(e => [date, e.meal, e.name, e.grams, e.kcal, e.protein, e.fat, e.carbs, e.fiber]))]));
  },
  nutAddRule() {
    const d = state(), term = val("nutRuleWord").trim();
    if (!term) return note("Type the food to avoid.");
    readSettings(d);
    d.settings.mealRules.push({ term, meal: val("nutRuleMeal") || null });
    ui.nutOpen = "rules"; commit(); render();
  },
  nutDropRule(el) { const d = state(); readSettings(d); d.settings.mealRules.splice(Number(el.dataset.i), 1); ui.nutOpen = "rules"; commit(); render(); },
  sleepCheck() {
    const d = state(), date = today(), target = d.settings.sleepTargetHours || 8;
    d.sleep = [...d.sleep.filter(s => s.date !== date), { date, hours: target, source: "quest" }].sort((a, b) => a.date.localeCompare(b.date));
    commit();
    const p = cur();
    if (p) { L.advanceQuests(store, p.id, { sleep: 1 }, now()); persist(); }
    note("Sleep goal checked. Claim your quest XP above.");
    render();
  },
  sleepLog() {
    const hours = Number(val("sleepHours"));
    if (!(hours >= 1 && hours <= 16)) return note("Enter how long you slept, in hours (1 to 16).");
    const d = state(), date = today();
    d.sleep = [...d.sleep.filter(s => s.date !== date), { date, hours, source: "quest" }].sort((a, b) => a.date.localeCompare(b.date));
    commit();
    const p = cur();
    if (p && hours >= (d.settings.sleepTargetHours || 8)) { L.advanceQuests(store, p.id, { sleep: 1 }, now()); persist(); }
    note(hours >= (d.settings.sleepTargetHours || 8) ? "Sleep logged. Claim your quest XP above." : `Sleep logged (${hours} h). Under your ${d.settings.sleepTargetHours || 8} h target, so no quest credit today.`);
    render();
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

/** Display-only settings: changing these never rebuilds targets or the plan. */
const NUT_DISPLAY_KEYS = new Set(["tracking", "weighDisplay", "weighEvery", "energyUnit", "volumeUnit", "sleepTargetHours", "why", "measures", "medicalDisclaimerDismissed", "healthPromptDismissed", "clinicianPromptDismissed", "checkinSkipWeek"]);
globalThis.__changes = Object.assign(globalThis.__changes || {}, {
  /** Per-row quantity edit inside search results. */
  nutRowAmt(input) {
    const id = input.dataset.id; if (!id) return;
    const food = (ui.nutritionFound || []).find(f => String(f.id) === id) || allFoods(state()).find(f => String(f.id) === id);
    const curRow = ui.nutritionRowQty?.[id] || (food ? resolveFoodMeasure(food, { qty: ui.nutritionGrams, unit: ui.nutritionUnit || "serving" }) : { unitValue: "g" });
    const qty = Math.max(0.1, Math.min(10000, Number(input.value) || 0));
    ui.nutritionRowQty = { ...(ui.nutritionRowQty || {}), [id]: { qty, unit: curRow.unitValue || curRow.unit || "g" } };
    keepTyping(input);
  },
  /** Per-row unit selector inside search results: the amount converts through grams, so 1 tbsp becomes ~its grams, not 100 g. */
  nutRowUnit(select) {
    const id = select.dataset.id; if (!id) return;
    const next = select.value || "g";
    const food = (ui.nutritionFound || []).find(f => String(f.id) === id) || allFoods(state()).find(f => String(f.id) === id);
    const curRow = ui.nutritionRowQty?.[id] || (food ? resolveFoodMeasure(food, { qty: ui.nutritionGrams, unit: ui.nutritionUnit || "serving" }) : { unitValue: "g", qtyValue: 1 });
    const prev = curRow.unitValue || curRow.unit || "g", prevQty = Number(curRow.qtyValue ?? curRow.qty) || 0;
    let qty;
    if (food && next !== "serving") {
      const gramsNow = resolveFoodMeasure(food, { qty: prevQty, unit: prev }).grams;
      const per = next.startsWith("p:") ? Number(food.portions?.[Number(next.slice(2))]?.grams) || 0 : (UNIT_BY_ID[next]?.grams || 0);
      qty = per > 0 ? Math.max(0.1, Math.round(gramsNow / per * 100) / 100) : (next === "g" || next === "ml" ? 100 : 1);
    } else {
      const converted = convertUnitAmount(prevQty, prev, next);
      qty = converted != null ? converted : 1;
    }
    ui.nutritionRowQty = { ...(ui.nutritionRowQty || {}), [id]: { qty, unit: next } };
    keepTyping(select);
  },
  /** A logged row's quantity box: edits the entry in place, macros follow. */
  nutLogQty(input) {
    const i = Number(String(input.dataset.id || "").replace(/^log:/, ""));
    if (!Number.isInteger(i)) return;
    const e = (state().log[today()] || [])[i]; if (!e) return;
    const cur = logMeasure(e, i, ui.logRowQty?.[i]);
    const qty = Math.max(0.1, Math.min(10000, Number(input.value) || 0));
    ui.logRowQty = { ...(ui.logRowQty || {}), [i]: { qty, unit: cur.unitValue } };
    applyLogQty(i, qty, cur.unitValue);
    keepTyping(input);
  },
  /** A logged row's unit selector: converts through grams, so the entry keeps ~its size. */
  nutLogUnit(select) {
    const i = Number(String(select.dataset.id || "").replace(/^log:/, ""));
    if (!Number.isInteger(i)) return;
    const e = (state().log[today()] || [])[i]; if (!e) return;
    const next = select.value || "g";
    const def = N.entryFood(e) || null;
    const cur = logMeasure(e, i, ui.logRowQty?.[i]);
    const prevQty = Number(cur.qtyValue) || 0;
    let qty;
    if (next !== "serving") {
      const gramsNow = resolveFoodMeasure(def || { portions: [] }, { qty: prevQty, unit: cur.unitValue }).grams;
      const per = next.startsWith("p:") && def ? Number(def.portions?.[Number(next.slice(2))]?.grams) || 0 : (UNIT_BY_ID[next]?.grams || 0);
      qty = per > 0 ? Math.max(0.1, Math.round(gramsNow / per * 100) / 100) : 1;
    } else qty = 1;
    ui.logRowQty = { ...(ui.logRowQty || {}), [i]: { qty, unit: next } };
    applyLogQty(i, qty, next);
    keepTyping(select);
  },
  nutSteps(input) { dayOf(state()).steps = Math.max(0, Number(input.value) || 0); commit(); },
  /** Every nutrition control saves itself on change: no save button. Keeps the open settings group open. */
  nutSetting(input) {
    const d = state(), s = d.settings, ds = input.dataset;
    // The tapped control never moves under the finger: if the redraw shifts it (a taller card above,
    // the phone's own scroll on tap), it is put back where it was.
    const anchor = anchorOf(input), anchorTop = input.getBoundingClientRect?.().top ?? null;
    const holdPlace = () => {
      if (anchorTop == null || !anchor) return;
      const el = globalThis.document?.querySelector?.(anchor);
      const now = el?.getBoundingClientRect?.().top;
      if (now == null) return;
      if (Math.abs(now - anchorTop) > 2) globalThis.window?.scrollTo?.(0, (globalThis.window.scrollY || 0) + (now - anchorTop));
    };
    if ((ds.nutSetting === "bodyFatPct" || ["nut_waist", "nutWaist", "nutBf"].includes(input.name)) && !bodyCheckinsAllowed(dietToday())) { note("Body measurements are off right now."); render(); holdPlace(); return; }
    const write = (k, value) => { if (k.startsWith("manual.")) s.manual[k.slice(7)] = value; else s[k] = value; };
    if (ds.nutSetting) {
      const k = ds.nutSetting;
      write(k, input.type === "checkbox" ? input.checked : input.hasAttribute("data-num") || k === "dayStartHour" || k === "reviewDay" ? Math.max(0, Number(input.value) || 0) : input.value);
      if (k === "bodyFatPct") s.bodyFatFrom = "typed";
      if (k === "pursue") actions.setPursue(d, s.pursue || "auto");
      if (k === "mealsPerDay") s.mealsPerDay = Math.min(8, Math.max(1, Math.round(s.mealsPerDay) || 3));
      if (k.startsWith("mealShare")) { const role = k.slice(9).toLowerCase(); if (["breakfast", "lunch", "dinner", "snack"].includes(role)) s.mealShare = { ...(s.mealShare || {}), [role]: Math.max(0, Math.min(100, Number(input.value) || 0)) }; }
    }
    else if (ds.nutList === "presetIds") { const on = new Set(s.presetIds); input.checked ? on.add(input.value) : on.delete(input.value); s.presetIds = [...on]; }
    else if (ds.nutList === "highDays") { const on = new Set((s.highDays || []).map(Number)); input.checked ? on.add(Number(input.value)) : on.delete(Number(input.value)); s.highDays = [...on].sort(); }
    else if (ds.nutTracker) s.trackers = { ...s.trackers, [ds.nutTracker]: input.checked };
    else if (ds.nutMeal != null) s.mealNames[Number(ds.nutMeal)] = input.value.trim();
    else if (ds.nutHealth) d.health = { ...(d.health || {}), answeredAt: new Date().toISOString(), declined: false, [ds.nutHealth]: input.checked };
    else if (ds.nutCondition != null) { const cur = new Set(d.health?.conditions || []); input.checked ? cur.add(input.value) : cur.delete(input.value); d.health = { ...(d.health || {}), answeredAt: new Date().toISOString(), declined: false, conditions: [...cur] }; }
    else if (ds.nutClinician) d.health = { ...(d.health || {}), statement: input.checked ? { kind: ds.nutClinician, date: today() } : null };
    else if (ds.nutScoff != null) {
      const scoff = Array.from({ length: 5 }, (_, i) => d.health?.scoff?.[i] === true);
      scoff[Number(ds.nutScoff)] = input.checked;
      d.health = { ...(d.health || {}), answeredAt: new Date().toISOString(), declined: false, scoff };
      if (d.health.edSafe?.since && !d.health.edSafe.permanent && !d.health.edHistory && edSafeReview(d.health, today(), { scoff }).ends) {
        d.health.edSafe = null;
        d.health.edSafeEnded = today();
      }
    }
    else if (["nut_goalW", "nut_waist", "nutWaist", "nutBf"].includes(input.name)) {
      const metric = unit() === "kg", v = Number(input.value) || 0;
      if (input.name === "nut_goalW") s.goalWeightKg = v ? (metric ? v : v / 2.20462) : 0;
      else if (input.name === "nut_waist") { s.waistCm = v ? (metric ? v : v * 2.54) : 0; if (v > 0) DB.putCheckin(d, today(), { waistCm: Math.round(s.waistCm * 10) / 10 }); }
      else if (input.name === "nutWaist" && v > 0) { s.waistCm = metric ? v : v * 2.54; DB.putCheckin(d, today(), { waistCm: Math.round(s.waistCm * 10) / 10 }); }
      else if (input.name === "nutBf" && v > 0) Object.assign(s, { bodyFatPct: v, bodyFatFrom: "typed" });
      else return;
    } else return;
    if (!NUT_DISPLAY_KEYS.has(ds.nutSetting)) { ui.nutritionPlan = []; ui.nutritionAuto = null; }
    ui.nutOpen = input.closest?.("details[data-group]")?.dataset.group || ui.nutOpen;
    commit(); render(); holdPlace();
  },
  nutPhoto(input) {
    const file = input.files?.[0]; if (!file) return;
    if (!String(file.type || "").startsWith("image/")) return note("That file is not a photo.");
    const side = input.dataset.side === "side" ? "side" : "front", p = (ui.nutPhoto ||= {});
    if (p[side]?.url) { try { URL.revokeObjectURL(p[side].url); } catch {} }
    try { p[side] = { url: URL.createObjectURL(file), marks: [] }; } catch { return note("That photo could not be read."); }
    ui.nutPhotoFull = side; // marking straight away, full screen
    delete p.saved; input.value = "";
    note(`${side === "side" ? "Side" : "Front"} photo ready to mark.`);
    render();
  },
  nutImportFile(input) {
    const file = input.files?.[0]; if (!file) return;
    file.text().then(text => {
      let doc; try { doc = JSON.parse(text); } catch { return note("That file could not be read."); }
      const pd = N.extractFoodDiary(doc);
      if (!pd) return note("That file is not a food diary.");
      importFoodDiary(pd);
    }).catch(() => note("That file could not be read."));
  },
  nutWear(input) {
    const file = input.files?.[0]; if (!file) return;
    file.text().then(text => {
      const rows = file.name.endsWith(".xml") ? W.parseAppleHealthXml(text) : W.parseWearableCsv(text, { unit: unit() });
      if (!rows.length) return note("No wearable rows found in that file.");
      const d = state(), byDate = new Map(d.wearable.map(r => [r.date, r]));
      rows.forEach(r => byDate.set(r.date, r));
      d.wearable = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
      rows.filter(r => r.kg).forEach(r => { if (!d.weights.some(w => w.date === r.date)) d.weights.push({ date: r.date, kg: r.kg }); });
      rows.filter(r => r.sleepHours).forEach(r => { if (!d.sleep.some(s => s.date === r.date)) d.sleep.push({ date: r.date, hours: r.sleepHours, source: "wearable" }); });
      commit(); note(`Imported ${rows.length} day(s) from your wearable export.`); render();
    }).catch(() => note("That file could not be read."));
  },
});

/** A selector that finds the same settings control after a redraw (radios also match by value). */
function anchorOf(input) {
  const ds = input?.dataset || {}, q = v => `"${String(v ?? "").replace(/["\\]/g, "\\$&")}"`;
  if (!input?.tagName) return null;
  if (ds.nutSetting && input.type === "radio") return `input[data-nut-setting=${q(ds.nutSetting)}][value=${q(input.value)}]`;
  if (ds.nutSetting) return `input[data-nut-setting=${q(ds.nutSetting)}]`;
  if (ds.nutList) return `input[data-nut-list=${q(ds.nutList)}][value=${q(input.value)}]`;
  if (ds.nutTracker) return `input[data-nut-tracker=${q(ds.nutTracker)}]`;
  if (ds.nutMeal != null) return `input[data-nut-meal=${q(ds.nutMeal)}]`;
  if (ds.nutHealth) return `input[data-nut-health=${q(ds.nutHealth)}]`;
  if (ds.nutClinician) return "input[data-nut-clinician]";
  if (ds.nutCondition != null) return `input[data-nut-condition][value=${q(input.value)}]`;
  if (ds.nutScoff != null) return `input[data-nut-scoff=${q(ds.nutScoff)}]`;
  if (input.name) return `input[name=${q(input.name)}]`;
  return null;
}

/** One settings group open at a time, applied the moment a group is tapped: otherwise two groups stay open until the next save, and that save collapses one and throws the page. */
globalThis.document?.addEventListener?.("toggle", e => {
  const g = e.target?.closest?.("details.nut-set");
  if (!g) return;
  const next = g.open ? g.dataset.group : (ui.nutOpen === g.dataset.group ? null : ui.nutOpen);
  if (next === ui.nutOpen) return;
  ui.nutOpen = next;
  render();
}, true);
