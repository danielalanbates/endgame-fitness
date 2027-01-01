// views-programming.mjs — the Program section: the player's ONE generated program and its mesocycle (week by week,
// deload included), the Build Your Program questions (onboarding steps and the rebuild sheet), plain-words reasons and
// engine-approved swaps. There is no program library, combiner or from-scratch editor (archived 2026-11-29).
// Generation lives in program-generator.mjs; installing, migrating and prescribing in program-model.mjs.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { icon as I, iconName } from "./icons.mjs";
import { STYLES } from "./goal-plan.mjs";
import { thinking, STEPS } from "./thinking.mjs";
import { saveAnswersToAccount, syncSocialProfile, ui, persist, T, esc, note, actions, render, openSheet, closeSheet, unit, plural, val, bannerOff, bannerDismiss } from "./core.mjs";
import * as PR from "./pain-rules.mjs";
import * as PH from "./pain-hold.mjs";
import * as PG from "./program-generator.mjs";
import * as PM from "./program-model.mjs";
import * as CK from "./checkins.mjs";
import * as RL from "./rolling.mjs";
import * as CAL from "./calendar.mjs";
import * as GL from "./goals.mjs";
import * as SP from "./smart-planner.mjs";
import * as GY from "./gymnastics.mjs";
import { rehabSection } from "./views-rehab.mjs";
import { NOT_A_PRO } from "./waiver.mjs";
import { checkinBanners } from "./views-checkin.mjs";
import { schemeText, todaysWorkout } from "./plan-text.mjs";
import { toDisplay, fromDisplay } from "./tools.mjs";

export const programmingDefaults = () => PG.defaultAnswers();
const form = () => (ui.sheet?.name === "builder" || ui.sheet?.name === "reprogramMix" ? ui.sheet.a : ui.onboarding);
const label = id => PG.PRIORITIES.find(p => p.id === id);
const SHORT = d => (d || "").slice(0, 3);

// ---------- Build Your Program questions ----------
/** GUI idea 43: up to 4 short choices show as segmented buttons (same name, same change handler); longer lists keep the drop-down. */
const sel = (key, value, opts, attrs = "") => (!attrs && opts.length >= 2 && opts.length <= 4 && opts.every(([, l]) => String(l).length <= 17)
  ? `<div class="seg" role="radiogroup">${opts.map(([v, l]) => `<label><input type="radio" name="${key}" value="${v}" data-change="pf" ${String(v) === String(value) ? "checked" : ""}><span>${esc(l)}</span></label>`).join("")}</div>`
  : selectMenu(key, value, opts, attrs));
