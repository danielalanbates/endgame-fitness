// views-programming.mjs — the Program section: the player's ONE generated program and its mesocycle (week by week,
// deload included), the Build Your Program questions (onboarding steps and the rebuild sheet), plain-words reasons and
// engine-approved swaps. There is no program library, combiner or from-scratch editor (archived 2026-11-29).
// Generation lives in program-generator.mjs; installing, migrating and prescribing in program-model.mjs.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { icon as I, iconName } from "./icons.mjs";
import { STYLES } from "./goal-plan.mjs";
import { thinking, STEPS } from "./thinking.mjs";
import { saveAnswersToAccount, syncSocialProfile, ui, persist, T, esc, note, actions, render, openSheet, closeSheet, unit } from "./core.mjs";
import * as PR from "./pain-rules.mjs";
import * as PH from "./pain-hold.mjs";
import * as PG from "./program-generator.mjs";
import * as PM from "./program-model.mjs";
import * as RL from "./rolling.mjs";
import * as GL from "./goals.mjs";
import * as SP from "./smart-planner.mjs";
import * as GY from "./gymnastics.mjs";
import { rehabSection } from "./views-rehab.mjs";
import { checkinBanners } from "./views-checkin.mjs";
import { schemeText, todaysWorkout } from "./plan-text.mjs";
import { toDisplay, fromDisplay } from "./tools.mjs";

export const programmingDefaults = () => PG.defaultAnswers();
const form = () => (ui.sheet?.name === "builder" ? ui.sheet.a : ui.onboarding);
const label = id => PG.PRIORITIES.find(p => p.id === id);
const SHORT = d => (d || "").slice(0, 3);

