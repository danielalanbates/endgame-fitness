// shadow-rivals.mjs — private client-side shadow rivals for the Leaderboard:
//   1. "You (Perfect Adherence)" — every programmed workout completed, 100% on plan.
//   2. "You (Slightly Off-Plan)" — ~1 skipped workout every 2 weeks + 1 extra dessert (~250 kcal/day).
// Pure math + HTML renderer. Never uploaded to the server, never shown to other players, and
// strictly hidden when safety rules restrict leaderboards, streaks, or daily calorie numbers.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import { icon as I } from "./icons.mjs";
import { ui, T, cur, esc, unit, plural } from "./core.mjs";
import { dietToday, loadNutrition } from "./views-nutrition.mjs";
import { dailyDeficit } from "./diet-adherence.mjs";

export const DESSERT_KCAL_DAY = 250; // roughly one typical dessert a day
export const PROJECTION_WEEKS = 12;
const KCAL_PER_LB = 3500;
const KG_PER_LB = 0.45359237;
const DAY_MS = 864e5;

/** Start of the current Monday-00:00 UTC week (ms), matching the server leaderboard window. */
function weekStartMs(nowMs) {
  const d = new Date(nowMs);
  const dow = (d.getUTCDay() + 6) % 7; // Mon=0..Sun=6
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow);
}

/** True when safety rules forbid showing leaderboard/calorie-drift shadow rivals. */
export function shadowRivalsBlocked(diet, settings = null) {
  const s = diet?.safety;
  if (settings?.tracking === "hidden") return true;
  if (!s) return false;
  if (["edSafe", "minor"].includes(s.mode)) return true;
  if (s.caution) return true;
  const a = s.allow || {};
  return a.leaderboards === false || a.streaks === false || a.dailyNumber === false;
}

/** Planned workouts per week from the user's programming answers or schedule. */
function plannedDaysOf(t) {
  const fromAns = Number(t?.programming?.daysPerWeek);
  if (Number.isFinite(fromAns) && fromAns >= 1) return Math.min(7, Math.round(fromAns));
  const sched = Array.isArray(t?.schedule) ? t.schedule : [];
  if (sched.length) {
    const uniq = new Set(sched.map(d => d.dayOfWeek || d.dayIndex));
    if (uniq.size) return Math.min(7, uniq.size);
  }
  return 4;
}

/** Completed session stats for the current week (training days & volume divided by bodyweight). */
function thisWeekStats(t, nowMs) {
  const start = weekStartMs(nowMs);
  const end = start + 7 * DAY_MS;
  const bw = Number(t?.profile?.weight) > 0 ? Number(t.profile.weight) : 175;
  const days = new Set();
  let tonnageLb = 0;
  let sets = 0;
  for (const s of t?.sessions || []) {
    const ts = Date.parse(s?.date || "");
    if (!Number.isFinite(ts) || ts < start || ts >= end) continue;
    const d = new Date(ts);
    days.add(`${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`);
    for (const ex of s.exercises || []) {
      for (const st of ex.sets || []) {
        if (st.completed === false) continue;
        const w = Number(st.weight) || 0, r = Number(st.reps) || 0;
        if (r > 0) { sets += 1; tonnageLb += w > 0 ? w * r : 0; }
      }
    }
  }
  return { days: days.size, relVolume: Math.round((tonnageLb / bw) * 10) / 10, sets };
}

/** Baseline weekly relative volume estimate when the user has not logged a full session yet this week. */
function estimatedWeeklyRelVolume(t, plannedDays) {
  const bw = Number(t?.profile?.weight) > 0 ? Number(t.profile.weight) : 175;
  // Use average of recent completed sessions if any exist; else a modest ~12x BW per programmed day benchmark.
  const recent = (t?.sessions || []).slice(-12);
  let total = 0, count = 0;
  for (const s of recent) {
    let ses = 0;
    for (const ex of s.exercises || []) {
      for (const st of ex.sets || []) {
        if (st.completed === false) continue;
        const w = Number(st.weight) || 0, r = Number(st.reps) || 0;
        if (w > 0 && r > 0) ses += w * r;
      }
    }
    if (ses > 0) { total += ses; count += 1; }
  }
  if (count > 0) return Math.round(((total / count) * plannedDays / bw) * 10) / 10;
  return Math.round(plannedDays * 12 * 10) / 10;
}