const selectMenu = (key, value, opts, attrs = "") => `<select name="${key}" data-change="pf"${attrs ? ` ${attrs}` : ""}>${opts.map(([v, l]) => `<option value="${v}" ${String(v) === String(value) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
/** Every intensity, in words. Maximum means the fastest progress recovery allows; all-out means the hardest sessions inside the days and time set below. */
export const INTENSITY_LABEL = { minimum: "Minimum", light: "Light", balanced: "Balanced", maxTime: "Max time", allOut: "All-out", maxTraining: "Maximum" };
const INTENSITY_OPTIONS = [["minimum", "Minimum — smallest dose that progresses"], ["light", "Light — easy and busy weeks"], ["balanced", "Balanced (recommended)"], ["maxTime", "Max time — fill every minute"], ["allOut", "All-out — hardest sessions"], ["maxTraining", "Maximum — fastest progress"]];
/** Maximum takes over scheduling (up to 4 sessions a day, no daily cap), so those fields lock. The engine enforces the same values at build time. */
export const intensityLocked = a => a?.intensity === "maxTraining";
/** The lifting-years option the builder shows as picked: the years the program is really built for (program-generator.mjs yearsOf). */
export const experienceShown = a => Math.max(...PM.EXPERIENCE_OPTIONS.map(o => o[1]).filter(y => y <= PG.yearsOf(a)), 0);
/** Training intensity, first in Build Your Program: it decides how hard the engine pushes, and Maximum also takes over the schedule below. */
export function intensityStep(a) {
  return `<h2>${I("flame")} Training intensity</h2>
  <label class="field">Training intensity${sel("intensity", a.intensity ?? "balanced", INTENSITY_OPTIONS)}</label>
  <p class="caption">${({ minimum: "The least that still moves you forward.", light: "For busy or easy weeks.", balanced: "The best return for most people.", maxTime: "Fills your session with more sets.", allOut: "Top volume and harder sets.", maxTraining: "As much as you can recover from, up to 4 sessions a day." })[a.intensity] || "The best return for most people."}</p>`;
}
/** Profile questions. Onboarding asks age, experience and equipment on their own steps; the rebuild sheet asks everything. */
export function profileStep(a, { all = false } = {}) {
  const days = a.daysPerWeek, picked = a.weekdays || [];
  return `<h2>${I("sparkle")} Your training profile</h2><p class="muted">Sets recovery, weekly volume, your training days and safe exercise choices.</p>
  ${all ? `<label class="field">Age<input name="age" type="number" inputmode="numeric" min="13" max="100" value="${a.age}" data-change="pf" aria-label="Age"></label>` : ""}
  <label class="field">Sex${sel("sex", a.sex, PG.SEXES)}</label>
  <label class="field">Max heart rate (optional)<input name="maxHR" type="number" inputmode="numeric" min="120" max="220" value="${a.maxHR > 0 ? a.maxHR : ""}" placeholder="From a wearable test" data-change="pf" aria-label="Max heart rate"></label>
  <p class="caption">Sets your Zone 2 range. Leave empty if you don't know it.</p>
  ${all ? `<label class="field">How long have you lifted consistently?${sel("trainingYears", experienceShown(a), PM.EXPERIENCE_OPTIONS.map(o => [o[1], o[2]]))}</label>
  <p class="caption">Sets how much work a session holds and how often a muscle is trained hard.${a.pursuitGoal ? ` Your goal level (${esc({ beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced", competitor: "Competitor" }[a.pursuitGoal.programLevel || a.pursuitGoal.level])}) counts as the least.` : ""}</p>` : ""}
  <p><b>How do you want to schedule training?</b></p>
  <div class="cards2 sched" role="radiogroup" aria-label="Schedule type">${[["weekly", "calendar", "Same days each week", "e.g. Mon, Wed, Fri"], ["rolling", "repeat", "Days on, days off", "e.g. 3 on, 1 off, whatever the weekday"]].map(([v, i, l, d]) => {
    const on = (a.scheduleMode === "rolling") === (v === "rolling");
    return `<button class="goal ${on ? "on" : ""}" style="--c:var(--purple)" role="radio" aria-checked="${on}" data-act="pfMode" data-v="${v}"><span>${I(i)}</span><b>${l}</b><small>${d}</small></button>`; }).join("")}</div>
  ${a.scheduleMode === "rolling" ? `<div class="row2"><label class="field">Days on${sel("daysOn", a.daysOn ?? 3, Array.from({ length: PG.MAX_DAYS_ON }, (_, i) => [i + 1, i + 1]))}</label><label class="field">Days off${sel("daysOff", a.daysOff ?? 1, Array.from({ length: PG.MAX_DAYS_OFF + 1 }, (_, n) => [n, n === 0 ? "None" : n]))}</label></div>
  <p class="caption">${Number(a.daysOff ?? 1) === 0 ? `${a.daysOn ?? 3} days on with no days off: the cycle repeats back to back from the day you build it, and its easy days sit inside it.` : `${a.daysOn ?? 3} days on, ${a.daysOff ?? 1} off, repeating from the day you build it.`}</p>`
  : `<label class="field">Days per week${sel("daysPerWeek", days, [2, 3, 4, 5, 6, 7].map(n => [n, `${n} days`]))}</label>
  <p><b>Which days suit you?</b> <small class="muted">${picked.length === days ? "" : `Pick ${days}, or leave it and we'll spread them out.`}</small></p>
  <div class="chips" role="group" aria-label="Preferred training days">${PG.SPREAD[7].map(d => `<button class="chip ${picked.includes(d) ? "on" : ""}" data-act="pfWeekday" data-v="${d}" aria-pressed="${picked.includes(d)}">${SHORT(d)}</button>`).join("")}</div>`}
  ${intensityLocked(a)
    ? `<p class="card soft caption">Maximum intensity: up to 4 sessions a day, no time cap.</p>
  <label class="field">Max sessions per day${sel("sessionsPerDay", 4, [[4, "4 (set by Maximum)"]], "disabled")}</label>
  <label class="field">Max daily workout time (min)<input name="dailyMinutes" type="number" value="" placeholder="No limit (set by Maximum)" disabled aria-label="Max daily workout time in minutes, set by Maximum intensity"></label>`
    : `<label class="field">Max sessions per day${sel("sessionsPerDay", a.sessionsPerDay ?? 2, [[1, "1"], [2, "2 (suggested)"], [3, "3"], [4, "4"]])}</label>
  <label class="field">Max daily workout time (min)<input name="dailyMinutes" type="number" inputmode="numeric" min="20" max="300" value="${a.dailyMinutes > 0 ? a.dailyMinutes : ""}" placeholder="No limit" data-change="pf" aria-label="Max daily workout time in minutes"></label>`}
  <p class="caption">Covers everything that day. Leave empty for no limit.</p>
  ${all ? `<label class="field">Equipment${sel("equipment", a.equipment, [["Full Gym", "Full Gym"], ["Home Gym", "Home Gym"], ["Minimal", "Minimal"], ["Bodyweight", "Bodyweight"]])}</label>` : ""}
  <p><b>Any injuries or sore spots?</b></p><div class="chips">${PG.INJURY_AREAS.map(x => `<button class="chip ${a.injuries.includes(x) ? "on" : ""}" data-act="pfInjury" data-v="${x}" aria-pressed="${a.injuries.includes(x)}">${x === "Head" ? "Head / migraines" : x}</button>`).join("")}</div>
  <p><b>Focus areas? (optional, up to 3)</b></p><div class="chips">${PG.FOCUS_AREAS.map(([id, l]) => `<button class="chip ${a.focusAreas.includes(id) ? "on" : ""}" data-act="pfFocus" data-v="${id}" aria-pressed="${a.focusAreas.includes(id)}">${esc(l)}</button>`).join("")}</div>
  <p class="caption">Up to 3. Each gets extra work.</p>
  <p class="caption">Nothing in your program will load a marked area.</p>`;
}
function strengthFields(a) {
  const u = unit();
  return `<h3>Starting weights (optional)</h3><p class="caption">Your heaviest 5 clean reps. Leave empty if you're not sure: your first session sets the baseline.</p>
  <div class="row3">${[["bench5", "Bench press"], ["squat5", "Squat"], ["dead5", "Deadlift"]].map(([k, l]) => `<label class="field">${l} (${u})<input name="${k}" data-change="pf5" inputmode="decimal" placeholder="Not sure" value="${a[k] ? esc(a[k]) : ""}"></label>`).join("")}</div>`;
}

// ---------- Goal or custom percentage priorities ----------
const PRIO_COLOR = {
  muscle: "var(--accent)",
  strength: "var(--orange)",
  longevity: "var(--green)",
  mobility: "var(--purple)",
  fatloss: "var(--red, #e5534b)",
  conditioning: "var(--blue)",
  sport: "var(--cyan)",
};
const pIcon = id => I(iconName(label(id)?.icon) || "target");
const fmtPct = v => { const n = Math.round((Number(v) || 0) * 10) / 10; return Number.isInteger(n) ? String(n) : n.toFixed(1); };
const offIds = a => new Set(PG.offList(a));
const ensureRank = a => {
  const off = offIds(a);
  const keep = (Array.isArray(a.priorities) ? a.priorities : []).filter(id => PG.PRIORITY_IDS.includes(id) && !off.has(id));
  const missing = PG.PRIORITY_IDS.filter(id => !off.has(id) && !keep.includes(id));
  if (!Array.isArray(a.priorities) || keep.length !== a.priorities.length || missing.length || a.priorities.some(id => off.has(id))) a.priorities = [...keep, ...missing];
  return a.priorities;
};
export function ensurePercents(a) {
  const off = PG.offList(a);
  if (!a.priorityPercents || typeof a.priorityPercents !== "object") {
    a.priorityPercents = a.customPriorityPercents
      ? PG.normalizePercents(a.customPriorityPercents, ensureRank(a))
      : PG.percentsFromOrder(ensureRank(a));
  } else {
    a.priorityPercents = PG.normalizePercents(a.priorityPercents, ensureRank(a));
  }
  if (off.length) a.priorityPercents = PG.zeroOff(a.priorityPercents, off, ensureRank(a));
  a.priorities = PG.orderFromPercents(a.priorityPercents, ensureRank(a));
  return a.priorityPercents;
}
/** Goals deleted with the X, rendered as a restore tray under every custom-mix mode. */
function removedTray(a) {
  const off = PG.offList(a);
  if (!off.length) return "";
  return `<div class="pct-removed" role="group" aria-label="Removed goals"><small class="caption">Out of your program:</small>${off.map(id => `<button type="button" class="chip" data-act="pfPctBack" data-k="${id}" aria-label="Bring back ${esc(label(id).label)}">${I("plus", { size: 13 })} ${esc(label(id).label)}</button>`).join("")}</div>`;
}
/** Every remaining goal deleted: the X refuses, since a program needs at least one goal. */
const canDrop = a => PG.PRIORITY_IDS.filter(id => !offIds(a).has(id)).length > 1;
/** Custom SVG stacked allocation bar representing exact priority percentages. */
export function allocationBar(percents, { id = "", compact = false } = {}) {
  const p = PG.normalizePercents(percents);
  let x = 0;
  const width = 280;
  const rects = PG.PRIORITY_IDS.map(pid => {
    const share = p[pid] || 0;
    const w = (share / 100) * width;
    const r = w > 0.1 ? `<rect data-pct-seg="${pid}" x="${x.toFixed(2)}" y="0" width="${w.toFixed(2)}" height="${compact ? 8 : 12}" style="fill:${PRIO_COLOR[pid]}"><title>${esc(label(pid).label)}: ${fmtPct(share)}%</title></rect>` : `<rect data-pct-seg="${pid}" x="${x.toFixed(2)}" y="0" width="0" height="${compact ? 8 : 12}" style="fill:${PRIO_COLOR[pid]}"></rect>`;
    x += w;
    return r;
  }).join("");
  const summary = PG.PRIORITY_IDS.filter(pid => p[pid] >= 1).sort((a, b) => p[b] - p[a]).map(pid => `${label(pid).label} ${fmtPct(p[pid])}%`).join(", ");
  return `<div class="pct-bar-wrap${compact ? " compact" : ""}"${id ? ` id="${id}"` : ""}><svg class="pct-bar-svg" viewBox="0 0 ${width} ${compact ? 8 : 12}" preserveAspectRatio="none" role="img" aria-label="Training priority allocation: ${esc(summary)}">${rects}</svg></div>`;
}
/** The two-way choice, used by Build Your Program and by onboarding (act names the action that handles a pick). */
export function priorityModeChoice(mode, { act = "pfPriorityMode", goalName = "" } = {}) {
  const opts = [["goal", "target", "Follow my goal", goalName ? `${goalName} sets the mix` : "Your goal sets the mix"], ["custom", "sliders", "Set my own mix", "Focus tiers or expert sliders"]];
  return `<div class="cards2 sched" role="radiogroup" aria-label="How your program sets priorities">${opts.map(([v, i, l, d]) => {
    const on = (mode === "custom") === (v === "custom");
    return `<button class="goal ${on ? "on" : ""}" style="--c:var(--accent)" role="radio" aria-checked="${on}" data-act="${act}" data-v="${v}"><span>${I(i)}</span><b>${l}</b><small>${esc(d)}</small></button>`; }).join("")}</div>`;
}
/** Focus Tiers (default), Rank 1-7 ordering, or Expert custom percentage sliders, sharing the exact same normalized weight engine. */
export function prioritiesStep(a, { showPresets = true } = {}) {
  const pct = ensurePercents(a);
  const mode = ["sliders", "rank"].includes(a.priorityUi) ? a.priorityUi : "tiers";
  const gone = offIds(a), dropOk = canDrop(a);
  const delBtn = (id, lab) => `<button type="button" class="btn sm danger" data-act="pfPctOff" data-k="${id}"${dropOk ? "" : " disabled"} aria-label="Remove ${esc(lab)} from your program" title="Remove ${esc(lab)}">${I("close", { size: 15 })}</button>`;
  const expert = mode === "sliders";
  const locked = new Set(Array.isArray(a._pctLocked) ? a._pctLocked : []);
  const total = Math.round(PG.PRIORITY_IDS.reduce((s, id) => s + (pct[id] || 0), 0) * 10) / 10;
  const presets = showPresets ? `<div class="pct-presets" role="group" aria-label="Priority mix presets">${PG.PRIORITY_PRESETS.map(pr => {
    const on = PG.PRIORITY_IDS.every(id => Math.abs((pct[id] || 0) - pr.percents[id]) < 0.2);
    return `<button type="button" class="chip${on ? " on" : ""}" data-act="pfPctPreset" data-v="${pr.id}">${esc(pr.label)}</button>`;
  }).join("")}</div>` : "";
  const rankBtn = `<button type="button" class="btn sm expert-toggle${mode === "rank" ? " on" : ""}" data-act="pfPctMode" data-v="${mode === "rank" ? "tiers" : "rank"}" aria-pressed="${mode === "rank"}">${I("list", { size: 15 })} ${mode === "rank" ? "Simple tiers" : "Rank order"}</button>`;
  const modeBtn = `<button type="button" class="btn sm expert-toggle${expert ? " on" : ""}" data-act="pfPctMode" data-v="${expert ? "tiers" : "sliders"}" aria-pressed="${expert}">${I("sliders", { size: 15 })} ${expert ? "Simple tiers" : "Expert: custom sliders"}</button>`;
  if (mode === "rank") {
    const ordered = ensureRank(a);
    const rankRows = ordered.map((id, i) => {
      const p = label(id), v = pct[id] ?? 0;
      return `<li class="rank-item ${i === 0 ? "top" : ""}" data-rank-row="${id}">
        <span class="rank-n">${i + 1}</span>
        <span class="pct-dot" style="background:${PRIO_COLOR[id]}" aria-hidden="true"></span>
        <span class="pct-ic" aria-hidden="true">${pIcon(id)}</span>
        <b class="pct-lab">${esc(p.label)}</b>
        <span class="tag tier-pct">${fmtPct(v)}%</span>
        <span class="rank-btns">
          <button type="button" class="btn sm" data-act="pfRankMove" data-k="${id}" data-d="-1" ${i === 0 ? "disabled" : ""} aria-label="Move ${esc(p.label)} up">${I("chevup")}</button>
          <button type="button" class="btn sm" data-act="pfRankMove" data-k="${id}" data-d="1" ${i === ordered.length - 1 ? "disabled" : ""} aria-label="Move ${esc(p.label)} down">${I("chevdown")}</button>
          ${delBtn(id, p.label)}
        </span>
      </li>`;
    }).join("");
    return `<div class="pct-customizer" data-pct-root>
      <div class="row-between pct-top"><small class="caption">Order your priorities from #1 most important down.</small><div class="pct-actions"><span class="tag${Math.abs(total - 100) < 0.2 ? " green" : ""}" data-pct-total>Total ${fmtPct(total)}%</span>${rankBtn}${modeBtn}</div></div>
      ${allocationBar(pct, { id: "pct-bar-live" })}
      ${presets}
      <ol class="rank-list" aria-label="Ordered training priorities">${rankRows}</ol>
      ${removedTray(a)}
    </div>`;
  }
  if (!expert) {
    const tiers = PG.tiersFromPercents(pct);
    const tierRows = PG.PRIORITIES.filter(p => !gone.has(p.id)).map(p => {
      const curTier = tiers[p.id] || "maintain", v = pct[p.id] ?? 0;
      const segs = PG.FOCUS_TIERS.map(([tid, tlab]) => `<button type="button" class="tier-btn tier-${tid}${curTier === tid ? " on" : ""}" data-act="pfTier" data-k="${p.id}" data-v="${tid}" aria-pressed="${curTier === tid}">${esc(tlab)}</button>`).join("");
      return `<div class="pct-row tier-row${curTier === "primary" ? " hot" : ""}" data-tier-row="${p.id}">
        <div class="pct-head">
          <span class=\"pct-dot\" style=\"background:${PRIO_COLOR[p.id]}\" aria-hidden=\"true\"></span>
          <span class="pct-ic" aria-hidden="true">${pIcon(p.id)}</span>
          <b class="pct-lab">${esc(p.label)}</b>
          <span class="tag tier-pct">${fmtPct(v)}%</span>
          ${delBtn(p.id, p.label)}
        </div>
        <div class="tier-seg" role="group" aria-label="${esc(p.label)} focus tier">${segs}</div>
      </div>`;
    }).join("");
    return `<div class="pct-customizer" data-pct-root>
      <div class="row-between pct-top"><small class="caption">Tag each category as Primary, Secondary, Maintain, or Off — or press the X to take it out of your program entirely.</small><div class="pct-actions"><span class="tag${Math.abs(total - 100) < 0.2 ? " green" : ""}" data-pct-total>Total ${fmtPct(total)}%</span>${rankBtn}${modeBtn}</div></div>
      ${allocationBar(pct, { id: "pct-bar-live" })}
      ${presets}
      <div class="pct-list" role="group" aria-label="Priority focus tiers">${tierRows}</div>
      ${removedTray(a)}
      <p class="caption">Prefer a numbered ranking or exact percentages? Choose <b>Rank order</b> or <b>Expert: custom sliders</b> above.</p>
    </div>`;
  }
  const rows = PG.PRIORITIES.filter(p => !gone.has(p.id)).map(p => {
    const v = pct[p.id] ?? 0, isLocked = locked.has(p.id);
    return `<div class="pct-row${v >= 25 ? " hot" : ""}${isLocked ? " locked" : ""}" data-pct-row="${p.id}">
      <div class="pct-head">
        <span class="pct-dot" style="background:${PRIO_COLOR[p.id]}" aria-hidden="true"></span>
        <span class="pct-ic" aria-hidden="true">${pIcon(p.id)}</span>
        <b class="pct-lab">${esc(p.label)}</b>
        <label class="pct-num-wrap" aria-label="${esc(p.label)} percentage"><input type="number" class="pct-num" inputmode="decimal" min="0" max="100" step="0.5" value="${fmtPct(v)}" data-change="pfPctNum" data-k="${p.id}" aria-label="${esc(p.label)} percent"><span>%</span></label>
        ${delBtn(p.id, p.label)}
        <button type="button" class="pct-lock${isLocked ? " on" : ""}" data-act="pfPctLock" data-k="${p.id}" aria-pressed="${isLocked}" aria-label="${isLocked ? `Unlock ${esc(p.label)}` : `Lock ${esc(p.label)}`}" title="${isLocked ? "Locked" : "Lock this value"}">${I(isLocked ? "lock" : "unlock", { size: 15 })}</button>
      </div>
      <input type="range" class="pct-slider" min="0" max="100" step="0.5" value="${v}" style="--pct-c:${PRIO_COLOR[p.id]}" data-pct-slider="${p.id}" data-change="pfPctCommit" data-k="${p.id}" aria-label="${esc(p.label)} allocation slider">
    </div>`;
  }).join("");
  return `<div class="pct-customizer" data-pct-root>
    <div class="row-between pct-top"><small class="caption">Expert mode: drag sliders to allocate focus. Unlocked goals rebalance to 100%. Press the X to take a goal out entirely.</small><div class="pct-actions"><span class="tag${Math.abs(total - 100) < 0.2 ? " green" : ""}" data-pct-total>Total ${fmtPct(total)}%</span>${rankBtn}${modeBtn}</div></div>
    ${allocationBar(pct, { id: "pct-bar-live" })}
    ${presets}
    <div class="pct-list" role="group" aria-label="Priority percentages">${rows}</div>
    ${removedTray(a)}
    <p class="caption">Example: set Build muscle to 90% and everything else around 1–2% to dedicate the week to hypertrophy while keeping joints safe.</p>
  </div>`;
}
/** Optional training styles a custom program can add (strongman events, Olympic lifts, metcons). */
export function styleChips(a) {
  const on = a.styles || [];
  return `<p><b>Add training styles (optional)</b></p><div class="style-picks">${STYLES.map(([id, name, ic, blurb]) => `<button type="button" class="goal ${on.includes(id) ? "on" : ""}" style="--c:var(--accent)" data-act="pfStyle" data-v="${id}" aria-pressed="${on.includes(id)}"><span>${I(ic)}</span><b>${esc(name)}</b><small>${esc(blurb)}</small></button>`).join("")}</div>`;
}
/** Build Your Program, first section: goal or custom percentages. */
function prioritySection(a) {
  const n = PG.normalizeAnswers(a), custom = n.priorityMode === "custom", goal = n.pursuitGoal || n.parkedGoal, g = goal && GL.goalById(goal.id);
  const head = `<h2>${I("target")} How should your program set priorities?</h2><p class="muted">Follow a goal, pick simple focus tiers, or use expert sliders.</p>${priorityModeChoice(n.priorityMode, { goalName: g?.name })}`;
  if (custom) return `${head}${prioritiesStep(a)}${styleChips(a)}${g ? `<p class="caption">Your goal, ${esc(g.name)}, is kept. <button type="button" class="btn link" data-act="goalFollowParked">Follow ${esc(g.name)} instead</button></p>` : ""}`;
  const implied = PG.percentsFromOrder(n.priorities);
  const chips = `<div class="pct-readonly">${allocationBar(implied, { compact: true })}<p class="prio">${n.priorities.slice(0, 4).map(id => `<span class="chip"><span class="pct-dot-sm" style="background:${PRIO_COLOR[id]}" aria-hidden="true"></span>${pIcon(id)} ${esc(label(id).label)} ${fmtPct(implied[id])}%</span>`).join("")}</p></div>`;
  return g ? `${head}<p class="caption"><b>${esc(g.name)}</b> sets this mix:</p>${chips}<p class="caption"><button class="btn link" data-act="goalChange">Pick a different goal</button></p>`
    : `${head}<p class="card soft caption">You haven't picked a goal yet, so the program uses the default mix below until you do. <button class="btn link" data-act="goalChange">Pick a goal</button></p>${chips}`;
}

/** Onboarding finish: save the answers and build the program from them. */
export function applyAnswers(t, answers) { return PM.buildFromAnswers(t, answers); }

// ---------- Program page ----------
const kindIcon = { strength: "barbell", mixed: "dumbbell", zone2: "heart", intervals: "run", gentleIntervals: "walk", mobility: "mobility", recovery: "walk" };
function restText(s) { return s >= 120 ? `${s / 60} min` : `${s}s`; }
function dayCard(t, program, di, week, today, pos) {
  const d = program.days[di], plan = PM.dayPlan(program, di, week, { hold: PM.energyHold(t) });
  // Days on / days off: "done" means done in the current cycle of days (rolling.mjs), not in a calendar week.
  const roll = RL.rollingState(t), weekStartMs = roll?.lapStartMs ?? pos?.weekStartMs ?? PM.weekStart(Date.now());
  const dayState = (label, weekday, idx) => PM.dayStatusThisWeek(t, weekStartMs, { label, weekday, dayIndex: idx }); // null, partly done or done
  const stateTag = st => st?.status === CAL.STATUS.done ? ` <span class="tag green">${I("check")} Done</span>` : st?.status === CAL.STATUS.partly ? ` <span class="tag part">${I("half")} Partly done · ${st.done} of ${st.planned} sets</span>` : "";
  const liftsHtml = plan.map((p, ii) => ({ p, ii })).filter(x => x.p.kind === "lift").map(({ p, ii }) => {
    const swaps = PM.swapOptions(program, di, ii).length;
    const imps = PM.implementsFor(p.baseName, program);
    const chips = imps.length > 1 ? `<span class="impl-chips" role="group" aria-label="Implement for ${esc(p.name)}">${imps.map(g => `<button class="ichip ${g === p.implement ? "on" : ""}" data-act="progImpl" data-di="${di}" data-ii="${ii}" data-g="${g}" aria-pressed="${g === p.implement}">${esc(PM.IMPLEMENT_CHIP[g] || g)}</button>`).join("")}</span>` : "";
    return `<li><span><b>${esc(p.name)}</b><small>${esc(schemeText(p))} · ${p.rir} in reserve · rest ${restText(p.restSec)}${p.giant ? ` · Giant set ×${p.giant}` : p.pairWith?.length ? ` · ${p.pairWith.length > 1 ? "round of three" : "paired"} with ${esc(p.pairWith.join(" and "))}` : p.superset ? " · superset" : ""}</small>${chips}</span><span class="row-end"><button class="btn sm" data-act="progHowTo" data-di="${di}" data-ii="${ii}" aria-label="How to ${esc(p.name)}">?</button>${swaps ? `<button class="btn sm" data-act="swapOpen" data-di="${di}" data-ii="${ii}" aria-label="Swap ${esc(p.name)}">Swap</button>` : ""}</span></li>`;
  }).join("");
  const warm = plan.filter(p => p.kind === "warmup"), extra = plan.filter(p => !["lift", "warmup"].includes(p.kind));
  // Extra sessions belong to this day: each gets its own session card, never shared with another day.
  const later = [];
  for (let j = di + 1; j < program.days.length && program.days[j].session; j++) later.push(j);
  const mins = j => Math.round(PG.minutesOf(PG.dayForWeek(program, j, week)));
  const total = mins(di) + later.reduce((m, j) => m + mins(j), 0);
  // Days on / days off: a main day is done when the cycle has it (by day number, rolling.mjs), so a rebuild that renames the day keeps the tick.
  const dayNo = roll && !d.session ? Number(/^Day (\d+)$/i.exec(String(d.weekday || ""))?.[1]) : NaN;
  const mainDone = Number.isInteger(dayNo) && dayNo > 0
    ? CAL.workStatus(RL.lapSessions(t, dayNo, roll)) || (roll.lapDone.has(dayNo) ? { status: CAL.STATUS.done } : null)
    : dayState(d.label, d.weekday, di);
  const extraDone = later.map(j => dayState(program.days[j].label, program.days[j].weekday, j));
  const all = [mainDone, ...extraDone], allDone = all.every(x => x?.status === CAL.STATUS.done), somePartly = all.some(x => x?.status === CAL.STATUS.partly);
  const sessionCard = (n, title, sub, body, startDi, done) => `<div class="prog-session${n > 1 ? " extra" : ""}"><div class="row-between"><div><b>Session ${n}${title ? ` · ${esc(title)}` : ""}</b>${stateTag(done)}<br><small class="muted">${sub}</small></div><button class="btn sm primary" data-act="startProgramDay" data-di="${startDi}">Start</button></div>${body}</div>`;
  return `<section class="card day ${today ? "is-today" : ""}"><div class="row-between"><div><b>${I(kindIcon[d.kind] || "circle")} ${esc(d.weekday || `Day ${di + 1}`)}: ${esc(d.label)}</b>${allDone ? ` <span class="tag green">${I("check")} Done</span>` : somePartly ? ` <span class="tag part">${I("half")} Partly done</span>` : ""}<small>${total} min across ${later.length + 1} session${later.length ? "s" : ""}${today ? ` · <span class="tag">TODAY</span>` : ""}</small></div></div>
  ${sessionCard(1, "Main", `${mins(di)} min`, `${warm.length ? `<p class="caption">Warm-up: ${warm.map(p => esc(p.name.replace(/^Warm-up:\s*/i, ""))).join(" · ")}</p>` : ""}${liftsHtml ? `<ul class="list prog-lifts">${liftsHtml}</ul>` : ""}${extra.length ? `<ul class="list">${extra.map(p => `<li><span${p.reason ? ' class="has-why"' : ""}>${p.reason ? `<b>${esc(p.name)}</b><small class="day-why">${esc(p.reason)}</small>` : esc(p.name)}</span><small>${esc(schemeText(p))}</small></li>`).join("")}</ul>` : ""}`, di, mainDone)}
  ${later.map((j, k) => { const x = program.days[j];
    return sessionCard(k + 2, x.label, `${mins(j)} min`, `<p class="caption">${x.items.map(it => esc(it.name.replace(/^Warm-up:\s*/i, ""))).join(" · ")}</p>`, j, extraDone[k]); }).join("")}</section>`;
}
/** Consecutive weeks of the same phase: [firstWeek, lastWeek, name, deload]. */
function phaseRuns(rows) {
  const out = [];
  for (const r of rows) { const last = out.at(-1); if (last && last[2] === r.phase) last[1] = r.week; else out.push([r.week, r.week, r.phase, r.deload]); }
  return out;
}
function mesoCard(t, program, pos) {
  const hold = PM.energyHold(t), rows = PM.mesoTable(program, { hold }), held = rows.some(r => r.held), groups = SP.MUSCLE_GROUPS.filter(g => rows.some(r => r.sets[g] > 0));
  const cell = (r, inner, head = false) => `<${head ? "th" : "td"} class="${r.deload ? "deload" : ""} ${pos && r.week === pos.week ? "now" : ""}">${inner}</${head ? "th" : "td"}>`;
  const total = r => Math.round(Object.values(r.sets).reduce((a, b) => a + b, 0));
  return `<section class="card" id="meso"><div class="row-between"><h3>${I("calendar")} Mesocycle</h3>${pos ? `<small class="muted">Cycle ${pos.cycle}</small>` : ""}</div>
  ${pos ? `<p><b>Week ${pos.week} of ${pos.total}: ${esc(pos.phase?.name || "")}${pos.deload ? " (deload)" : ""}</b><br><small class="muted">${esc(pos.phase?.focus || "")} Target: ${pos.rir} reps in reserve on every working set.</small></p>
  <div class="segbar meso-bar">${rows.map(r => `<span class="${r.week < pos.week ? "on" : ""} ${r.week === pos.week ? "now" : ""} ${r.deload ? "dl" : ""}" title="Week ${r.week}"></span>`).join("")}</div>` : ""}
  <p class="caption phases">${phaseRuns(rows).map(([a, b, name, dl]) => `<span class="${dl ? "dl" : ""}">${a === b ? `Week ${a}` : `Weeks ${a}–${b}`}: ${esc(name)}</span>`).join(" · ")}</p>
  <div class="table-wrap"><table class="meso-table"><thead><tr><th scope="col">Week</th>${rows.map(r => cell(r, `${r.week}${r.deload ? "<small>DL</small>" : ""}`, true)).join("")}</tr></thead>
  <tbody><tr><th scope="row">RIR</th>${rows.map(r => cell(r, r.rir)).join("")}</tr>
  <tr><th scope="row">Volume</th>${rows.map(r => cell(r, `${Math.round(r.volumeFactor * 100)}%`)).join("")}</tr>
  ${groups.map(g => `<tr><th scope="row">${g}</th>${rows.map(r => cell(r, Math.round(r.sets[g] * 10) / 10)).join("")}</tr>`).join("")}
  <tr class="sum"><th scope="row">Total</th>${rows.map(r => cell(r, total(r))).join("")}</tr></tbody></table></div>
  <p class="caption">Sets per muscle each week. DL is your lighter deload week.${held ? " The later weeks hold their sets while you eat in a deficit; weights stay heavy." : ""}</p>
  <div class="row-end"><button class="btn sm primary" data-act="mixOpen">${I("sliders", { size: 15 })} Adjust mix &amp; reprogram</button><button class="btn sm" data-act="pushBackWeek">Repeat this week</button></div></section>`;
}
const fmtDay = ms => new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });
/** Planned time off: holidays and vacations up front, so the mesocycle bends around real life. */
function timeOffSection(t) {
  const off = [...(t.timeOff || [])].sort((x, y) => x.from - y.from);
  const presets = PM.timeOffPresets().filter(p => !off.some(w => w.id === p.id));
  return `<section class="card"><div><b>Planned time off</b><small>Holidays, vacations, rough patches marked ahead of time: the deload week moves to cover the next one, and those days never count as missed.</small></div>
  ${off.length ? `<ul class="list">${off.map(w => `<li><span>${esc(w.label)} · ${fmtDay(w.from)}${w.to > w.from ? `–${fmtDay(w.to)}` : ""}</span><button class="btn sm" data-act="timeOffDelete" data-v="${esc(w.id)}">Remove</button></li>`).join("")}</ul>` : ""}
  ${presets.length ? `<div class="chips" role="group" aria-label="Upcoming holidays">${presets.map(p => `<button type="button" class="chip" data-act="timeOffPreset" data-v="${esc(p.id)}">${esc(p.label)} · ${fmtDay(p.from)}</button>`).join("")}</div>` : ""}
  <div class="row2"><label class="field">Label<input name="timeOffLabel" maxlength="40" placeholder="e.g. Beach week" aria-label="Time off label"></label></div>
  <div class="row2"><label class="field">From<input name="timeOffFrom" type="date" aria-label="Time off starts"></label><label class="field">To<input name="timeOffTo" type="date" aria-label="Time off ends"></label></div>
  <div class="row-end"><button class="btn sm primary" data-act="timeOffAdd">Mark time off</button></div></section>`;
}
const parseDay = v => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || "")); return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : null; };
/** Banners for a program built around a goal: preferences the goal overrode, and what safety limits keep out of it. */
const injuryWord = area => (area === "Head" ? "Head pain" : `${area} injury`);
const CAUSE = { injury: area => (area === "Head" ? "your head pain" : `your ${String(area).toLowerCase()} injury`), pain: () => "a movement you marked as painful", equipment: () => "your equipment" };
function goalBanners(a, program, t = T()) {
  if (!a.pursuitGoal) return "";
  const g = GL.goalById(a.pursuitGoal.id), lvl = a.pursuitGoal.level, prev = GL.LEVEL_IDS[GL.LEVEL_IDS.indexOf(lvl) - 1];
  const step = prev ? `<button class="btn" data-act="goalStepDown">Step down to ${esc(GL.levelById(prev).name)}</button>` : "";
  const change = `<button class="btn" data-act="goalChange">Pick a different goal</button>`;
  const goalKey = `${a.pursuitGoal.id}:${lvl}`;
  const overSaid = `${goalKey}|${(program.overrides || []).map(o => o.text).join("|")}`, limSaid = `${goalKey}|${(program.limits || []).map(l => `${l.cause}:${l.area || ""}:${l.items.join(",")}`).join("|")}`;
  const over = bannerOff(t, "goalOverride", overSaid) ? [] : program.overrides || [], lim = bannerOff(t, "goalLimits", limSaid) ? [] : program.limits || [];
  return `${over.length ? `<section class="card banner goal-override"><div><b>${I("target")} Your goal overrode ${over.length === 1 ? "a setting" : `${over.length} settings`}</b><ul>${over.map(o => `<li>${esc(o.text)}</li>`).join("")}</ul><small>Step down a level to get your own settings back.</small></div><div class="row-end">${step}${change}${bannerDismiss("goalOverride", overSaid)}</div></section>` : ""}${lim.length ? `<section class="card banner goal-limits"><div><b>${I("warning")} ${lim.some(l => l.cause === "injury") ? "Your injuries are" : "Your limits are"} preventing proper programming for ${esc(g.name)}</b><ul>${lim.map(l => `<li>${esc(l.cause === "equipment" ? "Missing equipment" : l.cause === "pain" ? "Pain you logged" : injuryWord(l.area))} keeps out: ${esc(l.items.join(", "))}.</li>`).join("")}</ul><small>Your injuries and equipment come first.</small></div><div class="row-end">${step}${change}${bannerDismiss("goalLimits", limSaid)}</div></section>` : ""}`;
}
const coachKey = f => `coach:${f.kind}:${f.lift || f.areas?.[0] || ""}`;
export function programView(title) {
  const t = T(), program = t.customProgram;
  if (!program) {
    return `<div class="page">${title("Program")}<section class="card center build-card"><img class="page-art hero-art" src="./dragon-plan.webp?v=px831" alt="" width="102" height="120" loading="lazy" decoding="async"><h2>Build Your Program</h2>
    <p class="muted">A few questions about you, your week and your equipment.</p>
    <button class="btn primary wide" data-act="pfEdit">Build Your Program</button></section></div>`;
  }
  const pos = PM.mesoPosition(t), week = pos?.week || 1, a = program.answers;
  const todayName = todaysWorkout(t)?.dayOfWeek?.split(" · ")[0] ?? null;
  const prev = t.previousProgram, changes = t.lastRebuild?.changes;
  const fatigue = !pos?.deload ? PM.fatigueFlagged(t) : [];
  const fatigueSaid = `${pos?.cycle ?? ""}:${week}|${fatigue.join("|")}`; // "Not now" lasts the week: next week it may ask again
  // Lifts in this program that the pain log has flagged to stop (your program swaps them out when pain is logged).
  const nowSec = Math.floor(Date.now() / 1000), hold = PH.holdInputs(t, nowSec * 1000); // hold length by goal level (pain-hold.mjs)
  const stopKeys = new Set(PR.avoidKeys(PR.restrictionsByKey(hold.pain, nowSec, { holdDays: hold.holdDays })));
  const stoppedNames = [...new Set((t.customProgram?.days || []).flatMap(d => d.items.filter(i => i.kind === "lift" && stopKeys.has(PR.painKey(i.name))).map(i => i.name)))];
  return `<div class="page"><div class="page-head-art"><img class="page-art" src="./dragon-plan.webp?v=px831" alt="" width="54" height="64" loading="lazy" decoding="async">${title(`Program · ${INTENSITY_LABEL[a.intensity] || "Balanced"}`)}</div>
  <section class="card prog-head"><div class="row-between"><div><h2>${esc(t.programName || PM.PROGRAM_NAME)}</h2><small class="muted">${a.pursuitGoal ? `Built around your goal: ${esc(GL.goalById(a.pursuitGoal.id).name)}, ${esc(GL.levelById(a.pursuitGoal.programLevel || a.pursuitGoal.level).name)}` : a.priorityMode === "custom" ? "Custom program" : "Built from your answers"} · ${esc(PM.scheduleText(a))}${a.sessionsPerDay > 1 ? ` · up to ${a.sessionsPerDay} sessions a day` : ""} · ${a.dailyMinutes > 0 ? `max ${a.dailyMinutes} min a day` : "no daily time limit"}${a.intensity && a.intensity !== "balanced" ? ` · Intensity: ${INTENSITY_LABEL[a.intensity] || a.intensity}` : ""}${(a.focusAreas || []).length ? ` · focus: ${a.focusAreas.map(id => PG.FOCUS_LABEL[id] || id).join(", ")}` : ""} · ${esc(a.equipment)}</small></div></div>
  ${a.priorityMode === "custom" && a.priorityPercents ? allocationBar(a.priorityPercents, { compact: true }) : ""}
  <p class="prio">${a.pursuitGoal ? `<span class="chip">${I(GL.goalById(a.pursuitGoal.id).icon)} Goal: ${esc(GL.goalById(a.pursuitGoal.id).name)}</span><span class="caption"> sets the focus:</span> ` : ""}${a.priorityMode === "custom" ? `<span class="caption">${a.priorityPercents ? "Your priority mix: " : "Your priorities: "}</span>` : ""}${(a.priorityMode === "custom" && a.priorityPercents ? a.priorities.filter(id => a.priorityPercents[id] > 0) : (a.priorityMode === "custom" ? a.priorities : a.priorities.slice(0, 3))).map((id, i) => `<span class="chip"><span class="pct-dot-sm" style="background:${PRIO_COLOR[id]}" aria-hidden="true"></span>${a.priorityPercents && a.priorityMode === "custom" ? `${pIcon(id)} ${esc(label(id).label)} ${fmtPct(a.priorityPercents[id])}%` : `${i + 1}. ${pIcon(id)} ${esc(label(id).label)}`}</span>`).join("")}${(a.priorityMode === "custom" ? a.styles || [] : []).map(id => { const st = STYLES.find(x => x[0] === id); return st ? `<span class="chip">${I(st[2])} ${esc(st[1])}<button type="button" class="chip-x" data-act="progStyleOff" data-v="${id}" aria-label="Take ${esc(st[1])} out of my program" title="Take ${esc(st[1])} out of my program">${I("close")}</button></span>` : ""; }).join("")}</p>
  ${a.priorityMode === "custom" && a.trackedGoal && GL.goalById(a.trackedGoal.id) ? `<p class="caption">Tracking ${esc(GL.goalById(a.trackedGoal.id).name)} for its benchmarks only: this program follows your own mix. <button class="btn link" data-act="goalPick" data-id="${a.trackedGoal.id}" data-level="${a.trackedGoal.level}">Build it for ${esc(GL.goalById(a.trackedGoal.id).name)}</button></p>` : ""}
  <button class="btn primary wide" data-act="pfEdit">Build Your Program</button>
  ${(a.sessionsPerDay ?? 1) <= 1 ? `<p class="caption">One session a day. <button class="btn link" data-act="pfEdit">Add a Second Session</button></p>` : ""}</section>
  ${goalBanners(a, program, t)}
  ${checkinBanners(t)}
  ${stoppedNames.length && !bannerOff(t, "painStop", stoppedNames.join("|")) ? `<section class="card banner"><div><b>Pain: ${stoppedNames.length} lift${stoppedNames.length > 1 ? "s" : ""} flagged to stop</b><small>${esc(stoppedNames.join(", "))}. Rebuild to swap ${stoppedNames.length > 1 ? "them" : "it"} out.</small></div><div class="row-end"><button class="btn primary" data-act="pfEdit">Build Your Program</button>${bannerDismiss("painStop", stoppedNames.join("|"))}</div></section>` : ""}
  ${fatigue.length && !bannerOff(t, "fatigue", fatigueSaid) ? `<section class="card banner"><div><b>Time for a lighter week?</b><small>${esc(fatigue.slice(0, 3).join(", "))} ${fatigue.length === 1 ? "is" : "are"} showing fatigue.</small></div><div class="row-end"><button class="btn sm primary" data-act="skipToDeload">Take Deload Week Now</button>${bannerDismiss("fatigue", fatigueSaid, "Not now", "btn sm")}</div></section>` : ""}
  ${t.deloadOffer && !t.deloadOffer.dismissed && !pos?.deload && a.peakDate ? `<section class="card banner"><div><b>Deload due — peak date holds the plan</b><small>${esc(CK.deloadWhy(t.deloadOffer.reason))}, so a deload week is due, but training through toward ${esc(a.peakDate)} keeps the peak. Your call either way.</small></div><div class="row-end"><button class="btn sm primary" data-act="deloadAnyway">Take Deload Anyway</button><button class="btn sm" data-act="keepPeakPlan">Stick to Peak Plan</button></div></section>` : ""}
  ${PM.coachFlags(t, program).map(f => bannerOff(t, coachKey(f), f.text) ? "" : f.kind === "pain"
    ? `<section class="card banner"><div><b>${I("bandage")} Go easy on this one</b><small>${esc(f.text)}</small></div><div class="row-end"><button class="btn primary" data-act="painPlan" data-area="${esc(f.areas?.[0] || "")}">Open your pain plan</button>${bannerDismiss(coachKey(f), f.text)}</div></section>`
    : `<section class="card banner"><div><b>${I("target")} Tighten up your form</b><small>${esc(f.text)}</small></div><div class="row-end"><button class="btn primary" data-act="howToLift" data-name="${esc(f.lift || "")}">See the how-to</button>${bannerDismiss(coachKey(f), f.text)}</div></section>`).join("")}
  ${rehabSection()}
  ${t.programmingReview === "pending" ? `<section class="card banner review-card"><div><b>Check your answers</b><small>Make sure your priorities, experience and injuries are right.</small></div><div class="row-end"><button class="btn primary" data-act="pfEdit">Review</button><button class="btn" data-act="dismissReview">Dismiss</button></div></section>` : ""}
  ${changes?.length ? `<section class="card changes"><div class="row-between"><details><summary>${plural(changes.length, "update")} to your program</summary><ul>${changes.map(c => `<li>${esc(c)}</li>`).join("")}</ul></details><button class="btn sm" data-act="dismissChanges">Done</button></div></section>` : ""}
  ${mesoCard(t, program, pos)}
  <h2>Week ${week}${pos?.deload ? " (deload)" : ""}: your sessions</h2>
  <div class="prog-days-grid">${program.days.map((d, di) => (d.session ? "" : dayCard(t, program, di, week, d.weekday === todayName, pos))).join("")}</div>
  <p class="caption not-a-pro">${NOT_A_PRO} <a href="./terms.html">Terms</a></p>
  <section class="card prog-facts"><details><summary>Program details</summary><dl class="why">${PM.explainProgram(program).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
  ${program.audit?.deficiencies?.length ? `<h4>Not covered this week</h4><p class="caption">More days, time or equipment closes these.</p><ul class="caption">${program.audit.deficiencies.map(d => `<li>${esc(d)}</li>`).join("")}</ul>` : ""}</details></section>
  ${timeOffSection(t)}</div>`;
}