// ---------- Build Your Program questions ----------
const sel = (key, value, opts, attrs = "") => `<select name="${key}" data-change="pf"${attrs ? ` ${attrs}` : ""}>${opts.map(([v, l]) => `<option value="${v}" ${String(v) === String(value) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
/** Every intensity, in words. Maximum means the fastest progress recovery allows; all-out means the hardest sessions inside the days and time set below. */
export const INTENSITY_LABEL = { minimum: "Minimum", light: "Light", balanced: "Balanced", maxTime: "Max time", allOut: "All-out", maxTraining: "Maximum" };
const INTENSITY_OPTIONS = [["minimum", "Minimum — smallest dose that progresses"], ["light", "Light — easy and busy weeks"], ["balanced", "Balanced (recommended)"], ["maxTime", "Max time — fill every minute"], ["allOut", "All-out — hardest sessions"], ["maxTraining", "Maximum — fastest progress"]];
/** Maximum takes over scheduling (up to 4 sessions a day, no daily cap), so those fields lock. The engine enforces the same values at build time. */
export const intensityLocked = a => a?.intensity === "maxTraining";
/** Training intensity, first in Build Your Program: it decides how hard the engine pushes, and Maximum also takes over the schedule below. */
export function intensityStep(a) {
  return `<h2>${I("flame")} Training intensity</h2>
  <label class="field">Training intensity${sel("intensity", a.intensity ?? "balanced", INTENSITY_OPTIONS)}</label>
  <p class="caption">Minimum programs the smallest dose that still moves you forward: fewer sets, more reps in reserve. Light is a step up for busy weeks. Balanced trains at your optimal dose. Max time fills the whole session with more sets and exercises. All-out makes each session as hard as you recover from — top volume, harder sets — while your days and time limits stay as set. Maximum is the fastest progress recovery allows: all-out sessions as often as your schedule allows (up to 4 sessions a day, no daily time cap), so it sets those two fields itself.</p>`;
}
/** Profile questions. Onboarding asks age, experience and equipment on their own steps; the rebuild sheet asks everything. */
export function profileStep(a, { all = false } = {}) {
  const days = a.daysPerWeek, picked = a.weekdays || [];
  return `<h2>${I("sparkle")} Your training profile</h2><p class="muted">Sets recovery, weekly volume, your training days and safe exercise choices.</p>
  ${all ? `<label class="field">Age<input name="age" type="number" inputmode="numeric" min="13" max="100" value="${a.age}" data-change="pf" aria-label="Age"></label>` : ""}
  <label class="field">Sex${sel("sex", a.sex, PG.SEXES)}</label>
  <label class="field">Max heart rate (optional)<input name="maxHR" type="number" inputmode="numeric" min="120" max="220" value="${a.maxHR > 0 ? a.maxHR : ""}" placeholder="From a wearable test" data-change="pf" aria-label="Max heart rate"></label>
  <p class="caption">From a hard-effort wearable test. Anchors your Zone 2 band; leave empty and the talk test sets the pace instead.</p>
  ${all ? (a.pursuitGoal ? `<p class="card soft caption"><b>Experience:</b> set by your goal level (${esc({ beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced", competitor: "Competitor" }[a.pursuitGoal.programLevel || a.pursuitGoal.level])}), so exercise count, sets and progression follow it. You level up by meeting your goal's benchmarks.</p>`
    : `<label class="field">How long have you trained consistently?${sel("trainingYears", a.trainingYears, PM.EXPERIENCE_OPTIONS.map(o => [o[1], `${o[2]} (${o[0]})`]))}</label>`) : ""}
  <p><b>How do you want to schedule training?</b></p>
  <div class="cards2 sched" role="radiogroup" aria-label="Schedule type">${[["weekly", "calendar", "Same days each week", "e.g. Mon, Wed, Fri"], ["rolling", "repeat", "Days on, days off", "e.g. 3 on, 1 off, whatever the weekday"]].map(([v, i, l, d]) => {
    const on = (a.scheduleMode === "rolling") === (v === "rolling");
    return `<button class="goal ${on ? "on" : ""}" style="--c:var(--purple)" role="radio" aria-checked="${on}" data-act="pfMode" data-v="${v}"><span>${I(i)}</span><b>${l}</b><small>${d}</small></button>`; }).join("")}</div>
  ${a.scheduleMode === "rolling" ? `<div class="row2"><label class="field">Days on${sel("daysOn", a.daysOn ?? 3, [1, 2, 3, 4, 5, 6].map(n => [n, n]))}</label><label class="field">Days off${sel("daysOff", a.daysOff ?? 1, [1, 2, 3].map(n => [n, n]))}</label></div>
  <p class="caption">${a.daysOn ?? 3} days on, ${a.daysOff ?? 1} off, repeating from the day you build it.</p>`
  : `<label class="field">Days per week${sel("daysPerWeek", days, [2, 3, 4, 5, 6, 7].map(n => [n, `${n} days`]))}</label>
  <p><b>Which days suit you?</b> <small class="muted">${picked.length === days ? "" : `Pick ${days}, or leave it and we'll spread them out.`}</small></p>
  <div class="chips" role="group" aria-label="Preferred training days">${PG.SPREAD[7].map(d => `<button class="chip ${picked.includes(d) ? "on" : ""}" data-act="pfWeekday" data-v="${d}" aria-pressed="${picked.includes(d)}">${SHORT(d)}</button>`).join("")}</div>`}
  ${intensityLocked(a)
    ? `<p class="card soft caption"><b>Maximum intensity sets these two fields itself:</b> up to 4 sessions a day, no daily time cap. Pick another intensity to change them.</p>
  <label class="field">Max sessions per day${sel("sessionsPerDay", 4, [[4, "4 (set by Maximum)"]], "disabled")}</label>
  <label class="field">Max daily workout time (min)<input name="dailyMinutes" type="number" value="" placeholder="No limit (set by Maximum)" disabled aria-label="Max daily workout time in minutes, set by Maximum intensity"></label>`
    : `<label class="field">Max sessions per day${sel("sessionsPerDay", a.sessionsPerDay ?? 2, [[1, "1"], [2, "2 (optimal, recommended)"], [3, "3"], [4, "4"]])}</label>
  <label class="field">Max daily workout time (min)<input name="dailyMinutes" type="number" inputmode="numeric" min="20" max="300" value="${a.dailyMinutes > 0 ? a.dailyMinutes : ""}" placeholder="No limit" data-change="pf" aria-label="Max daily workout time in minutes"></label>`}
  <p class="caption">Everything that day fits inside it: the main session, warm-up and any extra sessions. Leave it empty and each session is sized to its work. Lift days split work into a second midday session; at most one cardio session a day. Steps walks and breathing drills belong to rest days.</p>
  ${all ? `<label class="field">Equipment${sel("equipment", a.equipment, [["Full Gym", "Full Gym"], ["Home Gym", "Home Gym"], ["Minimal", "Minimal"], ["Bodyweight", "Bodyweight"]])}</label>` : ""}
  <p><b>Any injuries or sore spots?</b></p><div class="chips">${PG.INJURY_AREAS.map(x => `<button class="chip ${a.injuries.includes(x) ? "on" : ""}" data-act="pfInjury" data-v="${x}" aria-pressed="${a.injuries.includes(x)}">${x === "Head" ? "Head / migraines" : x}</button>`).join("")}</div>
  <p><b>Focus areas? (optional, up to 3)</b></p><div class="chips">${PG.FOCUS_AREAS.map(([id, l]) => `<button class="chip ${a.focusAreas.includes(id) ? "on" : ""}" data-act="pfFocus" data-v="${id}" aria-pressed="${a.focusAreas.includes(id)}">${esc(l)}</button>`).join("")}</div>
  <p class="caption">Body parts train about 1.5x volume; explosive power makes the first strength day heavy, lactate power makes the last one a circuit. Caps, injuries and age rules still hold.</p>
  <p class="caption">Nothing in your program will load a marked area.</p>`;
}
function strengthFields(a) {
  const u = unit();
  return `<h3>Starting weights (optional)</h3><p class="caption">Your heaviest 5 clean reps. Leave empty if you're not sure: your first session sets the baseline.</p>
  <div class="row3">${[["bench5", "Bench press"], ["squat5", "Squat"], ["dead5", "Deadlift"]].map(([k, l]) => `<label class="field">${l} (${u})<input name="${k}" data-change="pf5" inputmode="decimal" placeholder="Not sure" value="${a[k] ? esc(a[k]) : ""}"></label>`).join("")}</div>`;
}

// ---------- Goal or custom priorities (7.63.0: "What matters most?" restored) ----------
// Daniel, Dec 18 2026: "the user has to pick between a goal or customizing it themselves? That way the goal programming
// can be accurate". Follow my goal: the goal alone sets the order (read-only here). Set my own priorities: the player ranks
// them (drag the handle, or the arrows) and can add training styles; the goal is parked, not deleted.
const pIcon = id => I(iconName(label(id)?.icon) || "target");
const move = (arr, i, j) => { if (i < 0 || j < 0 || i >= arr.length || j >= arr.length) return arr; const [x] = arr.splice(i, 1); arr.splice(j, 0, x); return arr; };
const ensureRank = a => { if (!Array.isArray(a.priorities) || a.priorities.length !== PG.PRIORITY_IDS.length) a.priorities = PG.normalizeAnswers(a).priorities; return a.priorities; };
/** The two-way choice, used by Build Your Program and by onboarding (act names the action that handles a pick). */
export function priorityModeChoice(mode, { act = "pfPriorityMode", goalName = "" } = {}) {
  const opts = [["goal", "target", "Follow my goal", goalName ? `${goalName} sets the order` : "Your goal sets the order"], ["custom", "grip", "Set my own priorities", "You rank what matters most"]];
  return `<div class="cards2 sched" role="radiogroup" aria-label="How your program sets priorities">${opts.map(([v, i, l, d]) => {
    const on = (mode === "custom") === (v === "custom");
    return `<button class="goal ${on ? "on" : ""}" style="--c:var(--accent)" role="radio" aria-checked="${on}" data-act="${act}" data-v="${v}"><span>${I(i)}</span><b>${l}</b><small>${esc(d)}</small></button>`; }).join("")}</div>`;
}
/** Drag-to-rank list of the seven priorities (the 7.17.0 screen, redrawn with Forge icons). */
export function prioritiesStep(a) {
  const list = ensureRank(a);
  return `<p class="caption">Drag the handle or use the arrows. <b>Your top 3 shape your program most</b>: exercise choice, reps, weekly sets and the mesocycle.</p>
  <ol class="rank-list" data-rank-list aria-label="Priorities, most important first">${list.map((id, i) => { const p = label(id); return `<li class="rank-item ${i < 3 ? "top" : ""}" data-rank="${i}" data-id="${id}">
    <button type="button" class="rank-handle" data-rank-handle="${i}" aria-label="Reorder ${esc(p.label)}, position ${i + 1} of ${list.length}. Drag, or press the up and down arrow keys.">${I("grip")}</button>
    <span class="rank-n">${i + 1}</span><span class="rank-ic" aria-hidden="true">${pIcon(id)}</span><b>${esc(p.label)}</b>
    <span class="rank-btns"><button class="btn sm" data-act="pfRank" data-i="${i}" data-d="-1" ${i === 0 ? "disabled" : ""} aria-label="Move ${esc(p.label)} up">${I("chevup")}</button><button class="btn sm" data-act="pfRank" data-i="${i}" data-d="1" ${i === list.length - 1 ? "disabled" : ""} aria-label="Move ${esc(p.label)} down">${I("chevdown")}</button></span></li>`; }).join("")}</ol>`;
}
/** Optional training styles a custom program can add (strongman events, Olympic lifts, metcons). */
export function styleChips(a) {
  const on = a.styles || [];
  return `<p><b>Add training styles (optional)</b></p><div class="style-picks">${STYLES.map(([id, name, ic, blurb]) => `<button type="button" class="goal ${on.includes(id) ? "on" : ""}" style="--c:var(--accent)" data-act="pfStyle" data-v="${id}" aria-pressed="${on.includes(id)}"><span>${I(ic)}</span><b>${esc(name)}</b><small>${esc(blurb)}</small></button>`).join("")}</div>`;
}
/** Build Your Program, first section: goal or custom, then the goal's order (read-only) or the player's ranking. */
function prioritySection(a) {
  const n = PG.normalizeAnswers(a), custom = n.priorityMode === "custom", goal = n.pursuitGoal || n.parkedGoal, g = goal && GL.goalById(goal.id);
  const head = `<h2>${I("target")} How should your program set priorities?</h2><p class="muted">Follow a goal and the goal decides what comes first, so its programming stays accurate. Or rank the priorities yourself.</p>${priorityModeChoice(n.priorityMode, { goalName: g?.name })}`;
  if (custom) return `${head}${prioritiesStep(a)}${styleChips(a)}${g ? `<p class="caption">Your goal, ${esc(g.name)}, is kept. Switch back to Follow my goal and it sets the order again.</p>` : ""}`;
  const order = `<ol class="rank-list readonly" aria-label="Priority order set by your goal">${n.priorities.slice(0, 3).map((id, i) => `<li class="rank-item top"><span class="rank-n">${i + 1}</span><span class="rank-ic" aria-hidden="true">${pIcon(id)}</span><b>${esc(label(id).label)}</b></li>`).join("")}</ol>`;
  return g ? `${head}<p class="caption"><b>${esc(g.name)}</b> sets this order:</p>${order}<p class="caption"><button class="btn link" data-act="goalChange">Pick a different goal</button></p>`
    : `${head}<p class="card soft caption">You haven't picked a goal yet, so the program uses the order below until you do. <button class="btn link" data-act="goalChange">Pick a goal</button></p>${order}`;
}

/** Onboarding finish: save the answers and build the program from them. */
export function applyAnswers(t, answers) { return PM.buildFromAnswers(t, answers); }

// ---------- Program page ----------
const kindIcon = { strength: "barbell", mixed: "dumbbell", zone2: "heart", intervals: "run", gentleIntervals: "walk", mobility: "mobility", recovery: "walk" };
function restText(s) { return s >= 120 ? `${s / 60} min` : `${s}s`; }
function dayCard(t, program, di, week, today, pos) {
  const d = program.days[di], plan = PM.dayPlan(program, di, week);
  // Days on / days off: "done" means done in the current cycle of days (rolling.mjs), not in a calendar week.
  const roll = RL.rollingState(t), weekStartMs = roll?.lapStartMs ?? pos?.weekStartMs ?? PM.weekStart(Date.now());
  const doneDay = (label, weekday, idx) => PM.dayDoneThisWeek(t, weekStartMs, { label, weekday, dayIndex: idx });
  const liftsHtml = plan.map((p, ii) => ({ p, ii })).filter(x => x.p.kind === "lift").map(({ p, ii }) => {
    const swaps = PM.swapOptions(program, di, ii).length;
    const imps = PM.implementsFor(p.baseName, program);
    const chips = imps.length > 1 ? `<span class="impl-chips" role="group" aria-label="Implement for ${esc(p.name)}">${imps.map(g => `<button class="ichip ${g === p.implement ? "on" : ""}" data-act="progImpl" data-di="${di}" data-ii="${ii}" data-g="${g}" aria-pressed="${g === p.implement}">${esc(PM.IMPLEMENT_CHIP[g] || g)}</button>`).join("")}</span>` : "";
    return `<li><span><b>${esc(p.name)}</b><small>${esc(schemeText(p))} · ${p.rir} in reserve · rest ${restText(p.restSec)}${p.giant ? ` · Giant set ×${p.giant}` : p.superset ? " · superset" : ""}</small>${chips}</span><span class="row-end"><button class="btn sm" data-act="progHowTo" data-di="${di}" data-ii="${ii}" aria-label="How to ${esc(p.name)}">?</button>${swaps ? `<button class="btn sm" data-act="swapOpen" data-di="${di}" data-ii="${ii}" aria-label="Swap ${esc(p.name)}">Swap</button>` : ""}</span></li>`;
  }).join("");
  const warm = plan.filter(p => p.kind === "warmup"), extra = plan.filter(p => !["lift", "warmup"].includes(p.kind));
  // Extra sessions belong to this day: each gets its own session card, never shared with another day.
  const later = [];
  for (let j = di + 1; j < program.days.length && program.days[j].session; j++) later.push(j);
  const mins = j => Math.round(PG.minutesOf(PG.dayForWeek(program, j, week)));
  const total = mins(di) + later.reduce((m, j) => m + mins(j), 0);
  // Days on / days off: a main day is done when the cycle has it (by day number, rolling.mjs), so a rebuild that renames the day keeps the tick.
  const dayNo = roll && !d.session ? Number(/^Day (\d+)$/i.exec(String(d.weekday || ""))?.[1]) : NaN;
  const mainDone = Number.isInteger(dayNo) && dayNo > 0 ? roll.lapDone.has(dayNo) : doneDay(d.label, d.weekday, di);
  const extraDone = later.map(j => doneDay(program.days[j].label, program.days[j].weekday, j));
  const allDone = mainDone && extraDone.every(Boolean);
  const sessionCard = (n, title, sub, body, startDi, done) => `<div class="prog-session${n > 1 ? " extra" : ""}"><div class="row-between"><div><b>Session ${n}${title ? ` · ${esc(title)}` : ""}</b>${done ? ` <span class="tag green">${I("check")} Done</span>` : ""}<br><small class="muted">${sub}</small></div><button class="btn sm primary" data-act="startProgramDay" data-di="${startDi}">Start</button></div>${body}</div>`;
  return `<section class="card day ${today ? "is-today" : ""}"><div class="row-between"><div><b>${I(kindIcon[d.kind] || "circle")} ${esc(d.weekday || `Day ${di + 1}`)}: ${esc(d.label)}</b>${allDone ? ` <span class="tag green">${I("check")} Done</span>` : ""}<small>${total} min across ${later.length + 1} session${later.length ? "s" : ""}${today ? ` · <span class="tag">TODAY</span>` : ""}</small></div></div>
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
  const rows = PM.mesoTable(program), groups = SP.MUSCLE_GROUPS.filter(g => rows.some(r => r.sets[g] > 0));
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
  <p class="caption">Weekly sets per muscle (a set that trains two muscles counts for both; DL = deload). Sets ramp up and reps in reserve fall each loading week; the deload halves the sets so fatigue clears, then a new mesocycle starts.</p>
  <div class="row-end"><button class="btn sm" data-act="pushBackWeek">Repeat this week</button></div></section>`;
}
/** Banners for a program built around a goal: preferences the goal overrode, and what safety limits keep out of it. */
const injuryWord = area => (area === "Head" ? "Head pain" : `${area} injury`);
const CAUSE = { injury: area => (area === "Head" ? "your head pain" : `your ${String(area).toLowerCase()} injury`), pain: () => "a movement you marked as painful", equipment: () => "your equipment" };
function goalBanners(a, program) {
  if (!a.pursuitGoal) return "";
  const g = GL.goalById(a.pursuitGoal.id), lvl = a.pursuitGoal.level, prev = GL.LEVEL_IDS[GL.LEVEL_IDS.indexOf(lvl) - 1];
  const step = prev ? `<button class="btn" data-act="goalStepDown">Step down to ${esc(GL.levelById(prev).name)}</button>` : "";
  const change = `<button class="btn" data-act="goalChange">Pick a different goal</button>`;
  const over = program.overrides || [], lim = program.limits || [];
  return `${over.length ? `<section class="card banner goal-override"><div><b>${I("target")} Your goal overrode ${over.length === 1 ? "a setting" : `${over.length} settings`}</b><ul>${over.map(o => `<li>${esc(o.text)}</li>`).join("")}</ul><small>${esc(g.name)} needs this to be trained properly. If it is too much, step down a level or pick a lighter goal and your own settings come back.</small></div><div class="row-end">${step}${change}</div></section>` : ""}${lim.length ? `<section class="card banner goal-limits"><div><b>${I("warning")} ${lim.some(l => l.cause === "injury") ? "Your injuries are" : "Your limits are"} preventing proper programming for ${esc(g.name)}</b><ul>${lim.map(l => `<li>${esc(l.cause === "equipment" ? "Missing equipment" : l.cause === "pain" ? "Pain you logged" : injuryWord(l.area))} keeps out: ${esc(l.items.join(", "))}.</li>`).join("")}</ul><small>Safety limits are never overridden, so this program trains your goal as far as it safely can. A clinician can tell you what is safe for you. Stepping down a level or picking a lighter goal asks for less of what ${lim.length > 1 ? "these limits rule" : "this limit rules"} out.</small></div><div class="row-end">${step}${change}</div></section>` : ""}`;
}
export function programView(title) {
  const t = T(), program = t.customProgram;
  if (!program) {
    return `<div class="page">${title("Program")}<section class="card center build-card"><div class="big-icon">${I("compass")}</div><h2>Build Your Program</h2>
    <p class="muted">Answer a few questions: your age, schedule, equipment and any injuries. Your goal decides what the program prioritises. The engine builds one program and a mesocycle around them.</p>
    <button class="btn primary wide" data-act="pfEdit">Build Your Program</button></section></div>`;
  }
  const pos = PM.mesoPosition(t), week = pos?.week || 1, a = program.answers;
  const todayName = todaysWorkout(t)?.dayOfWeek?.split(" · ")[0] ?? null;
  const prev = t.previousProgram, changes = t.lastRebuild?.changes;
  const fatigue = !pos?.deload ? PM.fatigueFlagged(t) : [];
  // Lifts in this program that the pain log has flagged to stop (your program swaps them out when pain is logged).
  const nowSec = Math.floor(Date.now() / 1000), hold = PH.holdInputs(t, nowSec * 1000); // hold length by goal level (pain-hold.mjs)
  const stopKeys = new Set(PR.avoidKeys(PR.restrictionsByKey(hold.pain, nowSec, { holdDays: hold.holdDays })));
  const stoppedNames = [...new Set((t.customProgram?.days || []).flatMap(d => d.items.filter(i => i.kind === "lift" && stopKeys.has(PR.painKey(i.name))).map(i => i.name)))];
  return `<div class="page">${title(`Program · ${INTENSITY_LABEL[a.intensity] || "Balanced"}`)}
  <section class="card prog-head"><div class="row-between"><div><h2>${esc(t.programName || PM.PROGRAM_NAME)}</h2><small class="muted">${a.pursuitGoal ? `Built around your goal: ${esc(GL.goalById(a.pursuitGoal.id).name)}, ${esc(GL.levelById(a.pursuitGoal.programLevel || a.pursuitGoal.level).name)}` : a.priorityMode === "custom" ? "Built from your own priorities" : "Built from your answers"} · ${esc(PM.scheduleText(a))}${a.sessionsPerDay > 1 ? ` · up to ${a.sessionsPerDay} sessions a day` : ""} · ${a.dailyMinutes > 0 ? `max ${a.dailyMinutes} min a day` : "no daily time limit"}${a.intensity && a.intensity !== "balanced" ? ` · ${INTENSITY_LABEL[a.intensity] || a.intensity} intensity` : ""}${(a.focusAreas || []).length ? ` · focus: ${a.focusAreas.map(id => PG.FOCUS_LABEL[id] || id).join(", ")}` : ""} · ${esc(a.equipment)}</small></div></div>
  <p class="prio">${a.pursuitGoal ? `<span class="chip">${esc(GL.goalById(a.pursuitGoal.id).icon)} Goal: ${esc(GL.goalById(a.pursuitGoal.id).name)}</span><span class="caption"> sets the focus:</span> ` : ""}${a.priorityMode === "custom" ? `<span class="caption">Your priorities, most important first: </span>` : ""}${(a.priorityMode === "custom" ? a.priorities : a.priorities.slice(0, 3)).map((id, i) => `<span class="chip">${i + 1}. ${pIcon(id)} ${esc(label(id).label)}</span>`).join("")}${(a.styles || []).map(id => { const st = STYLES.find(x => x[0] === id); return st ? `<span class="chip">${I(st[2])} ${esc(st[1])}</span>` : ""; }).join("")}</p>
  <button class="btn primary wide" data-act="pfEdit">Build Your Program</button><p class="caption">Change any answer and rebuild. Workout history, XP, records and streaks are always kept.</p></section>
  ${goalBanners(a, program)}
  ${checkinBanners(t)}
  ${stoppedNames.length ? `<section class="card banner"><div><b>Pain: ${stoppedNames.length} lift${stoppedNames.length > 1 ? "s" : ""} flagged to stop</b><small>${esc(stoppedNames.join(", "))} ${stoppedNames.length > 1 ? "are" : "is"} still in this program — your program swaps them out when pain is logged. Tap below to apply it now.</small></div><div class="row-end"><button class="btn primary" data-act="pfEdit">Build Your Program</button></div></section>` : ""}
  ${!(a.sessionsPerDay > 1) ? `<section class="card banner"><div><b>One session a day</b><small>Your program has a single session a day. The optimal default is up to 2 a day: a main session plus short extras (mobility, Zone 2, steps) inside your daily time budget. Rebuild to add them — history, XP, records and streaks are kept.</small></div><div class="row-end"><button class="btn primary" data-act="pfEdit">Add a Second Session</button></div></section>` : ""}
  ${fatigue.length ? `<section class="card banner"><div><b>SmartCoach fatigue check</b><small>${esc(fatigue.slice(0, 3).join(", "))} ${fatigue.length === 1 ? "is" : "are"} showing fatigue across recent sessions. Take a deload week or repeat this week lighter.</small></div><button class="btn sm primary" data-act="skipToDeload">Take Deload Week Now</button></section>` : ""}
  ${PM.coachFlags(t, program).map(f => f.kind === "pain"
    ? `<section class="card banner"><div><b>${I("bandage")} Go easy on this one</b><small>${esc(f.text)}</small></div><div class="row-end"><button class="btn primary" data-act="painPlan" data-area="${esc(f.areas?.[0] || "")}">Open your pain plan</button></div></section>`
    : `<section class="card banner"><div><b>${I("target")} Tighten up your form</b><small>${esc(f.text)}</small></div><div class="row-end"><button class="btn primary" data-act="howToLift" data-name="${esc(f.lift || "")}">See the how-to</button></div></section>`).join("")}
  ${rehabSection()}
  ${(t.prefs?.log || []).length ? `<section class="card"><h3>${I("brain")} What your program learned</h3>${t.prefs.log.slice(0, 6).map(l => `<p class="caption">${new Date(l.at).toLocaleDateString()} · ${esc(l.text)}</p>`).join("")}<p class="caption">The engine only keeps changes that stay inside your equipment, injuries and weekly limits. Rebuilding keeps learned swaps when they still fit.</p></section>` : ""}
  ${t.programmingReview === "pending" ? `<section class="card banner review-card"><div><b>Check your answers</b><small>We filled some answers in from your earlier setup. Review them and rebuild if anything is off.</small></div><div class="row-end"><button class="btn primary" data-act="pfEdit">Review</button><button class="btn" data-act="dismissReview">Dismiss</button></div></section>` : ""}
  ${prev ? `<section class="card banner"><div><b>${prev.name ? `Your program is now built from your answers (was: ${esc(prev.name)}).` : "Your program was rebuilt with the latest programming rules."}</b><small>Prebuilt and hand-made programs are gone: the engine builds one program from your answers. Your history, XP, records and streaks are kept.</small></div><button class="btn" data-act="dismissPrev">Got it</button></section>` : ""}
  ${changes?.length ? `<section class="card banner changes"><div><b>What changed</b><ul>${changes.map(c => `<li>${esc(c)}</li>`).join("")}</ul></div><button class="btn" data-act="dismissChanges">Dismiss</button></section>` : ""}
  ${mesoCard(t, program, pos)}
  <h2>Week ${week}${pos?.deload ? " (deload)" : ""}: your sessions</h2>
  <div class="prog-days-grid">${program.days.map((d, di) => (d.session ? "" : dayCard(t, program, di, week, d.weekday === todayName, pos))).join("")}</div>
  <section class="card"><h3>Why this program</h3><dl class="why">${PM.explainProgram(program, t.profile).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
  ${program.audit?.deficiencies?.length ? `<details><summary class="caption">Where this program falls short (${program.audit.deficiencies.length})</summary><p class="caption">The builder aims to hit every target: enough weekly sets for each muscle, balanced pushing and pulling, and nothing that loads an injured area. With your days, time and equipment it couldn't hit these. More days, more time per day or more equipment usually closes them.</p><ul class="caption">${program.audit.deficiencies.map(d => `<li>${esc(d)}</li>`).join("")}</ul></details>` : ""}</section></div>`;
}

/** Settings card: a summary of the answers with a way into Build Your Program. */
export function programmingCard() {
  const t = T(), a = t.programming, p = t.customProgram;
  return `<section class="card form"><h3>Program</h3>
  ${a && p ? `<p>${a.pursuitGoal ? `Goal: ${esc(GL.goalById(a.pursuitGoal.id).name)} · ` : a.priorityMode === "custom" ? "Your own priorities, most important first · " : ""}${(a.priorityMode === "custom" ? a.priorities : a.priorities.slice(0, 3)).map((id, i) => `${i + 1}. ${esc(label(id).label)}`).join(" · ")}</p><p class="caption">Age ${a.age} · ${esc(PM.scheduleText(a))}${a.sessionsPerDay > 1 ? ` · up to ${a.sessionsPerDay} sessions a day` : ""}${a.dailyMinutes > 0 ? ` · max ${a.dailyMinutes} min a day` : ""} · ${a.injuries.length ? esc(a.injuries.join(", ")) : "no injuries"}</p>` : `<p class="caption">Answer a few questions to get a program built around your priorities.</p>`}
  <button class="btn" data-act="pfEdit">Build Your Program</button><p class="caption">Your program is always built from these answers; there is nothing to reset.</p></section>`;
}

// ---------- Sheets ----------
function builderSheet(s) {
  const has = !!T().customProgram;
  const norm = PG.normalizeAnswers(s.a);
  const preview = `${PM.scheduleText(norm)} · up to ${norm.sessionsPerDay} ${norm.sessionsPerDay === 1 ? "session" : "sessions"}/day · ${norm.dailyMinutes > 0 ? `max ${norm.dailyMinutes} min/day` : "auto-sized duration"}`;
  return `<div class="sheet-wrap"><div class="sheet"><header><h2>Build Your Program</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
  ${intensityStep(s.a)}${prioritySection(s.a)}${profileStep(s.a, { all: true })}${strengthFields(s.a)}
  <label class="field">Peak for a date (optional)<input name="peakDate" type="date" value="${esc(s.a.peakDate || "")}" data-change="pf" aria-label="Peak date"></label>
  <p class="caption">A test week lands on the week holding this date: half the sets at 1 rep in reserve. Leave empty for the regular loading + deload cycle.</p>
  <label class="field">Sport template (optional)<select name="sport" data-change="pf">${[["", "General athleticism"], ...PG.SPORTS].map(([v, l]) => `<option value="${v}" ${String(s.a.sport || "") === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>
  <p class="caption">Court sports add repeat-sprint finishers and a Zone 2 floor; mat sports add grip and isometric finishers.</p>
  <p class="card soft caption"><b>Plan preview:</b> ${esc(preview)}</p>
  ${has ? rebuildFooter() : `<footer class="row-end"><button class="btn" data-act="closeSheet">Cancel</button><button class="btn primary" data-act="pfRebuild">Build my program</button></footer>`}</div></div>`;
}
/** Rebuild choice: keep the current mesocycle week (changes apply from today) or start again at week 1. */
function rebuildFooter() {
  const pos = PM.mesoPosition(T());
  return `<footer class="rebuild-choice"><p class="caption">History, XP, records and streaks are always kept.</p>
  <button class="btn primary wide" data-act="pfRebuild" data-meso="continue">Rebuild and continue the mesocycle${pos ? ` (week ${pos.week} of ${pos.total})` : ""}: changes start today</button>
  <button class="btn wide" data-act="pfRebuild" data-meso="restart">Rebuild and restart the mesocycle at week 1</button>
  <button class="btn wide" data-act="closeSheet">Cancel</button></footer>`;
}
function swapSheet(s) {
  const p = T().customProgram, it = p?.days[s.di]?.items[s.ii];
  if (!it) return "";
  const opts = PM.swapOptions(p, s.di, s.ii);
  return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Swap ${esc(PM.displayName(it.name, PM.itemImplement(it, p)))}</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
  <p class="caption">Same movement, equipment you have, safe for your marked injuries, and no muscle over its weekly limit. Sets and reps stay the same. Rebuilding the program resets swaps.</p>
  ${opts.length ? opts.map(n => `<button class="row-btn" data-act="swapPick" data-name="${esc(n)}">${esc(PM.displayName(n, PM.implementOf(n, p)))}</button>`).join("") : `<p class="muted">No approved alternative for this one.</p>`}</div></div>`;
}
export function progSheets(s) {
  if (s.name === "builder") return builderSheet(s);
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
    for (const k of ["priorityMode", "priorities", "customPriorities", "pursuitGoal", "parkedGoal", "styles"]) a[k] = n[k];
    render();
  },
  pfRank(el) { const a = form(); ensureRank(a); move(a.priorities, Number(el.dataset.i), Number(el.dataset.i) + Number(el.dataset.d)); a.ranked = true; render(); },
  pfStyle(el) { const a = form(), v = el.dataset.v, on = a.styles || []; a.styles = on.includes(v) ? on.filter(x => x !== v) : [...on, v]; render(); },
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
    if (el.name === "dailyMinutes") { a.dailyMinutes = Number(el.value) > 0 ? Math.round(Number(el.value)) : 0; a.sessionLengthAuto = true; }
    if (el.name === "daysPerWeek" && (a.weekdays || []).length !== a.daysPerWeek) a.weekdays = [];
    render();
  },
  pf5(el) { const a = form(); a[el.name] = el.value.trim(); },
});

// ---------- Drag-to-rank: pointer events (mouse, pen and touch) on the grip handle, plus arrow keys ----------
if (globalThis.document && !globalThis.__rankDrag) {
  globalThis.__rankDrag = true;
  let drag = null;
  const commit = () => {
    const order = [...drag.list.querySelectorAll("[data-rank]")].map(x => x.dataset.id), moved = drag.moved;
    drag.li.classList.remove("dragging"); drag = null;
    const a = form();
    if (moved && a) { a.priorities = order; a.ranked = true; }
    render();
  };
  document.addEventListener("pointerdown", e => {
    const h = e.target.closest?.("[data-rank-handle]");
    if (!h || e.button > 0) return;
    const li = h.closest("[data-rank]");
    e.preventDefault();
    drag = { li, list: li.parentElement, id: e.pointerId, moved: false };
    li.classList.add("dragging");
    try { h.setPointerCapture(e.pointerId); } catch {}
  });
  document.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id) return;
    e.preventDefault();
    const over = [...drag.list.querySelectorAll("[data-rank]")].find(x => { if (x === drag.li) return false; const r = x.getBoundingClientRect(); return e.clientY >= r.top && e.clientY <= r.bottom; });
    if (!over) return;
    const r = over.getBoundingClientRect(), ref = e.clientY > r.top + r.height / 2 ? over.nextElementSibling : over;
    if (ref !== drag.li && ref !== drag.li.nextElementSibling) { drag.list.insertBefore(drag.li, ref); drag.moved = true; }
    else if (ref === null && drag.list.lastElementChild !== drag.li) { drag.list.appendChild(drag.li); drag.moved = true; }
  }, { passive: false });
  const end = e => { if (drag && e.pointerId === drag.id) commit(); };
  document.addEventListener("pointerup", end);
  document.addEventListener("pointercancel", end);
  document.addEventListener("keydown", e => {
    const h = e.target.closest?.("[data-rank-handle]");
    if (!h || !["ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const a = form(), i = Number(h.dataset.rankHandle), j = i + (e.key === "ArrowUp" ? -1 : 1);
    if (!a || j < 0 || j >= ensureRank(a).length) return;
    move(a.priorities, i, j); a.ranked = true; render();
    document.querySelector(`[data-rank-handle="${j}"]`)?.focus();
  });
}


// ---------- Equipment tab: tick what you have (and which weights); the program only uses those ----------
const presetGear = a => (SP.GEAR[a.equipment] || SP.GEAR["Full Gym"]).filter(g => g !== "bodyweight");
const savedEquip = a => {
  const gear = a.gear?.length ? a.gear : presetGear(a), u = a.gear?.length ? a.weightsUnit : unit();
  const weights = {}; for (const g of gear) if (PG.WEIGHT_SETS[g]) weights[g] = a.weights?.[g]?.length ? a.weights[g] : PG.defaultWeights(g, u, a.equipment);
  return { gear, weights, unit: u, skills: [...(a.skills || [])], skillsAnswered: !!a.skillsAnswered };
};
const sameEquip = (x, y) => JSON.stringify([[...x.gear].sort(), Object.keys(x.weights).sort().map(k => [k, x.weights[k]]), [...(x.skills || [])].sort(), !!x.skillsAnswered]) === JSON.stringify([[...y.gear].sort(), Object.keys(y.weights).sort().map(k => [k, y.weights[k]]), [...(y.skills || [])].sort(), !!y.skillsAnswered]);
const answersNow = t => t.programming || PM.answersFor(t, {}).answers;
export function equipmentView(title) {
  const t = T(), a = answersNow(t), saved = savedEquip(a);
  if (ui.gearDraft && !ui.gearDraft.gear) ui.gearDraft = null; // drafts from the first Equipment build were plain arrays
  const d = ui.gearDraft || saved, dirty = !sameEquip(d, saved) || !saved.skillsAnswered, u = d.unit;
  const groups = [...new Set(PG.GEAR_ITEMS.map(g => g[3]))];
  const PRESETS = [["Full Gym", "rack", "Full gym"], ["Home Gym", "home", "Home gym"], ["Minimal", "dumbbell", "Dumbbells & bands"], ["Bodyweight", "mobility", "Bodyweight only"]];
  const sameAs = name => name === d.preset || (!d.preset && [...presetGear({ equipment: name })].sort().join() === [...d.gear].sort().join());
  const current = PRESETS.find(([name]) => sameAs(name));
  return `<div class="page">${title("Equipment")}
  <section class="card equip-quick"><h3>Where are you training?</h3><p class="caption">One tap sets everything for that place. Then save, and the program rebuilds around it. Your place in the mesocycle, history and records are kept.</p>
  <div class="cards2 equip-presets" role="group" aria-label="Quick equipment setups">${PRESETS.map(([name, icon, label]) => `<button type="button" class="goal ${current?.[0] === name ? "on" : ""}" style="--c:var(--cyan)" data-act="gearPreset" data-p="${name}" aria-pressed="${current?.[0] === name}"><span>${I(icon)}</span><b>${label}</b></button>`).join("")}</div>
  <p class="caption">${current ? `Set up as: <b>${current[2]}</b>.` : `Set up by hand: <b>${d.gear.length} item${d.gear.length === 1 ? "" : "s"}</b> ticked below.`}${dirty && t.customProgram ? " Changes are not saved yet." : ""}${a.gear?.length ? "" : ` Nothing is saved yet: these ticks are the ${esc(a.equipment)} preset, and every preset except Bodyweight only includes resistance bands. Untick anything you don't have, then save — the program will use only what stays ticked.`}</p>
  ${dirty && t.customProgram ? `<button class="btn primary wide" data-act="gearSaveTop">Save and rebuild my program</button><button class="btn wide" data-act="gearUndoTop">Undo changes</button>` : ""}</section>
  <section class="card"><p class="muted">Or tick everything you can train with, one by one. Your program only uses these, and "Find substitute" in a workout picks from them too. Bodyweight exercises are always included. For weights, we tick what most ${a.equipment === "Full Gym" ? "gyms" : "homes"} have: untick any you don't.</p>
  ${groups.map(gr => `<h3 class="gear-group">${esc(gr)}</h3><ul class="gear-list">${PG.GEAR_ITEMS.filter(g => g[3] === gr).map(([id, name, icon]) => `<li><label class="gear-row"><input type="checkbox" data-change="gearToggle" value="${id}" ${d.gear.includes(id) ? "checked" : ""}><span class="gear-ic" aria-hidden="true">${icon}</span><span>${esc(name)}</span></label>
    ${PG.WEIGHT_SETS[id] && d.gear.includes(id) ? `<div class="weights" role="group" aria-label="${esc(name)} weights">${(PG.WEIGHT_SETS[id].label ? `<small class="muted">${PG.WEIGHT_SETS[id].label}:</small>` : "")}${PG.WEIGHT_SETS[id][u].map(w => `<button type="button" class="wchip ${d.weights[id]?.includes(w) ? "on" : ""}" data-act="gearWeight" data-g="${id}" data-w="${esc(String(w))}" aria-pressed="${d.weights[id]?.includes(w) ? "true" : "false"}">${esc(String(w))}</button>`).join("")}<small class="muted">${PG.WEIGHT_SETS[id].unitLabel?.[u] ?? u}</small></div>` : ""}</li>`).join("")}</ul>`).join("")}
  <h3 class="gear-group">Bodyweight skills: tick what you can do</h3>
  <div class="weights skills" role="group" aria-label="Bodyweight skills">${GY.SKILLS.map(([id, name]) => `<button type="button" class="wchip ${d.skills.includes(id) ? "on" : ""}" data-act="skillToggle" data-id="${id}" aria-pressed="${d.skills.includes(id)}">${esc(name)}</button>`).join("")}</div>
  <p class="caption">Your program uses the skills you have (pull-ups, dips, pistols, handstand push-ups, muscle-ups…) and adds a short skill block to lifting days that works toward the next one. ${d.skillsAnswered ? "" : "<b>Save once to turn on skill practice</b>, even if you tick none."}</p>
  <ul class="gear-list"><li><label class="gear-row muted"><input type="checkbox" checked disabled><span class="gear-ic" aria-hidden="true">${I("mobility")}</span><span>Bodyweight (always)</span></label></li></ul>
  <div class="row2 sticky-save"><button class="btn primary" data-act="gearSave" ${dirty && t.customProgram ? "" : "disabled"}>Save and rebuild my program</button>${dirty ? `<button class="btn" data-act="gearReset">Undo changes</button>` : ""}</div>
  ${t.customProgram ? `<p class="caption">Rebuilding keeps your workout history, XP, records, streaks and your place in the mesocycle. Prescribed dumbbell, kettlebell and medicine-ball loads snap to the weights you ticked.</p>` : `<p class="caption">Build your program first (Program tab); it will use this list.</p>`}</section></div>`;
}
const draft = () => (ui.gearDraft ||= structuredClone(savedEquip(answersNow(T()))));
Object.assign(actions, {
  gearReset() { ui.gearDraft = null; render(); },
  gearUndoTop() { actions.gearReset(); },
  gearSaveTop() { actions.gearSave(); }, // the same save, offered right under the quick setups so a phone never has to scroll for it
  gearPreset(el) {
    const d = draft(), name = el.dataset.p, u = d.unit;
    d.gear = PG.GEAR_IDS.filter(g => presetGear({ equipment: name }).includes(g));
    d.weights = Object.fromEntries(d.gear.filter(g => PG.WEIGHT_SETS[g]).map(g => [g, PG.defaultWeights(g, u, name)]));
    d.preset = name; render();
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
    a.gear = PG.GEAR_IDS.filter(g => d.gear.includes(g));
    a.weights = Object.fromEntries(Object.entries(d.weights).filter(([g, v]) => a.gear.includes(g) && v.length));
    a.weightsUnit = d.unit; a.skills = d.skills; a.skillsAnswered = true;
    if (d.preset) a.equipment = d.preset; // a preset also names the place (a bodyweight-only list is empty, so the name is what says so)
    const program = PM.buildFromAnswers(t, a, Date.now(), { continueMeso: t.customProgram?.source === "generated" }); // a new place is not a new training block
    t.lastRebuild = { at: Date.now(), changes: PM.explainChanges(before, program) };
    ui.gearDraft = null; persist(); saveAnswersToAccount(); render();
    note("Equipment saved. Your program now uses only what you ticked.");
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