/**
 * Pure computation for the 3-way personal comparison:
 *   - Perfect Adherence You: 100% of planned sessions, 100% on nutrition plan.
 *   - Real You: actual workouts logged this week.
 *   - Slightly Off-Plan You: ~1 missed workout every 2 weeks + 1 extra dessert/day (+250 kcal/day).
 */
export function computeShadowRivals(t, { diet = null, settings = null, metric = "relVolume", nowMs = Date.now(), name = "You" } = {}) {
  if (shadowRivalsBlocked(diet, settings)) return null;
  const plannedDays = plannedDaysOf(t);
  const actual = thisWeekStats(t, nowMs);
  const estFullWeek = estimatedWeeklyRelVolume(t, plannedDays);
  // If Real You already beat the estimate this week, raise Perfect You to stay at least equal to a completed week pace.
  const perDayActual = actual.days > 0 ? actual.relVolume / actual.days : 0;
  const perfectRelVolume = Math.round(Math.max(estFullWeek, perDayActual * plannedDays, actual.relVolume) * 10) / 10;

  // Slightly off-plan: ~1 skipped workout every 2 weeks (-0.5 workout/week), capped so consistency stays realistic.
  const missedPerWeek = plannedDays >= 2 ? 0.5 : 0.25;
  const driftDays = Math.round(Math.max(0.5, plannedDays - missedPerWeek) * 10) / 10;
  const consistency = driftDays / plannedDays;
  const driftRelVolume = Math.round(perfectRelVolume * consistency * 10) / 10;

  const missedIn12 = Math.round(missedPerWeek * PROJECTION_WEEKS);
  const plannedIn12 = plannedDays * PROJECTION_WEEKS;
  const extraKcal12 = DESSERT_KCAL_DAY * 7 * PROJECTION_WEEKS; // 21,000 kcal over 12 weeks
  const weightGapLb = Math.round((extraKcal12 / KCAL_PER_LB) * 10) / 10; // 6.0 lb
  const weightGapKg = Math.round(weightGapLb * KG_PER_LB * 10) / 10; // 2.7 kg
  const defKcal = diet && !diet.missing?.length ? dailyDeficit(diet) : 0;
  const extraDaysPerWeek = defKcal > 0 ? Math.round(((DESSERT_KCAL_DAY * 7) / defKcal) * 10) / 10 : 0;
  const extraDays12 = defKcal > 0 ? Math.round((extraKcal12 / defKcal)) : 0;
  const cutTimePct = defKcal > 0 ? Math.round((DESSERT_KCAL_DAY / defKcal) * 100) : 0;

  const pick = (rel, days) => (metric === "days" ? days : rel);
  const entries = [
    {
      id: "perfect",
      name: "You (Perfect Adherence)",
      avatar: "./dragon-perfect.webp",
      relVolume: perfectRelVolume,
      days: plannedDays,
      value: pick(perfectRelVolume, plannedDays),
      sub: `${plannedIn12}/${plannedIn12} workouts in ${PROJECTION_WEEKS} wk · 100% on plan`,
    },
    {
      id: "me",
      name: `${name} (This week)`,
      avatar: null,
      relVolume: actual.relVolume,
      days: actual.days,
      value: pick(actual.relVolume, actual.days),
      sub: actual.days ? `${plural(actual.days, "day")}, ${plural(actual.sets, "set")} logged so far` : "No workouts logged yet this week",
    },
    {
      id: "drift",
      name: "You (Slightly Off-Plan)",
      avatar: "./dragon-drift.webp",
      relVolume: driftRelVolume,
      days: driftDays,
      value: pick(driftRelVolume, driftDays),
      sub: `${plannedIn12 - missedIn12}/${plannedIn12} workouts (-${missedIn12}) · +1 dessert/day (~${DESSERT_KCAL_DAY} kcal)`,
    },
  ].sort((a, b) => b.value - a.value || (a.id === "perfect" ? -1 : b.id === "perfect" ? 1 : a.id === "me" ? -1 : 1));
  entries.forEach((e, i) => { e.rank = i + 1; });

  const meRank = entries.find(e => e.id === "me").rank;
  const status = meRank === 1 ? "Matching Perfect You this week."
    : meRank === 2 ? "Ahead of Off-Plan You — closing in on Perfect You."
    : "Behind Off-Plan You so far this week — one session moves you right up.";

  return {
    metric,
    plannedDays,
    missedIn12,
    plannedIn12,
    dessertKcalDay: DESSERT_KCAL_DAY,
    extraKcal12,
    weightGapLb,
    weightGapKg,
    dailyDeficit: defKcal,
    extraDaysPerWeek,
    extraDays12,
    cutTimePct,
    status,
    entries,
  };
}