// ---------- Sheets ----------
function builderSheet(s) {
  const has = !!T().customProgram;
  const norm = PG.normalizeAnswers(s.a);
  const preview = `${PM.scheduleText(norm)} · up to ${norm.sessionsPerDay} ${norm.sessionsPerDay === 1 ? "session" : "sessions"}/day · ${norm.dailyMinutes > 0 ? `max ${norm.dailyMinutes} min/day` : "auto-sized duration"}`;
  return `<div class="sheet-wrap"><div class="sheet"><header><h2>Build Your Program</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
  ${intensityStep(s.a)}${prioritySection(s.a)}${profileStep(s.a, { all: true })}${strengthFields(s.a)}
  <label class="field">Peak for a date (optional)<input name="peakDate" type="date" value="${esc(s.a.peakDate || "")}" data-change="pf" aria-label="Peak date"></label>
  <p class="caption">Adds a test week on that date.</p>
  <label class="field">Sport template (optional)<select name="sport" data-change="pf">${[["", "General athleticism"], ...PG.SPORTS].map(([v, l]) => `<option value="${v}" ${String(s.a.sport || "") === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>
  
  <p class="card soft caption"><b>Plan preview:</b> ${esc(preview)}</p>
  ${has ? rebuildFooter() : `<footer class="row-end"><button class="btn" data-act="closeSheet">Cancel</button><button class="btn primary" data-act="pfRebuild">Build my program</button></footer>`}</div></div>`;
}
/** Rebuild choice: keep the current mesocycle week (changes apply from today) or start again at week 1. */
function rebuildFooter() {
  const pos = PM.mesoPosition(T());
  return `<footer class="rebuild-choice"><p class="caption">Your history, records and streaks are kept.</p>
  <button class="btn primary wide" data-act="pfRebuild" data-meso="continue">Update my program${pos ? ` (stay on week ${pos.week} of ${pos.total})` : ""}</button>
  <button class="btn wide" data-act="pfRebuild" data-meso="restart">Start again at week 1</button>
  <button class="btn wide" data-act="closeSheet">Cancel</button></footer>`;
}
function swapSheet(s) {
  const p = T().customProgram, it = p?.days[s.di]?.items[s.ii];
  if (!it) return "";
  const opts = PM.swapOptions(p, s.di, s.ii);
  return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Swap ${esc(PM.displayName(it.name, PM.itemImplement(it, p)))}</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
  <p class="caption">Sets and reps stay the same.</p>
  ${opts.length ? opts.map(n => `<button class="row-btn" data-act="swapPick" data-name="${esc(n)}">${esc(PM.displayName(n, PM.implementOf(n, p)))}</button>`).join("") : `<p class="muted">No approved alternative for this one.</p>`}</div></div>`;
}
function mixPreviewHtml(currentProgram, draftAnswers) {
  if (!currentProgram) return "";
  try {
    const custom = GL.setPriorityMode(draftAnswers, "custom");
    const nextPct = PG.normalizePercents(draftAnswers.priorityPercents, custom.priorities);
    const preview = PG.generateProgram({ ...custom, priorityMode: "custom", priorityPercents: nextPct, customPriorityPercents: nextPct, priorities: PG.orderFromPercents(nextPct, custom.priorities) });
    const d = PM.explainMixDiff(currentProgram, preview);
    if (!d) return "";
    const deltaTag = (n, unit = "") => n === 0 ? `<small class="muted">same</small>` : `<small class="${n > 0 ? "pos" : "neg"}">${n > 0 ? "+" : ""}${n}${unit}</small>`;
    const topDeltas = d.groupDeltas.slice(0, 4).map(g => `<span class="chip">${esc(g.group)} ${g.before} → ${g.after} (${g.delta > 0 ? "+" : ""}${g.delta})</span>`).join("");
    return `<section class="card soft mix-preview" id="mix-preview"><h3>Projected impact</h3>
      <div class="mix-preview-grid">
        <div class="mix-stat"><span>Weekly sets</span><b>${d.totalSetsAfter}</b>${deltaTag(d.setsDelta)}</div>
        <div class="mix-stat"><span>Cardio/wk</span><b>${d.cardioMinAfter} min</b>${deltaTag(d.cardioMinAfter - d.cardioMinBefore, "m")}</div>
        <div class="mix-stat"><span>Mobility/wk</span><b>${d.mobMinAfter} min</b>${deltaTag(d.mobMinAfter - d.mobMinBefore, "m")}</div>
        <div class="mix-stat"><span>Mesocycle</span><b>${d.loadingWeeksAfter} wk</b><small class="muted">end ${d.endRirAfter} RIR</small></div>
      </div>
      ${topDeltas ? `<div class="mix-deltas">${topDeltas}</div>` : `<p class="caption">Weekly muscle set counts stay similar with your current schedule and equipment.</p>`}
    </section>`;
  } catch { return ""; }
}
function mixSheet(s) {
  const t = T(), pos = PM.mesoPosition(t);
  return `<div class="sheet-wrap"><div class="sheet"><header><h2>Adjust Priority Mix</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
  <p class="muted">${pos ? `Currently on week ${pos.week} of ${pos.total}. ` : ""}Tune exact percentages and reprogram without losing history, XP, or records.</p>
  ${prioritiesStep(s.a)}
  ${mixPreviewHtml(t.customProgram, s.a)}
  <p class="caption not-a-pro">${NOT_A_PRO} Injury, pain, rehab, and equipment limits are always preserved.</p>
  <footer class="rebuild-choice sticky-foot">
    <button class="btn primary wide" data-act="mixApply" data-meso="continue">Reprogram current mesocycle${pos ? ` (keep week ${pos.week})` : ""}</button>
    <button class="btn wide" data-act="mixApply" data-meso="restart">Start fresh mesocycle (week 1)</button>
    <button class="btn wide" data-act="closeSheet">Cancel</button>
  </footer></div></div>`;
}
export function progSheets(s) {
  if (s.name === "builder") return builderSheet(s);
  if (s.name === "reprogramMix") return mixSheet(s);
  if (s.name === "swap") return swapSheet(s);
  return "";
}

const FIVE = [["bench5", "benchPress5RM"], ["squat5", "squat5RM"], ["dead5", "deadlift5RM"]];
Object.assign(actions, {
  pfInjury(el) { const a = form(), v = el.dataset.v; a.injuries = a.injuries.includes(v) ? a.injuries.filter(x => x !== v) : [...a.injuries, v]; render(); },
  pfFocus(el) { const a = form(), v = el.dataset.v; a.focusAreas = a.focusAreas.includes(v) ? a.focusAreas.filter(x => x !== v) : [...a.focusAreas, v].slice(0, 3); render(); },
  pfWeekday(el) {
    const a = form(), v = el.dataset.v, w = a.weekdays || [];
    if (w.includes(v)) a.weekdays = w.filter(x => x !== v);
    else if (w.length < a.daysPerWeek) a.weekdays = [...w, v];
    else return note(`You train ${a.daysPerWeek} days a week: untick a day first, or change days per week.`);
    render();
  },
  pfEdit() {
    const t = T(), u = unit();
    const a = structuredClone(t.programming || PM.answersFor(t, {}).answers);
    // Old saves carried a fixed main-session length: one session a day, so it shows as the daily limit.
    if (a.sessionLengthAuto === false || (a.sessionLengthAuto === undefined && a.sessionLength !== undefined)) {
      if (!(a.dailyMinutes > 0) && (a.sessionsPerDay ?? 1) <= 1 && a.sessionLength > 0) a.dailyMinutes = a.sessionLength;
      a.sessionLengthAuto = true;
    }
    for (const [k, f] of FIVE) a[k] = Number(t.profile?.[f]) > 0 ? String(Math.round(toDisplay(t.profile[f], u))) : "";
    openSheet("builder", { a });
  },
  pfMode(el) { const a = form(); a.scheduleMode = el.dataset.v; if (a.scheduleMode === "rolling") a.weekdays = []; render(); },
  pfPriorityMode(el) {
    const a = form(); if (!a) return;
    const n = GL.setPriorityMode(a, el.dataset.v === "custom" ? "custom" : "goal");
    for (const k of ["priorityMode", "priorities", "priorityPercents", "customPriorities", "customPriorityPercents", "pursuitGoal", "parkedGoal", "styles"]) a[k] = n[k];
    delete a._pctLocked;
    render();
  },
  pfPctMode(el) {
    const a = form(); if (!a) return;
    a.priorityUi = ["sliders", "rank"].includes(el.dataset.v) ? el.dataset.v : "tiers";
    if (a.priorityUi === "rank") {
      const ord = ensureRank(a);
      const next = PG.percentsFromOrder(ord);
      a.priorityPercents = next; a.customPriorityPercents = { ...next };
    }
    render();
  },
  pfRankMove(el) {
    const a = form(); if (!a) return;
    const ord = [...ensureRank(a)], i = ord.indexOf(el.dataset.k), j = i + Number(el.dataset.d);
    if (i < 0 || j < 0 || j >= ord.length) return;
    [ord[i], ord[j]] = [ord[j], ord[i]];
    a.priorities = ord; a.customPriorities = [...ord];
    const next = PG.percentsFromOrder(ord);
    a.priorityPercents = next; a.customPriorityPercents = { ...next };
    a._pctLocked = [];
    render();
  },
  pfTier(el) {
    const a = form(); if (!a) return;
    const k = el.dataset.k, v = el.dataset.v;
    const off = new Set(PG.offList(a));
    if (v === "off") {
      if (!off.has(k) && PG.PRIORITY_IDS.filter(id => !off.has(id)).length <= 1) return note("Keep at least one goal: bring one back before switching this one off.");
      off.add(k);
    } else off.delete(k);
    a.pctOff = [...off];
    const tiers = PG.tiersFromPercents(ensurePercents(a));
    tiers[k] = v;
    const next = PG.percentsFromTiers(tiers);
    a.priorityPercents = next; a.customPriorityPercents = { ...next }; a.priorities = PG.orderFromPercents(next, a.priorities);
    a._pctLocked = [];
    render();
  },
  pfPctPreset(el) {
    const a = form(); if (!a) return;
    const pr = PG.PRIORITY_PRESETS.find(x => x.id === el.dataset.v);
    if (!pr) return;
    a.priorityPercents = { ...pr.percents };
    a.customPriorityPercents = { ...pr.percents };
    a.priorities = PG.orderFromPercents(a.priorityPercents, a.priorities);
    a._pctLocked = [];
    a.pctOff = [];
    render();
  },
  /** The X on a goal: out of the program entirely (0%, hidden everywhere), the rest renormalized. Keeps one. */
  pfPctOff(el) {
    const a = form(); if (!a) return;
    const k = el.dataset.k;
    if (!PG.PRIORITY_IDS.includes(k) || PG.offList(a).includes(k)) return;
    if (PG.PRIORITY_IDS.filter(id => !PG.offList(a).includes(id)).length <= 1) return note("Keep at least one goal: bring one back before removing this one.");
    a.pctOff = [...PG.offList(a), k];
    if (a.priorityPercents && typeof a.priorityPercents === "object") a.priorityPercents[k] = 0;
    if (a.customPriorityPercents && typeof a.customPriorityPercents === "object") a.customPriorityPercents[k] = 0;
    if (Array.isArray(a.priorities)) a.priorities = a.priorities.filter(id => id !== k);
    if (Array.isArray(a.customPriorities)) a.customPriorities = a.customPriorities.filter(id => id !== k);
    if (Array.isArray(a._pctLocked)) a._pctLocked = a._pctLocked.filter(id => id !== k);
    ensurePercents(a);
    render();
  },
  /** Bring a removed goal back, starting at an even share of the mix. */
  pfPctBack(el) {
    const a = form(); if (!a) return;
    const k = el.dataset.k;
    if (!PG.PRIORITY_IDS.includes(k) || !PG.offList(a).includes(k)) return;
    a.pctOff = PG.offList(a).filter(id => id !== k);
    if (Array.isArray(a.priorities) && !a.priorities.includes(k)) a.priorities.push(k);
    if (Array.isArray(a.customPriorities) && !a.customPriorities.includes(k)) a.customPriorities.push(k);
    const active = PG.PRIORITY_IDS.filter(id => !PG.offList(a).includes(id)), share = 100 / active.length;
    if (a.priorityPercents && typeof a.priorityPercents === "object") a.priorityPercents[k] = share;
    if (a.customPriorityPercents && typeof a.customPriorityPercents === "object") a.customPriorityPercents[k] = share;
    ensurePercents(a);
    render();
  },
  pfPctLock(el) {
    const a = form(); if (!a) return;
    const k = el.dataset.k, list = new Set(Array.isArray(a._pctLocked) ? a._pctLocked : []);
    list.has(k) ? list.delete(k) : list.add(k);
    a._pctLocked = [...list];
    render();
  },
  mixOpen() {
    const t = T(), base = structuredClone(t.programming || PM.answersFor(t, {}).answers);
    const custom = GL.setPriorityMode(base, "custom");
    custom.priorityPercents = base.priorityPercents ? PG.normalizePercents(base.priorityPercents, base.priorities) : PG.percentsFromOrder(base.priorities);
    custom.priorityUi = ["sliders", "rank"].includes(base.priorityUi) ? base.priorityUi : "tiers";
    custom._pctLocked = [];
    openSheet("reprogramMix", { a: custom });
  },
  mixApply(el) {
    const t = T(), a = ui.sheet?.a;
    if (!a) return;
    const continueMeso = el?.dataset?.meso !== "restart";
    PM.reprogramMix(t, ensurePercents(a), { continueMeso });
    t.programmingReview = null;
    persist(); closeSheet(); saveAnswersToAccount(); syncSocialProfile(); ui.tab = "programs"; render();
    thinking("Reprogramming mesocycle");
    note(continueMeso ? `Mesocycle reprogrammed (week ${PM.mesoPosition(t)?.week ?? 1} kept).` : "New mesocycle started at week 1.");
  },
  pfStyle(el) { const a = form(), v = el.dataset.v, on = a.styles || []; a.styles = on.includes(v) ? on.filter(x => x !== v) : [...on, v]; render(); },
  /** The X on a training style chip of the Program page: the style leaves the mix and the program is rebuilt, mid-block. */
  progStyleOff(el) {
    const t = T(), a = PG.normalizeAnswers(t.programming || {}), st = STYLES.find(x => x[0] === el.dataset.v), before = t.customProgram;
    if (!st || !(a.styles || []).includes(st[0])) return;
    a.styles = a.styles.filter(x => x !== st[0]);
    const program = PM.buildFromAnswers(t, a, Date.now(), { continueMeso: true });
    t.lastRebuild = { at: Date.now(), changes: PM.explainChanges(before, program) };
    persist(); saveAnswersToAccount(); render();
    thinking("Updating your program");
    note(`${st[1]} taken out. Your program was rebuilt and the mesocycle continues.`);
  },
  pfRebuild(el) {
    const t = T(), a = ui.sheet.a, before = t.customProgram, continueMeso = el?.dataset?.meso === "continue";
    const days = a.weekdays || [];
    if (a.scheduleMode !== "rolling" && days.length && days.length !== Number(a.daysPerWeek)) return note(`Pick ${a.daysPerWeek} days, or untick them all to spread them out.`);
    t.profile = t.profile || {};
    for (const [k, f] of FIVE) { const v = Number(a[k]); t.profile[f] = v > 0 ? Math.round(fromDisplay(v, unit())) : 0; }
    const program = PM.buildFromAnswers(t, a, Date.now(), { continueMeso });
    t.lastRebuild = { at: Date.now(), changes: PM.explainChanges(before, program) };
    t.programmingReview = null; t.previousProgram = null; delete t.setupSkipped; // a rebuild from real answers finishes a skipped setup
    persist(); closeSheet(); saveAnswersToAccount(); syncSocialProfile(); ui.tab = "programs"; render();
    thinking("Building your program");
    note(!before ? "Your program is ready." : continueMeso ? `Program rebuilt: mesocycle continues at week ${PM.mesoPosition(t)?.week ?? 1}.` : "Program rebuilt: mesocycle restarted at week 1.");
  },
  pushBackWeek() { const t = T(); PM.pushBackWeek(t); persist(); render(); note("This week repeats: the mesocycle moved one week later."); },
  skipToDeload() { const t = T(); if (PM.skipToDeload(t)) { persist(); render(); note("Switched to deload week: sets halved so fatigue clears."); } },
  deloadAnyway() { const t = T(); if (PM.skipToDeload(t)) { t.autoDeloadAt = Date.now(); t.deloadOffer = null; persist(); render(); note("Deload week pulled forward: half the sets, easy loads. The peak plan resumes after it clears."); } },
  timeOffPreset(el) {
    const t = T(), p = PM.timeOffPresets().find(x => x.id === el.dataset.v); if (!p) return;
    t.timeOff = [...(t.timeOff || []).filter(w => w.id !== p.id), { ...p }];
    const win = PM.alignDeloadToTimeOff(t);
    persist(); render();
    note(win ? `Marked ${p.label}: the deload week moved to cover it.` : `Marked ${p.label}.`);
  },
  timeOffAdd() {
    const t = T(), label = (val("timeOffLabel") || "Time off").trim().slice(0, 40);
    const from = parseDay(val("timeOffFrom")), to = parseDay(val("timeOffTo") || val("timeOffFrom"));
    if (from == null || to == null || to < from) return note("Pick a start and end date for the time off.");
    const w = { id: `off-${Date.now()}`, label, from, to };
    t.timeOff = [...(t.timeOff || []), w];
    const moved = PM.alignDeloadToTimeOff(t);
    persist(); render();
    note(moved ? `Marked ${label}: the deload week moved to cover it.` : `Marked ${label}.`);
  },
  timeOffDelete(el) { const t = T(); t.timeOff = (t.timeOff || []).filter(w => w.id !== el.dataset.v); persist(); render(); note("Time off removed. The mesocycle stays where it is."); },
  keepPeakPlan() { const t = T(); if (t.deloadOffer) t.deloadOffer.dismissed = true; persist(); render(); note("Holding the peak plan through. If the next ones go poorly too, I'll ask again."); },
  progHowTo(el) {
    const p = T().customProgram, di = Number(el.dataset.di), ii = Number(el.dataset.ii), pos = PM.mesoPosition(T());
    const item = p ? PM.dayPlan(p, di, pos?.week || 1)[ii] : null;
    if (item) openSheet("howTo", { ex: item });
  },
  dismissPrev() { T().previousProgram = null; persist(); render(); },
  dismissChanges() { T().lastRebuild = null; persist(); render(); },
  progImpl(el) {
    const t = T();
    try { t.customProgram = PM.setImplement(t.customProgram, Number(el.dataset.di), Number(el.dataset.ii), el.dataset.g); } catch (e) { return note(e.message); }
    persist(); render();
  },
  swapOpen(el) { openSheet("swap", { di: Number(el.dataset.di), ii: Number(el.dataset.ii) }); },
  swapPick(el) {
    const t = T(), s = ui.sheet;
    try { t.customProgram = PM.applySwap(t.customProgram, s.di, s.ii, el.dataset.name); } catch (e) { return note(e.message); }
    const keep = t.schedule.map(w => w.id);
    t.schedule = PG.toSchedule(t.customProgram).map((w, i) => ({ ...w, id: keep[i] || w.id }));
    persist(); closeSheet(); note(`Swapped in ${el.dataset.name}.`);
  },
});
globalThis.__changes = Object.assign(globalThis.__changes || {}, {
  pf(el) {
    const a = form(); a[el.name] = ["sex", "equipment", "peakDate", "maxHR", "sport", "intensity"].includes(el.name) ? el.value : Number(el.value);
    if (el.name === "intensity" && el.value === "maxTraining") { a.sessionsPerDay = 4; a.dailyMinutes = 0; }
    if (el.name === "trainingYears") a.yearsOwn = true; // their own answer counts next to the goal's level (program-generator.mjs yearsOf)
    if (el.name === "dailyMinutes") { a.dailyMinutes = Number(el.value) > 0 ? Math.round(Number(el.value)) : 0; a.sessionLengthAuto = true; }
    if (el.name === "daysPerWeek" && (a.weekdays || []).length !== a.daysPerWeek) a.weekdays = [];
    render();
  },
  pf5(el) { const a = form(); a[el.name] = el.value.trim(); },
  pfPctNum(el) {
    const a = form(); if (!a) return;
    const locks = [...(Array.isArray(a._pctLocked) ? a._pctLocked : []), ...PG.offList(a)];
    const next = PG.rebalancePercents(ensurePercents(a), el.dataset.k, el.value, locks);
    a.priorityPercents = next; a.customPriorityPercents = { ...next }; a.priorities = PG.orderFromPercents(next, a.priorities);
    render();
  },
  pfPctCommit(el) {
    const a = form(); if (!a) return;
    const locks = [...(Array.isArray(a._pctLocked) ? a._pctLocked : []), ...PG.offList(a)];
    const next = PG.rebalancePercents(ensurePercents(a), el.dataset.k, el.value, locks);
    a.priorityPercents = next; a.customPriorityPercents = { ...next }; a.priorities = PG.orderFromPercents(next, a.priorities);
    render();
  },
});

// ---------- Live percentage slider updates (smooth drag without tearing down active input) ----------
if (globalThis.document && !globalThis.__pctInput) {
  globalThis.__pctInput = true;
  const syncDom = (root, pct) => {
    let x = 0; const width = 280;
    for (const id of PG.PRIORITY_IDS) {
      const v = pct[id] ?? 0;
      const sl = root.querySelector(`[data-pct-slider="${id}"]`);
      if (sl && document.activeElement !== sl) sl.value = String(v);
      const num = root.querySelector(`[data-change="pfPctNum"][data-k="${id}"]`);
      if (num && document.activeElement !== num) num.value = fmtPct(v);
      const row = root.querySelector(`[data-pct-row="${id}"]`);
      if (row) row.classList.toggle("hot", v >= 25);
      const seg = root.querySelector(`[data-pct-seg="${id}"]`);
      const w = (v / 100) * width;
      if (seg) { seg.setAttribute("x", x.toFixed(2)); seg.setAttribute("width", Math.max(0, w).toFixed(2)); }
      x += w;
    }
    const totEl = root.querySelector("[data-pct-total]");
    if (totEl) { const tot = Math.round(PG.PRIORITY_IDS.reduce((s, id) => s + (pct[id] || 0), 0) * 10) / 10; totEl.textContent = `Total ${fmtPct(tot)}%`; }
  };
  let previewTimer = null;
  document.addEventListener("input", e => {
    const sl = e.target.closest?.("[data-pct-slider]");
    if (!sl) return;
    const a = form(); if (!a) return;
    const locks = [...(Array.isArray(a._pctLocked) ? a._pctLocked : []), ...PG.offList(a)];
    const next = PG.rebalancePercents(ensurePercents(a), sl.dataset.k, sl.value, locks);
    a.priorityPercents = next; a.customPriorityPercents = { ...next }; a.priorities = PG.orderFromPercents(next, a.priorities);
    const root = sl.closest("[data-pct-root]");
    if (root) syncDom(root, next);
    if (ui.sheet?.name === "reprogramMix") {
      clearTimeout(previewTimer);
      previewTimer = setTimeout(() => {
        const curEl = document.getElementById("mix-preview");
        if (curEl && ui.sheet?.name === "reprogramMix") curEl.outerHTML = mixPreviewHtml(T().customProgram, a);
      }, 120);
    }
  });
}


// ---------- Equipment tab: tick what you have (and which weights); the program only uses those ----------
const presetGear = a => (SP.GEAR[a.equipment] || SP.GEAR["Full Gym"]).filter(g => g !== "bodyweight");
const savedEquip = a => {
  const gear = a.gear?.length ? PG.gearList(a) : presetGear(a), u = a.gear?.length ? a.weightsUnit : unit();
  const weights = {}; for (const g of gear) if (PG.WEIGHT_SETS[g]) weights[g] = a.weights?.[g]?.length ? a.weights[g] : PG.defaultWeights(g, u, a.equipment);
  const bars = a.barbells?.length ? [...a.barbells] : PG.defaultBars(u, a.equipment);
  return { gear, weights, bars, unit: u, skills: [...(a.skills || [])], skillsAnswered: !!a.skillsAnswered };
};
const sameEquip = (x, y) => JSON.stringify([[...x.gear].sort(), Object.keys(x.weights).sort().map(k => [k, x.weights[k]]), [...(x.bars || [])].sort(), [...(x.skills || [])].sort(), !!x.skillsAnswered]) === JSON.stringify([[...y.gear].sort(), Object.keys(y.weights).sort().map(k => [k, y.weights[k]]), [...(y.bars || [])].sort(), [...(y.skills || [])].sort(), !!y.skillsAnswered]);
const answersNow = t => t.programming || PM.answersFor(t, {}).answers;
export function equipmentView(title) {
  const t = T(), a = answersNow(t), saved = savedEquip(a);
  if (ui.gearDraft && !ui.gearDraft.gear) ui.gearDraft = null; // drafts from the first Equipment build were plain arrays
  const d = ui.gearDraft || saved, dirty = !sameEquip(d, saved), u = d.unit;
  const groups = [...new Set(PG.GEAR_ITEMS.map(g => g[3]))];
  const PRESETS = [["Full Gym", "rack", "Full gym"], ["Home Gym", "home", "Home gym"], ["Minimal", "dumbbell", "Dumbbells & bands"], ["Bodyweight", "mobility", "Bodyweight only"]];
  const sameAs = name => name === d.preset || (!d.preset && [...presetGear({ equipment: name })].sort().join() === [...d.gear].sort().join());
  const current = PRESETS.find(([name]) => sameAs(name));
  return `<div class="page">${title("Equipment")}
  <section class="card equip-quick"><h3>Where are you training?</h3>
  <div class="cards2 equip-presets" role="group" aria-label="Quick equipment setups">${PRESETS.map(([name, icon, label]) => `<button type="button" class="goal ${current?.[0] === name ? "on" : ""}" style="--c:var(--cyan)" data-act="gearPreset" data-p="${name}" aria-pressed="${current?.[0] === name}"><span>${I(icon)}</span><b>${label}</b></button>`).join("")}</div>
  <p class="caption">${current ? `Set up as: <b>${current[2]}</b>.` : `Set up by hand: <b>${d.gear.length} item${d.gear.length === 1 ? "" : "s"}</b> ticked below.`}</p></section>
  <section class="card"><p class="muted">Tick what you have. Bodyweight is always included.</p>
  ${groups.map(gr => `<h3 class="gear-group">${esc(gr)}</h3><ul class="gear-list">${PG.GEAR_ITEMS.filter(g => g[3] === gr).map(([id, name, icon]) => `<li><label class="gear-row"><input type="checkbox" data-change="gearToggle" value="${id}" ${d.gear.includes(id) ? "checked" : ""}><span class="gear-ic" aria-hidden="true">${I(iconName(icon) || "box", { size: 18 })}</span><span>${esc(name)}</span></label>
    ${PG.WEIGHT_SETS[id] && d.gear.includes(id) ? `<div class="weights" role="group" aria-label="${esc(name)} weights">${(PG.WEIGHT_SETS[id].label ? `<small class="muted">${PG.WEIGHT_SETS[id].label}:</small>` : "")}${PG.WEIGHT_SETS[id][u].map(w => `<button type="button" class="wchip ${d.weights[id]?.includes(w) ? "on" : ""}" data-act="gearWeight" data-g="${id}" data-w="${esc(String(w))}" aria-pressed="${d.weights[id]?.includes(w) ? "true" : "false"}">${esc(String(w))}</button>`).join("")}<small class="muted">${PG.WEIGHT_SETS[id].unitLabel?.[u] ?? u}</small></div>` : ""}${id === "barbell" && d.gear.includes(id) ? `<div class="weights" role="group" aria-label="Barbell bars"><small class="muted">Bars:</small>${PG.BARS[u].map(w => `<button type="button" class="wchip ${d.bars?.includes(w) ? "on" : ""}" data-act="gearBar" data-w="${esc(String(w))}" aria-pressed="${d.bars?.includes(w) ? "true" : "false"}">${esc(String(w))}</button>`).join("")}<small class="muted">${u}</small></div>` : ""}</li>`).join("")}</ul>`).join("")}
  <h3 class="gear-group">Bodyweight skills: tick what you can do</h3>
  <div class="weights skills" role="group" aria-label="Bodyweight skills">${GY.SKILLS.map(([id, name]) => `<button type="button" class="wchip ${d.skills.includes(id) ? "on" : ""}" data-act="skillToggle" data-id="${id}" aria-pressed="${d.skills.includes(id)}">${esc(name)}</button>`).join("")}</div>
  <p class="caption">Your program builds toward the next one.</p>${d.skillsAnswered ? "" : `<button class="btn sm" data-act="skillsNone">None of these yet</button>`}
  <ul class="gear-list"><li><label class="gear-row muted"><input type="checkbox" checked disabled><span class="gear-ic" aria-hidden="true">${I("mobility")}</span><span>Bodyweight (always)</span></label></li></ul>
  ${t.customProgram ? `<p class="caption">Your history and place in the program are kept.</p>` : `<p class="caption">Build your program first on the Program tab.</p>`}</section>
  ${dirty && t.customProgram ? `<div class="save-bar" role="group" aria-label="Unsaved equipment changes"><button class="btn" data-act="gearReset">Undo</button><button class="btn primary" data-act="gearSave">Save and rebuild</button></div>` : ""}</div>`;
}
const draft = () => (ui.gearDraft ||= structuredClone(savedEquip(answersNow(T()))));
Object.assign(actions, {
  gearReset() { ui.gearDraft = null; render(); },
  skillsNone() { const d = draft(); d.skills = []; d.skillsAnswered = true; render(); },
  gearPreset(el) {
    const d = draft(), name = el.dataset.p, u = d.unit;
    d.gear = PG.GEAR_IDS.filter(g => presetGear({ equipment: name }).includes(g));
    d.weights = Object.fromEntries(d.gear.filter(g => PG.WEIGHT_SETS[g]).map(g => [g, PG.defaultWeights(g, u, name)]));
    d.bars = PG.defaultBars(u, name);
    d.preset = name; render();
  },
  gearBar(el) {
    const d = draft(), w = Number(el.dataset.w), list = new Set(d.bars || []);
    list.has(w) ? list.delete(w) : list.add(w);
    if (!list.size) return note("Keep at least one bar: the prescriptions are built around the lightest one you own.");
    d.bars = PG.BARS[d.unit].filter(x => list.has(x)); render();
  },
  gearWeight(el) {
    const d = draft(), g = el.dataset.g, w = typeof PG.WEIGHT_SETS[g][d.unit][0] === "number" ? Number(el.dataset.w) : el.dataset.w, list = new Set(d.weights[g] || []);
    list.has(w) ? list.delete(w) : list.add(w);
    d.weights[g] = PG.WEIGHT_SETS[g][d.unit].filter(x => list.has(x)); render();
  },
  skillToggle(el) {
    const d = draft(), s = new Set(d.skills); s.has(el.dataset.id) ? s.delete(el.dataset.id) : s.add(el.dataset.id);
    d.skills = GY.SKILL_IDS.filter(x => s.has(x)); d.skillsAnswered = true; render();
  },
  gearSave() {
    const t = T(), a = structuredClone(answersNow(t)), before = t.customProgram, d = draft();
    a.gear = PG.GEAR_IDS.filter(g => d.gear.includes(g)); a.gearExact = true;
    a.weights = Object.fromEntries(Object.entries(d.weights).filter(([g, v]) => a.gear.includes(g) && v.length));
    if (a.gear.includes("barbell")) a.barbells = [...(d.bars || [])];
    a.weightsUnit = d.unit; a.skills = d.skills; a.skillsAnswered = true;
    if (d.preset) a.equipment = d.preset; // a preset also names the place (a bodyweight-only list is empty, so the name is what says so)
    const program = PM.buildFromAnswers(t, a, Date.now(), { continueMeso: t.customProgram?.source === "generated" }); // a new place is not a new training block
    t.lastRebuild = { at: Date.now(), changes: PM.explainChanges(before, program) };
    ui.gearDraft = null; persist(); saveAnswersToAccount(); render();
    note("Equipment saved and program updated.");
    thinking("Building your program", { steps: STEPS.gear });
  },
});
globalThis.__changes = Object.assign(globalThis.__changes || {}, {
  gearToggle(el) {
    const d = draft(), on = new Set(d.gear);
    if (el.checked) { on.add(el.value); if (PG.WEIGHT_SETS[el.value] && !d.weights[el.value]?.length) d.weights[el.value] = PG.defaultWeights(el.value, d.unit, answersNow(T()).equipment); }
    else { on.delete(el.value); delete d.weights[el.value]; }
    d.gear = PG.GEAR_IDS.filter(g => on.has(g)); delete d.preset; render();
  },
});