/** HTML card rendered in Community -> Leaderboard (private to this player; works signed in or signed out). */
export function shadowRivalsCard({ myBadgeHtml = "" } = {}) {
  const p = cur(), t = T();
  if (!p || !t) return "";
  let diet = null, settings = null;
  try { settings = (ui.nutrition?.owner?.endsWith("." + p.id) ? ui.nutrition.data : loadNutrition())?.settings || null; } catch {}
  try { diet = dietToday(); } catch {}
  const metric = ["relVolume", "days"].includes(ui.lbOnlineMetric) ? ui.lbOnlineMetric : "relVolume";
  const model = computeShadowRivals(t, { diet, settings, metric, name: p.name || "You" });
  if (!model) return "";

  const u = unit();
  const isKj = settings?.energyUnit === "kj";
  const eTxt = kcal => (isKj ? `${Math.round(kcal * 4.184).toLocaleString()} kJ` : `${Math.round(kcal).toLocaleString()} kcal`);
  const gapWeight = u === "kg" ? `${model.weightGapKg} kg` : `${model.weightGapLb} lb`;
  const fmtV = v => (metric === "relVolume" ? `${(Number(v) || 0).toFixed(1)}×` : `${Number(v) % 1 === 0 ? v : Number(v).toFixed(1)}`);

  const rows = model.entries.map(e => {
    const pic = e.avatar
      ? `<img class="sr-avatar" src="${e.avatar}?v=px831" alt="" width="44" height="44" loading="lazy" decoding="async">`
      : `<span class="sr-avatar sr-me-av">${myBadgeHtml || I("person", { size: 22 })}</span>`;
    return `<div class="sr-row sr-${e.id}"><span class="sr-rank">#${e.rank}</span>${pic}<div class="sr-body"><b>${esc(e.name)}</b><small>${esc(e.sub)}</small></div><b class="sr-val">${fmtV(e.value)}</b></div>`;
  }).join("");

  const cutNote = model.dailyDeficit > 0
    ? model.dessertKcalDay >= model.dailyDeficit
      ? `On your current deficit (${eTxt(model.dailyDeficit)}/day), +1 dessert a day (${eTxt(model.dessertKcalDay)}/day) wipes out the whole deficit and adds <b>${model.extraDays12} extra days</b> over ${PROJECTION_WEEKS} weeks.`
      : `On your current deficit (${eTxt(model.dailyDeficit)}/day), +1 dessert a day (${eTxt(model.dessertKcalDay)}/day) eats about <b>${model.cutTimePct}% of your deficit</b> — adding roughly <b>${model.extraDays12} extra days</b> over ${PROJECTION_WEEKS} weeks.`
    : `Over ${PROJECTION_WEEKS} weeks, +1 dessert a day (${eTxt(model.dessertKcalDay)}/day) adds ${eTxt(model.extraKcal12)} — roughly <b>${gapWeight}</b> difference by simple calorie math (actual weight adapts over time).`;

  return `<section class="card sr-card" aria-label="Your shadow rivals">
    <div class="row-between"><h3>${I("versus")} Your Shadow Rivals</h3><small class="tag">Private</small></div>
    <p class="caption">${esc(model.status)}</p>
    <div class="sr-list">${rows}</div>
    <p class="sr-gap">${I("warning", { size: 14 })} <span>${cutNote} Skipping 1 workout every 2 weeks also drops ${model.missedIn12} of ${model.plannedIn12} sessions (~${Math.round((model.missedIn12 / model.plannedIn12) * 100)}% less training work).</span></p>
  </section>`;
}
