// views-train.mjs — Workouts (logger), Progress, Tools. The Program section lives in views-programming.mjs.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { icon as I, iconizeHtml } from "./icons.mjs";
import { store, ui, persist, cur, T, G, unit, now, esc, fmt, plural, note, actions, render, openSheet, closeSheet, val, makeExercise, libraryMatch, saveAnswersToAccount, syncSocialProfile, syncPainLog, onAfterRender, noteUndo, bannerOff, bannerDismiss, toTop } from "./core.mjs";
import * as SA from "./scroll-anchor.mjs"; // picking RPE keeps the row where it was on screen (scroll-anchor.mjs)
import * as L from "./local-game.mjs";
import * as R from "./game-rules.mjs";
import * as P from "./plan-text.mjs";
import * as PM from "./program-model.mjs";
import * as SG from "./safety-gear.mjs";
import * as LN from "./learning.mjs";
import * as PG from "./program-generator.mjs";
import * as EG from "./exercise-guides.mjs";
import * as ED from "./exercise-demos.mjs"; // the app's own animated movement demos (exercise-demos.mjs)
import * as SCI from "./science.mjs";
import * as AS from "./account-sync.mjs";
import * as X from "./tools.mjs";
import * as PR from "./pain-rules.mjs";
import { title, hero, stepper, segmented, volumeOf, setsOf, relTime } from "./app.mjs";
import * as CKV from "./views-checkin.mjs";
import * as CK from "./checkins.mjs";
import * as RT from "./rest-timer.mjs";
import * as RD from "./rest-day.mjs";
import * as RH from "./rehab.mjs";
import * as VRH from "./views-rehab.mjs";
import { audioCtx, playTones, soundOn as soundIsOn, warnIfMuted, PR_FANFARE } from "./sound.mjs";
import * as JOY from "./joy.mjs";
import * as TV from "./views-tabata.mjs";
import * as EF from "./effort.mjs"; // effort menu: one RPE drop-down per set, stored as reps in reserve (effort.mjs)
import * as SD from "./sides.mjs"; // "each side / leg / arm" for one-sided movements (sides.mjs)
import * as RL from "./rolling.mjs"; // where a days-on / days-off player is in their cycle (rolling.mjs)
import { roundToLoadable } from "./smart-coach.mjs";
import * as NV from "./native.mjs"; // haptics, lock-screen timer alerts (native.mjs)
import * as AW from "./away.mjs"; // lighter first workout after a break (away.mjs)
import * as WV from "./views-work.mjs"; // the exercise timer: Start buttons and the bar (views-work.mjs)
import { weighInAllowed } from "./views-nutrition.mjs"; // weigh-ins follow the nutrition safety verdict
import * as CH from "./charts.mjs"; // the volume chart with labelled axes (charts.mjs)
import * as CAL from "./calendar.mjs"; // done / partly done / missed days for the calendar (calendar.mjs)
import * as SU from "./setup.mjs"; // box height, help on assisted lifts, a note per exercise (setup.mjs)
import * as WX from "./workout-exit.mjs"; // Close and Finish: save, end without saving, or keep it for later (workout-exit.mjs)
import * as AF from "./auto-finish.mjs"; // every exercise done or skipped: the workout finishes itself and the next one is lined up (auto-finish.mjs)
import * as MC from "./manual-credit.mjs";
import * as LD from "./ladders.mjs";
import * as VR from "./variants.mjs"; // dumbbell, kettlebell and odd-object versions of power movements (variants.mjs) // easier and harder rungs of bodyweight and skill moves (ladders.mjs)
import * as SPD from "./speed-guide.mjs"; // how fast to move on every exercise, in one plain line (speed-guide.mjs)
import * as TP from "./tempo.mjs";
import * as FL from "./fatigue-limiters.mjs";
import * as BA from "./body-angle.mjs"; // which exercises log an angle (body-angle.mjs)
import * as BW from "./bodyweight.mjs"; // estimated bodyweight memory and exercise-specific bodyweight warm-ups (bodyweight.mjs)
import * as RP from "./ramp.mjs"; // ramp-up warm-up sets with weights, placed above their lift (ramp.mjs)
import * as PP from "./pain-plan.mjs"; // area and pain-kind names for the pain sheet
import * as PS from "./pain-skip.mjs"; // pain mid-workout: stop, swap or skip what loads the joint (pain-skip.mjs)
import * as SP from "./smart-planner.mjs";
import * as CN from "./coach-notes.mjs"; // one plain line on why the day looks the way it does (coach-notes.mjs, 7.59.0)
import * as JT from "./joints.mjs";
import * as CL from "./cardio-log.mjs"; // distance, pace and heart rate on cardio sets (cardio-log.mjs, 7.61.0)
import * as MS from "./move-swap.mjs"; // swap a move inside an EMOM, AMRAP, Tabata or chipper; pick any exercise as a substitute (move-swap.mjs)
import * as SKV from "./views-skip.mjs"; // "Skip This Workout": a reason from a list, then the dragon pop-up while the program is remade (views-skip.mjs)
import * as VP from "./views-progress.mjs"; // weekly recap, estimated max and weekly sets charts, recent records (views-progress.mjs)
import * as PGX from "./progress.mjs"; // records a finished workout set, and the muscle groups (progress.mjs)
import * as SR from "./skip-reasons.mjs"; // what a skip changes; here: the lighter loads after a tired or sick skip
import * as WHY from "./why.mjs"; // In-depth coaching (Settings): the reason above each movement
import * as ST from "./short-on-time.mjs"; // "Short on Time": today's day cut to the minutes the player has (short-on-time.mjs)
import * as LE from "./limited-equipment.mjs"; // "Limited Equipment": today's day remade from the gear the player has (limited-equipment.mjs)
import * as WC from "./weight-chips.mjs"; // idea 25: quick weight chips above a focused weight box
import * as WO from "./wk-outline.mjs"; // idea 50: the Mac's two-column workout

/** How fast to move (speed-guide.mjs): set by what the movement is for and, on the big lifts, by the player's top goal. */
export const speedOfEx = e => SPD.speedOf(e, SPD.goalOf(T().customProgram?.answers));
/** The pace as a chip on the exercise card: just the word ("Slow"). The full
 *  sentence lives in the in-depth How to move box above the card and in How To. */
export function speedChipHtml(e) {
  const sp = speedOfEx(e);
  if (!sp) return "";
  return `<span class="chip hint speed-chip">${I(sp.label === "Explosive" || sp.label === "Fast" ? "bolt" : "clock")} <b>${esc(sp.label)}</b></span>`;
}

/** Status chip for an exercise with a pain flag (stop or watch); empty when the lift is clear. */
export function painChip(e) {
  const r = L.painRestrictions(store, cur().id)[PR.painKey(e.baseName || e.name)];
  if (!r) return "";
  const text = r.level === "stop" ? "Pain: removed from your program" : "Recent pain on this lift";
  return `<button type="button" class="chip pain-${r.level}" data-act="painPlan" data-ex="${esc(e.baseName || e.name)}" title="${esc(r.reasons.join("; "))}">${I(r.level === "stop" ? "stop" : "warning")} ${text} · see your pain plan</button>`;
}

const disp = lb => Math.round(X.toDisplay(lb, unit()) * 10) / 10;
const RECOVERY = "Recovery Session";
const desktopViewport = () => {
  const w = Number(globalThis.innerWidth) || 0, h = Number(globalThis.innerHeight) || 0;
  return w >= 900 && (h === 0 || h >= 560);
};
export function isCondensedWorkout(t = T()) {
  if (typeof t?.settings?.condensedWorkout === "boolean") return t.settings.condensedWorkout;
  return desktopViewport();
}

// ================= Workouts =================
/** One page per training day: all of a day's sessions under one "Day X" header (rolling.mjs dayGroups). ui.browseIdx is a page index. */
function schedulePages(t) {
  return RL.dayGroups(t);
}
/** Planned exercises for a schedule entry: the generated program's day for the mesocycle week of `at` (today), else its saved plan. */
/** The coach note under a day's header: the main reason in one line, the rest behind "Why else". */
/**
 * In-depth coaching (Settings, off unless switched on), shown above every movement: why it was picked for the player's goal
 * and ranked priorities, the reason behind its sets and reps, and how to move (pause or not, and whether to stop or keep
 * going when the pause or the pace breaks). why.mjs coachingFor builds the three lines.
 */
const deepCoaching = () => !!T().settings?.deepCoaching;
function whyText(ex, dayIndex, index = null, note = "") {
  return WHY.coachingFor(ex, { program: T().customProgram, dayIndex, index, note });
}
const WHY_LABEL = { fit: "Why for you" }; // "How to move" lives in the How To sheet, not on the card
// The tempo ("How to move") stays out of the workout card: the speed chip beside it says Slow or Fast,
// and the How To sheet holds the full cue. One coaching line per lift, not two saying the same thing.
const whyLine = c => {
  const parts = typeof c === "string" ? [["why", c]] : ["fit", "why"].map(k => [k, c?.[k]]);
  const shown = parts.filter(([, t]) => t);
  return shown.length ? `<span class="why-line">${shown.map(([k, t]) => `<span class="why-part">${WHY_LABEL[k] ? `<b class="why-label">${WHY_LABEL[k]}</b> ` : ""}${esc(t)}</span>`).join("")}</span>` : "";
};
/** In-depth coaching for the whole day: that it is done in pairs, and what was left out to fit the time (why.mjs dayWhy). */
const dayWhyText = dayIndex => { const p = T().customProgram; return p?.source === "generated" && dayIndex != null ? WHY.dayWhy(p, dayIndex) : ""; };
function coachNoteHtml(c) {
  if (!c?.line) return "";
  return `<div class="coach-note" role="note">${I("chat")}<div><p>${esc(c.line)}</p>${c.more.length ? `<details class="coach-more"><summary>Why else</summary><ul>${c.more.map(m => `<li>${esc(m)}</li>`).join("")}</ul></details>` : ""}</div></div>`;
}
/** The day's open sessions merged into one short-on-time block, or null. All entries must be generated days. */
export function mergedPlansFor(t, entries, at, minutes) {
  const idxs = (entries || []).map(e => e?.w?.dayIndex);
  if (!idxs.length || !idxs.every(Number.isInteger) || !t?.customProgram || !idxs.every(di => t.customProgram.days?.[di])) return null;
  const pos = PM.mesoPosition(t, at);
  const out = PM.mergedDayPlan(t.customProgram, idxs, pos?.week || 1, { hold: PM.energyHold(t, at), short: minutes });
  return out.length ? out : null;
}
export function plansFor(t, w, at = Date.now(), short = ST.pickFor(t, w), limited = LE.limitedFor(t, w, at)) {
  if (!w) return [];
  if (w.dayIndex != null && t.customProgram?.days?.[w.dayIndex]) return PM.workoutPlan(t, w.dayIndex, at, { short, limited: limited?.day || null });
  return w.plan || w.exercises.map(P.parseTarget);
}
export function workoutsView() {
  const t = T();
  if (t.active && !ui.workoutClosed) return activeWorkout(t.active);
  const condensed = isCondensedWorkout(t), deep = deepCoaching();
  const pages = schedulePages(t);
  const today = P.todaysWorkout(t);
  const isTodayPage = p => !!today && p.entries.some(e => e.w === today);
  // Which microcycle the page shows (rolling.mjs cycleStartMs): 0 is this one, 1 the next... Future cycles are planned for their own
  // mesocycle week and can't be started yet (except the next workout itself), so nothing is ticked or skipped there.
  const maxAhead = RL.cyclesAhead(t);
  if (ui.browseCycle == null) ui.browseCycle = RL.defaultCycle(t);
  const cyc = Math.max(0, Math.min(maxAhead, ui.browseCycle));
  if (ui.browseIdx == null) ui.browseIdx = Math.max(0, cyc === 0 ? pages.findIndex(isTodayPage) : 0);
  const i = Math.min(ui.browseIdx, Math.max(0, pages.length - 1)), page = pages[i];
  const at = RL.cycleDayMs(t, cyc, i), ahead = cyc > 0;
  const pos = PM.mesoPosition(t, at);
  const live = t.active ? t.active.exercises.reduce((n, e) => n + e.sets.filter(s => s.completed).length, 0) : 0;
  const todayStr = new Date().toDateString();
  const weekdayOf = w => String(w.dayOfWeek || "").split("·")[0].trim() || null;
  const trainedToday = (s, label, w) => {
    if (!RL.matchesScheduledDay(s, label, w?.dayIndex, todayStr)) return false;
    const di = w?.dayIndex, wd = weekdayOf(w || {});
    if (Number.isInteger(s.dayIndex) && Number.isInteger(di)) return s.dayIndex === di;
    if (!wd || /^Day \d+$/i.test(wd)) return true;
    return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date(s.date).getDay()] === wd;
  };
  // What today's manual workouts already cover (manual-credit.mjs). Settling also removes a day mark that the work does not earn.
  if (ui.library?.length && MC.settle(t, creditCtx())) persist();
  const credit = !ahead && ui.library?.length ? MC.todayCredit(t, creditCtx()) : null;
  const covered = w => credit?.entries.find(e => e.w === w) || null;
  // Days on / days off: a day is ticked when it was done in this cycle (not just today); other programs still tick "done today".
  const roll = RL.rollingState(t);
  // Each planned workout is not done (null), partly done or done (calendar.mjs workStatus): finishing early is not the same as finishing.
  const stateOf = (label, w) => {
    if (ahead) return null;
    const k = roll && RL.dayNumberOf(t, w);
    const st = CAL.workStatus(k ? RL.lapSessions(t, k, roll) : t.sessions.filter(s => trainedToday(s, label, w)));
    if (st) return { ...st, today: t.sessions.some(s => s.id === st.rootId && new Date(s.date).toDateString() === todayStr) };
    const c = covered(w);
    return (k && roll.lapDone.has(k)) || (c?.done && !c.recorded) ? { status: CAL.STATUS.done, planned: 0, done: 0, left: 0 } : null;
  };
  const doneMark = (label, w) => stateOf(label, w)?.status === CAL.STATUS.done;
  const markTag = st => st?.status === CAL.STATUS.done ? ` <span class="tag green">${I("check")} Done</span>` : st?.status === CAL.STATUS.partly ? ` <span class="tag part">${I("half")} Partly done · ${st.done} of ${st.planned} sets</span>` : "";
  const dayName = ms => new Date(ms).toLocaleDateString(undefined, { weekday: "long" });
  const missedCard = roll && !t.active && roll.missed >= 1 && roll.entry ? `<section class="card banner wk-missed"><div><b>Picking up at Day ${roll.k}: ${esc(roll.entry.workoutType)}</b><small>You last trained ${dayName(roll.last.day)}${roll.last.skipped ? " (you skipped that day)" : ""}. Your plan waited for you, so nothing was dropped.${AW.layoffTrim(AW.daysAway(t.sessions)) ? " Loads start a little lighter today." : ""} Not up for it? Skip it and move on.</small></div><button class="btn sm" data-act="rollSkip">Skip Day ${roll.k}</button></section>` : "";
  // After the last day of a cycle the page shows the next cycle's Day 1 (auto-finish.mjs). Its tick from the cycle just finished
  // made it read as "you just finished Day 1" (Daniel, 2026-12-16), so that page says when it opens instead.
  // Since 7.47.0 that page is Day 1 of the next microcycle (defaultCycle), and the cycle just finished keeps all its ticks.
  const upcoming = w => !!roll?.cycleDone && cyc === 1 && w === roll.nextEntry;
  const startable = p => !ahead || (!!roll?.cycleDone && cyc === 1 && p.entries.some(e => e.w === roll.nextEntry));
  const cycleStart = RL.cycleStartMs(t, cyc), shortDate = ms => new Date(ms).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const cyclePos = PM.mesoPosition(t, cycleStart ?? Date.now());
  const cycleNav = `<div class="wk-cycle-nav" role="group" aria-label="Microcycles"><button type="button" class="btn sm" data-act="browseCycle" data-d="-1" ${cyc <= 0 ? "disabled" : ""} aria-label="Previous microcycle">${I("prev")}<span class="wk-cycle-word"> Previous</span></button>
    <div class="wk-cycle-label"><b>${esc(RL.cycleLabel(cyc))}</b><small>${cycleStart != null ? `Starts ${esc(shortDate(cycleStart))}` : roll ? (roll.cycleDone ? `All ${roll.on} days done` : `Day ${roll.k || roll.next} of ${roll.on}`) : "This week"}${cyclePos ? ` · Meso wk ${cyclePos.week}/${cyclePos.total}${cyclePos.deload ? " (deload)" : ""}` : ""}</small></div>
    <button type="button" class="btn sm" data-act="browseCycle" data-d="1" ${cyc >= maxAhead ? "disabled" : ""} aria-label="Next microcycle"><span class="wk-cycle-word">Next </span>${I("play")}</button></div>`;
  const restNext = roll?.rest && roll.nextEntry ? ` Next up: Day ${roll.next}, ${esc(roll.nextEntry.workoutType)}, on ${dayName(roll.openFrom)}.` : "";
  // One pill per day ("Day 3 ✓"); the day's sessions are named on its page, not in the strip.
  const dayTitle = (p, idx) => p.key || (p.entries.length > 1 ? `Day ${idx + 1}` : p.w.workoutType);
  const dayPills = pages.length > 1 ? `<div class="wk-day-strip" role="tablist" aria-label="Schedule days">${pages.map((p, idx) => {
    const rawDay = p.key || `Day ${idx + 1}`;
    const shortDay = /^Day\s+\d+/i.test(rawDay) ? rawDay : rawDay.slice(0, 3);
    const isTod = !ahead && isTodayPage(p), isCur = idx === i, mark = stateOf(p.w.workoutType, p.w)?.status, isDone = mark === CAL.STATUS.done;
    const names = p.entries.map(e => e.w.workoutType).join(" + ");
    return `<button type="button" class="wk-day-pill ${isCur ? "on" : ""} ${isTod ? "today" : ""}" data-act="jumpPage" data-i="${idx}" role="tab" aria-selected="${isCur}" title="${esc(`${rawDay}: ${names}`)}">${isTod ? `<i class="dot"></i>` : ""}${esc(shortDay)}${isDone ? ` ${I("check", { cls: "ico-sm" })}` : mark === CAL.STATUS.partly ? ` ${I("half", { cls: "ico-sm", label: "partly done" })}` : ""}</button>`;
  }).join("")}</div>` : "";
  // The day's sessions, each with its exercises and its own Start button, under the one day header. The first session not done yet
  // gets the primary button; the main session keeps "Start This Workout", a second session says "Start Session 2".
  const firstOpen = page ? page.entries.findIndex(e => !doneMark(e.w.workoutType, e.w)) : -1;
  // Coach notes (coach-notes.mjs): why this day looks the way it does. Trims for the next workout only show on the page that starts next.
  const restrictions = L.painRestrictions(store, cur().id), coachNext = !!page && !ahead && (isTodayPage(page) || upcoming(page.w));
  const plans = new Map(page ? page.entries.map(e => [e.w, plansFor(t, e.w, at, ahead ? null : ST.pickFor(t, e.w))]) : []);
  const coaches = new Map(page ? page.entries.map(e => [e.w, CN.dayCoach(t, e.w, { at, next: coachNext, plan: plans.get(e.w), restrictions })]) : []);
  const dayCoach = CN.mergeCoach([...coaches.values()]);
  /** The exercise list of one session block, shared by the per-session block and the merged one-block. */
  const planListHtml = (plan, warm, warmMin, e, coach) => {
    const WARM = /^warm-?up:\s*/i;
    return `<ul class="list wk-plan-list">${warm.length > 1 ? `<li class="wk-warm"><details><summary><span>Warm-up</span><small>${warm.length} drills · ${warmMin} min</small></summary><ul class="list">${deep ? `<li class="wk-warm-why">${whyLine({ fit: whyText(warm[0], e.w.dayIndex, 0).fit })}</li>` : ""}${warm.map((p, wi) => `<li><span>${deep ? whyLine({ ...whyText(p, e.w.dayIndex, wi), fit: "" }) : ""}${esc(p.name.replace(WARM, ""))}</span><small class="scheme-pill">${esc(P.schemeText(p))}</small></li>`).join("")}</ul></details></li>` : ""}${plan.map((p, idx) => warm.length > 1 && idx < warm.length ? "" : `<li class="${covered(e.w)?.items.find(i => i.pi === idx)?.done ? "wk-did" : ""}"><span>${covered(e.w)?.items.find(i => i.pi === idx)?.done ? `${I("check", { cls: "ico-sm" })} ` : ""}${deep ? whyLine(whyText(p, e.w.dayIndex, idx, CN.exerciseNote(coach, p))) : ""}${condensed ? `<em class="ex-idx">${idx + 1 - warm.length}.</em> ` : ""}${esc(p.name)}${!deep && CN.exerciseNote(coach, p) ? `<small class="ex-why">${esc(CN.exerciseNote(coach, p))}</small>` : ""}</span><small class="scheme-pill">${esc(P.schemeText(p))}${p.rir != null ? ` · ${p.rir} RIR` : ""}</small></li>`).join("")}</ul>`;
  };
  const sessionBlock = (e, n) => {
    const plan = plans.get(e.w), st = stateOf(e.w.workoutType, e.w), done = st?.status === CAL.STATUS.done, main = e.w === page.w, coach = coaches.get(e.w);
    const rest = st?.status === CAL.STATUS.partly && st.today; // partly done today: the button loads only what is left
    // The opening drills read as one line; the numbered list starts at the first real exercise.
    const WARM = /^warm-?up:\s*/i, first = plan.findIndex(p => !WARM.test(p.name)), warm = plan.slice(0, first < 0 ? plan.length : first);
    const warmMin = Math.max(1, Math.round(warm.reduce((m, p) => m + (Number(p.durationSecs) || (/(\d+)\s*min/.exec(P.schemeText(p))?.[1] || 1) * 60), 0) / 60));
    const short = plan.short, minutes = short ? short.after : e.w.estimatedDuration, lim = LE.limitedFor(t, e.w);
    const meta = [plural(plan.length - (warm.length > 1 ? warm.length : 0), "exercise"), minutes ? `~${Math.round(minutes)} min` : ""].filter(Boolean).join(" · ");
    return `<div class="wk-session"><div class="row-between wk-ex-bar"><h4>${esc(e.w.workoutType)}${done ? (page.entries.length > 1 || covered(e.w) ? markTag(st) : "") : page.entries.length > 1 || !main ? markTag(st) : ""}</h4><small class="muted">${meta}</small></div>${deep ? whyLine(dayWhyText(e.w.dayIndex)) : ""}${short && !done ? shortNote(short) : ""}${lim && !done ? limitedNote(lim) : ""}
${planListHtml(plan, warm, warmMin, e, coach)}${e.w.notes ? `<p class="caption">${esc(e.w.notes)}</p>` : ""}
      ${startable(page) ? `<button class="btn ${n === firstOpen || (firstOpen < 0 && main) ? "primary " : ""}wide" data-act="startPage" data-i="${e.idx}">${rest ? `Finish the Rest · ${plural(st.left, "set")}` : main ? "Start This Workout" : `Start Session ${n + 1}`}</button>${!done && !rest && !short ? shortButton(t, e.w, e.idx) : ""}${!done && !rest && page.entries.length === 1 ? limitedButton(t, e.w, e.idx) : ""}` : ""}</div>`;
  };
  // Short on Time on a day with two open sessions: the sessions become one block for the day, shortened once.
  const mergeable = (() => {
    if (!page || ahead || page.entries.length < 2 || !isTodayPage(page)) return null;
    const open = page.entries.filter(e => stateOf(e.w.workoutType, e.w)?.status !== CAL.STATUS.done);
    if (open.length < 2) return null;
    if (open.some(e => { const st = stateOf(e.w.workoutType, e.w); return st?.status === CAL.STATUS.partly && st.today; })) return null;
    const minutes = open.map(e => ST.pickFor(t, e.w)).find(m => m > 0);
    if (!minutes) return null;
    const plans = mergedPlansFor(t, open, at, minutes);
    if (!plans) return null;
    return { entries: open, minutes, plans };
  })();
  const mergedBlockHtml = m => {
    const main = m.entries[0], labels = m.entries.map(e => e.w.workoutType), plan = m.plans;
    const WARM = /^warm-?up:\s*/i, first = plan.findIndex(p => !WARM.test(p.name)), warm = plan.slice(0, first < 0 ? plan.length : first);
    const warmMin = Math.max(1, Math.round(warm.reduce((x, p) => x + (Number(p.durationSecs) || (/(\d+)\s*min/.exec(P.schemeText(p))?.[1] || 1) * 60), 0) / 60));
    const short = plan.short, minutes = short ? short.after : null;
    const meta = [plural(plan.length - (warm.length > 1 ? warm.length : 0), "exercise"), minutes ? `~${Math.round(minutes)} min` : ""].filter(Boolean).join(" · ");
    return `<div class="wk-session wk-merged"><div class="row-between wk-ex-bar"><h4>${esc(labels.join(" + "))} · One block</h4><small class="muted">${meta}</small></div>${deep ? whyLine(dayWhyText(main.w.dayIndex)) : ""}${short ? shortNote(short) : ""}
      ${planListHtml(plan, warm, warmMin, main, dayCoach)}${startable(page) ? `<button class="btn primary wide" data-act="startMerged" data-i="${main.idx}">Start One Block · ~${Math.round(minutes || 0)} min</button>` : ""}</div>`;
  };
  const dayMinutes = page ? Math.round(page.entries.reduce((m, e) => m + (Number(plans.get(e.w)?.short?.after ?? e.w.estimatedDuration) || 0), 0)) : 0;
  return `<div class="page wk-idle ${condensed ? "condensed" : ""}"><div class="row-between wk-top"><div class="page-head-art"><img class="page-art" src="./dragon-train.webp?v=px831" alt="" width="74" height="64" loading="lazy" decoding="async">${title("Workout")}</div><button class="btn sm ${condensed ? "pill-on" : ""}" data-act="toggleCondensed" title="Toggle condensed workout layout" aria-label="Layout: ${condensed ? "condensed" : "detailed"}">${I(condensed ? "list" : "menu")}<span class="wk-lay"> ${condensed ? "Condensed" : "Detailed"}</span></button></div>
  ${t.active ? `<div class="banner"><div><b>Workout in progress</b><small>${esc(t.active.name)} · ${plural(live, "set")} done</small></div><div class="banner-btns"><button class="btn" data-act="endWorkoutAsk">End</button><button class="btn primary" data-act="resumeWorkout">Resume</button></div></div>` : ""}
  ${missedCard}
  ${(() => { const off = PM.timeOffAt(t, Date.now()); return off && !t.active && !bannerOff(t, "timeOff", `${off.id}:${off.from}:${off.to}`) ? `<div class="banner"><div><b>Planned time off · ${esc(off.label)}</b><small>You marked this ahead of time. Training through is fine, and the plan waits either way.</small></div><div class="row-end">${bannerDismiss("timeOff", `${off.id}:${off.from}:${off.to}`, "Dismiss", "btn sm")}</div></div>` : ""; })()}
  ${credit && page?.entries.some(e => covered(e.w)) ? creditCard(credit) : ""}
  ${VRH.rehabTodayCard(t, today ? plansFor(t, today, Date.now()).map(p => p.name) : [])}
  ${!today && t.schedule.length ? `<section class="card"><div class="row-between"><div><b>${I("battery1")} Rest day</b><small class="rest-target">${esc(RD.restDayTarget())} ${esc(RD.restDayWhy)}${restNext}</small></div><button class="btn sm primary" data-act="startSteps">${esc(RD.restWalkButton())}</button></div></section>` : ""}
  ${!t.schedule.length ? `<section class="card center"><h3>No program yet</h3><p class="muted">Answer a few questions to build your program, or just start logging.</p><button class="btn primary" data-act="pfEdit">Build Your Program</button></section>`
    : `${cycleNav}${dayPills}<div class="wk-idle-grid"><section class="card wk-sched-card"><div class="row-between wk-sched-head"><button class="btn icon" data-act="browse" data-d="-1" aria-label="Previous day">${I("prev")}</button><div class="${condensed ? "wk-sched-title" : "center"}"><b>${esc(dayTitle(page, i))}</b>${ahead ? "" : SKV.skippedTag(t, page.w)}${upcoming(page.w) ? ` <span class="tag">Next cycle · ${esc(dayName(roll.openFrom))}</span>` : markTag(stateOf(page.w.workoutType, page.w))}<br><small>${!ahead && isTodayPage(page) ? `<span class="tag">TODAY</span> · ` : ""}${ahead && roll ? `${esc(shortDate(at))} · ` : ""}${page.entries.length > 1 ? `${page.entries.length} sessions · ` : ""}${dayMinutes ? `~${dayMinutes} min · ` : ""}${i + 1} of ${pages.length}${pos && page.w.dayIndex != null ? ` · Meso wk ${pos.week}/${pos.total}${pos.deload ? " (deload)" : ""} · ${pos.rir} RIR` : ""}</small></div><button class="btn icon" data-act="browse" data-d="1" aria-label="Next day">${I("play")}</button></div>
      ${dayCoach?.line ? coachNoteHtml(dayCoach) : ""}
      <div class="wk-sessions ${page.entries.length > 1 ? "multi" : ""}">${mergeable ? mergedBlockHtml(mergeable) : page.entries.map(sessionBlock).join("")}</div>${ahead ? "" : SKV.skipButton(t, page.w)}
      ${startable(page) ? "" : `<p class="caption center wk-preview-note">A look ahead: ${esc(RL.cycleLabel(cyc).toLowerCase())}, planned for mesocycle week ${pos?.week ?? "–"}. It opens once this microcycle is done.</p>`}
      ${upcoming(page.w) ? `<p class="caption center">All ${roll.on} days of this cycle are done. This is Day ${roll.next} of your next cycle${roll.off ? `, after your rest day${roll.off > 1 ? "s" : ""}` : ""}: ${esc(dayName(roll.openFrom))}.</p>` : ""}</section></div>`}
  <div class="wk-quick-actions wk-lead wk-foot"><button class="btn" data-act="startEmpty">${I("plus")} Log a Manual Workout</button>${t.schedule.length ? `<button class="btn" data-act="startRecovery">${I("walk")} Start Recovery Session</button>` : ""}${t.schedule.length && t.programming ? `<p class="caption wk-equip">Training with: <b>${t.programming.gear?.length ? `${t.programming.gear.length} items you ticked` : esc(({ "Full Gym": "a full gym", "Home Gym": "a home gym", Minimal: "dumbbells & bands", Bodyweight: "bodyweight only" })[t.programming.equipment] || "your equipment")}</b> <button class="btn link" data-act="tab" data-tab="equipment">Change</button></p>` : ""}</div></div>`;
}
/** What setup.mjs needs to know about the player and the exercise. */
function rampCtx(t, program) {
  const oa = program?.answers || t.programming;
  const pain = L.painRestrictions(store, cur().id);
  return { unit: unit(), ownedFor: imp => PM.ownedList(imp, oa), weightsUnit: oa?.weightsUnit || unit(), profile: t.profile, weighins: t.weighins, answers: oa, bwMemory: t.bodyweightMemory, age: oa?.age ?? t.profile?.age, pain: n => pain[PR.painKey(n)]?.level ?? "clear", gear: program?.config ? PM.ownedGear(program) : oa?.gear, sessions: t.sessions };
}
function ensureLiftRamps(exercises, t, program) {
  const added = [];
  for (const name of RP.missingRamps(exercises)) {
    const lift = exercises.find(x => x.name === name && !x.skipped);
    if (!lift) continue;
    const r = makeExercise({ name: `Warm-up: Ramp-up Sets for ${name}`, sets: 3, repMin: 5, repMax: 5 });
    r.kind = "warmup"; r.autoRamp = true; exercises.splice(exercises.indexOf(lift), 0, r); added.push(name);
  }
  RP.placeRamps(exercises, rampCtx(t, program));
  return added;
}
function setupCtx(ex) {
  const t = T();
  const est = BW.estimateBodyweight({ profile: t.profile, weighins: t.weighins, answers: t.customProgram?.answers || t.programming, bwMemory: t.bodyweightMemory });
  return { unit: unit(), bodyweightLb: est.lb, answers: t.customProgram?.answers, lastSets: X.lastPerformance(ex.key, t.sessions, undefined, { repMin: ex.targetRepMin, repMax: ex.targetRepMax })?.sets || [] };
}
/** What manual-credit.mjs needs to know about plans and exercises. */
const creditCtx = () => ({
  planOf: w => plansFor(T(), w),
  info: (name, id) => {
    const entry = (id && ui.libraryById.get(id)) || libraryMatch(name), key = P.normalizeName(P.parseTarget(name).name);
    const own = (T().customProgram?.days || []).flatMap(d => d.items || []).find(i => i.muscles && P.normalizeName(i.name) === key);
    return entry || own ? { category: entry?.category, primary: entry?.primary, secondary: entry?.secondary, muscles: own?.muscles } : null;
  },
});
const CREDIT_NAMES = { lift: "Strength", cardio: "Cardio", intervals: "Intervals", mobility: "Mobility" };
/** One line per kind of work planned today: done, or what is still to do. */
function creditRows(parts) {
  return `<ul class="list wk-credit-list">${parts.map(p => {
    const groups = Object.entries(p.groups).sort((a, b) => b[1] - a[1]).map(([g, n]) => `${g} ${n}`).join(", ");
    const detail = p.kind === "lift"
      ? (p.done ? `${p.got} of ${p.need} sets` : `${p.got} of ${p.need} sets done${groups ? ` · left: ${groups}` : ""}`)
      : p.moves ? (p.done ? "covered by what you logged" : `${plural(p.need, "move")} planned`)
      : p.done ? `${p.logged} min logged, ${p.need} planned` : p.got ? `${p.got} of ${p.need} min done` : `${p.need} min`;
    return `<li><span><b>${CREDIT_NAMES[p.kind]}</b><small>${esc(detail)}</small></span><span class="tag ${p.done ? "green" : ""}">${p.done ? `${I("check")} Done` : "To do"}</span></li>`;
  }).join("")}</ul>`;
}
function creditCard(credit) {
  const untimed = credit.untimed.map(u => `<label class="wk-credit-min">How long was ${esc(u.name)}? <input inputmode="numeric" placeholder="min" data-change="creditMinutes" data-id="${esc(u.id)}" data-ei="${u.ei}" aria-label="Minutes of ${esc(u.name)}"></label>`).join("");
  if (!credit.parts.length && !untimed) return "";
  return `<section class="card wk-credit"><div><b>${credit.complete ? "Today is covered" : "Counted toward today"}</b><small class="muted">From what you logged: ${esc([...new Set(credit.names)].join(", ") || "nothing yet")}</small></div>
    ${creditRows(credit.parts)}${untimed}${credit.complete ? "" : `<p class="caption">Starting a session below loads only what is left.</p>`}</section>`;
}

// ---------- Short on Time (short-on-time.mjs, Docs/SHORT_ON_TIME.md) ----------
/** The day's planned minutes for this week, as the short day would count them (null for a day the program did not build). */
function plannedMinutes(t, w) {
  if (w?.dayIndex == null || !t.customProgram?.days?.[w.dayIndex]) return null;
  return PM.workoutPlan(t, w.dayIndex, Date.now(), { short: 1, limited: LE.limitedFor(t, w)?.day || null }).short?.before ?? (Number(w.estimatedDuration) || null);
}
/** "Limited Equipment" under a day's Start button: only for a single generated session that is not already remade. */
function limitedButton(t, w, idx) {
  if (!Number.isInteger(w?.dayIndex) || !t.customProgram?.days?.[w.dayIndex] || LE.limitedFor(t, w)) return "";
  return `<button class="btn wide short-btn" data-act="limitedOpen" data-i="${idx}">${I("dumbbell")} Limited Equipment</button>`;
}
/** The note on a remade day: how many pieces it was built from, the list, and Undo. */
function limitedNote(lim) {
  const names = PG.GEAR_ITEMS.filter(g => lim.gear.includes(g[0])).map(g => g[1]);
  const count = lim.gear.length ? plural(lim.gear.length, "piece") : "bodyweight only";
  return `<div class="wk-short" role="note"><div class="row-between"><span class="tag">${I("dumbbell", { cls: "ico-sm" })} Limited Equipment · ${esc(count)}</span><button class="btn sm" data-act="limitedUndo">${I("undo", { cls: "ico-sm" })} Undo</button></div>
    <details><summary><small>Remade for today only. Equipment used</small></summary><ul class="wk-short-lines">${names.length ? names.map(n => `<li>${esc(n)}</li>`).join("") : "<li>Bodyweight moves only</li>"}</ul></details></div>`;
}
function limitedSheet(s) {
  const t = T(), w = t.schedule[s.i];
  if (!w) return "";
  const on = new Set(s.gear || []);
  const groups = [...new Set(PG.GEAR_ITEMS.map(g => g[3]))];
  const rows = groups.map(gr => `<h3 class="gear-group">${esc(gr)}</h3><div class="weights" role="group" aria-label="${esc(gr)}">${PG.GEAR_ITEMS.filter(g => g[3] === gr).map(([id, name]) => `<button type="button" class="wchip ${on.has(id) ? "on" : ""}" data-act="limitedToggle" data-g="${id}" aria-pressed="${on.has(id)}">${esc(name)}</button>`).join("")}</div>`).join("");
  return `<div class="sheet-wrap"><div class="sheet small short-sheet" role="dialog" aria-modal="true" aria-labelledby="limitedTitle"><header><h2 id="limitedTitle">What equipment do you have today?</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
    <p class="caption">Tick what you can use today. ${esc(w.workoutType)} is remade from those pieces only, for today. Bodyweight moves are always allowed, and with nothing ticked the day is bodyweight only. The rest of your program stays as it is, and Undo puts the full workout back.</p>
    ${rows}<footer class="row-end"><button class="btn" data-act="closeSheet">Keep Full Workout</button><button class="btn primary" data-act="limitedApply" data-i="${s.i}">${on.size ? `Remake With ${plural(on.size, "Piece")}` : "Remake As Bodyweight Only"}</button></footer></div></div>`;
}
/** "Short on Time" under a day's Start button: only for a generated day that is long enough to save real time. */
function shortButton(t, w, idx) {
  const planned = plannedMinutes(t, w);
  if (!planned || !ST.choicesFor(planned).length) return "";
  return `<button class="btn wide short-btn" data-act="shortOpen" data-i="${idx}">${I("clock")} Short on Time</button>`;
}
/** The note on a shortened day: the new length, what changed, and Undo. */
function shortNote(sh) {
  return `<div class="wk-short" role="note"><div class="row-between"><span class="tag">${I("clock", { cls: "ico-sm" })} Short on Time · ~${sh.after} min</span><button class="btn sm" data-act="shortUndo">${I("undo", { cls: "ico-sm" })} Undo</button></div>
    <details><summary><small>Cut from ~${sh.before} min for today only. What changed</small></summary><ul class="wk-short-lines">${sh.lines.map(l => `<li>${esc(l)}</li>`).join("")}</ul></details></div>`;
}
function shortSheet(s) {
  const t = T(), w = t.schedule[s.i];
  if (!w) return "";
  // Two sessions today: the pick covers the whole day, and the preview shows the one merged block.
  const group = RL.dayGroups(t).find(g => g.entries.some(e => e.idx === s.i));
  const sibs = group && group.entries.length > 1 ? group.entries.filter(e => Number.isInteger(e.w?.dayIndex) && t.customProgram?.days?.[e.w.dayIndex]) : [];
  const multi = sibs.length > 1;
  const week = PM.mesoPosition(t)?.week || 1;
  const planned = multi ? PM.mergedDayPlan(t.customProgram, sibs.map(e => e.w.dayIndex), week, { short: 1 }).short?.before ?? null : plannedMinutes(t, w), pick = ST.defaultChoice(planned);
  const preview = m => multi ? PM.mergedDayPlan(t.customProgram, sibs.map(e => e.w.dayIndex), week, { hold: PM.energyHold(t, Date.now()), short: m }).short : PM.workoutPlan(t, w.dayIndex, Date.now(), { short: m }).short;
  const rows = ST.choicesFor(planned).map(m => {
    const sh = preview(m), lifts = sh.lines.length && /^Kept: /.test(sh.lines[0]);
    const detail = [lifts ? "Main lifts kept" : null, sh.paired ? plural(sh.paired, "pair") : null, sh.left.length ? `${plural(sh.left.length, "move")} left out` : null, `about ${sh.after} min`].filter(Boolean).join(" · ");
    return `<button type="button" class="row-btn short-pick ${m === pick ? "on" : ""}" data-act="shortPick" data-i="${s.i}" data-m="${m}"><span><b>${m} minutes</b><small>${esc(detail)}</small></span>${m === pick ? "<em>Suggested</em>" : ""}</button>`;
  }).join("");
  const names = multi ? sibs.map(e => e.w.workoutType).join(" + ") : w.workoutType;
  return `<div class="sheet-wrap"><div class="sheet small short-sheet" role="dialog" aria-modal="true" aria-labelledby="shortTitle"><header><h2 id="shortTitle">How much time do you have?</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
    <p class="caption">${esc(names)} is about ${planned} minutes. Pick your time and only today's workout changes${multi ? ", as one block for the day" : ""}: your main lifts stay, other lifts are paired back to back with shorter rests, and the warm-up is shorter but keeps your ramp-up sets. The rest of your program stays as it is, and Undo puts the full day back.</p>
    ${rows}<footer class="row-end"><button class="btn" data-act="closeSheet">Keep Full Workout</button></footer></div></div>`;
}

/** One planned item of today's workout with today's numbers: the lift's sets, loads and reps from the program and the
 *  player's history (program-model.mjs prescribeSets), or the planned sets of anything else. */
function buildPlanned(p, t, program, pos) {
  const ex = makeExercise(p);
  const lastSets = X.lastPerformance(ex.key, t.sessions, undefined, { repMin: p.repMin ?? ex.targetRepMin, repMax: p.repMax ?? ex.targetRepMax })?.sets || [];
  if (p.baseName) Object.assign(ex, { baseName: p.baseName, implement: p.implement });
  ex.planned = true;
  if (program && (p.kind === "lift" || p.kind === "metcon")) {
    Object.assign(ex, { targetRir: p.rir ?? null, restSec: p.restSec ?? null, baseSets: p.baseSets ?? null, protocol: p.protocol, movements: p.movements, rounds: p.rounds, minutes: p.minutes });
    if (p.superset) ex.superset = p.superset; // a superset label or true: no rest between the partners (rest-timer.mjs)
    const rx = PM.prescribeSets(ex, program, pos, { sessions: t.sessions, profile: t.profile, weighins: t.weighins, bwMemory: t.bodyweightMemory, unit: unit(), pain: L.painRestrictions(store, cur().id) });
    ex.sets = rx.sets; ex.coachNote = rx.note;
    if (rx.restDelta > 0) ex.restSec = Math.min(240, (ex.restSec || 90) + rx.restDelta);
    if (rx.rirDelta > 0) ex.targetRir = Math.min(5, (ex.targetRir ?? 2) + rx.rirDelta);
    ex.sets.forEach((x, i) => { if (x.angle == null) x.angle = (lastSets[i] || lastSets[lastSets.length - 1])?.angle ?? null; }); // the logged angle sticks
  } else {
    if (p.rir != null) ex.targetRir = p.rir;
    ex.sets = withEstimates(ex, X.plannedSets(ex, t.sessions));
  }
  if (p.kind === "cardio" || p.kind === "intervals" || p.kind === "metcon") ex.effort = EF.prescribedRpe(ex);
  EF.syncSetEffort(ex); // every uncompleted set starts at the movement's prescribed RIR/RPE
  if (p.why) ex.coachNote = p.why; // why this activity was chosen for you, and how to do it
  ex.sets0 = ex.sets.length; // the sets planned, kept so "partly done" can be told from "done" (calendar.mjs)
  SU.applySetup(ex, t.setupMemory, setupCtx(ex)); // box height, help on assisted lifts, the note from last time (setup.mjs)
  return ex;
}
/** Today's saved parts of one planned workout: the sessions "Finish the Rest" continues. */
const partsToday = (t, name, dayIndex) => {
  const today = new Date().toDateString();
  return t.sessions.filter(s => !MC.isManual(s) && new Date(s.date).toDateString() === today && RL.sameWorkout(s.programName, name)
    && (!Number.isInteger(s.dayIndex) || !Number.isInteger(dayIndex) || s.dayIndex === dayIndex));
};
/** The player as they stood before `parts` were trained. The rest of a workout begun earlier today is prescribed from
 *  here: its first part is the same workout, not a past one to progress from. */
const standingBefore = (t, parts) => (parts.length ? { ...t, sessions: t.sessions.filter(s => !parts.includes(s)) } : t);
/** What a workout's numbers were made from: new prescription rules, a new program model or a rebuilt program make them stale. */
const rxStamp = t => `${PM.RX_VERSION}|${PM.MODEL_VERSION}|${t.programStamp || 0}`;
/** Nobody has worked on this item yet: no set ticked, no number typed, no set added, not skipped by hand. */
const untouched = e => e.planned && !e.ramp && !e.autoRamp && !e.edited && !(e.sets || []).some(x => x.completed || x.tweaked) && (!e.skipped || e.skipReason === "conditions");
/**
 * The numbers of the workout in progress, made again from everything known right now. Every planned item nobody has worked
 * on yet gets today's prescription from the current program, then the day's one adjustment goes on top (checkins.mjs
 * dayAdjust: a break, the last workout's feel, a skipped day and today's check-in, combined) and the ramp-up sets follow
 * the loads that leaves. Sets already ticked, numbers the player typed and lifts they swapped are never changed.
 * Runs when a workout starts (`built`: the items are fresh already), when the check-in is answered, and when a workout
 * made under older prescription rules or an older program is opened again. Returns the note for the top of the workout.
 */
export function applyDay(t = T(), { built = false } = {}) {
  const a = t.active, program = a && Number.isInteger(a.dayIndex) ? t.customProgram : null;
  if (!a || !program) return null;
  const pos = PM.mesoPosition(t), ans = program.answers || t.programming, w = { dayIndex: a.dayIndex, workoutType: a.programName };
  const day = program.days?.[a.dayIndex], plan = !built && day && RL.sameWorkout(a.programName, day.label) ? plansFor(t, w, Date.now(), a.short ?? ST.pickFor(t, w)) : [];
  const from = a.continues ? standingBefore(t, partsToday(t, a.programName, a.dayIndex)) : t;
  const fresh = [];
  for (const ex of a.exercises) {
    if (!untouched(ex)) continue;
    if (built) { fresh.push(ex); continue; }
    const p = plan.find(x => x.name === ex.name);
    if (!p) continue; // swapped in, or no longer in the program: it keeps its numbers
    const nx = buildPlanned(p, from, program, pos), had = (ex.sets || []).length;
    if (a.continues && had > 0 && nx.sets.length > had) nx.sets = nx.sets.slice(nx.sets.length - had); // the rest of a workout begun earlier today keeps its count
    for (const k of Object.keys(ex)) if (k !== "id") delete ex[k];
    Object.assign(ex, nx, { id: ex.id });
    fresh.push(ex);
  }
  const adj = CK.dayAdjust({ away: a.away, feedback: a.feedback, skipTrim: a.skipTrim, pre: a.pre });
  const opts = { ownedFor: imp => PM.ownedList(imp, ans), weightsUnit: ans?.weightsUnit || unit(), unit: unit(), roundFallback: roundToLoadable };
  // Muscles held back whatever the check-in says: pain logged in them in the last days, and ones still inside the
  // recovery time the player's own check-ins showed (checkins.mjs learnedRecovery).
  const painMuscles = PR.recentPainMuscles(t.pain, Math.floor(Date.now() / 1000));
  const slow = a.pre?.sore === "none" ? [] : CK.recoveringMuscles(t.sessions);
  let did = {}, text = "";
  if (adj && !(adj.kind === "ease" && adj.advice)) {
    const r = CK.strategicTrim(fresh, adj, { ...opts, rirFloor: Number(t.programming?.age) >= 55 ? 2 : 1 });
    did = { stepped: r.stepped, trimmedSets: r.trimmedSets, cardio: r.trimmedCardio, reps: r.reps };
  }
  if ((adj?.kind === "ease" && adj.advice) || painMuscles.length || slow.length) {
    const byCheckin = adj?.kind === "ease" && !!adj.advice;
    const advice = byCheckin ? { ...adj.advice, factor: adj.factor, rirAdd: adj.rirAdd } : null;
    // Without a check-in reason only the muscle rules apply: the check-in's other answers were already found fine.
    const r = CK.strategicAdjust(fresh, byCheckin ? a.pre : a.pre?.sore === "none" ? { sore: "none" } : null, { ...opts, advice, flagsOf: n => PG.injuryFlags(n), sessions: t.sessions, painMuscles });
    if (byCheckin) did = { skipped: r.skipped.length, stepped: new Set(r.steppedDown).size, trimmedSets: new Set(r.trimmedSets).size, cardio: new Set(r.trimmedCardio).size };
    else text = CK.muscleNote(r);
  }
  for (const e of a.exercises) if (fresh.includes(e)) EF.syncSetEffort(e);
  // Ramp-up sets lead to the loads the day ended up with. Ones already begun stay as they are.
  if (built) RP.placeRamps(a.exercises, rampCtx(t, program));
  a.exercises.forEach((e, i) => {
    if (!e.ramp || (e.sets || []).some(x => x.completed)) return;
    const lift = a.exercises[i + 1];
    if (!lift || lift.skipped) { if (!e.skipped) { e.skipped = true; e.skipReason = "conditions"; e.closed = true; } return; }
    if (e.skipped && e.skipReason === "conditions") { delete e.skipped; delete e.skipReason; delete e.closed; }
    if (built || e.bodyweightRamp || !fresh.includes(lift)) return;
    const first = (lift.sets || []).find(x => x.weight > 0), imp = lift.implement || RP.implementOf(lift);
    if (!first) return;
    const sets = RP.rampSets(first.weight, { unit: unit(), implement: imp, reps: lift.targetRepMin ?? 8, ownedWeights: opts.ownedFor(imp), weightsUnit: opts.weightsUnit });
    if (sets.length) e.sets = sets.map(x => ({ reps: x.reps, weight: x.weight, rir: 5, completed: false }));
  });
  a.dayNote = [adj ? CK.dayAdjustText(adj, did) : "", text].filter(Boolean).join(" ");
  a.rx = rxStamp(t);
  return a.dayNote;
}
/** Opening a workout in progress that was made under older prescription rules or an older program gives its open lifts today's numbers. */
export function refreshStaleDay(t = T()) {
  const a = t.active;
  if (!a || !Number.isInteger(a.dayIndex) || !t.customProgram || a.rx === rxStamp(t)) return false;
  applyDay(t);
  return true;
}
export function startScheduled(w, opts = {}) {
  const t = T();
  const go = () => {
    const program = w?.dayIndex != null ? t.customProgram : null, pos = program ? PM.mesoPosition(t) : null;
    // Today's manual work comes off the plan: covered blocks and lifts are left out, part-done lifts load the sets left.
    const done = w ? MC.todayCredit(t, creditCtx())?.entries.find(e => e.w === w || (Number.isInteger(w.dayIndex) && e.w.dayIndex === w.dayIndex)) : null; // the Program tab passes a copy of the entry
    const left = MC.remaining(opts.plans || plansFor(t, w), done);
    // Partly done earlier today: this start is the rest of it (calendar.mjs restOf), saved as part of that workout.
    const earlier = w ? partsToday(t, w.workoutType, w.dayIndex) : [];
    const stand = CAL.workStatus(earlier), partly = stand?.status === CAL.STATUS.partly;
    const built = left.plan.map(p => buildPlanned(p, partly ? standingBefore(t, earlier) : t, program, pos));
    const picked = partly ? CAL.restOf(built, earlier) : null;
    const resumed = !!picked && picked.exercises.some(e => e.planned && !/^\s*(warm-?up|ramp-up)/i.test(e.name) && (e.sets.length || e.protocol === "amrap"));
    const savedDraft = resumed ? (t.partialDrafts?.[stand.rootId] || [...earlier].reverse().find(s => s.partialDraft)?.partialDraft || null) : null;
    if (resumed && savedDraft) CAL.applyPartialDraft(picked.exercises, savedDraft);
    const exercises = resumed ? picked.exercises : built;
    const earlierLogged = resumed ? earlier.flatMap(s => (s.exercises || []).map(e => ({
      name: e.name, tracking: e.tracking, effort: e.effort ?? null,
      sets: (e.sets || []).filter(x => x.completed !== false).map(x => ({ weight: x.weight || 0, reps: x.reps || 0, durationSecs: x.durationSecs || 0, rir: x.rir ?? null, rpe: x.rpe ?? null, assistLb: x.assistLb || 0 })),
    })).filter(e => e.sets.length)) : null;
    // What the player told us changes today's loads before they lift anything. Every number can still be edited.
    //  • a break of 8+ days: start lighter, one more rep in reserve (away.mjs);
    //  • what they asked for after the last workout: easier, harder, or "brutal" (checkins.mjs nextAdvice), used once.
    // A push never stacks on a break; two cautious trims take the more cautious of each.
    const away = program && !savedDraft ? AW.layoffTrim(AW.daysAway(t.sessions)) : null;
    let fb = program && !savedDraft ? CK.nextAdvice(t.sessions, { used: t.feedbackUsed }) : null;
    const skipped = program && !savedDraft ? SR.takeSkipTrim(t) : null; // a skip for "too tired", "sick", "achy" or "too hard": lighter next time (skip-reasons.mjs)
    if (fb && (away || skipped) && fb.factor > 1) fb = null;
    if (fb) t.feedbackUsed = fb.id;
    for (const name of RP.missingRamps(exercises)) {
      const lift = exercises.find(x => x.name === name), r = makeExercise({ name: `Warm-up: Ramp-up Sets for ${name}`, sets: 3, repMin: 5, repMax: 5 });
      r.kind = "warmup"; r.autoRamp = true; exercises.splice(exercises.indexOf(lift), 0, r);
    }
    BW.rememberBodyweight(t);
    t.active = { id: crypto.randomUUID(), name: opts.name || (w ? w.workoutType : "Workout"), programName: w ? w.workoutType : null, startedAt: Date.now(), exercises, combo: 0, comboKey: null, xp: 0, vol: 0, reps: 0,
      mesoWeek: pos?.week ?? null, ...(pos?.deload ? { deload: true } : {}), dayIndex: program ? w.dayIndex : null, rollDay: program ? RL.dayNumberOf(t, w) : null, ...(resumed ? { continues: stand.rootId } : {}), ...(earlierLogged?.length ? { earlierLogged } : {}), ...(away ? { away } : {}), ...(fb ? { feedback: fb } : {}), ...(skipped ? { skipTrim: { factor: skipped.factor, rirAdd: skipped.rirAdd, text: skipped.text } } : {}), ...(opts.short || ST.pickFor(t, w) ? { short: opts.short || ST.pickFor(t, w) } : {}), ...(opts.merged?.length ? { merged: opts.merged } : {}) };
    // Pain stops and ticked injuries fold stale exercises away before the first set (pain-skip.mjs planStartSkips,
    // Daniel 2026-12-18): the chip already says they are out, so they render as skipped — no inputs — instead of
    // live inputs next to a "removed from your program" note. Every skip is undoable from the card.
    if (program) {
      const restrictions = L.painRestrictions(store, cur().id);
      const held = [...new Set([...(program.answers?.injuries || []), ...(t.programming?.injuries || []), ...PM.holdPainAreas(t)])]; // ticked injuries and the areas a pain log stops
      for (const s of PS.planStartSkips(t.active.exercises, { levelsOf: n => restrictions[PR.painKey(n)]?.level ?? null, injuries: held, flagsOf: n => PG.injuryFlags(n) })) {
        const e = t.active.exercises[s.ei];
        e.skipped = true; e.skipReason = s.reason; e.closed = true; e.autoSkip = true; // not counted as planned unless the skip is undone (calendar.mjs planCounts)
      }
    }
    applyDay(t, { built: true }); // the day's one adjustment, then the ramp-up sets to the loads it left
    ui.workoutClosed = false; persist(); ui.tab = "workouts";
    if (CKV.askAbout(w)) CKV.askBefore(); else { render(); toTop(); } // the quick check-in (views-checkin.mjs); skipped for Recovery and Steps. Either way the workout opens at its top
    if (left.dropped.length) note(`Left out what you already did today: ${left.dropped.join(", ")}`);
  };
  if (t.active) {
    ui.pendingStart = go;
    return openSheet("replaceWorkout", { title: w?.workoutType || "an empty workout" });
  }
  go();
}
/** Metcon block card (EMOM / Tabata / AMRAP): rounds you check off, or a scored AMRAP. Same sets pipeline underneath. */
function metconCard(e, ei) {
  const moves = e.movements || [];
  const moveText = moves.map(m => (m.reps && e.protocol !== "tabata" ? SD.metconMoveText(m.name, m.reps) : m.name)).join(" + ");
  const head = `<div class="row-between ex-head-row"><div class="ex-title-line"><button type="button" class="fold-btn" data-act="foldEx" data-ei="${ei}" aria-label="Collapse ${esc(e.name)}" title="Collapse">${I("chevdown", { cls: "ico-sm" })}</button><b>${esc(e.name)}</b></div>
    <div class="ex-head-actions">${moves.length ? `<button type="button" class="btn sm" data-act="swapMove" data-ei="${ei}" aria-label="Swap a move in ${esc(e.name)}" title="Swap a move">${I("swap", { cls: "ico-sm" })} Swap</button>` : ""}<details class="menu"><summary aria-label="Exercise menu">${I("more")}</summary><div><button data-act="skipEx" data-ei="${ei}">Skip Exercise</button><button data-act="moveEx" data-ei="${ei}" data-d="-1">Move Up</button><button data-act="moveEx" data-ei="${ei}" data-d="1">Move Down</button><button data-act="removeEx" data-ei="${ei}" class="danger">Remove Exercise</button></div></details></div></div>
    <div class="ex-meta-row"><span class="chip hint">${esc(moveText)}</span>${speedChipHtml(e)}${effortStepper(e, ei)}</div>${e.coachNote ? `<p class="caption coach">${esc(e.coachNote)}</p>` : ""}`;
  if (e.protocol === "tabata") return TV.tabataCard(e, ei, head); // the timer, its beeps and one place for total reps (views-tabata.mjs)
  if (e.protocol === "amrap") {
    const a = e.amrap || { rounds: 0, extra: 0 };
    const per = moves.reduce((s, m) => s + (m.reps || 0), 0);
    const done = e.sets.filter(x => x.completed);
    return `<section class="card ex">${head}${WV.startButton(e, ei)}<div class="amrap-score"><span><b>${a.rounds}</b> rounds${a.extra ? ` + ${a.extra} reps` : ""}</span><small>score: ${(a.rounds * per + a.extra).toLocaleString("en-US")} reps${done.length ? ` · logged ${I("check", { cls: "ico-sm" })}` : ""}</small></div>
      <div class="row-end"><button class="btn sm" data-act="amrapRound" data-ei="${ei}" data-d="-1">− Round</button><button class="btn sm primary" data-act="amrapRound" data-ei="${ei}" data-d="1">+ Round</button>
      <label class="inline">+<input inputmode="numeric" value="${a.extra || ""}" placeholder="0" data-ei="${ei}" data-change="amrapExtra" aria-label="Extra reps"> reps</label>
      <button class="btn primary" data-act="amrapLog" data-ei="${ei}">Log AMRAP</button></div>
      <p class="caption">As many rounds as possible in ${e.minutes} minutes, then log the score. Each round: ${esc(moveText)}.</p></section>`;
  }
  const isChipper = e.protocol === "chipper";
  const label = i => e.protocol === "emom" ? `Min ${i + 1}` : isChipper ? `Move ${i + 1}` : `Part ${i + 1}`;
  const chipTarget = i => e.movements[i] ? `${e.movements[i].name}${e.movements[i].reps ? ` × ${e.movements[i].reps}` : ""}` : "";
  const target = (s, i) => isChipper ? esc(chipTarget(i) || moveText) : esc(moveText);
  return `<section class="card ex">${head}${WV.startButton(e, ei)}<div class="sets metcon"><div class="sethead"><span>SET</span><span>TARGET</span><span>REPS</span><span></span></div>
    ${e.sets.map((s, si) => `<div class="setrow ${s.completed ? "done" : ""}"><span>${esc(label(si))}</span><span class="prev">${target(s, si)}</span><input inputmode="numeric" value="${s.reps || ""}" placeholder="0" data-change="setReps" data-ei="${ei}" data-si="${si}" aria-label="Reps"><button class="check" data-act="toggleSet" data-ei="${ei}" data-si="${si}" aria-label="Complete round">${s.completed ? I("check") : ""}</button></div>`).join("")}</div>
    <p class="caption">${e.protocol === "emom" ? "Start each round on the clock. Log the reps you actually got." : isChipper ? "One pass, for time. Check off each movement as you finish it." : "Complete in order, for time."}</p></section>`;
}
function activeWorkout(a) {
  const done = a.exercises.reduce((n, e) => n + e.sets.filter(s => s.completed).length, 0);
  const planned = a.exercises.reduce((n, e) => n + e.sets.length, 0);
  const u = unit(), condensed = isCondensedWorkout();
  const canFoldDone = a.exercises.some(e => !e.closed && e.sets.length > 0 && e.sets.every(s => s.completed));
  const openWarmups = a.exercises.some(e => !e.closed && /^warm-?up:/i.test(e.name) && e.sets.some(s => !s.completed));
  const nextBox = nextTick(a), cur = WO.currentIndex(nextBox), outline = WO.outlineHtml(a, nextBox);
  return `<div class="page workout ${condensed ? "condensed" : ""}"><header class="wk-head"><div class="wk-head-left"><h1 class="page-title">${esc(a.name)}</h1><small>${I("stopwatch")} <span id="elapsed">${elapsed(a.startedAt)}</span> · ${done}/${planned} sets</small>${ui.nutritionHr ? ` <span class="chip">${I("heart")} <b id="live-hr">${ui.nutritionHrBpm ? `${ui.nutritionHrBpm} bpm` : "— bpm"}</b></span>` : ""} <span class="chip" id="xpChip" data-xp="${a.xp}"><span class="xpnum">${fmt(a.xp)}</span> XP est.${a.combo >= 2 ? ` x${a.combo}` : ""}</span></div>
  <div class="row-end"><details class="menu wk-menu"><summary aria-label="Workout options" title="Workout options"><span aria-hidden="true">${I("more")}</span><span class="wk-menu-label">More</span></summary><div>${openWarmups ? `<button data-act="completeWarmups">Mark Warm-ups Done</button>` : ""}${canFoldDone ? `<button data-act="foldDone">Fold Completed Exercises</button>` : ""}<button data-act="expandAllEx">Expand All Exercises</button><button data-act="toggleCondensed">${condensed ? "Detailed Layout" : "Condensed Layout"}</button><button data-act="skipActive">Skip This Workout…</button><button class="danger" data-act="discardWorkout">Discard Workout</button></div></details><button class="btn primary" data-act="finishWorkout">Finish</button></div></header>${planned ? `<div class="wk-progress" role="progressbar" aria-label="Sets done" aria-valuemin="0" aria-valuemax="${planned}" aria-valuenow="${done}"><i style="width:${Math.round(done / planned * 100)}%"></i></div>` : ""}
  <div class="wk-cols${outline ? " has-outline" : ""}">${outline}<div class="wk-main">
  ${a.earlierLogged?.length ? `<details class="card soft"><summary><b>Already logged earlier today (${plural(a.earlierLogged.reduce((n, e) => n + e.sets.length, 0), "set")})</b></summary>${a.earlierLogged.map(e => `<p class="caption"><b>${esc(e.name)}</b>: ${e.sets.map(x => { const rt = EF.displayRating(x).aria; const main = e.tracking === "timed" ? mmss(x.durationSecs || 0) : `${x.assistLb ? `−${disp(x.assistLb)} ` : `${disp(x.weight)} `}${unit()} × ${x.reps}`; return `${main}${rt && rt !== "done" ? ` (${rt})` : ""}`; }).join(", ")}${e.effort > 0 ? ` · RPE ${e.effort}` : ""}</p>`).join("")}</details>` : ""}
  ${CKV.activeNote(a)}
  ${checkHint(done, a.exercises.some(e => EF.isRated(e) && !RH.isRehab(e.name)))}
  ${timerBars()}
  ${!a.exercises.length ? `<p class="muted center">Add your first exercise</p>` : ""}
  ${a.exercises.map((e, ei) => { const card = exerciseCard(a, e, ei, { u, condensed, nextBox }); return ei === cur ? card.replace('class="card ex', 'class="card ex is-current') : card; }).join("")}
  <button class="btn wide add-ex-btn" data-act="openPicker">+ Add Exercise</button></div></div>${autoFinishBar(a)}</div>`;
}
// ---------- Every exercise done or skipped: the workout finishes by itself ----------
const AUTO_FINISH_MS = 4000;
let autoTimer = null;
/** The bar that says it is about to happen, with a way out. It is fixed to the bottom of the screen: the last set is at the bottom of the page. */
function autoFinishBar(a) {
  if (!ui.autoFinish || ui.autoFinish.id !== a.id || a.noAutoFinish || !AF.workoutResolved(a)) return "";
  return `<div class="finish-bar" role="status" aria-live="polite"><div><b>${I("confetti")} Every exercise is done</b><small>Saving your workout…</small></div><div class="finish-btns"><button class="btn sm" data-act="autoFinishStop">Not yet</button><button class="btn sm primary" data-act="autoFinishNow">Finish now</button></div><i class="finish-timer" style="animation-duration:${AUTO_FINISH_MS}ms" aria-hidden="true"></i></div>`;
}
function cancelAutoFinish() { clearTimeout(autoTimer); autoTimer = null; ui.autoFinish = null; }
/** Editing a finished workout's values stops the save countdown and pulls the bar, without redrawing (keeps the cursor where it is). */
function defuseAutoFinish() { cancelAutoFinish(); globalThis.document?.querySelector?.(".finish-bar")?.remove(); }
/** Called after anything that can complete the last open exercise. Starts the short countdown when the whole workout is done or skipped. */
function autoFinishCheck() {
  const a = T().active;
  if (!a || a.noAutoFinish || ui.autoFinish?.id === a.id || !AF.workoutResolved(a)) return;
  cancelAutoFinish();
  ui.autoFinish = { id: a.id };
  autoTimer = setTimeout(runAutoFinish, AUTO_FINISH_MS);
  render();
}
function runAutoFinish() {
  const f = ui.autoFinish, a = T().active; cancelAutoFinish();
  if (!f || !a || a.id !== f.id || a.noAutoFinish || !AF.workoutResolved(a) || ui.sheet) return render(); // undone, cancelled or something else is open: leave it to the player
  actions.finishWorkout();
}
ui.autoFinishCheck = autoFinishCheck;
/** Undo (GUI idea 21): put an exercise back as it was, in the same workout. replace: swap it in at `ei`; else insert it there.
 *  Nothing happens if that workout was finished or discarded in the meantime. */
function putBack(a, ei, ex, replace) {
  const live = T().active; if (!live || live !== a || !ex) return;
  defuseAutoFinish();
  if (replace) { const i = live.exercises.findIndex(x => x.id === ex.id); live.exercises.splice(i >= 0 ? i : ei, i >= 0 ? 1 : 0, ex); }
  else live.exercises.splice(Math.min(ei, live.exercises.length), 0, ex);
  persist(); render();
}
/** The ⋯ menu entries every exercise card shares: Skip, Note, Move, Remove. */
function menuTail(e, ei) {
  const limitable = FL.canTrackFatigue(e);
  const imp = e.implement || PM.implementOf(e.baseName || e.name, T().customProgram);
  const missingW = PM.isFixedSize(imp) ? (e.sets || []).find(s => !s.completed && s.weight > 0)?.weight : null;
  const missingBtn = missingW ? `<button data-act="missingWeight" data-ei="${ei}" data-g="${esc(imp)}" data-w="${missingW}">Don't have ${disp(missingW)} ${unit()}?</button>` : "";
  return `${missingBtn}<button data-act="skipEx" data-ei="${ei}">Skip Exercise</button>${limitable ? `<button data-act="limitEx" data-ei="${ei}">What fatigued…</button>` : ""}<button data-act="moveEx" data-ei="${ei}" data-d="-1">Move Up</button><button data-act="moveEx" data-ei="${ei}" data-d="1">Move Down</button><button data-act="removeEx" data-ei="${ei}" class="danger">Remove Exercise</button>`;
}
/** Setup fields under an exercise's title: the box height (box work) and a short note, on every exercise. The note
 *  carries over from last time on its own (setup.mjs remembers it at save and restores it on a fresh card). */
function setupRow(e, ei, { hideBox = false } = {}) {
  const u = unit(), box = !hideBox && SU.boxKind(e) ? e.boxIn > 0 : false;
  const cm = u === "kg", unitWord = cm ? "cm" : "in";
  const boxHtml = box ? `<div class="setup-box" role="group" aria-label="Box height">${I("box")} <span class="setup-lab">Box height</span><button type="button" class="step" data-act="boxStep" data-ei="${ei}" data-d="-1" aria-label="Lower the box">−</button><input inputmode="decimal" value="${SU.boxDisplay(e.boxIn, u)}" data-change="setBox" data-ei="${ei}" aria-label="Box height in ${unitWord}"><b>${unitWord}</b><button type="button" class="step" data-act="boxStep" data-ei="${ei}" data-d="1" aria-label="Raise the box">+</button><small>${e.boxFrom === "last" ? "your last box" : e.boxFrom === "set" ? "your height (remembered)" : "suggested start"}</small></div>` : "";
  const noteHtml = `<label class="setup-note">${I("note")} <input type="text" maxlength="120" value="${esc(e.note || "")}" placeholder="${SU.isAssisted(e) ? "Note: which band, how it is set up (e.g. 200% length)" : "Note (setup, band, anything to remember)"}" data-change="setExNote" data-ei="${ei}" aria-label="Note for ${esc(e.name)}"></label>`;
  return `<div class="setup-row">${boxHtml}${noteHtml}</div>`;
}
/** The one control that finishes a set: − Log + on RIR for every exercise with reps (Daniel, 2026-12-24), on RPE 5–10 for
 *  work with no reps to count; holds and stretches by the clock just get Log, never a rating; once finished, a pill. */
/** The whole exercise's effort (cardio, intervals, conditioning): − RPE n +, 1 easy to 10 maximal. */
function effortStepper(e, ei) {
  const v = Number(e.effort) > 0 ? Math.round(Number(e.effort)) : EF.prescribedRpe(e), at = `data-ei="${ei}"`;
  return `<span class="effort-pick rir-step" role="group" aria-label="Effort for ${esc(e.name)}, 1 easy to 10 maximal"><button type="button" class="btn sm step" data-act="exEffortStep" ${at} data-d="-1" aria-label="Easier" ${v === 1 ? "disabled" : ""}>−</button><b>RPE ${v}</b><button type="button" class="btn sm step" data-act="exEffortStep" ${at} data-d="1" aria-label="Harder" ${v === 10 ? "disabled" : ""}>+</button></span>`;
}
function effortCell(s, ei, si, next, mini = false, rir = false, stretch = false, target = null, open = next, ex = null) {
  const at = `data-ei="${ei}" data-si="${si}"`, shown = EF.displayRating(s);
  if (s.completed) return `<button class="rpe-done" data-act="toggleSet" ${at} aria-label="Set ${si + 1} finished, ${shown.aria}. Tap to take it back" title="Tap to take this set back">${shown.text}</button>`;
  if (stretch) return `<button type="button" class="btn sm" data-act="toggleSet" ${at} aria-label="Finish set ${si + 1}">Log</button>`;
  if (rir) {
    const v = EF.startRir(s.rir, target), finish = (cls, text) => `<button type="button" class="btn sm ${cls}" data-act="finishRir" ${at} aria-label="Finish set ${si + 1} with ${v} rep${v === 1 ? "" : "s"} left">${text}</button>`;
    // The first set still to do in every exercise is open, so its number can be changed before it is logged, whichever
    // exercise the player starts with. The sets after it show one quiet button, so a long exercise stays short on a phone.
    if (!next && !open && !s.completedAt) return finish("rir-quick", "Log");
    return `<div class="rpe-pick rir-step ${next ? "next" : ""} ${mini ? "mini" : ""}" role="group" aria-label="Reps left in set ${si + 1}"><button type="button" class="btn sm step" data-act="setRirStep" ${at} data-d="-1" aria-label="One fewer rep left" ${v <= 0 ? "disabled" : ""}>−</button>${finish("primary rir-done", `Log · ${v} RIR`)}<button type="button" class="btn sm step" data-act="setRirStep" ${at} data-d="1" aria-label="One more rep left" ${v >= 5 ? "disabled" : ""}>+</button></div>`;
  }
  // Work with no reps to count (holds, timed drills, cardio sets) gets the same − Log + stepper, on RPE 5 to 10.
  const r = EF.startRpe(s.rpe, target, ex), done = (cls, text) => `<button type="button" class="btn sm ${cls}" data-act="finishRpe" ${at} aria-label="Finish set ${si + 1} at RPE ${r}, ${EF.RPE_EFFORT[r]}">${text}</button>`;
  if (!next && !open && !s.completedAt) return done("rir-quick", "Log");
  return `<div class="rpe-pick rir-step ${next ? "next" : ""} ${mini ? "mini" : ""}" role="group" aria-label="How hard set ${si + 1} was"><button type="button" class="btn sm step" data-act="setRpeStep" ${at} data-d="-1" aria-label="Easier" ${r <= 5 ? "disabled" : ""}>−</button>${done("primary rir-done", `Log · RPE ${r}`)}<button type="button" class="btn sm step" data-act="setRpeStep" ${at} data-d="1" aria-label="Harder" ${r >= 10 ? "disabled" : ""}>+</button></div>`;
}
/** One exercise on the workout screen. */
function exerciseCard(a, e, ei, { u, condensed, nextBox }) {
  const last = X.lastPerformance(e.key, T().sessions, undefined, { repMin: e.targetRepMin, repMax: e.targetRepMax })?.sets || [];
  const timed = e.tracking === "timed", rated = EF.isRated(e), assisted = SU.isAssisted(e), isWarm = /^(warm-?up|skill:)/i.test(e.name);
  const bandResisted = !assisted && !timed && PM.bandIsLoad(e, e.exerciseID ? ui.libraryById.get(e.exerciseID)?.equipment : null); // bands as the load: the number is tension, not bar weight
  const rehab = RH.isRehab(e.name), noLoad = (rehab || e.repDrill) && !timed && !bandResisted && !RH.usesWeight(e.name), shown = rehab ? e.name.slice(RH.PREFIX.length) : e.name; // rehab sets: reps or time, then Done; a band move also logs its tension
  const stretch = (rehab || e.kind === "mobility" || e.kind === "stability" || e.kind === "balance") && !EF.isRirExercise(e); // holds and stretches by the clock finish with Log, no rating; anything with reps rates RIR (Daniel, 2026-12-24) — pain still logs from below
  if (e.closed) {
    const n = e.sets.filter(x => x.completed).length;
    if (e.skipped) return `<section class="card ex closed skipped" id="excard-${e.id}"><div class="row-between"><div class="ex-closed-line"><b>${esc(e.name)}</b><small>Skipped${e.skipReason === "pain" ? " because of pain" : e.skipReason === "injury" ? " because of your injury" : e.skipReason === "conditions" ? " for how you feel today" : ""}. It is not counted. You can undo this.</small></div><button class="btn sm" data-act="reopenEx" data-ei="${ei}">Undo skip</button></div></section>`;
    const bits = [`${n} set${n === 1 ? "" : "s"} logged`, ...(CL.logsDistance(e) && CL.exerciseSummary(e, u) ? [esc(CL.exerciseSummary(e, u))] : []), ...(timed ? [] : n ? [e.sets.filter(x => x.completed).map(x => BA.isBoxSquatMove(e) && !x.weight ? `${x.reps} reps${(x.boxIn ?? e.boxIn) > 0 ? ` @${SU.boxDisplay(x.boxIn ?? e.boxIn, u)}${u === "kg" ? "cm" : "in"}` : ""}` : BA.isBodyweightSquat(e) && !x.weight ? `${x.reps} reps${x.angle != null ? ` @${x.angle}°` : ""}` : (assisted && x.assistLb ? `−${disp(x.assistLb)} ${u} tension` : !assisted && e.implement === "band" && x.weight ? `${disp(x.weight)} ${u} tension` : disp(x.weight)) + `×${x.reps}`).join(", ")] : []), ...(e.boxIn > 0 && !BA.isBoxSquatMove(e) ? [`${SU.boxDisplay(e.boxIn, u)} ${u === "kg" ? "cm" : "in"} box`] : []), ...(e.note ? [esc(e.note)] : [])];
    const inDepth = !!T().settings?.inDepthTraining && FL.canTrackFatigue(e);
    const fatText = FL.formatFatigueChip(e.fatigue, e.limiter);
    const fatPrompt = inDepth
      ? (fatText
        ? `<div class="row-wrap"><span class="chip hint chip-fatigue">${esc(fatText)}</span><button type="button" class="linkish" data-act="limitEx" data-ei="${ei}">Change</button></div>`
        : `<div class="row-wrap"><small class="caption">What fatigued${(() => { const rt = FL.exerciseRating(e); return rt ? ` (${rt.mode === "rir" ? `${rt.value} RIR` : `RPE ${rt.value}`})` : ""; })()}?</small>${FL.limiterOptions(e).slice(0, 5).map(o => `<button type="button" class="btn sm" data-act="quickLimiter" data-ei="${ei}" data-muscle="${esc(o.id)}">${esc(o.label)}</button>`).join("")}<button type="button" class="btn sm" data-act="limitEx" data-ei="${ei}">More…</button></div>`)
      : (fatText ? `<div class="row-wrap"><span class="chip hint chip-fatigue">${esc(fatText)}</span></div>` : "");
    return `<section class="card ex closed" id="excard-${e.id}"><div class="row-between"><div class="ex-closed-line"><b><span class="tag green">Done</span> ${esc(shown)}</b><small>${bits.join(" · ")}</small></div><button class="btn sm" data-act="reopenEx" data-ei="${ei}">Edit</button></div>${fatPrompt}</section>`;
  }
  if (e.kind === "metcon") return metconCard(e, ei);
  const howTo = `<button type="button" class="btn sm icon-sm" data-act="howTo" data-ei="${ei}" aria-label="How to ${esc(e.name)}" title="How To">?</button>`;
  if (condensed && (timed || e.repDrill) && e.sets.length === 1 && /^(warm-?up|skill):/i.test(e.name)) {
    const s0 = e.sets[0], count = timed ? `<input inputmode="text" placeholder="m:ss or h:mm:ss" value="${mmss(s0.durationSecs || 0)}" data-change="setTime" data-ei="${ei}" data-si="0" aria-label="Time">` : `<input inputmode="numeric" value="${s0.reps || ""}" placeholder="0" data-change="setReps" data-ei="${ei}" data-si="0" aria-label="Reps">`;
    return `<section class="card ex compact-warm ${s0.completed ? "warm-done" : ""}" id="excard-${e.id}">${deepCoaching() ? whyLine(whyText(e, T().active?.dayIndex ?? null)) : ""}<div class="compact-warm-row"><div class="ex-title-line"><button type="button" class="fold-btn" data-act="foldEx" data-ei="${ei}" aria-label="Collapse ${esc(e.name)}" title="Collapse">${I("chevdown", { cls: "ico-sm" })}</button><b>${esc(e.name)}</b></div><div class="compact-warm-right"><div class="sets timed inline-sets"><div class="setrow ${s0.completed ? "done" : ""}${!s0.completed && nextBox === `${ei}:0` ? " next" : ""}">${count}${effortCell(s0, ei, 0, nextBox === `${ei}:0`, true, EF.isRirExercise(e), stretch, e.targetRir, nextBox === `${ei}:0`, e)}</div></div>${WV.startButton(e, ei, true)}${howTo}<details class="menu"><summary aria-label="Exercise menu">${I("more")}</summary><div><button data-act="howTo" data-ei="${ei}">How To</button><button data-act="addSet" data-ei="${ei}">+ Add Set</button>${menuTail(e, ei)}</div></details></div></div></section>`;
  }
  const goal = EF.targetText(e), restText = e.restSec ? `rest ${e.restSec >= 120 ? e.restSec / 60 + " min" : e.restSec + "s"}` : "";
  const goalParts = goal ? goal.split(/\s*·\s*/).filter(Boolean) : [];
  const rirPart = goalParts.find(x => /\b(RIR|RPE)\b/i.test(x)) || "";
  const baseGoal = goalParts.filter(x => x !== rirPart).join(" · ");
  const targetChip = (baseGoal || restText) ? `<span class="chip hint chip-target">Target: ${[baseGoal, restText].filter(Boolean).join(" · ")}</span>` : "";
  const rirChip = rirPart ? `<span class="chip hint chip-rir">${esc(rirPart)}</span>` : "";
  const rangeTxt = e.targetRepMin ? (e.targetRepMax && e.targetRepMax !== e.targetRepMin ? `${e.targetRepMin}\u2013${e.targetRepMax} reps` : `${e.targetRepMin} reps`) : "";
  const rangeChip = rangeTxt && EF.isRirExercise(e) ? `<span class="chip chip-range">${esc(rangeTxt)}</span>` : "";
  const pauseChip = e.pause && !timed && !isWarm ? `<span class="chip hint chip-pause">Pause ${TP.pausePosition(e.baseName || e.name)}</span>` : ""; // names the spot: a bare "Pause" reads as pausing at the top
  const speedChip = speedChipHtml(e);
  const limitChip = (e.fatigue || e.limiter) && !timed && !isWarm ? `<span class="chip hint chip-fatigue">${esc(FL.formatFatigueChip(e.fatigue, e.limiter))}</span>` : "";
  const assistChip = assisted && e.sets.some(x => x.assistLb > 0) ? `<span class="chip hint chip-assist">${e.assistFrom === "less" ? `Try less help: −${disp(e.sets.find(x => x.assistLb)?.assistLb || 0)} ${u} tension (was −${disp(e.assistWas || 0)})` : e.assistFrom === "last" ? `Same help as last time: −${disp(e.sets.find(x => x.assistLb)?.assistLb || 0)} ${u} tension` : e.assistFrom === "set" ? `Your help: −${disp(e.sets.find(x => x.assistLb)?.assistLb || 0)} ${u} tension (remembered for next time)` : `Suggested help: −${disp(e.sets.find(x => x.assistLb)?.assistLb || 0)} ${u} tension (edit it)`}</span>` : "";
  const coachTone = note => /\b(pain|sore|headache|migraine|skipped today|clinician|stop)\b/i.test(note || "") ? "coach-pain" : /\b(adjusted|held working|eased|lighter|deload|heaviest|light day|strategic)\b/i.test(note || "") ? "coach-adj" : "coach-tip";
  const plates = !timed && !assisted && e.sets.at(-1)?.weight > 0 && onBarbell(e) ? plateHint(e.sets.at(-1).weight) : "";
  const tensionWord = `${u} tension`;
  // An angle column only where the angle changes the exercise: how steep the body is or how the bench is set (body-angle.mjs, 8.11.0).
  // A bodyweight move loaded with a weight lets the weight do that job, as since 7.93.8; bench work keeps its bench angle.
  const bwBoxOnly = !timed && !stretch && !assisted && !bandResisted && BA.isBoxSquatMove(e);
  const bwAngleOnly = !timed && !stretch && !assisted && !bandResisted && !bwBoxOnly && BA.isBodyweightSquat(e);
  const angled = !timed && !stretch && !bwBoxOnly && !bwAngleOnly && BA.angleMatters(e) && !(e.tracking === "bodyweight" && ["barbell", "dumbbell", "kettlebell", "machine", "cable"].includes(e.implement));
  const boxUnit = u === "kg" ? "cm" : "in";
  const boxCell = (s, si) => `<input inputmode="decimal" value="${(s.boxIn ?? e.boxIn) > 0 ? SU.boxDisplay(s.boxIn ?? e.boxIn, u) : ""}" placeholder="${boxUnit}" data-change="setSetBox" data-ei="${ei}" data-si="${si}" aria-label="Box height in ${boxUnit}">`;
  const angleSelect = (s, si) => `<select data-change="setAngle" data-ei="${ei}" data-si="${si}" aria-label="Incline angle in degrees"><option value=""${s.angle == null ? " selected" : ""}>—</option>${BA.angleOptions(s.angle).map(deg => `<option value="${deg}"${Number(s.angle) === deg ? " selected" : ""}>${deg === 0 ? "0° (flat)" : `${deg}°`}</option>`).join("")}</select>`;
  const swapBtn = !rehab ? `<button type="button" class="btn sm" data-act="swapActive" data-ei="${ei}" aria-label="Swap ${esc(e.name)}" title="Swap exercise">${I("swap", { cls: "ico-sm" })} Swap</button>` : "";
  const unitHead = assisted ? `−${u.toUpperCase()} TENSION` : bandResisted ? `${u.toUpperCase()} TENSION` : e.tracking === "bodyweight" ? "+" + u.toUpperCase() : u.toUpperCase();
  const weightCell = (s, si) => assisted
    ? `<span class="neg-wrap"><b class="neg" aria-hidden="true">−</b><input inputmode="decimal" value="${s.assistLb ? disp(s.assistLb) : ""}" placeholder="0" data-change="setAssist" data-ei="${ei}" data-si="${si}" aria-label="Band tension in ${u}, taken off your bodyweight"></span>`
    : WC.weightCellHtml(`<input inputmode="decimal" value="${s.weight ? disp(s.weight) : ""}" placeholder="0" data-change="setWeight" data-ei="${ei}" data-si="${si}" aria-label="${bandResisted ? `Band tension in ${u}` : "Weight"}">`, ei, si, u);
  const cardio = CL.logsDistance(e), du = CL.distUnit(u);
  const cardioLine = (cardio || (timed && (e.kind === "cardio" || e.kind === "intervals"))) ? CL.exerciseSummary(e, u) : "";
  const metric = cardio || (timed && e.kind === "intervals") ? CL.metricOf(e) : null;
  const metricHead = metric === "distance" ? du.toUpperCase() : metric === "steps" ? "STEPS" : metric === "calories" ? "KCAL" : metric === "hr" ? "BPM" : "";
  const metricInput = (s, si) => metric === "distance"
    ? `<input inputmode="decimal" value="${CL.distanceValue(s.distanceM, u)}" placeholder="0" data-change="setDistance" data-ei="${ei}" data-si="${si}" aria-label="Distance in ${du === "km" ? "kilometres" : "miles"} (optional)">`
    : metric === "steps" ? `<input inputmode="numeric" value="${s.steps || ""}" placeholder="0" data-change="setSteps" data-ei="${ei}" data-si="${si}" aria-label="Steps (optional)">`
    : metric === "calories" ? `<input inputmode="numeric" value="${s.calories || ""}" placeholder="0" data-change="setCalories" data-ei="${ei}" data-si="${si}" aria-label="Calories in kcal (optional)">`
    : `<input inputmode="numeric" value="${s.avgHr || ""}" placeholder="–" data-change="setHr" data-ei="${ei}" data-si="${si}" aria-label="Average heart rate in beats per minute (optional)">`;
  const prevText = prev => !prev ? "—" : noLoad ? plural(prev.reps, "rep") : bwBoxOnly ? `${plural(prev.reps, "rep")}${prev.boxIn > 0 ? ` @${SU.boxDisplay(prev.boxIn, u)}${boxUnit}` : ""}` : bwAngleOnly ? `${plural(prev.reps, "rep")}${prev.angle != null ? ` @${prev.angle}°` : ""}` : metric ? CL.prevLine(prev, u) : timed ? mmss(prev.durationSecs || 0) : `${assisted && prev.assistLb ? "−" + disp(prev.assistLb) + " " + tensionWord : bandResisted && prev.weight ? disp(prev.weight) + " " + tensionWord : disp(prev.weight)}×${prev.reps}${e.tracking === "bodyweight" && prev.angle != null ? ` @${prev.angle}°` : ""}`;
  return `<section class="card ex ${e.ramp ? "ramp" : ""}" id="excard-${e.id}">${deepCoaching() ? whyLine(whyText(e, T().active?.dayIndex ?? null)) : ""}<div class="row-between ex-head-row"><div class="ex-title-line"><button type="button" class="fold-btn" data-act="foldEx" data-ei="${ei}" aria-label="Collapse ${esc(e.name)}" title="Collapse">${I("chevdown", { cls: "ico-sm" })}</button><b>${esc(shown)}</b>${e.primaryMuscles.length ? `<small class="ex-muscles">${esc(e.primaryMuscles.join(", "))}</small>` : ""}${condensed ? targetChip + rangeChip + rirChip + pauseChip + limitChip + assistChip : ""}</div>
      <div class="ex-head-actions">${swapBtn}${howTo}<details class="menu"><summary aria-label="Exercise menu">${I("more")}</summary><div><button data-act="howTo" data-ei="${ei}">How To</button>${rehab ? "" : `<button data-act="repRange" data-ei="${ei}">Rep Range…</button>`}${menuTail(e, ei)}</div></details></div></div>
      <div class="ex-setup"><div class="ex-meta-row">${rehab ? "" : implChips(e, ei)}${rungChip(e)}${speedChip}${painChip(e)}${SD.sideHint(e.name) ? `<span class="chip hint side-hint">${I("flip")} ${esc(SD.sideHint(e.name))}</span>` : ""}${!condensed ? targetChip + rangeChip + rirChip + pauseChip + limitChip + assistChip : ""}${timed && (e.kind === "cardio" || e.kind === "intervals" || e.kind === "metcon") ? `${effortStepper(e, ei)}` : ""}${metric ? `<span class="effort-pick">Track <select data-change="setMetric" data-ei="${ei}" aria-label="Which variable to log">${CL.CARDIO_METRICS.filter(([v]) => v !== "distance" || cardio).map(([v, l]) => `<option value="${v}" ${metric === v ? "selected" : ""}>${l}</option>`).join("")}</select></span>` : ""}</div>${isWarm || timed || rehab ? "" : safetyBar(e, ei)}${rehab ? "" : setupRow(e, ei, { hideBox: bwBoxOnly })}</div>${e.coachNote ? `<p class="caption coach ${coachTone(e.coachNote)}">${esc(e.coachNote)}</p>` : ""}${e.bodyweightRamp && e.sets.some(x => x.label || x.cue) ? `<ol class="ramp-stages">${e.sets.map((x, si) => `<li><b>${si + 1}. ${esc(x.label || `Stage ${si + 1}`)}${x.assistLb > 0 ? ` (−${disp(x.assistLb)} ${u} help)` : x.weight > 0 ? ` (+${disp(x.weight)} ${u})` : ""}</b>${x.cue ? `<small>${esc(x.cue)}</small>` : ""}</li>`).join("")}</ol>` : ""}
      ${WV.startButton(e, ei)}
      <div class="sets ${timed || noLoad ? "timed" : "rated"}${metric ? " cardio" : ""}${angled ? " angled" : ""}"><div class="sethead"><span>SET</span><span>PREVIOUS</span>${metric ? `<span>TIME</span><span>${metricHead}</span>` : timed ? "<span>TIME</span>" : noLoad ? "<span>REPS</span>" : bwBoxOnly ? `<span>BOX ${boxUnit.toUpperCase()}</span><span>REPS</span>` : bwAngleOnly ? `<span>ANGLE°</span><span>REPS</span>` : `<span>${unitHead}</span><span>REPS</span>${angled ? "<span>ANGLE°</span>" : ""}`}<span class="done-col ${EF.isRirExercise(e) ? "col-rir" : rated && !stretch ? "col-rpe" : "col-done"}">${EF.isRirExercise(e) ? "RIR" : rated && !stretch ? "RPE" : "DONE"}</span><span></span></div>
      ${e.sets.map((s, si) => { const isNext = nextBox === `${ei}:${si}`, isOpen = si === e.sets.findIndex(x => !x.completed); return `<div class="setrow ${s.completed ? "done" : ""}${isNext ? " next" : ""}"><span>${si + 1}</span><button class="prev" data-act="usePrev" data-ei="${ei}" data-si="${si}">${prevText(last[si])}</button>
        ${timed ? `<input inputmode="text" placeholder="m:ss or h:mm:ss" value="${mmss(s.durationSecs || 0)}" data-change="setTime" data-ei="${ei}" data-si="${si}" aria-label="Time">${metric ? metricInput(s, si) : ""}`
        : `${bwBoxOnly ? boxCell(s, si) : bwAngleOnly ? angleSelect(s, si) : noLoad ? "" : weightCell(s, si)}<div class="rep-step" role="group" aria-label="Reps for set ${si + 1}"><button type="button" class="btn sm step" data-act="repStep" data-ei="${ei}" data-si="${si}" data-d="-1" aria-label="One fewer rep" ${(Number(s.reps) || 0) <= 0 ? "disabled" : ""}>−</button><input inputmode="numeric" value="${s.reps || ""}" placeholder="0" data-change="setReps" data-ei="${ei}" data-si="${si}" aria-label="Reps"><button type="button" class="btn sm step" data-act="repStep" data-ei="${ei}" data-si="${si}" data-d="1" aria-label="One more rep" ${(Number(s.reps) || 0) >= 100 ? "disabled" : ""}>+</button></div>${angled ? angleSelect(s, si) : ""}`}
        ${effortCell(s, ei, si, isNext, e.ramp || isWarm && !/^skill:/i.test(e.name), EF.isRirExercise(e), stretch, e.targetRir, isNext || isOpen, e)}<button class="del" data-act="deleteSet" data-ei="${ei}" data-si="${si}" aria-label="Delete set">${I("close", { cls: "ico-sm" })}</button></div>`; }).join("")}</div>
      ${metric ? `<p class="caption cardio-pace" id="cardio-pace-${ei}" aria-live="polite">${esc(cardioLine || `Log time plus ${CL.metricLabel(metric).toLowerCase()} — that one variable is what future programming reads.`)}</p>` : ""}
      ${!condensed ? plates : ""}
      <div class="ex-foot"><button class="btn sm" data-act="addSet" data-ei="${ei}">+ Add Set</button><button class="btn sm pain-btn" data-act="logPain" data-ei="${ei}" aria-label="Log pain on ${esc(e.name)}">${I("bandage")} Log pain</button><button class="btn sm ex-done${e.sets.length > 0 && e.sets.every(s => s.completed) ? " ready" : ""}" data-act="foldEx" data-ei="${ei}" ${e.sets.length > 0 && e.sets.every(s => s.completed) ? "" : "disabled"} title="Fold this exercise away">Done</button>${condensed ? plates : ""}</div></section>`;
}
/** Every band move carries a tension: the one logged last time, else a light starting figure (program-model.mjs bandTension). Warm-ups, practice sets and rehab moves included. */
function withTension(ex, sets) {
  const t = T(), reps = ex.targetRepMin || sets.find(x => x.reps > 0)?.reps || 10, known = sets.find(x => x.weight > 0)?.weight;
  const easy = ex.kind === "warmup" || ex.kind === "rehab" || /^(warm-?up|rehab)\s*:/i.test(ex.name);
  const w = known || PM.bandTension(ex.baseName || ex.name, t.profile, t.customProgram?.answers || t.programming, { reps, rir: ex.targetRir ?? 2, unit: unit(), easy });
  if (!known && !easy) ex.coachNote ||= "A band tension to start with. Adjust it after the first set and log the tension printed on the band you use.";
  return sets.map(x => ({ ...x, weight: x.weight || w, reps: x.reps || reps }));
}
/** Fill empty weights with a best estimate from the profile (no history yet). Reps default to 8 with 2 in reserve. */
function withEstimates(ex, sets) {
  if (ex.tracking !== "timed" && !SU.isAssisted(ex) && PM.bandIsLoad(ex, ex.exerciseID ? ui.libraryById.get(ex.exerciseID)?.equipment : null)) return withTension(ex, sets);
  if (ex.tracking !== "weighted" || sets.some(x => x.weight > 0) || ["warmup", "mobility", "power", "stability", "rehab"].includes(ex.kind) || /^warm-?up/i.test(ex.name)) return sets;
  const t = T(), eq = ex.exerciseID ? ui.libraryById.get(ex.exerciseID)?.equipment : null;
  const imp = { barbell: "barbell", "e-z curl bar": "barbell", dumbbell: "dumbbell", kettlebells: "kettlebell", cable: "cable", machine: "machine", bands: "band", "body only": "bodyweight" }[eq] || null;
  if (ex.exerciseID && !["barbell", "dumbbell", "kettlebell", "cable", "machine"].includes(imp)) return sets; // no idea what it is loaded with: no guess
  const reps = ex.targetRepMin || 8, w = PM.estimateLoad(ex.name, t.profile, t.customProgram?.answers, reps, 2, unit(), imp);
  if (!w) return sets;
  ex.coachNote ||= `Estimated for ${reps} reps. Adjust it after the first set.`;
  return sets.map(x => ({ ...x, weight: w, reps: x.reps || reps }));
}
/** Plate math only makes sense for barbell lifts (not dumbbells, kettlebells or machines). */
function onBarbell(e) {
  const eq = e.exerciseID ? ui.libraryById.get(e.exerciseID)?.equipment : null;
  if (eq) return eq === "barbell";
  return !/dumbbell|goblet|kettlebell|machine|cable|band|landmine|trap bar|leg press|chest-supported|one-arm/i.test(e.name) && /barbell|bench press|squat|deadlift|overhead press|hip thrust|row/i.test(e.name);
}
function plateHint(lb) {
  const u = unit(), bar = u === "kg" ? 20 : 45, r = X.plateMath(disp(lb), bar, u);
  if (r.underBar) return `<p class="caption">Lighter than the bar.</p>`;
  return `<p class="caption">${disp(lb)} ${u}: ${r.plates.length ? r.plates.join(" + ") + " per side" : "Empty bar."}${r.exact ? "" : " (inexact)"}</p>`;
}
const mmss = s => X.clockText(s);
/** After a cardio set's time, distance or heart rate changes, rewrite the pace line under it without a full redraw (keeps the cursor where it is). */
function paceRefresh(el, e) {
  if (!CL.logsDistance(e)) return;
  const p = typeof document !== "undefined" && document.getElementById(`cardio-pace-${el.dataset.ei}`);
  if (p) p.textContent = CL.exerciseSummary(e, unit()) || "Add distance for pace, and your average heart rate if you track it. Both are optional.";
}
const elapsed = t => mmss(Math.floor((Date.now() - t) / 1000));
setInterval(() => { const a = T().active; if (!a) return; const clock = elapsed(a.startedAt); const el = document.getElementById("elapsed"); if (el) el.textContent = clock; const rel = document.getElementById("resumeElapsed"); if (rel) rel.textContent = clock; }, 1000)?.unref?.();
// ---- Rest timers (rules in rest-timer.mjs): 3-2-1 ding-ding-dong ends a set rest; three rising beeps end the break before the next exercise. ----
/** The sound, buzz and pop-up for the end of a rest ("set" or "exercise"), following the Settings switches. */
export function ringRest(kind, text, { counted = false } = {}) {
  const s = T().settings, al = RT.alertFor(kind);
  NV.haptic(al.vibrate, s); // respects the Vibration setting; iPhone has no vibrate, see native.mjs
  if (soundIsOn(s)) playTones(kind === "set" && counted ? RT.REST_DONE_TONE : al.tones, s);
  if (text) note(text);
}
function stopRest() { clearInterval(ui.restTimer); ui.rest = null; NV.cancelAlert("rest"); }
ui.stopRest = stopRest; // the exercise timer clears a running rest when it starts (views-work.mjs)
function tickRest() {
  const r = ui.rest;
  if (!r?.endsAt) return clearInterval(ui.restTimer);
  const left = Math.max(0, Math.ceil((r.endsAt - Date.now()) / 1000));
  if (left !== r.left) {
    r.left = left;
    const el = document.getElementById("restLeft"); if (el) el.textContent = left;
    if (r.kind === "set" && (left === 2 || left === 1) && !r.ticks?.has(left) && soundIsOn(T().settings)) {
      (r.ticks ||= new Set()).add(left);
      playTones(RT.REST_TICK_TONE, T().settings);
    }
  }
  if (left > 0) return;
  const counted = !!(r.ticks?.has(2) && r.ticks?.has(1));
  stopRest(); ringRest(r.kind, r.over, { counted }); render();
}
function startRest(d) {
  clearInterval(ui.restTimer);
  const lab = RT.labelFor(d);
  if (d.kind === "superset") { ui.rest = { kind: "superset", label: lab.running }; return; }
  ui.rest = { kind: d.kind, left: d.secs, endsAt: Date.now() + d.secs * 1000, label: lab.running, over: lab.over };
  NV.scheduleAlert("rest", { endsAt: ui.rest.endsAt, title: d.kind === "exercise" ? "Rest before next exercise" : "Rest", done: lab.over || "Rest is over." }); // shown only if the app is in the background (native.mjs)
  ui.restTimer = setInterval(tickRest, 500);
}
// A phone that slept mid-rest catches up the moment the app is shown again.
globalThis.document?.addEventListener?.("visibilitychange", () => { if (!document.hidden && ui.rest?.endsAt) tickRest(); });
/** After a set is ticked on exercise `ei`: starts the right timer (or none). Rules: rest-timer.mjs. */
function afterSetRest(a, ei, quiet = false) {
  stopRest(); audioCtx(T().settings);
  const s = T().settings;
  if (!s.autoRest) { if (!quiet) note("Done. Rest timers are off in Settings."); return; }
  const d = RT.afterSet(a.exercises, ei, { restSeconds: s.restSeconds, exerciseRestSeconds: s.exerciseRestSeconds ?? 60 });
  if (d.kind !== "none") return startRest(d);
  if (d.reason === "last" && !a.noAutoFinish && AF.workoutResolved(a)) return; // the "finishing your workout" bar says it
  const text = RT.noteFor(d); if (text && (!quiet || d.reason === "last")) note(text); // no timer: say why (an XP pop-up already showing wins, except for "that was the last exercise")
}
// A Tabata logs all its rounds at once; this starts the break before the next exercise (views-tabata.mjs calls it).
ui.afterTabata = (a, ei) => { afterSetRest(a, ei, true); autoFinishCheck(); };
/** After a set is ticked, bring the next box on screen when it sits in another exercise: the superset partner, or the
 *  exercise below once this one is done. The page never moves up to an exercise that was left undone (rest-timer.mjs nextStop). */
/** Picking RPE keeps the row under the finger: measure it now and put it back after every redraw in the next moment
 *  (the set finishing, the rest timer starting and the auto-finish check can each redraw). */
const HOLD_MS = 800;
function holdRow(selectors) {
  if (typeof document === "undefined") return;
  const anchor = SA.anchorOf(document, selectors);
  ui.holdRow = anchor ? { anchor, until: Date.now() + HOLD_MS } : null;
}
onAfterRender(() => {
  const h = ui.holdRow; if (!h) return;
  if (Date.now() > h.until) { ui.holdRow = null; return; }
  SA.holdAnchor(document, window, h.anchor);
});
function scrollToNextBox(a, ei) {
  const ni = RT.nextStop(a.exercises, ei); if (ni == null || ni === ei) return;
  const card = document.getElementById(`excard-${a.exercises[ni]?.id}`);
  if (!card) return;
  try { card.scrollIntoView({ behavior: globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ? "auto" : "smooth", block: "start" }); } catch {}
}
const resumeOpen = x => x && !x.skipped && x.kind !== "metcon" && (x.sets || []).some(s => !s.completed);
/** Which exercise to show when coming back: the one last worked, or the first
 *  with sets still open when that one is finished. -1 when nothing is open. */
/**
 * The card the player last ticked a set on. It is saved with the workout (by exercise id, so added ramp-up cards do not shift
 * it), which makes a reload land in the same place as a tab switch. A workout saved without it uses the last card with a
 * ticked working set.
 */
export function workAtOf(a) {
  if (!a) return null;
  if (ui.workAt?.at === a.startedAt) return ui.workAt;
  const list = a.exercises || [], saved = a.workAtId ? list.findIndex(e => e.id === a.workAtId) : -1;
  const ei = saved >= 0 ? saved : list.findLastIndex(e => !e.ramp && e.kind !== "warmup" && (e.sets || []).some(x => x.completed));
  return ei >= 0 ? { at: a.startedAt, ei } : null;
}
export function resumeIndex(exercises, workAt, startedAt) {
  if (workAt?.at === startedAt) {
    const at = RT.nextStop(exercises, workAt.ei);
    if (at != null && resumeOpen(exercises[at])) return at;
  }
  return (exercises || []).findIndex(resumeOpen);
}
/** Coming back to a live workout (another tab, the Resume button): put the
 *  screen where the player was — the exercise last worked, or the first one
 *  with sets still open when that one is finished. */
export function resumeScroll() {
  const a = T().active;
  if (!a || typeof document === "undefined") return;
  const idx = resumeIndex(a.exercises, workAtOf(a), a.startedAt);
  if (idx < 0) return;
  const card = document.getElementById(`excard-${a.exercises[idx]?.id}`);
  if (!card) return;
  try { card.scrollIntoView({ behavior: globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ? "auto" : "smooth", block: "start" }); } catch {}
}
/** The next box to tap: it follows the exercise last worked on, and otherwise is the first set not yet ticked in the
 *  first unfinished exercise (folded cards still count). */
function nextTick(a) {
  const here = workAtOf(a), at = here ? RT.nextStop(a.exercises, here.ei) : null;
  if (at != null) { const si = a.exercises[at].sets.findIndex(s => !s.completed); if (si >= 0) return `${at}:${si}`; }
  for (let i = 0; i < a.exercises.length; i++) {
    const x = a.exercises[i]; if (x.skipped || x.kind === "metcon") continue;
    const si = x.sets.findIndex(s => !s.completed); if (si >= 0) return `${i}:${si}`;
  }
  return "";
}
/** A hint above the first set of a workout (first few workouts only) saying what the ✓ box does. */
function checkHint(done, rated = true) {
  if (done || T().settings.hintCheck === false || T().sessions.length >= 5) return "";
  return `<section class="card tip" role="note"><span>${I("chevup")} <b>Finished a set? Tap Log.</b>${rated ? " Use − and + if you had fewer or more reps left." : ""}</span><button class="btn sm" data-act="hideCheckHint">Got it</button></section>`;
}
/** The rest timer and the exercise timer stack in one sticky strip, so they never cover each other. */
function timerBars() {
  const bars = restBar() + WV.workBar();
  return bars ? `<div class="timer-bars">${bars}</div>` : "";
}
function restBar() {
  const r = ui.rest; if (!r) return "";
  if (r.kind === "superset") return `<div class="restbar superset" role="status"><span>${I("swap")} ${esc(r.label)}</span><button class="btn sm" data-act="rest" data-d="0">OK</button></div>`;
  return `<div class="restbar ${r.kind === "exercise" ? "between" : ""}" role="timer"><b id="restLeft">${r.left}</b>s <span>${I(r.kind === "exercise" ? "arrow" : "stopwatch")} ${esc(r.label)}</span><span class="rest-btns"><button class="btn sm" data-act="rest" data-d="-15">−15</button><button class="btn sm" data-act="rest" data-d="15">+15</button><button class="btn sm" data-act="rest" data-d="0">Skip</button></span></div>`;
}
/** Safety gear bar: chips for what's on, "+ Safety gear" opens a quick pick list. Pre-filled from last time for this lift. */
function safetyBar(e, ei) {
  if (!Array.isArray(e.safety)) e.safety = SG.rememberedSafety(T().sessions, e);
  const p = T().customProgram, notes = SG.safetyNotes(e, e.safety, { implement: e.implement, flags: PG.injuryFlags(e.baseName || e.name), injuries: p?.answers?.injuries || [] });
  const open = ui.safetyOpen === e.id;
  return `<div class="safety"><div class="safety-bar" role="group" aria-label="Safety gear">${e.safety.map(id => `<button class="schip on" data-act="safetyToggle" data-ei="${ei}" data-id="${id}" aria-label="Remove ${esc(SG.safetyLabel(id))}">${SG.SAFETY_ITEMS.find(s => s[0] === id)?.[2] || ""} ${esc(SG.safetyLabel(id))} ${I("close")}</button>`).join("")}
    <button class="schip add" data-act="safetyOpen" data-ei="${ei}" aria-expanded="${open}">${e.safety.length ? "+" : "+ Safety gear"}</button></div>
    ${open ? `<div class="safety-pick">${SG.SAFETY_ITEMS.map(([id, label, icon]) => `<button class="schip ${e.safety.includes(id) ? "on" : ""}" data-act="safetyToggle" data-ei="${ei}" data-id="${id}" aria-pressed="${e.safety.includes(id)}">${icon} ${esc(label)}</button>`).join("")}<button class="btn sm" data-act="safetyOpen" data-ei="${ei}">Done</button></div>` : ""}
    ${notes.map(n => `<p class="caption safety-note">${I("warning")} ${esc(n)}</p>`).join("")}</div>`;
}
/** Today's active pre-workout check-in (from open workout or earlier today) for swap safety filtering. */
const activePre = () => T().active?.pre || CK.dayCheckin(T())?.pre || null;
/** Program-level swap from inside the workout (same rules as the Program page; changes the program and this workout). */
function progSwaps(e) {
  const t = T(), p = t.customProgram, at = p && e.baseName && e.planned ? PM.findLift(p, e.baseName, t.active?.dayIndex ?? null) : null;
  const pre = activePre();
  return at ? PM.swapOptions(p, at[0], at[1]).filter(n => CK.headSafeMove(n, pre)) : [];
}
/** Easier and harder rungs for a move of the generated program (ladders.mjs): { root, down, up } or null. */
function rungSteps(e) {
  const t = T(), p = t.customProgram, at = p && e?.baseName && e.planned && !e.swappedFrom ? PM.findLift(p, e.baseName, t.active?.dayIndex ?? null) : null;
  if (!at) return null;
  const pre = activePre();
  const root = PM.ladderRoot(p.days[at[0]].items[at[1]]), ok = n => PM.rungOk(p, n) && CK.headSafeMove(n, pre);
  const down = LD.nextRung(e.baseName, -1, { root, ok }), up = LD.nextRung(e.baseName, 1, { root, ok });
  return down || up ? { root, down, up } : null;
}
function rungMenu(e, ei) {
  const r = rungSteps(e); if (!r) return "";
  const b = (to, word) => to ? `<button data-act="stepRung" data-ei="${ei}" data-name="${esc(to)}">${word}: ${esc(to)}</button>` : "";
  return b(r.down, "Easier") + b(r.up, "Harder");
}
/** On a stepped-down rung: says which move it is building back to. */
function rungChip(e) {
  const r = rungSteps(e);
  return r && LD.isEasier(e.baseName, r.root) ? `<span class="chip hint rung-chip">${I("stairs")} Building back to ${esc(r.root)}</span>` : "";
}
/** Quick implement swap on the workout card: "Barbell / Dumbbell / Kettlebell" for the same exercise. */
function implChips(e, ei) {
  const p = T().customProgram, imps = e.baseName && p ? PM.implementsFor(e.baseName, p) : [];
  return imps.length > 1 ? `<div class="impl-chips" role="group" aria-label="Implement">${imps.map(g => `<button class="ichip ${g === e.implement ? "on" : ""}" data-act="activeImpl" data-ei="${ei}" data-g="${g}" aria-pressed="${g === e.implement}">${esc(PM.IMPLEMENT_CHIP[g] || g)}</button>`).join("")}</div>` : "";
}
/** Engine-approved swaps for an exercise of the generated program (same rules as the Program page). */
function activeSwaps(e) {
  const p = T().customProgram, inWorkout = (T().active?.exercises || []).map(x => x.name), pre = activePre();
  const inBase = (T().active?.exercises || []).map(x => x.baseName).filter(Boolean);
  const fromProgram = p ? PM.substituteOptions(p, e.baseName || e.name, [...inWorkout, ...inBase]) : [];
  // Power movements (clean and jerk, snatch, strongman events): the other implements for the same job, in a straight list.
  const variants = VR.variantOptions(e.baseName || e.name, { gear: p?.config ? PM.ownedGear(p) : null, injuries: p?.answers?.injuries || [], exclude: [...inWorkout, ...inBase] });
  if (variants.length || fromProgram.length) return [...new Set([...variants, ...fromProgram])].filter(n => CK.headSafeMove(n, pre));
  // Not one of the engine's lifts (added from the library): same primary muscle, equipment the player has, other equipment first.
  const lib = ui.library || [], me = e.exerciseID ? ui.libraryById.get(e.exerciseID) : lib.find(x => x.name === e.name);
  const muscle = me?.primary?.[0] || e.primaryMuscles?.[0]; if (!muscle) return [];
  const owned = new Set(p?.config ? PM.ownedGear(p) : ["barbell", "dumbbell", "kettlebell", "cable", "machine", "pullupBar", "bandHandle", "bandLoop", "bodyweight"]);
  const LIB_GEAR = { barbell: "barbell", "e-z curl bar": "barbell", dumbbell: "dumbbell", kettlebells: "kettlebell", cable: "cable", machine: "machine", bands: "bandHandle", "body only": "bodyweight" };
  return lib.filter(x => x.primary?.[0] === muscle && x.name !== e.name && !inWorkout.includes(x.name) && owned.has(LIB_GEAR[x.equipment]) && ["strength", "powerlifting"].includes(x.category) && CK.headSafeMove(x.name, pre))
    .sort((a, b) => (a.equipment === me?.equipment) - (b.equipment === me?.equipment)).slice(0, 12).map(x => x.name);
}
/** Sets one set's weight. Going up or down, the sets after it (same exercise, not yet ticked) follow, so one edit is enough.
 *  Ramp-up sets are the exception: each step has its own weight, so one edit must not flatten the ramp. Returns how many followed. */
function applyWeight(e, s, si, w) {
  s.weight = w; s.tweaked = true;
  const later = w > 0 && !e.ramp ? e.sets.filter((x, j) => j > si && !x.completed && x.weight !== w) : [];
  later.forEach(x => { x.weight = w; x.tweaked = true; });
  return later.length;
}
function exSet(el) { const a = T().active; const e = a.exercises[Number(el.dataset.ei)]; return [a, e, e.sets[Number(el.dataset.si)]]; }

/** The Session Complete ding: an estimated-max record, or a game-rules PR the sheet names. */
export const sessionEarnedPR = (records, res) => (records?.length || 0) > 0 || Number(res?.prs) > 0;
function finishSession(a) {
  const t = T(); cancelAutoFinish();
  // planned + the rep range it was planned to: micro-cycle.mjs compares the next week against these (completed sets only are kept).
  const exercises = a.exercises.map(e => ({ ...e, plannedSets: Math.max(e.sets0 ?? 0, e.sets.length), targetRepMin: e.targetRepMin ?? null, targetRepMax: e.targetRepMax ?? null,
    sets: e.sets.filter(s => s.completed) })).filter(e => e.sets.length);
  const lastAt = Math.max(...exercises.flatMap(e => e.sets.map(s => s.completedAt || a.startedAt)));
  // XP is paid on duration, so a typed-in hike counts its logged time even when it was never timed live.
  const duration = Math.min(6 * 3600, Math.max(60, Math.round((lastAt - a.startedAt) / 1000) + 60, X.loggedSeconds(exercises)));
  for (const e of a.exercises) rememberSetup(e); // the box height, the help and the note to start from next time (setup.mjs)
  BW.rememberBodyweight(t, { exercises: a.exercises }); // remembered estimated bodyweight and warm-up sets completed per bodyweight move
  const skipped = a.exercises.filter(e => e.skipped).map(e => e.name);
  const plan = CAL.planCounts(a.exercises); // how much of the plan was done, so the calendar can tell "partly done" from "done" (calendar.mjs)
  const session = { id: a.id, date: new Date(a.startedAt).toISOString(), programName: a.programName || a.name, dayIndex: Number.isInteger(a.dayIndex) ? a.dayIndex : null, ...(Number.isInteger(a.rollDay) ? { rollDay: a.rollDay } : {}), ...(a.deload ? { deload: true } : {}), ...(plan ? { plan } : {}), ...(a.continues ? { continues: a.continues } : {}), ...(skipped.length ? { skipped } : {}), exercises, duration, completed: true, clientRev: 1, updatedAt: new Date().toISOString() };
  const checkin = CK.normalizeCheckin({ pre: a.pre, post: a.post }); // the answers to the quick questions before and after (checkins.mjs)
  if (checkin) session.checkin = checkin;
  const records = PGX.sessionRecords(session, t.sessions); // which lifts set a record, named on the Session Complete sheet (progress.mjs)
  t.sessions.push(session); // before applySession so lifetime-quest set/week counts include it
  const res = L.applySession(store, cur().id, session);
  session.xpEarned = res.xpGained || 0;
  if (t.customProgram) { // the program learns from what was added, skipped and substituted (engine-approved only)
    const lr = LN.learnFromWorkout(t.customProgram, a, t.prefs);
    t.prefs = lr.prefs; res.learned = [...(lr.notes || [])];
    if (lr.program !== t.customProgram) { const keep = t.schedule.map(w => w.id); t.customProgram = lr.program; t.schedule = PG.toSchedule(lr.program).map((w, i) => ({ ...w, id: keep[i] || w.id })); }
  }
  t.active = null; ui.rest = null; NV.cancelAlert("rest"); // the finish celebration buzzes on its own (joy.mjs)
  PM.refreshPainExpiry(t, Date.now()); // a lift just set aside as too hard: the program is built around it before the next workout shows
  const fatNotes = PM.refreshFatigue(t, Date.now());
  if (fatNotes.length) {
    res.learned = [...(res.learned || []), ...fatNotes];
    if (t.customProgram) { const keep = t.schedule.map(w => w.id); t.schedule = PG.toSchedule(t.customProgram).map((w, i) => ({ ...w, id: keep[i] || w.id })); }
  }
  // A manual workout finishes a day only if its contents cover it (manual-credit.mjs).
  if (ui.library?.length) MC.settle(t, creditCtx());
  const credit = ui.library?.length ? MC.todayCredit(t, creditCtx()) : null;
  const next = AF.nextWorkout(t, session, Date.now(), new Set((credit?.entries || []).filter(e => e.done).map(e => e.idx))); // the Workouts page now shows the workout that comes next
  // Partly done: the Workouts page stays on this workout, where "Finish the Rest" is, instead of moving to the next one.
  const rootId = a.continues || a.id;
  const stand = CAL.workStatus(t.sessions.filter(x => x === session || (session.continues && (x.id === session.continues || x.continues === session.continues))));
  const partly = stand?.status === CAL.STATUS.partly && !MC.isManual(session);
  if (partly) {
    const draft = CAL.snapshotPartialDraft(a.exercises);
    if (draft) { session.partialDraft = draft; (t.partialDrafts ||= {})[rootId] = draft; }
  } else if (a.continues && t.partialDrafts) {
    delete t.partialDrafts[a.continues];
  }
  const ownIdx = partly ? t.schedule.findIndex(w => RL.sameWorkout(w.workoutType, session.programName) && (!Number.isInteger(session.dayIndex) || !Number.isInteger(w.dayIndex) || w.dayIndex === session.dayIndex)) : -1;
  const nextPage = ownIdx >= 0 ? RL.groupIndexOf(schedulePages(t), ownIdx) : next ? RL.groupIndexOf(schedulePages(t), next.index) : -1; // pages are days now: the day that holds the next workout
  ui.browseIdx = nextPage >= 0 ? nextPage : null;
  ui.browseCycle = null; // the next cycle's Day 1 after the last day of a cycle (rolling.mjs defaultCycle)
  if (ownIdx >= 0) ui.browseCycle = 0; // partly done: this cycle, this day
  persist();
  saveAnswersToAccount({ edited: false, reason: "workouts" });
  syncSocialProfile();
  const nextWhen = next?.opensAt ? `, after your rest day${next.restDays > 1 ? "s" : ""}, on ${new Date(next.opensAt).toLocaleDateString(undefined, { weekday: "long" })}` : "";
  res.records = records;
  openSheet("summary", { session, res, next: next && !partly ? `${next.label}${nextWhen}` : "", stand: partly || session.continues ? { ...stand, canFinish: ownIdx >= 0 } : null, credit: MC.isManual(session) ? credit : null });
  if (sessionEarnedPR(records, res) && soundIsOn(T().settings)) playTones(PR_FANFARE, T().settings); // a fanfare for every session with a PR, over the music, off when timer sounds are off
}

/** Skip an exercise (or what is left of it) and stop anything running for it. */
function skipExercise(a, e, reason) {
  if (a.workTimer?.id === e.id) ui.stopWork?.();
  if (e.sets.some(s => s.completed)) e.sets = e.sets.filter(s => s.completed); // keep what was done, drop the rest
  else { e.skipped = true; e.skipReason = reason; }
  e.closed = true;
}
const rememberSetup = e => { const t = T(); t.setupMemory = SU.remember(t.setupMemory || {}, e); };
/**
 * Puts `ex` where exercise `i` is. Sets already finished stay with the exercise they were done on: it closes with them, and `ex` follows
 * it with only the sets still to do. (They used to move to the new lift, or vanish, which also skewed next week's weights.)
 */
function replaceExercise(a, i, ex) {
  const old = a.exercises[i], done = old.sets.filter(s => s.completed);
  if (!done.length) { a.exercises[i] = ex; return ex; }
  const left = Math.max(1, (old.sets0 ?? old.sets.length) - done.length);
  Object.assign(old, { sets: done, sets0: done.length, closed: true });
  while (ex.sets.length > left) ex.sets.pop();
  ex.sets0 = ex.sets.length;
  a.exercises.splice(i + 1, 0, ex);
  return ex;
}
/** The same exercise built again with another movement (used by Find Substitute and by pain): the sets are prescribed afresh and the plan counts stay. */
function swapInto(a, i, name) {
  const old = a.exercises[i], base = name, p = T().customProgram, isLift = p && PM.implementsFor(base, p).length, imp = isLift ? PM.implementOf(base, p) : null;
  // The range before compensation started: swapping back to the lift you came from restores it instead of compounding.
  const repBase = old.repBase || { min: old.targetRepMin, max: old.targetRepMax }, isBack = !!old.swappedFrom && base === old.swappedFrom;
  const ex = makeExercise({ name: isLift ? PM.displayName(base, imp) : base, kind: old.kind, sets: old.targetSets, repMin: isBack ? repBase.min : old.targetRepMin, repMax: isBack ? repBase.max : old.targetRepMax });
  Object.assign(ex, { targetRir: old.targetRir, restSec: old.restSec, superset: old.superset, restOverride: old.restOverride, baseSets: old.baseSets, swappedFrom: isBack ? undefined : (old.swappedFrom || old.baseName || old.name), repBase: isBack ? undefined : repBase, planned: old.planned }, isLift ? { baseName: base, implement: imp } : {});
  const rx = isBack
    ? PM.prescribeSets(ex, T().customProgram, PM.mesoPosition(T()), { sessions: T().sessions, profile: T().profile, unit: unit(), pain: L.painRestrictions(store, cur().id) })
    : PM.prescribeSwap(ex, old, T().customProgram, PM.mesoPosition(T()), { sessions: T().sessions, profile: T().profile, unit: unit(), pain: L.painRestrictions(store, cur().id) });
  ex.sets = rx.sets; ex.coachNote = rx.note; ex.sets0 = old.sets0 ?? ex.sets.length;
  SU.applySetup(ex, T().setupMemory, setupCtx(ex));
  return replaceExercise(a, i, ex);
}
/** Pain logged on exercise `ei` with "stop this exercise here": the sets done stay, the rest of it is left out, nothing else changes. Returns the sentence to show. */
actions.painStopHere = ei => {
  const a = T().active, e = a?.exercises?.[ei]; if (!e) return "";
  const done = e.sets.filter(x => x.completed).length;
  skipExercise(a, e, "pain");
  persist();
  autoFinishCheck();
  return done ? `${e.name} stops here. The ${plural(done, "set")} you did stay logged.` : `${e.name} is skipped for today.`;
};
/** Pain logged from inside the workout on exercise `ei`, in `area`: stop it, and swap or skip what is still to come that loads the same joint (pain-skip.mjs). Returns the sentence to show. */
actions.painInWorkout = (ei, area, muscle = null) => {
  const a = T().active; if (!a?.exercises[ei]) return "";
  const stressOf = (name, joint) => { const m = SP.CATALOG.find(x => x.name === name); return m ? JT.jointProfile(m)[joint] || 0 : 0; };
  const plan = PS.planPainChanges(a.exercises, ei, area, { flagsOf: n => PG.injuryFlags(n), stressOf, swapsFor: e => activeSwaps(e), muscle, musclesOf: n => SP.musclesOf(n) });
  const before = a.exercises.map(e => e), words = PS.painNote(plan, before, area, muscle);
  for (const c of plan) {
    const e = a.exercises[c.ei];
    if (c.action === "swap") swapInto(a, c.ei, c.to);
    else skipExercise(a, e, "pain");
  }
  persist();
  autoFinishCheck(); // everything left was skipped or swapped away: nothing more to do
  return words;
};
Object.assign(actions, {
  browse(el) { // ◀ ▶ step through days, and past the last day into the next microcycle (rolling.mjs stepDay)
    const t = T(), r = RL.stepDay({ cycle: ui.browseCycle || 0, idx: ui.browseIdx || 0 }, Number(el.dataset.d), schedulePages(t).length, RL.cyclesAhead(t));
    ui.browseCycle = r.cycle; ui.browseIdx = r.idx; render();
  },
  browseCycle(el) { // a whole microcycle back or ahead; a new cycle opens on its first day, coming back opens on the default day
    const t = T(), c = Math.max(0, Math.min(RL.cyclesAhead(t), (ui.browseCycle || 0) + Number(el.dataset.d)));
    ui.browseCycle = c; ui.browseIdx = c === RL.defaultCycle(t) ? null : 0; render();
  },
  jumpPage(el) { ui.browseIdx = Math.max(0, Math.min(schedulePages(T()).length - 1, Number(el.dataset.i) || 0)); render(); },
  toggleCondensed() { const t = T(); t.settings = t.settings || {}; t.settings.condensedWorkout = !isCondensedWorkout(t); persist(); render(); },
  foldEx(el) { const e = T().active?.exercises?.[Number(el.dataset.ei)]; if (e) { e.closed = true; persist(); render(); } },
  foldDone() { const a = T().active; if (!a) return; for (const e of a.exercises) if (e.sets.length && e.sets.every(s => s.completed)) e.closed = true; persist(); render(); },
  completeWarmups() {
    const a = T().active; if (!a) return;
    a.exercises.forEach((e, ei) => {
      if (!/^warm-?up:/i.test(e.name)) return;
      e.sets.forEach((s, si) => { if (!s.completed && (s.reps > 0 || s.durationSecs > 0)) actions.toggleSet({ dataset: { ei, si }, _quiet: true }); });
      e.closed = true;
    });
    persist(); render();
  },
  expandAllEx() { const a = T().active; if (!a) return; for (const e of a.exercises) e.closed = false; persist(); render(); },
  rollSkip() { actions.skipOpen(); }, // the missed-day card's Skip asks why too (views-skip.mjs)
  startPage(el) { startScheduled(T().schedule[Number(el.dataset.i)]); },
  startMerged(el) {
    const t = T(), groups = RL.dayGroups(t), page = groups.find(g => g.entries.some(e => e.idx === Number(el.dataset.i)));
    if (!page) return;
    if (!page.entries.some(e => e.w === P.todaysWorkout(t))) return startScheduled(T().schedule[Number(el.dataset.i)]);
    const at = Date.now();
    const runnable = page.entries.filter(e => Number.isInteger(e.w?.dayIndex) && t.customProgram?.days?.[e.w.dayIndex]);
    if (runnable.length < 2) return startScheduled(T().schedule[Number(el.dataset.i)]);
    const minutes = runnable.map(e => ST.pickFor(t, e.w, at)).find(m => m > 0);
    if (!minutes) return startScheduled(T().schedule[Number(el.dataset.i)]);
    const plans = mergedPlansFor(t, runnable, at, minutes);
    if (!plans) return startScheduled(T().schedule[Number(el.dataset.i)]);
    const main = runnable[0];
    startScheduled(main.w, { plans, merged: runnable.map(e => ({ workoutType: e.w.workoutType, dayIndex: e.w.dayIndex })), name: runnable.map(e => e.w.workoutType).join(" + "), short: minutes });
  },
  shortOpen(el) { openSheet("shortOnTime", { i: Number(el.dataset.i) }); },
  shortPick(el) {
    const t = T(), w = t.schedule[Number(el.dataset.i)], m = Number(el.dataset.m);
    if (!w || !(m > 0)) return;
    ST.setPick(t, w, m); persist(); closeSheet();
    const group = RL.dayGroups(t).find(g => g.entries.some(e => e.idx === Number(el.dataset.i)));
    const sibs = group && group.entries.length > 1 ? group.entries.filter(e => Number.isInteger(e.w?.dayIndex) && t.customProgram?.days?.[e.w.dayIndex]) : [];
    note(sibs.length > 1 ? `Today's ${sibs.map(e => e.w.workoutType).join(" + ")} now fits about ${m} minutes in one block. Undo puts the full day back.` : `Today's ${w.workoutType} now fits about ${m} minutes. Undo puts the full workout back.`);
  },
  shortUndo() { ST.clearPick(T()); persist(); render(); note("The full workout is back."); },
  limitedOpen(el) { openSheet("limitedGear", { i: Number(el.dataset.i), gear: [] }); },
  limitedToggle(el) {
    const on = new Set(ui.sheet?.gear || []), g = el.dataset.g;
    if (on.has(g)) on.delete(g); else on.add(g);
    openSheet("limitedGear", { i: ui.sheet?.i, gear: PG.GEAR_IDS.filter(x => on.has(x)) });
  },
  limitedApply(el) {
    const t = T(), w = t.schedule[Number(el.dataset.i)];
    try {
      const lim = LE.remakeDay(t, w, ui.sheet?.gear || []);
      LE.setLimited(t, lim); persist(); closeSheet();
      note(lim.gear.length ? `Today's ${w.workoutType} is remade from ${plural(lim.gear.length, "piece")} of equipment. Undo puts the full workout back.` : `Today's ${w.workoutType} is remade as bodyweight only. Undo puts the full workout back.`);
    } catch (err) { closeSheet(); note(err.message); }
  },
  limitedUndo() { LE.clearLimited(T()); persist(); render(); note("The full workout is back."); },
  startProgramDay(el) {
    const t = T(), di = Number(el.dataset.di), d = t.customProgram?.days?.[di];
    if (!d) return;
    startScheduled({ workoutType: d.label, dayOfWeek: d.weekday || `Day ${di + 1}`, exercises: d.items.map(PG.itemLine), estimatedDuration: Math.round(PG.minutesOf(d)), dayIndex: di });
  },
  startEmpty() { startScheduled(null); },
  startRecovery() { startScheduled({ workoutType: RECOVERY, exercises: ["Brisk Walk 20 min", "Mobility Flow 10 min", "Foam Rolling 5 min"], estimatedDuration: 35 }); },
  startSteps() { startScheduled(RD.restWalkSession()); },
  rehabToday() { const t = T(), s = RH.sessionFor(t.programming?.rehab, PM.ownedGear(t.customProgram)); if (s) startScheduled(s); },
  /** Close asks how to end it (workout-exit.mjs). Until 7.42.0 it only hid the workout, so it could never be stopped (Daniel, 2026-12-16). */
  closeWorkout() { if (!T().active) return; openSheet("endWorkout", { from: "close" }); },
  /** "End" on the "Workout in progress" banner: the same choice, without going back into the workout first. */
  endWorkoutAsk() { if (!T().active) return; openSheet("endWorkout", { from: "close" }); },
  endWorkoutKeep() { closeSheet(); if (!T().active) return render(); ui.workoutClosed = true; ui.rest = null; NV.cancelAlert("rest"); persist(); render(); note("Workout kept open. Tap Resume on any page to continue."); },
  endWorkoutSave() { closeSheet(); ui.workoutClosed = false; const a = T().active; if (!a) return; if (WX.setsDone(a)) actions.finishWorkoutSave(); else actions.finishWorkout(); },
  /** End without saving: only the workout in progress goes. Saved workouts, the cycle and XP are untouched. */
  endWorkoutDiscard() {
    const t = T(); cancelAutoFinish(); stopRest(); ui.stopWork?.(); ui.tabata = null;
    const dropped = WX.endWithoutSaving(t);
    ui.sheet = null; ui.workoutClosed = false; persist(); render();
    if (dropped >= 0) note(dropped ? `Workout ended. ${plural(dropped, "logged set")} not saved.` : "Workout ended. Nothing was saved.");
  },
  resumeWorkout() { ui.workoutClosed = false; ui.tab = "workouts"; if (refreshStaleDay()) persist(); render(); resumeScroll(); },
  /** The check-in was answered, or something else the day's numbers are made from changed (views-checkin.mjs). */
  applyDay() { return applyDay(); },
  refreshStaleDay() { return refreshStaleDay(); },
  resumeCurrent() { ui.pendingStart = null; closeSheet(); ui.tab = "workouts"; render(); resumeScroll(); },
  discardAndStart() { T().active = null; const go = ui.pendingStart; ui.pendingStart = null; ui.sheet = null; go?.(); },
  /** Log every set that has data, then fold the exercise away. */
  hideCheckHint() { T().settings.hintCheck = false; persist(); render(); },
  reopenEx(el) { const e = T().active.exercises[Number(el.dataset.ei)]; e.closed = false; if (e.skipped) { delete e.skipped; delete e.skipReason; } if (!e.sets.length && e.kind !== "metcon") return actions.addSet(el); persist(); render(); }, // every set was deleted: it reopens with one set to log, never bare column headers
  missingWeight(el) {
    const t = T(), imp = el.dataset.g, w = Number(el.dataset.w);
    const res = PM.markWeightMissing(t, imp, w, unit());
    if (!res.removed) return note("Couldn't update that weight. Check the Equipment tab.");
    persist(); saveAnswersToAccount(); render();
    note(`Removed ${res.weight} ${res.unit} from your ${imp}s. Future plans won't use it.`);
  },
  /** Skip an exercise: it folds away as skipped (undo any time). One with sets already logged keeps them and drops the rest. */
  skipEx(el) {
    const a = T().active, e = a?.exercises[Number(el.dataset.ei)]; if (!e) return;
    const ei = Number(el.dataset.ei), before = structuredClone(e);
    skipExercise(a, e, "skipped"); persist(); render();
    noteUndo(`Skipped ${e.name.replace(/\s*\(.*$/, "")}.`, () => putBack(a, ei, before, true));
    autoFinishCheck(); // skipping the last open exercise finishes the workout too
  },
  autoFinishNow() { cancelAutoFinish(); actions.finishWorkout(); },
  autoFinishStop() { const a = T().active; cancelAutoFinish(); if (a) { a.noAutoFinish = true; persist(); } render(); note("OK. Tap Finish when you are ready."); },

  boxStep(el) {
    const e = T().active?.exercises[Number(el.dataset.ei)]; if (!e) return;
    const cm = unit() === "kg", cur = cm ? Math.round(e.boxIn * 2.54) : e.boxIn, next = cur + Number(el.dataset.d) * SU.boxStep(unit());
    e.boxIn = SU.boxFromDisplay(Math.max(cm ? 5 : 2, next), unit()) || e.boxIn; e.boxFrom = "set"; rememberSetup(e); persist(); render();
  },
  toggleSet(el) {
    const [a, e, s] = exSet(el);
    const again = !s.completed && !!s.completedAt; // finished before and taken back: this is a change of its rating, not a new set
    s.completed = !s.completed;
    if (!s.completed) defuseAutoFinish(); // taking a set back reopens the workout: the save countdown stops
    if (s.completed) {
      if (!again) s.completedAt = Date.now(); // a re-rated set keeps the time it was first finished
      const target = e.sets.find(x => !x.completed)?.reps || e.targetRepMin || s.reps;
      if (again) { /* a re-rated set counted its reps, volume and XP the first time */ } else if (s.reps >= target && s.reps > 0) { a.combo = a.comboKey === e.id || a.comboKey == null ? a.combo + 1 : 1; a.comboKey = e.id; } else { a.combo = 0; a.comboKey = null; }
      const gain = again || e.tracking === "timed" || e.ramp ? 0 : R.setXPEstimate(a.vol, a.reps, s.weight || 0, s.reps || 0); // holds and ramp-up sets earn no XP, but still get the pop and the sound
      if (!e.ramp && !again) { a.vol += (s.reps || 0) * (s.weight || 0); a.reps += s.reps || 0; }
      a.xp += gain;
      NV.haptic("tap", T().settings, { fromTap: true }); // a small tick on phones (iPhone too, see native.mjs)
      // Clicking the RPE or RIR rating on the last remaining set of a movement also presses Done (folds the card away).
      // An AMRAP keeps adding rounds, so it never counts itself done.
      const exerciseDone = e.protocol !== "amrap" && e.sets.length > 0 && e.sets.every(x => x.completed);
      if (el._autoFold && exerciseDone) e.closed = true;
      // A logged stretch is done: mobility, stability and balance work folds itself away, no Done tap needed.
      if (exerciseDone && (e.kind === "mobility" || e.kind === "stability" || e.kind === "balance" || e.rehab)) e.closed = true;
      JOY.cheerSet({ el, ei: el.dataset.ei, si: el.dataset.si, gain, combo: a.combo, exerciseDone }); // +XP bubble, sparkles and notes (joy.mjs); plain text under "reduce motion"
      if (!el._quiet && !again) afterSetRest(a, Number(el.dataset.ei), !!T().settings.xpPopups && gain > 0); // changing a finished set's RIR or RPE leaves the running timers alone // a set with a pop-up that earns XP keeps the note quiet; a timed, warm-up or ramp set (no XP) still says why no timer started and what is next
    }
    if (s.completed) { ui.workAt = { at: a.startedAt, ei: Number(el.dataset.ei) }; a.workAtId = a.exercises[Number(el.dataset.ei)]?.id ?? null; } // the Next mark follows where the player is working, across reloads too
    persist(); render();
    if (s.completed) {
      autoFinishCheck(); if (!el._stay) scrollToNextBox(a, Number(el.dataset.ei)); // an RPE pick keeps the page still
      if ((e.kind === "cardio" || e.kind === "intervals") && e.sets.length > 0 && e.sets.every(x => x.completed) && !AF.workoutResolved(a)) note(`${e.name} done — tap any value to fix it.`);
    }
  },
  usePrev(el) { const [, e, s] = exSet(el); const p = X.lastPerformance(e.key, T().sessions, undefined, { repMin: e.targetRepMin, repMax: e.targetRepMax })?.sets[Number(el.dataset.si)]; if (p) Object.assign(s, { reps: p.reps, weight: p.weight, durationSecs: p.durationSecs }, p.boxIn > 0 ? { boxIn: p.boxIn } : {}, p.angle != null ? { angle: p.angle } : {}, p.assistLb > 0 ? { assistLb: p.assistLb } : {}, p.distanceM > 0 ? { distanceM: p.distanceM } : {}, p.steps > 0 ? { steps: p.steps } : {}, p.calories > 0 ? { calories: p.calories } : {}, p.avgHr > 0 ? { avgHr: p.avgHr } : {}); persist(); render(); },
  deleteSet(el) {
    const [a, e] = exSet(el), ei = Number(el.dataset.ei), before = structuredClone(e);
    CAL.dropPlannedSet(e, Number(el.dataset.si)); e.edited = true; // taking a set off re-plans the lift (calendar.mjs): it is not owed later
    // The last set is gone: the exercise is done, so the card folds away instead of lingering half-empty.
    if (!e.sets.length) e.closed = true;
    persist(); render();
    noteUndo(e.sets.length ? "Set deleted." : "Exercise done.", () => putBack(a, ei, before, true));
    autoFinishCheck();
  },
  addSet(el) {
    const e = T().active.exercises[Number(el.dataset.ei)], last = e.sets.at(-1), repBased = EF.isRirExercise(e);
    e.edited = true; // the player's own set count: a refresh of the day leaves this lift alone (applyDay)
    const rxRir = e.targetRir != null ? e.targetRir : 2, rxRpe = EF.prescribedRpe(e);
    e.sets.push(last
      ? { reps: last.reps, weight: last.weight, durationSecs: last.durationSecs, rir: last.rir ?? (repBased ? rxRir : EF.rirFromRpe(rxRpe)), ...(!repBased && EF.isRated(e) ? { rpe: last.rpe ?? rxRpe } : {}), ...(last.angle != null ? { angle: last.angle } : {}), ...((last.boxIn ?? e.boxIn) > 0 ? { boxIn: last.boxIn ?? e.boxIn } : {}), ...(last.assistLb > 0 ? { assistLb: last.assistLb } : {}), completed: false }
      : { reps: e.tracking === "timed" ? 0 : e.targetRepMin || 0, weight: 0, ...(e.tracking === "timed" && e.targetSeconds > 0 ? { durationSecs: e.targetSeconds } : {}), rir: repBased ? rxRir : EF.rirFromRpe(rxRpe), ...(!repBased && EF.isRated(e) ? { rpe: rxRpe } : {}), completed: false });
    persist(); render();
  },
  amrapRound(el) { const e = T().active.exercises[Number(el.dataset.ei)]; if (!e || e.kind !== "metcon") return; e.amrap = e.amrap || { rounds: 0, extra: 0 }; e.amrap.rounds = Math.max(0, e.amrap.rounds + Number(el.dataset.d)); persist(); render(); },
  amrapLog(el) {
    const e = T().active.exercises[Number(el.dataset.ei)]; if (!e || e.kind !== "metcon") return;
    const a = e.amrap || { rounds: 0, extra: 0 }, per = (e.movements || []).reduce((s, m) => s + (m.reps || 0), 0);
    const total = a.rounds * per + (a.extra || 0);
    if (total <= 0) return note("Log at least one round first.");
    let s = e.sets.find(x => x.completed);
    if (s) { s.reps = total; persist(); render(); return; }
    s = { reps: total, weight: 0, rir: 0, completed: false }; e.sets.push(s);
    actions.toggleSet({ dataset: { ei: el.dataset.ei, si: e.sets.indexOf(s) } });
  },
  moveEx(el) { const a = T().active, i = Number(el.dataset.ei), j = i + Number(el.dataset.d); if (j < 0 || j >= a.exercises.length) return; [a.exercises[i], a.exercises[j]] = [a.exercises[j], a.exercises[i]]; persist(); render(); },
  removeEx(el) {
    const a = T().active, ei = Number(el.dataset.ei), [gone] = a.exercises.splice(ei, 1); persist(); render();
    if (gone) noteUndo(`Removed ${gone.name.replace(/\s*\(.*$/, "")}.`, () => putBack(a, ei, gone, false));
  },
  howTo(el) { openSheet("howTo", { ei: Number(el.dataset.ei) }); },
  swapActive(el) {
    // A warm-up ramp is the lift itself, light: swapping it means swapping the lift it warms up.
    const a = T().active, e = a?.exercises[Number(el.dataset.ei)];
    const parent = e?.autoRamp ? a.exercises.find(x => x !== e && !x.skipped && x.name === String(e.name || "").replace(/^Warm-up: Ramp-up Sets for /, "")) : null;
    openSheet("swapActive", { ei: parent ? a.exercises.indexOf(parent) : Number(el.dataset.ei) });
  },
  toggleHeadacheLight() {
    const a = T().active;
    if (!a) return;
    a.pre = { ...(a.pre || CK.dayCheckin(T())?.pre || {}) };
    if (a.pre.headacheLight) delete a.pre.headacheLight; else a.pre.headacheLight = true;
    persist(); render();
  },
  swapMove(el) { const e = T().active?.exercises[Number(el.dataset.ei)]; if (!e?.movements?.length) return; openSheet("swapMove", { ei: Number(el.dataset.ei), mi: e.movements.length === 1 ? 0 : null }); },
  swapMoveWhich(el) { ui.sheet.mi = Number(el.dataset.mi); render(); },
  swapMovePick(el) {
    const a = T().active, s = ui.sheet, e = a?.exercises[s.ei], m = e?.movements?.[s.mi], to = el.dataset.name;
    if (!m) return;
    if (!moveOpts(e, s.mi).includes(to)) return note("That isn't a move you can swap in.");
    a.exercises[s.ei] = MS.swapMove(e, s.mi, to);
    persist(); closeSheet(); note(`${to}${m.reps ? ` × ${m.reps}` : ""} replaces ${m.name} in this workout.`);
  },
  swapActivePick(el) {
    const t = T(), a = t.active, old = a?.exercises?.[ui.sheet?.ei];
    if (!old) return note("That exercise is no longer in this workout.");
    if (!activeSwaps(old).includes(el.dataset.name)) return note("That isn't a substitute for this exercise.");
    // An approved swap belongs in the program, not just today: route it through the program change.
    if (progSwaps(old).includes(el.dataset.name)) return actions.swapProgActivePick(el);
    const ex = swapInto(a, ui.sheet.ei, el.dataset.name);
    const ramps = ensureLiftRamps(a.exercises, t, t.customProgram);
    persist(); closeSheet(); note(`Swapped in ${ex.name} for this workout only — it isn't an approved program swap.${ramps.length ? ` Added warm-up ramp for ${ramps.join(", ")}.` : ""}`);
  },
  safetyOpen(el) { const e = T().active.exercises[Number(el.dataset.ei)]; ui.safetyOpen = ui.safetyOpen === e.id ? null : e.id; render(); },
  safetyToggle(el) {
    const e = T().active.exercises[Number(el.dataset.ei)], id = el.dataset.id, s = new Set(e.safety || []);
    s.has(id) ? s.delete(id) : s.add(id); e.safety = SG.SAFETY_IDS.filter(x => s.has(x)); persist(); render();
  },
  swapProgActive(el) { openSheet("swapProgActive", { ei: Number(el.dataset.ei) }); },
  swapProgActivePick(el) {
    const t = T(), a = t.active, old = a.exercises[ui.sheet.ei], to = el.dataset.name;
    if (!progSwaps(old).includes(to)) return note("That isn't an approved swap.");
    const at = PM.findLift(t.customProgram, old.baseName, a.dayIndex);
    t.customProgram = PM.applySwap(t.customProgram, at[0], at[1], to);
    const keep = t.schedule.map(w => w.id); t.schedule = PG.toSchedule(t.customProgram).map((w, i) => ({ ...w, id: keep[i] || w.id }));
    const repBase = old.repBase || { min: old.targetRepMin, max: old.targetRepMax }, isBack = !!old.swappedFrom && to === old.swappedFrom;
    const imp = PM.implementOf(to, t.customProgram), ex = makeExercise({ name: PM.displayName(to, imp), kind: old.kind, sets: old.targetSets, repMin: isBack ? repBase.min : old.targetRepMin, repMax: isBack ? repBase.max : old.targetRepMax });
    Object.assign(ex, { baseName: to, implement: imp, planned: true, targetRir: old.targetRir, restSec: old.restSec, superset: old.superset, restOverride: old.restOverride, baseSets: old.baseSets, swappedFrom: isBack ? undefined : (old.swappedFrom || old.baseName), repBase: isBack ? undefined : repBase });
    const rx = isBack
      ? PM.prescribeSets(ex, t.customProgram, PM.mesoPosition(t), { sessions: t.sessions, profile: t.profile, unit: unit(), pain: L.painRestrictions(store, cur().id) })
      : PM.prescribeSwap(ex, old, t.customProgram, PM.mesoPosition(t), { sessions: t.sessions, profile: t.profile, unit: unit(), pain: L.painRestrictions(store, cur().id) });
    ex.sets = rx.sets; ex.sets0 = ex.sets.length; ex.coachNote = rx.note; replaceExercise(a, ui.sheet.ei, ex);
    const ramps = ensureLiftRamps(a.exercises, t, t.customProgram);
    persist(); closeSheet(); note(`${ex.name} is now in your program and this workout.${ramps.length ? ` Added warm-up ramp for ${ramps.join(", ")}.` : ""}`);
  },
  stepRung(el) { // one rung easier or harder: this workout and every one after it (ladders.mjs)
    const t = T(), a = t.active, ei = Number(el.dataset.ei), old = a.exercises[ei], to = el.dataset.name, r = rungSteps(old);
    if (!r || ![r.down, r.up].includes(to)) return note("That step isn't available for this exercise.");
    const next = PM.setRung(t.customProgram, r.root, to);
    if (next === t.customProgram) return note(`${to} can't go in your program right now.`);
    t.customProgram = next;
    t.prefs = { ...LN.freshPrefs(), ...(t.prefs || {}) }; t.prefs.ladder = { ...(t.prefs.ladder || {}) };
    if (to === r.root) delete t.prefs.ladder[r.root]; else t.prefs.ladder[r.root] = { at: to, root: r.root, streak: 0 };
    const keep = t.schedule.map(w => w.id); t.schedule = PG.toSchedule(t.customProgram).map((w, i) => ({ ...w, id: keep[i] || w.id }));
    const imp = PM.implementOf(to, t.customProgram), ex = makeExercise({ name: PM.displayName(to, imp), kind: old.kind, sets: old.targetSets, repMin: old.targetRepMin, repMax: old.targetRepMax });
    Object.assign(ex, { baseName: to, implement: imp, planned: true, targetRir: old.targetRir, restSec: old.restSec, superset: old.superset, restOverride: old.restOverride, baseSets: old.baseSets, repBase: old.repBase || { min: old.targetRepMin, max: old.targetRepMax } });
    const rx = PM.prescribeSwap(ex, old, t.customProgram, PM.mesoPosition(t), { sessions: t.sessions, profile: t.profile, unit: unit(), pain: L.painRestrictions(store, cur().id) });
    ex.sets = rx.sets; ex.sets0 = old.sets0 ?? ex.sets.length; ex.coachNote = rx.note; replaceExercise(a, ei, ex);
    const ramps = ensureLiftRamps(a.exercises, t, t.customProgram);
    persist(); if (ui.sheet?.name === "swapActive") closeSheet(); else render(); note(`${ex.name} is in this workout and the ones after it.${ramps.length ? ` Added warm-up ramp for ${ramps.join(", ")}.` : ""}`);
  },
  activeImpl(el) {
    const t = T(), a = t.active, old = a.exercises[Number(el.dataset.ei)], g = el.dataset.g;
    if (!old?.baseName || old.implement === g || !PM.implementsFor(old.baseName, t.customProgram).includes(g)) return;
    const ex = makeExercise({ name: PM.displayName(old.baseName, g), kind: old.kind, sets: old.targetSets, repMin: old.targetRepMin, repMax: old.targetRepMax });
    Object.assign(ex, { baseName: old.baseName, implement: g, targetRir: old.targetRir, restSec: old.restSec, superset: old.superset, restOverride: old.restOverride, baseSets: old.baseSets, swappedFrom: old.swappedFrom, repBase: old.repBase || { min: old.targetRepMin, max: old.targetRepMax } });
    const rx = PM.prescribeSwap(ex, old, t.customProgram, PM.mesoPosition(t), { sessions: t.sessions, profile: t.profile, unit: unit(), pain: L.painRestrictions(store, cur().id) });
    ex.sets = rx.sets; ex.sets0 = old.sets0 ?? ex.sets.length; ex.coachNote = rx.note;
    replaceExercise(a, Number(el.dataset.ei), ex); persist(); render();
  },
  repRange(el) { openSheet("repRange", { ei: Number(el.dataset.ei) }); },
  saveRepRange() { const e = T().active.exercises[ui.sheet.ei]; const lo = Number(val("lo")), hi = Number(val("hi")); T().customRanges[e.key] = [Math.min(lo, hi), Math.max(lo, hi)]; persist(); closeSheet(); },
  defaultRepRange() { const e = T().active.exercises[ui.sheet.ei]; delete T().customRanges[e.key]; persist(); closeSheet(); },
  rest(el) {
    const d = Number(el.dataset.d); if (!ui.rest) return;
    if (!d || !ui.rest.endsAt) stopRest();
    else { ui.rest.endsAt += d * 1000; ui.rest.left = Math.max(0, Math.ceil((ui.rest.endsAt - Date.now()) / 1000)); if (!ui.rest.left) { const r = ui.rest; stopRest(); ringRest(r.kind, r.over); } }
    render();
  },
  openPicker() { openSheet("picker", { q: "", muscle: "", equipment: "" }); },
  pickExercise(el) {
    const t = T(), entry = ui.libraryById.get(el.dataset.id);
    if (entry && !CK.headSafeMove(entry.name, activePre())) return note("Hidden today for your headache or migraine. Pick something upright and easy, or rest.");
    const ex = makeExercise(entry ? { name: entry.name, exerciseID: entry.id } : ui.sheet.q.trim());
    ex.sets = withEstimates(ex, X.plannedSets(ex, t.sessions));
    t.active.exercises.push(ex);
    const ramps = ensureLiftRamps(t.active.exercises, t, t.customProgram);
    persist(); closeSheet();
    if (ramps.length) note(`Added warm-up ramp for ${ramps.join(", ")}.`);
  },
  discardWorkout() {
    const n = T().active.exercises.reduce((c, e) => c + e.sets.filter(s => s.completed).length, 0);
    if (confirm(`Discard this workout?\n\n${n ? `${n} completed set${n === 1 ? "" : "s"} will be deleted. This cannot be undone.` : "Nothing has been logged yet."}`)) { WX.endWithoutSaving(T()); ui.rest = null; NV.cancelAlert("rest"); persist(); render(); }
  },
  skipActive() {
    const t = T(); if (!t.active) return actions.skipOpen();
    const n = t.active.exercises.reduce((c, e) => c + e.sets.filter(s => s.completed).length, 0);
    if (n && !confirm(`Skip this workout instead?\n\n${n} completed set${n === 1 ? "" : "s"} will be discarded before you pick why.`)) return;
    WX.endWithoutSaving(t); ui.rest = null; NV.cancelAlert("rest"); persist();
    if (SW.skippable(t)) actions.skipOpen(); else { render(); note("Workout cleared. No scheduled workout left to skip today."); }
  },
  finishWorkout() {
    const a = T().active;
    const done = a.exercises.reduce((n, e) => n + e.sets.filter(s => s.completed).length, 0);
    if (!done) return openSheet("endWorkout", { from: "finish" }); // nothing to save: offer to end it (it used to stay open, so Finish seemed to do nothing)
    if (WX.exitChoices(a, "finish").partly) return openSheet("endWorkout", { from: "finish" }); // planned sets are still open: say it will be saved as partly done, and let them keep going
    actions.finishWorkoutSave();
  },
  /** Finish was chosen and confirmed: the quick check-in if it is due, then save. Never twice for one workout. */
  finishWorkoutSave() {
    const a = T().active; if (!a) return;
    if (!a.post && !a.postSkipped && CKV.checkinsOn(T()) && CKV.askAbout({ dayIndex: a.dayIndex, workoutType: a.name })) return openSheet("postCheck", { d: {} }); // saved by finishWorkoutNow
    actions.finishWorkoutNow();
  },
  finishWorkoutNow() {
    const a = T().active; if (!a) return;
    finishSession(a);
    // Pain named in the after-workout check-in counts at once: what loads that area leaves the program now (pain-hold.mjs).
    try { if (PM.refreshRehab(T()).length) persist(); if (PM.refreshPainExpiry(T())) persist(); } catch { /* rebuilt at the next launch */ }
    // Three poor workouts in a row pull the deload week forward on their own (a peak date holds the plan instead).
    try {
      const r = PM.maybeAutoDeload(T());
      if (r === "auto") { persist(); note(`${CK.deloadWhy(T().autoDeloadWhy)}, so your deload week comes early: half the sets, easy loads. Push again next week.`); }
      else if (r === "offer") persist();
    } catch { /* the saved workout still counts; the deload check retries next save */ }
  },
  summaryDone() {
    const lv = ui.sheet?.res?.levelUp, sore = ui.sheet?.session ? VRH.scoreDue(ui.sheet.session) : [];
    closeSheet();
    if (sore.length) openSheet("rehabScore", { areas: sore, n: {} }); // the score that moves rehab on
    else if (lv) openSheet("levelup", { level: lv }); else actions.goalProgressCheck?.();
  },
  sessionDetail(el) { openSheet("session", { id: el.dataset.id }); },
  editSession(el) { const ses = T().sessions.find(x => x.id === el.dataset.id); if (ses) openSheet("editSession", { draft: structuredClone(ses), original: JSON.stringify(ses) }); },
  edAddSet(el) { const d = syncDraft(), e = d.exercises[el.dataset.ei], last = e.sets[e.sets.length - 1]; e.sets.push({ ...(last || { weight: 0, reps: 0, durationSecs: 0 }), id: crypto.randomUUID(), completed: true }); render(); },
  edRemoveSet(el) { const d = syncDraft(); d.exercises[el.dataset.ei].sets.splice(Number(el.dataset.si), 1); render(); },
  edRemoveEx(el) { const d = syncDraft(); d.exercises.splice(Number(el.dataset.ei), 1); render(); },
  edAddEx() { const d = syncDraft(), name = val("edNewEx").trim(); if (!name) return note("Type an exercise name first."); const ex = makeExercise(name); ex.sets = [{ id: crypto.randomUUID(), weight: 0, reps: 0, durationSecs: 0, completed: true }]; d.exercises.push(ex); render(); },
  edSave() {
    const d = syncDraft();
    if (!d.exercises.some(e => e.sets.some(x => x.completed))) {
      if (confirm("No completed sets\n\nA workout needs at least one ticked set. Delete it instead?")) {
        const t = T();
        t.sessions = t.sessions.filter(x => x.id !== d.id);
        (t.deletedSessions ||= []).push(d.id);
        persist(); closeSheet(); saveAnswersToAccount({ edited: false, reason: "workouts" });
      }
      return;
    }
    const t = T(), i = t.sessions.findIndex(x => x.id === d.id); if (i < 0) return closeSheet();
    t.sessions[i] = applySessionEdit(t.sessions[i], d); persist(); closeSheet(); saveAnswersToAccount({ edited: false, reason: "workouts" }); note("Workout updated.");
  },
  deleteSession(el) {
    if (!confirm("Delete this workout?")) return;
    const t = T();
    t.sessions = t.sessions.filter(s => s.id !== el.dataset.id);
    (t.deletedSessions ||= []).push(el.dataset.id);
    persist(); closeSheet(); saveAnswersToAccount({ edited: false, reason: "workouts" });
  },
  /** The up and down arrows on the reps box: tap to step, or type any number straight into the box. Never finishes the set. */
  repStep(el) { const [, , s] = exSet(el); s.reps = Math.max(0, Math.min(100, (Number(s.reps) || 0) + Number(el.dataset.d))); s.tweaked = true; persist(); render(); },
  /** Idea 25: a quick weight chip. It starts from what is in the box now, typed or not, and the later sets follow as when typing. */
  weightStep(el) {
    const [, e, s] = exSet(el), si = Number(el.dataset.si), u = unit();
    const box = globalThis.document?.querySelector?.(`input[data-change="setWeight"][data-ei="${Number(el.dataset.ei)}"][data-si="${si}"]`);
    const typed = box && box.value.trim() !== "" ? X.typedNumber(box.value) : NaN;
    const now = Number.isFinite(typed) ? typed : (s.weight ? disp(s.weight) : 0);
    applyWeight(e, s, si, Math.max(0, X.fromDisplay(WC.stepWeight(now, Number(el.dataset.d)), u)));
    persist(); render();
  },
  /** Idea 50: a name in the Mac's exercise list scrolls its card into view (no smooth scroll under Reduce Motion). */
  jumpEx(el) {
    const e = T().active?.exercises?.[Number(el.dataset.ei)], card = e && globalThis.document?.getElementById?.(`excard-${e.id}`);
    if (!card) return;
    try { card.scrollIntoView({ behavior: globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ? "auto" : "smooth", block: "start" }); } catch {}
    card.classList.remove("set-flash"); void card.offsetWidth; card.classList.add("set-flash");
  },
  /** − and + beside a rep-based set: change the reps left. They never finish the set. */
  setRirStep(el) {
    const [, e, s] = exSet(el);
    s.rir = EF.stepRir(s.rir, Number(el.dataset.d), e.targetRir);
    persist(); render();
  },
  /** − and + on a set with no reps to count: change the RPE. They never finish the set. */
  setRpeStep(el) {
    const [, e, s] = exSet(el);
    s.rpe = EF.stepRpe(s.rpe, Number(el.dataset.d), e.targetRir, e);
    persist(); render();
  },
  /** The button between them: logs the set at the RPE it shows (stored as reps in reserve too, see setRpe). */
  finishRpe(el) {
    const [, e, s] = exSet(el);
    if (s.completed) return;
    s.rpe = EF.startRpe(s.rpe, e.targetRir, e); s.rir = EF.rirFromRpe(s.rpe);
    holdRow(SA.setRowSelectors(el.dataset.ei, el.dataset.si, e.id)); el._stay = true; el._autoFold = true; // rating the last set also presses Done
    actions.toggleSet(el);
  },
  /** − and + on a cardio, interval or conditioning block's effort. Changing the number never ticks a set. */
  exEffortStep(el) {
    const e = T().active?.exercises?.[Number(el.dataset.ei)]; if (!e) return;
    e.effort = EF.stepEffort(e.effort, Number(el.dataset.d), e); defuseAutoFinish(); persist(); render();
  },
  /** The button between − and +: logs the set with the number it shows. */
  finishRir(el) {
    const [, e, s] = exSet(el);
    if (s.completed) return;
    s.rir = EF.startRir(s.rir, e.targetRir);
    delete s.rpe; // a rep-based rating supersedes any earlier RPE on this set
    holdRow(SA.setRowSelectors(el.dataset.ei, el.dataset.si, e.id)); el._stay = true; el._autoFold = true; // rating the last set also presses Done
    actions.toggleSet(el);
  },
});
globalThis.__changes = Object.assign(globalThis.__changes || {}, {
  setAngle(el) {
    const [, e, s] = exSet(el), si = Number(el.dataset.si);
    const v = el.value.trim() === "" ? null : Math.max(0, Math.min(90, Math.round(Number(el.value))));
    s.angle = Number.isFinite(v) ? v : null;
    // Same as weight: the sets after this one follow, so one edit is enough.
    const later = s.angle != null ? e.sets.filter((x, j) => j > si && !x.completed && x.angle !== s.angle) : [];
    later.forEach(x => { x.angle = s.angle; });
    persist();
    if (later.length) { render(); note(`The next set${later.length === 1 ? "" : "s"} now use${later.length === 1 ? "s" : ""} ${s.angle}°`); }
  },
  setWeight(el) {
    const [, e, s] = exSet(el), si = Number(el.dataset.si), typed = el.value.trim() === "" ? 0 : X.typedNumber(el.value);
    if (!Number.isFinite(typed)) { el.value = s.weight ? disp(s.weight) : ""; return note(`Type a weight like ${unit() === "kg" ? "62.5" : "135"}.`); }
    const w = Math.max(0, X.fromDisplay(typed, unit())), later = applyWeight(e, s, si, w);
    persist();
    if (later) { render(); note(`${later === 1 ? "The next set now uses" : "The next sets now use"} ${disp(w)} ${unit()}`); }
  },
  /** Help on an assisted lift, typed as a plain number (the screen puts the minus in front): kept as pounds of help; the later sets follow. */
  setAssist(el) {
    const [, e, s] = exSet(el), si = Number(el.dataset.si), w = Math.max(0, X.fromDisplay(X.typedNumber(el.value) || 0, unit()));
    s.assistLb = w; s.weight = 0; s.tweaked = true;
    const later = w > 0 && !e.ramp ? e.sets.filter((x, j) => j > si && !x.completed && x.assistLb !== w) : [];
    later.forEach(x => { x.assistLb = w; x.weight = 0; x.tweaked = true; });
    e.assistFrom = "set"; rememberSetup(e); persist();
    if (later.length) { render(); note(`${later.length === 1 ? "The next set now uses" : "The next sets now use"} −${disp(w)} ${unit()} of help`); }
  },
  setBox(el) {
    const e = T().active.exercises[Number(el.dataset.ei)], v = SU.boxFromDisplay(el.value, unit()); if (!e) return;
    if (v) { e.boxIn = v; e.boxFrom = "set"; rememberSetup(e); persist(); }
    render();
  },
  setSetBox(el) {
    const [, e, s] = exSet(el), si = Number(el.dataset.si), u = unit(), v = SU.boxFromDisplay(el.value, u);
    if (!e || !s) return;
    if (v) {
      s.boxIn = v; e.boxIn = v; e.boxFrom = "set";
      const later = e.sets.filter((x, j) => j > si && !x.completed && x.boxIn !== v);
      later.forEach(x => { x.boxIn = v; });
      rememberSetup(e); persist();
      if (later.length) { render(); note(`The next set${later.length === 1 ? "" : "s"} now use${later.length === 1 ? "s" : ""} a ${SU.boxDisplay(v, u)} ${u === "kg" ? "cm" : "in"} box`); }
    } else render();
  },
  setExNote(el) { const e = T().active.exercises[Number(el.dataset.ei)]; if (!e) return; e.note = String(el.value || "").slice(0, 120); rememberSetup(e); defuseAutoFinish(); persist(); },
  setReps(el) { const [, , s] = exSet(el); s.reps = Math.max(0, Math.min(100, Math.floor(Number(el.value) || 0))); s.tweaked = true; persist(); },
  /** The RPE drop-down: picking how hard the set was finishes it. Stored both ways: the RPE as picked (what the
   *  finished set shows — RIR means nothing on cardio, distance or calorie work) and reps in reserve for the
   *  readiness and coaching math that still speaks RIR. The placeholder picks nothing. */
  setRpe(el) {
    const [, , s] = exSet(el), r = Number(el.value);
    if (el.value === "" || !Number.isFinite(r)) return;
    s.rpe = Math.max(5, Math.min(10, Math.round(r)));
    s.rir = EF.rirFromRpe(s.rpe);
    const ei = el.dataset.ei, si = el.dataset.si;
    holdRow(SA.setRowSelectors(ei, si, T().active?.exercises?.[Number(ei)]?.id));
    if (!s.completed) actions.toggleSet({ dataset: { ei, si }, _stay: true, _autoFold: true }); else { persist(); render(); }
  },
  exEffort(el) {
    const e = T().active.exercises[el.dataset.ei]; if (!e) return; e.effort = el.value === "" ? null : Number(el.value); defuseAutoFinish(); persist();
    // Rating a cardio or interval block (RPE) means it is done too: tick its next unfinished set that has a time.
    if (el.value !== "" && e.tracking === "timed" && (e.kind === "cardio" || e.kind === "intervals")) {
      const si = e.sets.findIndex(x => !x.completed && x.durationSecs > 0);
      if (si >= 0) { holdRow(SA.effortSelectors(el.dataset.ei, e.id)); actions.toggleSet({ dataset: { ei: el.dataset.ei, si: String(si) }, _stay: true, _autoFold: true }); }
    }
  },
  amrapExtra(el) { const e = T().active.exercises[el.dataset.ei]; if (!e || e.kind !== "metcon") return; e.amrap = e.amrap || { rounds: 0, extra: 0 }; e.amrap.extra = Math.max(0, Math.floor(Number(el.value) || 0)); persist(); },
  creditMinutes(el) {
    if (!MC.setMinutes(T(), el.dataset.id, Number(el.dataset.ei), el.value)) { note("Type the minutes, for example 45."); return; }
    MC.settle(T(), creditCtx()); persist(); saveAnswersToAccount({ edited: false, reason: "workouts" }); render();
  },
  setTime(el) { const [, e, s] = exSet(el); const secs = el.value.trim() === "" ? 0 : X.typedSeconds(el.value); if (!Number.isFinite(secs)) { el.value = s.durationSecs ? mmss(s.durationSecs) : ""; return note("Type a time like 25:00 or 1:05:00."); } s.durationSecs = secs; defuseAutoFinish(); persist(); paceRefresh(el, e); },
  // Cardio distance and average heart rate (7.61.0, cardio-log.mjs). Blank clears; a typo leaves the old value.
  setDistance(el) { const [, e, s] = exSet(el); const m = CL.toMeters(el.value, unit()); if (m === undefined) { el.value = CL.distanceValue(s.distanceM, unit()); note("Type a distance like 3.1 or 5k."); return; } if (m === null) delete s.distanceM; else s.distanceM = m; el.value = CL.distanceValue(s.distanceM, unit()); defuseAutoFinish(); persist(); paceRefresh(el, e); },
  setSteps(el) { const [, e, s] = exSet(el); const v = CL.cleanCount(el.value, 1_000_000); if (v === undefined) { el.value = s.steps || ""; note("Type a step count like 8000."); return; } if (v === null) delete s.steps; else s.steps = v; el.value = s.steps || ""; defuseAutoFinish(); persist(); paceRefresh(el, e); },
  setCalories(el) { const [, e, s] = exSet(el); const v = CL.cleanCount(el.value, 100_000); if (v === undefined) { el.value = s.calories || ""; note("Type calories like 320."); return; } if (v === null) delete s.calories; else s.calories = v; el.value = s.calories || ""; defuseAutoFinish(); persist(); paceRefresh(el, e); },
  setMetric(el) { const e = T().active?.exercises[Number(el.dataset.ei)]; if (!e || !el.value) return; e.metric = el.value; rememberSetup(e); defuseAutoFinish(); persist(); render(); note(`Tracking ${CL.metricLabel(e.metric).toLowerCase()} — that one variable is what future programming reads.`); },
  setHr(el) { const [, e, s] = exSet(el); const hr = CL.cleanHr(el.value); if (el.value.trim() && hr === null) { el.value = s.avgHr || ""; note("Heart rate is beats per minute, between 30 and 240."); return; } if (hr === null) delete s.avgHr; else s.avgHr = hr; defuseAutoFinish(); persist(); paceRefresh(el, e); },
});
globalThis.__inputs = Object.assign(globalThis.__inputs || {}, {
  pickerQ(el) { ui.sheet.q = el.value; const list = document.getElementById("pickList"); if (list) list.innerHTML = iconizeHtml(pickerList()); },
});
/** Swap choices for move `mi` of a circuit block: same job first, gear the player has, nothing their injuries rule out. */
function moveOpts(e, mi) {
  const p = T().customProgram, gear = p?.config ? PM.ownedGear(p) : null, injuries = p?.answers?.injuries || [], exclude = e.movements.map(m => m.name), pre = activePre();
  const variants = VR.variantOptions(e.movements[mi].name, { gear, injuries, exclude }).filter(n => CK.headSafeMove(n, pre));
  if (variants.length) return variants;
  return MS.moveOptions(e.movements[mi].name, { gear: p?.config ? PM.ownedGear(p) : null, injuries: p?.answers?.injuries || [], flagsOf: n => PG.injuryFlags(n), exclude: e.movements.map(m => m.name), library: ui.library || [] }).filter(n => CK.headSafeMove(n, pre));
}
/** Add-exercise results with today's headache/migraine trigger moves held out (headSafeMove), like the swap sheet. */
export function pickerVisible(library, q, pre) {
  const all = P.searchByName(library, q);
  const shown = all.filter(e => CK.headSafeMove(e.name, pre));
  return { shown, hidden: all.length - shown.length };
}
function pickerList() {
  const s = ui.sheet, pre = activePre(), headMsg = CK.headacheBlockedReason(pre);
  const matches = ui.library.filter(e => (!s.muscle || e.primary.includes(s.muscle)) && (!s.equipment || (e.equipment || "other") === s.equipment));
  // A headache or migraine hides its trigger moves here, like the swap sheet does (headSafeMove).
  const { shown, hidden } = pickerVisible(matches, s.q, pre);
  return `${headMsg ? `<p class="card soft caption">${I("warning", { size: 14 })} ${esc(headMsg)}</p>` : ""}
  ${s.q.trim() ? `<button class="row-btn" data-act="pickExercise" data-id="">Add “${esc(s.q.trim())}” as a custom exercise</button>` : ""}
  ${shown.slice(0, 60).map(e => `<button class="row-btn" data-act="pickExercise" data-id="${esc(e.id)}"><span>${esc(e.name)}</span><small>${esc(e.primary.join(", "))} · ${esc(e.equipment || "other")}</small></button>`).join("")}
  <p class="caption">Showing ${Math.min(60, shown.length)} of ${shown.length}${hidden ? ` (${hidden} hidden for today's headache or migraine)` : ""}. Search or filter to narrow it down.</p>`;
}

// ================= Progress =================
const MUSCLE_GROUP = PGX.MUSCLE_GROUP;
/** Strength rate per lift (e1RM change per 30 days). Blank until a loaded lift spans a month. */
function rateCard(sessions, u) {
  const rates = SCI.strengthRates(sessions).slice(0, 4);
  return { has: rates.length > 0, html: `<section class="card"><div class="row-between"><h3>Strength Rate</h3><small class="muted">e1RM change per 30 days</small></div>
  ${rates.length ? `${VP.takeaway((top => top.pct30 > 0 ? `${top.name} is climbing fastest: ${top.pct30}% every 30 days.` : `None of your main lifts is climbing right now.`)([...rates].sort((a, b) => b.pct30 - a.pct30)[0]))}<ul class="list">${rates.map(r => `<li><span><b>${esc(r.name)}</b><small>${r.exposures} workouts · best ${disp(r.recent)} ${u}</small></span><b class="${r.pct30 >= 0 ? "green" : "error"}">${r.pct30 >= 0 ? "+" : ""}${r.pct30}%</b></li>`).join("")}</ul><p class="caption">Best estimated 1RM this month vs the two months before.</p>` : `<p class="muted">Log the same loaded lift across a month to see your rate of gain.</p>`}</section>` };
}
/** Training consistency: share of the last 12 weeks with at least one session. Always has a value. */
function consistencyCard(sessions) {
  const adh = SCI.adherenceWeeks(sessions, { isTraining: s => !L.isRecovery(s) });
  return { has: true, html: `<section class="card"><div class="row-between"><h3>Consistency</h3><small class="muted">${adh.active} of ${adh.total} weeks</small></div>${VP.takeaway(`You trained in ${adh.active} of the last ${adh.total} weeks.`)}<div class="cons"><b>${adh.pct}%</b><div class="bar"><span style="width:${adh.pct}%"></span></div></div><p class="caption">Weeks with at least one workout, out of the last 12.</p></section>` };
}
export function progressView() {
  const t = T(), u = unit(), sessions = [...t.sessions].sort((a, b) => new Date(a.date) - new Date(b.date));
  const total = sessions.reduce((v, s) => v + volumeOf(s), 0);
  const weekAgo = Date.now() - 7 * 864e5;
  const muscles = {};
  for (const s of sessions.filter(s => new Date(s.date) >= weekAgo)) for (const e of s.exercises) { const g = MUSCLE_GROUP[e.primaryMuscles?.[0]] || null; if (!g) continue; const m = (muscles[g] ||= { sets: 0, vol: 0 }); m.sets += e.sets.filter(x => x.completed).length; m.vol += e.sets.reduce((a, x) => a + (x.completed ? x.reps * x.weight : 0), 0); }
  const mode = ui.muscleMode || "sets";
  const records = G().records || {};
  const nameFor = {}; for (const s of sessions) for (const e of s.exercises) nameFor[e.key] = e.name;
  const prs = Object.entries(records).filter(([, r]) => Object.keys(r).length).map(([k, r]) => { const best = Object.entries(r).reduce((b, [reps, w]) => (R.e1rm(w, Number(reps)) > R.e1rm(b[1], Number(b[0])) ? [reps, w] : b)); return { k, name: nameFor[k] || k, reps: Number(best[0]), w: best[1], table: r }; });
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return { label: d.toLocaleDateString(undefined, { weekday: "short" }), n: sessions.filter(s => new Date(s.date).toDateString() === d.toDateString()).length }; });
  const maxN = Math.max(1, ...days.map(d => d.n));
  const last12 = sessions.slice(-12);
  const volPoints = last12.map(x => ({ value: Math.round(X.toDisplay(volumeOf(x), u)), label: new Date(x.date).toLocaleDateString(undefined, { month: "short", day: "numeric" }), title: `${new Date(x.date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} · ${x.programName || "Workout"}: ${fmt(Math.round(X.toDisplay(volumeOf(x), u)))} ${u}` }));
  const monthsFrom = (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 11); return d.getTime(); })();
  const dayInfo = CAL.dayStatuses(t, monthsFrom, Date.now());
  const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 11 + i); return d; });
  const hist = PGX.history(t.sessions);
  const maxHtml = VP.maxCard(t), muscleHtml = VP.muscleWeeksCard(t), recentHtml = VP.recentRecordsCard(t), checkinHtml = CKV.checkinCard(t);
  const rate = rateCard(sessions, u), cons = consistencyCard(sessions);
  const calendar = `<section class="card"><h3>12-Month Calendar</h3><div class="months">${months.map(m => { const first = (m.getDay() + 6) % 7, n = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate(); return `<div class="month"><b>${m.toLocaleDateString(undefined, { month: "short", year: "numeric" })}</b><div class="mgrid">${"<i></i>".repeat(first)}${Array.from({ length: n }, (_, d) => { const day = new Date(m.getFullYear(), m.getMonth(), d + 1), info = dayInfo.get(CAL.dayKey(day.getTime())), isToday = day.toDateString() === new Date().toDateString(), off = PM.timeOffAt(t, day.getTime()); const words = info ? ({ done: "Done", partly: "Partly done", missed: info.skipped ? "Skipped" : "Missed" })[info.status] + (info.sets ? ` (${info.sets})` : "") : off ? `Planned time off · ${off.label}` : ""; const label = `${day.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}${words ? " · " + words : isToday ? " · today" : ""}`; return info || isToday || off ? `<button type="button" class="cd ${info ? "d-" + info.status : off ? "d-off" : ""}${isToday ? " today" : ""}" data-act="calDay" data-d="${esc(label)}" aria-label="${esc(label)}" title="${esc(label)}"></button>` : "<i></i>"; }).join("")}</div></div>`; }).join("")}</div>
  <div class="cal-legend" role="list" aria-label="Calendar colours">${CAL.LEGEND.map(l => `<span role="listitem" title="${esc(l.means)}"><i class="lg lg-${l.key}"></i>${esc(l.label)}</span>`).join("")}</div><p class="caption">Green: done. Amber: partly. Red: missed. Tap a day for details.</p>${ui.calDay ? `<p class="cal-detail" role="status">${esc(ui.calDay)}</p>` : ""}</section>`;
  // Cards with nothing to show yet sink to the bottom; lived-in cards stay on top.
  const rest = [
    { has: PGX.liftChoices(t.sessions, { hist }).length > 0, html: maxHtml },
    ...(rate.has ? [] : [rate]), cons,
    { has: PGX.weeklyMuscleSets(t.sessions, { weeks: 8 }).groups.length > 0, html: muscleHtml },
    { has: !!checkinHtml, html: checkinHtml },
    { has: Object.keys(muscles).length > 0, html: `<section class="card"><div class="row-between"><h3>Last 7 Days by Muscle</h3>${segmented("muscleMode", [["sets", "Sets"], ["vol", "Volume"]], mode)}</div>${Object.keys(muscles).length ? Object.entries(muscles).map(([g, m]) => { const lm = R.VOLUME_LANDMARKS[g]; const v = mode === "sets" ? m.sets : X.toDisplay(m.vol, u); return `<div class="mrow"><span>${g}</span><div class="bar"><span style="width:${Math.min(100, (mode === "sets" ? m.sets / (lm?.[3] || 20) : m.vol / Math.max(...Object.values(muscles).map(x => x.vol))) * 100)}%"></span></div><b>${fmt(v)}${mode === "sets" && lm ? `/${lm[0]}` : ""}</b></div>`; }).join("") : `<p class="muted">Complete a set this week to see which muscles you trained.</p>`}</section>` },
    { has: prs.length > 0, html: `<section class="card"><h3>Personal Records</h3>${prs.length ? prs.map(p => `<details><summary><b>${esc(p.name)}</b> <small>Best set ${disp(p.w)} ${u} × ${p.reps}</small></summary><table class="rm">${Object.entries(p.table).map(([r, w]) => `<tr><td>${r} reps</td><td>${disp(w)} ${u}</td></tr>`).join("")}</table></details>`).join("") : `<p class="muted">Log weighted sets to build your records: the best weight you have lifted at each rep count.</p>`}</section>` },
    { has: days.some(d => d.n > 0), html: `<section class="card"><h3>Workouts, Last 7 Days</h3>${VP.takeaway(`${plural(days.reduce((n, d) => n + d.n, 0), "workout")} in the last 7 days, on ${plural(days.filter(d => d.n).length, "day")}.`)}<div class="bars">${days.map(d => `<div><span style="height:${(d.n / maxN) * 100}%"></span><small>${d.label}</small></div>`).join("")}</div></section>` },
    { has: last12.length >= 2, html: `<section class="card"><h3>Volume per Workout (${u})</h3>${last12.length >= 2 ? `${VP.takeaway(VP.volumeTakeaway(volPoints.map(p => p.value)))}${CH.lineChart(volPoints, { unit: u, yTitle: `Volume (${u})`, xTitle: "Workout date (latest 12)", aria: "Volume per workout over time" })}<p class="caption">Reps × weight, one dot per workout.</p>` : `<p class="muted">Log two or more workouts to see the trend.</p>`}</section>` },
  ].sort((a, b) => (b.has ? 1 : 0) - (a.has ? 1 : 0)).map(c => c.html).join("");
  return `<div class="page"><div class="row-between"><div class="page-head-art"><img class="page-art" src="./dragon-progress.webp?v=px831" alt="" width="45" height="64" loading="lazy" decoding="async">${title("Progress")}</div><button class="btn link" data-act="openHistory">${I("clock")} History</button></div>
  <section class="card prog-total"><h3>Total</h3><div class="stats4"><div class="stat"><small>Workouts</small><b>${sessions.length}</b></div><div class="stat"><small>Day Streak</small><b>${L.streakNow(store, cur().id).days}</b></div><div class="stat"><small>Total Volume</small><b>${fmt(X.toDisplay(total, u))} ${u}</b></div><div class="stat"><small>Avg per Workout</small><b>${fmt(X.toDisplay(sessions.length ? total / sessions.length : 0, u))} ${u}</b></div></div></section>
  ${recentHtml}${rate.has ? rate.html : ""}
  ${VP.recapCard(t)}
  ${calendar}
  ${rest}</div>`; // GUI idea 45: records and strength rate come first, right under the totals
}
Object.assign(actions, { openHistory() { openSheet("history"); }, calDay(el) { ui.calDay = el.dataset.d || ""; render(); } });
globalThis.__changes.muscleModeNoop = () => {};
document.addEventListener?.("change", e => { if (e.target.name === "muscleMode") { ui.muscleMode = e.target.value; render(); } });

// ================= Tools =================
const TOOLS = [["orm", "1RM Calculator", "Calculate your one-rep max", "var(--teal)"], ["bmi", "BMI Calculator", "Calculate Body Mass Index", "var(--blue)"], ["tdee", "TDEE Calculator", "Total Daily Energy Expenditure", "var(--orange)"], ["macro", "Macro Calculator", "Calculate daily macronutrients", "var(--green)"], ["scale", "Weight Trend", "Log weigh-ins, adjust calories", "var(--cyan)"], ["plate", "Plate Calculator", "Calculate barbell plate loading", "var(--yellow)"], ["chart", "Rep Max Chart", "View percentage-based rep maxes", "var(--pink)"]];
export function toolsView() {
  return `<div class="page">${title("Fitness Tools")}<p class="muted">Calculators and quick references</p><div class="quick tools">${TOOLS.map(([id, t, d, c]) => `<button style="--c:${c}" data-act="openTool" data-id="${id}"><b>${t}</b><small>${d}</small></button>`).join("")}</div></div>`;
}
function toolSheet(s) {
  const [, name] = TOOLS.find(t => t[0] === s.id), u = unit(), r = s.result;
  const num = (n, l, v = "") => `<label class="field">${l}<input name="${n}" inputmode="decimal" value="${esc(v)}"></label>`;
  let body = "";
  if (s.id === "orm") body = num("w", "Weight Lifted") + num("r", "Reps Completed") + (r != null ? `<div class="result"><small>Your Estimated 1RM</small><b>${Math.trunc(r)} ${u}</b></div>` : "");
  if (s.id === "bmi") body = num("w", "Weight (lbs)", "150") + num("h", "Height (inches)", "64") + (r ? `<div class="result"><b>${r.value}</b><small>${r.category}</small></div>` : "");
  if (s.id === "tdee") body = num("w", "Weight (lbs)", "150") + num("h", "Height (inches)", "64") + num("a", "Age", "30") + `<label class="field">Gender${segmented("g", ["Male", "Female"], "Female")}</label><label class="field">Activity<select name="act">${Object.keys(X.ACTIVITY).map(k => `<option ${k === "Moderate" ? "selected" : ""}>${k}</option>`).join("")}</select></label>` + (r != null ? `<div class="result"><b>${r} cal/day</b></div>` : "");
  if (s.id === "macro") body = num("c", "Daily Calories", "2000") + `<label class="field">Goal${segmented("goal", Object.keys(X.MACRO_SPLITS), "Maintenance")}</label>` + (r ? `<div class="result macros"><span style="color:var(--red)">Protein<b>${r.protein}g</b></span><span style="color:var(--blue)">Carbs<b>${r.carbs}g</b></span><span style="color:var(--amber)">Fats<b>${r.fats}g</b></span></div>` : "");
  if (s.id === "plate") body = num("t", `Target Weight (${u})`) + num("b", `Bar Weight (${u})`, u === "kg" ? "20" : "45") + (r ? `<div class="result">${r.underBar ? `That's less than the ${r.bar} ${u} bar.` : !r.plates.length ? "Just the bar." : `<small>Plates Per Side</small><b>${r.plates.join(" + ")}</b>`}${!r.underBar && !r.exact ? `<p class="warn">Standard plates can't make this exactly. Closest: ${r.closest} ${u}, ${r.short} ${u} short per side.</p>` : ""}</div>` : "");
  if (s.id === "chart") body = num("o", `1RM (${u})`) + (r ? `<table class="rm">${r.map(x => `<tr><td>${x.pct}%</td><td>${x.weight} ${u}</td></tr>`).join("")}</table>` : "");
  if (s.id === "scale") body = scaleBody();
  return `<div class="sheet-wrap"><div class="sheet small"><header><h2>${name}</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>${body}${s.id === "scale" ? "" : `<button class="btn primary wide" data-act="calc">Calculate</button>`}</div></div>`;
}
/** Weight Trend tool: weigh-in log with a scale-weight trend. Calories come from the Nutrition tab, so there is one target. */
const dispW = lb => unit() === "kg" ? Math.round(lb / 2.20462 * 10) / 10 : Math.round(lb * 10) / 10;
const parseW = w => (unit() === "kg" ? w * 2.20462 : w);
function scaleBody() {
  if (!weighInAllowed()) return `<p class="muted">Weigh-ins are off right now.</p>`;
  const t = T(), u = unit(), wlog = AS.cleanWeighins(t.weighins).filter(w => w.lb > 0);
  const trend = SCI.weighinTrend(wlog);
  const today = new Date(), iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const lastW = wlog.length ? dispW(wlog.at(-1).lb) : (t.profile?.weight > 0 ? dispW(t.profile.weight) : "");
  return `<div class="row-between"><h3>Trend</h3><small class="muted">${wlog.length ? `${wlog.length} weigh-ins` : "weigh daily, same conditions"}</small></div>
  ${trend ? `<p><b class="${trend.pctPerWeek <= 0.25 && trend.pctPerWeek >= -1 ? "green" : "warn"}">${trend.pctPerWeek >= 0 ? "+" : ""}${trend.pctPerWeek}%/week</b><small> median ${dispW(trend.recent)} ${u} (last 10 days) vs ${dispW(trend.prior)} ${u} · ${trend.entries} entries over ${trend.spanDays} days</small></p>` : `<p class="muted">Log weigh-ins for a few weeks to see your trend.</p>`}
  <div class="row2"><label class="field">Weigh-in (${u})<input name="wlb" inputmode="decimal" value="${esc(String(lastW))}"></label><label class="field">Date<input type="date" name="wdate" value="${iso}"></label></div>
  <button class="btn wide" data-act="logWeighin">Log weigh-in</button>
  <p class="caption">Your calorie and protein targets follow this trend and your training goal.</p>
  <button class="btn wide" data-act="openFuel">Open Nutrition targets</button>`;
}
Object.assign(actions, {
  openTool(el) { openSheet("tool", { id: el.dataset.id }); },
  logWeighin() {
    if (!weighInAllowed()) return note("Weigh-ins are off right now.");
    const t = T(), w = Number(val("wlb")), d = String(val("wdate") || "");
    const lb = Math.round(parseW(w) * 10) / 10;
    if (!(w > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(d) || !(lb >= 50 && lb <= 1500)) return note("Enter a weight and a date to log it.");
    t.weighins = AS.cleanWeighins([...(t.weighins || []), { d, lb, at: Date.now() }]);
    BW.rememberBodyweight(t);
    persist(); saveAnswersToAccount({ edited: false, reason: "weighins" }); render();
  },
  openFuel() { ui.sheet = null; ui.tab = "nutrition"; render(); },
  calc() {
    const s = ui.sheet, n = k => Number(val(k)), radio = k => document.querySelector(`[name="${k}"]:checked`)?.value;
    if (s.id === "orm") s.result = n("r") > 0 && n("w") > 0 ? X.oneRepMax(n("w"), n("r")) : null;
    if (s.id === "bmi" && !(s.result = X.bmi(n("w"), n("h")))) note("Enter your weight and height.");
    if (s.id === "tdee" && !(s.result = X.tdee(n("w"), n("h"), n("a"), radio("g"), val("act")))) note("Enter your weight, height and age.");
    if (s.id === "macro") s.result = X.macros(n("c"), radio("goal"));
    if (s.id === "plate") s.result = { ...X.plateMath(n("t"), n("b"), unit()), bar: n("b") };
    if (s.id === "chart") s.result = X.repMaxChart(n("o"));
    const keep = {}; document.querySelectorAll(".sheet input[name]").forEach(i => { if (i.type !== "radio") keep[i.name] = i.value; });
    render(); for (const [k, v] of Object.entries(keep)) { const i = document.querySelector(`.sheet [name="${k}"]`); if (i) i.value = v; }
  },
});

// ================= Sheets =================
/** The places the Log pain form offers for each kind of pain. Joint, bone and nerve pain name a pain area; muscle pain names a muscle. */
const PAIN_JOINTS = ["Shoulder", "Elbow", "Wrist", "Hip", "Knee", "Ankle", "Neck", "Low back"];
const PAIN_PLACES = { joint: PAIN_JOINTS, bone: [...PAIN_JOINTS, "Ribs", "Other"], nerve: ["Neck", "Low back", "Shoulder", "Elbow", "Wrist", "Hip", "Knee", "Ankle", "Other"] };
const PAIN_PLACE_LABEL = { muscle: "Which muscle", joint: "Which joint", bone: "Where on the bone (the nearest joint)", nerve: "Where you feel it" };
/**
 * Everything the Log pain form holds, with what is picked to begin with: the kind first, then the places that kind can
 * be in. What the player has not touched is guessed from the lift (a joint it loads, or the muscle it trains). The sheet
 * shows this and Save stores it, so the two never disagree.
 */
export function painForm(s) {
  const e = Number.isInteger(s.ei) ? T().active?.exercises?.[s.ei] : null, inWorkout = !!e;
  const kind = PR.PAIN_KINDS.includes(s.kind) ? s.kind : "", lift = e ? e.baseName || e.name : s.exercise || "";
  const places = kind === "muscle" ? [...PR.PAIN_MUSCLES] : PAIN_PLACES[kind] || [...PR.PAIN_AREAS];
  // The area offered to begin with is a joint the lift loads. Never Chest: on a pressing lift that word means the muscle, and as a pain area it means pressure in the chest.
  const jointGuess = inWorkout ? PG.injuryFlags(lift).find(a => a !== "Head" && a !== "Chest" && PR.PAIN_AREAS.includes(a)) || "" : "";
  const muscleGuess = SP.musclesOf(lift)[0] || "";
  const rawArea = kind === "muscle" ? "" : s.area ?? jointGuess, rawMuscle = kind === "muscle" ? s.muscle ?? muscleGuess : "";
  const area = rawArea && places.includes(rawArea) ? rawArea : "", muscle = rawMuscle && places.includes(rawMuscle) ? rawMuscle : "";
  const sev = Math.max(1, Math.min(10, Math.round(Number(s.sev)) || 3));
  const setNo = s.set != null ? String(s.set) : inWorkout && e.sets.length ? String(Math.max(1, e.sets.filter(x => x.completed).length)) : "";
  const today = PS.TODAY_CHOICES.includes(s.today) ? s.today : PS.todayDefault({ severity: sev, area, kind });
  return { e, inWorkout, kind, places, placeLabel: PAIN_PLACE_LABEL[kind] || "Where", area, muscle, sev, setNo, today };
}

export function trainSheets(s) {
  const skip = SKV.skipSheets(s); if (skip) return skip;
  if (s.name === "tool") return toolSheet(s);
  if (s.name === "shortOnTime") return shortSheet(s);
  if (s.name === "limitedGear") return limitedSheet(s);
  if (s.name === "endWorkout") {
    const a = T().active; if (!a) return "";
    const x = WX.exitChoices(a, s.from, { canFinishLater: T().schedule.some(w => RL.sameWorkout(w.workoutType, a.programName)) }); // a recovery or one-off session has no "Finish the Rest" to come back to
    return `<div class="alert-wrap"><div class="alert end-workout" role="dialog" aria-label="${esc(x.title)}"><h3>${esc(x.title)}</h3><p>${esc(x.text)}</p>${x.choices.map(c => `<button class="btn ${c.kind}" data-act="${c.act}">${esc(c.label)}</button>`).join("")}</div></div>`;
  }
  if (s.name === "replaceWorkout") return `<div class="alert-wrap"><div class="alert"><h3>Workout in progress</h3><p>Starting ${esc(s.title)} would replace the workout you have going. Its logged sets would be deleted.</p><button class="btn primary" data-act="resumeCurrent">Resume Current Workout</button><button class="btn danger" data-act="discardAndStart">Discard and Start New</button></div></div>`;
  if (s.name === "picker") {
    const muscles = [...new Set(ui.library.flatMap(e => e.primary))].sort(), equip = [...new Set(ui.library.map(e => e.equipment || "other"))].sort();
    return `<div class="sheet-wrap"><div class="sheet"><header><h2>Add Exercise</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header><input type="search" placeholder="Search" value="${esc(s.q)}" data-input="pickerQ" data-results="pickList" enterkeyhint="search" aria-label="Search exercises" autofocus>
    <div class="row2"><select data-change="pickMuscle"><option value="">Any muscle</option>${muscles.map(m => `<option ${m === s.muscle ? "selected" : ""}>${esc(m)}</option>`).join("")}</select><select data-change="pickEquip"><option value="">Any equipment</option>${equip.map(m => `<option ${m === s.equipment ? "selected" : ""}>${esc(m)}</option>`).join("")}</select></div>
    <div id="pickList">${pickerList()}</div><p class="caption">Exercise data: free-exercise-db (public domain).</p></div></div>`;
  }
  if (s.name === "swapActive") {
    const e = T().active?.exercises[s.ei]; if (!e) return "";
    const pre = activePre(), headMsg = CK.headacheBlockedReason(pre);
    const hasOnlyHeadache = (pre?.conditions || []).includes("headache") && !(pre?.conditions || []).includes("migraine");
    const headBanner = headMsg ? `<p class="card soft caption">${I("warning", { size: 14 })} ${esc(headMsg)}${hasOnlyHeadache ? ` <button type="button" class="btn link" data-act="toggleHeadacheLight">${pre.headacheLight ? "Hide flat moves again" : "Pain is very light: allow flat moves"}</button>` : ""}</p>` : "";
    const r = rungSteps(e), subs = activeSwaps(e), pswaps = progSwaps(e);
    const ladderHtml = r ? `<h4>Easier or harder</h4><p class="caption">Changes this workout and every one after it.</p>${r.down ? `<button class="row-btn" data-act="stepRung" data-ei="${s.ei}" data-name="${esc(r.down)}"><span><b>Easier:</b> ${esc(r.down)}</span></button>` : ""}${r.up ? `<button class="row-btn" data-act="stepRung" data-ei="${s.ei}" data-name="${esc(r.up)}"><span><b>Harder:</b> ${esc(r.up)}</span></button>` : ""}` : "";
    const progHtml = pswaps.length ? `<h4>Swap in your program</h4><p class="caption">Changes this workout and every one after it.</p>${pswaps.map(n => `<button class="row-btn" data-act="swapProgActivePick" data-name="${esc(n)}">${esc(PM.displayName(n, PM.implementOf(n, T().customProgram)))}</button>`).join("")}` : "";
    return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Swap ${esc(e.name)}</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>${headBanner}${ladderHtml}<h4>Substitutes</h4><p class="caption">Approved swaps join your program; the rest are for this workout only.</p>${subs.length ? subs.map(n => `<button class="row-btn" data-act="swapActivePick" data-name="${esc(n)}">${esc(T().customProgram && PM.implementsFor(n, T().customProgram).length ? PM.displayName(n, PM.implementOf(n, T().customProgram)) : n)}</button>`).join("") : `<p class="muted">No substitute with the equipment you have. Tick more on the Equipment tab.</p>`}${progHtml}</div></div>`;
  }
  if (s.name === "swapMove") {
    const e = T().active?.exercises[s.ei]; if (!e?.movements?.length) return "";
    const head = t => `<div class="sheet-wrap"><div class="sheet small"><header><h2>${t}</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>`;
    if (s.mi == null || !e.movements[s.mi]) return `${head("Swap a move")}<p class="caption">Which move in ${esc(e.name)}? The reps stay the same, for this workout only.</p>${e.movements.map((m, mi) => `<button class="row-btn" data-act="swapMoveWhich" data-mi="${mi}">${esc(m.name)}${m.reps ? ` × ${m.reps}` : ""}</button>`).join("")}</div></div>`;
    const m = e.movements[s.mi];
    return `${head(`Swap ${esc(m.name)}${m.reps ? ` × ${m.reps}` : ""}`)}<p class="caption">For this workout only. Reps and timer stay the same.</p>${moveOpts(e, s.mi).map(n => `<button class="row-btn" data-act="swapMovePick" data-name="${esc(n)}">${esc(n)}${m.reps ? ` × ${m.reps}` : ""}</button>`).join("")}</div></div>`;
  }
  if (s.name === "swapProgActive") {
    const e = T().active?.exercises[s.ei]; if (!e) return "";
    return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Swap ${esc(e.name)} in your program</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header><p class="caption">Changes this workout and every one after it.</p>${progSwaps(e).map(n => `<button class="row-btn" data-act="swapProgActivePick" data-name="${esc(n)}">${esc(PM.displayName(n, PM.implementOf(n, T().customProgram)))}</button>`).join("")}</div></div>`;
  }
  if (s.name === "logPain") {
    const key = PR.painKey(String(s.exercise || "").trim().slice(0, 80)), r = L.painRestrictions(store, cur().id)[key]; // entries keep the first 80 characters of a name
    const mine = (T().pain || []).filter(x => x.key === key).sort((a, b) => b.at - a.at).slice(0, 8);
    const f = painForm(s), { e, inWorkout, kind, area, muscle, sev, setNo, today } = f;
    const chip = (k, v, label, on) => `<button type="button" class="chip ${on ? "on" : ""}" data-act="painPick" data-k="${k}" data-v="${esc(String(v))}" aria-pressed="${on}">${esc(label)}</button>`;
    const pick = (v, head, sub) => `<label class="check-row"><input type="radio" name="painToday" value="${v}" data-change="painField" data-k="today" ${today === v ? "checked" : ""}> <span><b>${head}</b><small>${sub}</small></span></label>`;
    const feel = PP.KINDS.find(x => x[0] === kind)?.[2];
    return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Pain: ${esc(s.exercise || "this lift")}</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
      ${r ? `<p class="card soft"><b>Status: ${r.level === "stop" ? "stop this lift — your program takes it out on its own." : "recent pain, watch it."}</b> ${esc(r.reasons.join("; "))}.${r.review ? " Because it was severe or kept coming back, your program keeps it out for the full four weeks." : ""} <button type="button" class="btn sm" data-act="painPlan" data-ex="${esc(s.exercise || "")}">Open your pain plan</button></p>` : ""}
      <p class="caption">One entry changes nothing by itself unless you say so below. Severe or repeated pain takes a lift out of your program. Not medical advice.</p>
      <p><b>What kind of pain</b></p>
      <div class="chips" role="group" aria-label="What kind of pain">${PP.KINDS.map(([v, name]) => chip("kind", v, name, v === kind)).join("")}${chip("kind", "", "Not sure", !kind)}</div>
      ${feel ? `<p class="caption">${esc(PP.kindLabel(kind))} pain: ${esc(feel)}.</p>` : ""}
      <p><b>${f.placeLabel}</b></p>
      <div class="chips" role="group" aria-label="${f.placeLabel}">${kind === "muscle"
        ? f.places.map(m => chip("muscle", m, m, m === muscle)).join("")
        : f.places.map(a => chip("area", a, PP.areaLabel(a), a === area)).join("")}</div>
      ${kind === "muscle" && muscle ? `<p class="caption">Lifts that train your ${esc(muscle.toLowerCase())} are lighter for the next ${PR.musclePainDays(sev)} days.</p>` : ""}
      ${kind === "muscle" && muscle === "Chest" ? `<p class="caption safety-note">${I("warning")} This means a pull or ache in the chest muscle. Pressure, tightness or heaviness in the chest, or pain spreading to your arm, neck or jaw, with breathlessness, sweating or nausea: stop and call emergency services.</p>` : ""}
      ${area === "Head" ? `<p class="caption">Head pain is treated as a same-day headache: today's headache-trigger moves adjust, and your future programming stays as written.</p>` : ""}
      ${area === "Chest" ? `<p class="caption safety-note">${I("warning")} Pressure, tightness or heaviness in the chest, or pain spreading to your arm, neck or jaw, with breathlessness, sweating or nausea: stop and call emergency services. A sore rib or chest muscle that hurts when you press on it or twist belongs under Ribs or chest wall.</p>` : ""}
      ${inWorkout && e.sets.length ? `<p><b>Which set it came on</b></p><div class="chips" role="group" aria-label="Which set">${e.sets.map((_, i) => `<button type="button" class="chip ${String(i + 1) === setNo ? "on" : ""}" data-act="painSet" data-v="${i + 1}" aria-pressed="${String(i + 1) === setNo}">Set ${i + 1}</button>`).join("")}</div>` : ""}
      <p><b>How bad</b> <small class="muted">1 is a twinge, 10 is the worst</small></p>
      <div class="chips pain-sev" role="group" aria-label="How bad, 1 to 10">${Array.from({ length: 10 }, (_, i) => chip("sev", i + 1, String(i + 1), i + 1 === sev)).join("")}</div>
      ${inWorkout ? `<fieldset class="pain-today"><legend>For the rest of today</legend>
        ${pick("keep", "Keep going", "Nothing changes today. The entry still counts in your pain plan.")}
        ${pick("stop", "Stop this exercise here", "The sets you have done stay logged. The rest of it is left out.")}
        ${pick("route", `Stop it, and swap or skip what ${kind === "muscle" ? "trains the same muscle" : "loads the same area"}`, `Later exercises in this workout that ${kind === "muscle" ? "train it" : "load it"} are swapped or skipped. You can undo a skip from the workout.`)}</fieldset>` : ""}
      <label class="field">Note<input name="painNote" maxlength="280" placeholder="Optional" value="${esc(s.note || "")}" data-change="painField" data-k="note"></label>
      <button class="btn primary" data-act="savePain">Save pain entry</button>
      ${mine.length ? `<h4>Logged for this lift</h4>${mine.map(m => `<div class="row-between"><small>${new Date(m.at * 1000).toLocaleDateString()} · severity ${m.severity}${m.set ? ` · set ${m.set}` : ""}${m.muscle ? " · " + esc(m.muscle.toLowerCase()) : ""}${m.area ? " · " + esc(PP.areaLabel(m.area)) : ""}${m.kind ? " · " + esc(PP.kindLabel(m.kind).toLowerCase()) : ""}</small><button class="linkish danger" data-act="deletePain" data-id="${esc(m.id)}">Delete</button></div>`).join("")}` : ""}
    </div></div>`;
  }
  if (s.name === "limitForm") {
    const e = T().active?.exercises?.[s.ei]; if (!e) return "";
    const opts = FL.limiterOptions(e);
    const curLim = e.fatigue?.muscle || e.limiter || "";
    const rating = e.fatigue?.mode && e.fatigue?.value != null ? e.fatigue : FL.exerciseRating(e);
    const effVal = rating ? `${rating.mode}:${rating.value}` : "";
    const groupOf = r => opts.filter(o => o.role === r);
    const optHtml = list => list.map(o => `<option value="${esc(o.id)}" ${curLim.toLowerCase() === o.id.toLowerCase() ? "selected" : ""}>${esc(o.label)}</option>`).join("");
    const effOpts = [
      ...Array.from({ length: 6 }, (_, i) => [`rir:${i}`, `${i} RIR`]),
      ...Array.from({ length: 6 }, (_, i) => [`rpe:${i + 5}`, `RPE ${i + 5}`]),
    ];
    return `<div class="sheet-wrap"><div class="sheet small"><header><h2>What fatigued?</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
      <p class="caption">Pick the muscle group that hit your effort limit on ${esc(e.name)}. Future exercises, sets, reps, and rest adapt from this.</p>
      <label class="field">Muscle or bottleneck<select name="limiter"><option value="">Nothing — clear it</option>${groupOf("target").length ? `<optgroup label="Target muscles">${optHtml(groupOf("target"))}</optgroup>` : ""}${groupOf("secondary").length ? `<optgroup label="Supporting muscles">${optHtml(groupOf("secondary"))}</optgroup>` : ""}${groupOf("systemic").length ? `<optgroup label="Other limiters">${optHtml(groupOf("systemic"))}</optgroup>` : ""}</select></label>
      <label class="field">Effort reached<select name="limiterEffort"><option value="">Use logged set rating</option>${effOpts.map(([v, l]) => `<option value="${v}" ${effVal === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <button class="btn primary" data-act="saveLimiter">Save</button>
    </div></div>`;
  }
  if (s.name === "howTo") {
    const e = s.ex || T().active?.exercises?.[s.ei];
    if (!e) return "";
    const entry = (e.exerciseID && ui.libraryById.get(e.exerciseID)) || ui.libraryByName.get(P.normalizeName(e.baseName || e.name)) || null;
    const dir = EG.directionsFor(e, entry);
    const reduced = !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const demo = ED.demoBlock(e.baseName || e.name, { reduced }) || (dir?.name ? ED.demoBlock(dir.name, { reduced }) : "");
    return `<div class="sheet-wrap"><div class="sheet small"><header><h2>${esc(dir?.name || e.name)}</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
    ${demo}${speedOfEx(e) ? `<p class="card soft speed-note"><b>Speed: ${esc(speedOfEx(e).label)}.</b> ${esc(speedOfEx(e).line)}</p>` : ""}${dir ? `${dir.cue ? `<p class="card soft"><b>Cue:</b> ${esc(dir.cue)}</p>` : ""}
      ${dir.steps?.length ? `<h4>Steps</h4><ol>${dir.steps.map(i => `<li>${esc(i)}</li>`).join("")}</ol>` : ""}
      ${dir.safety ? `<p class="caption safety-note">${I("warning")} ${esc(dir.safety)}</p>` : ""}
      ${dir.easier ? `<p class="caption"><b>Easier:</b> ${esc(dir.easier)}</p>` : ""}
      ${dir.harder ? `<p class="caption"><b>Harder:</b> ${esc(dir.harder)}</p>` : ""}
      ${dir.effortNote ? `<p class="caption">${esc(dir.effortNote)}</p>` : ""}`
      : `<p class="muted">No step-by-step guide for this exercise yet.</p>`}</div></div>`;
  }
  if (s.name === "repRange") {
    const e = T().active.exercises[s.ei], [lo, hi] = X.repRange(e, T().customRanges);
    return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Rep range</h2></header><p class="caption">Reach the top of the range on every set and the weight goes up.</p>${e.targetRepMin ? `<p class="caption">This workout's program sets ${e.targetRepMin}–${e.targetRepMax} reps.</p>` : ""}<label class="field">Low${stepper("lo", lo, 1, 50)}</label><label class="field">High${stepper("hi", hi, 1, 50)}</label><footer class="row-end"><button class="btn" data-act="defaultRepRange">Use Default</button><button class="btn primary" data-act="saveRepRange">Save</button></footer></div></div>`;
  }
  if (s.name === "summary") { // GUI idea 26: one card, the numbers first, one Done
    const r = s.res, ses = s.session, partly = s.stand?.status === CAL.STATUS.partly;
    const head = partly
      ? `<p class="congrats joy-in" style="--d:0s">${I("half")} <b>Saved as partly done.</b> ${s.stand.done} of ${s.stand.planned} planned sets are logged.${s.stand.canFinish ? " Finish the rest today from Workouts and it counts as done." : ""}</p>`
      : `<p class="congrats joy-in" style="--d:0s">${I("confetti")} <b>Workout complete. Great work!</b>${s.stand ? " That was the rest of it: every planned set is done." : ses.plan && ses.plan.done >= ses.plan.sets ? " You did every planned set." : ""}</p>`;
    const stats = `<div class="stats3">${(h => `<div class="stat joy-in" style="--d:.05s"><small>${h.label}</small><b>${h.label === "Volume" ? `${fmt(X.toDisplay(volumeOf(ses), unit()))} ${unit()}` : esc(h.value)}</b></div>`)(X.sessionHeadline(ses, unit()))}<div class="stat joy-in" style="--d:.15s"><small>Sets</small><b>${setsOf(ses)}</b></div><div class="stat xp-big joy-in" style="--d:.25s"><small>XP</small><b id="sumXP">+${r.xpGained || 0}</b></div></div>`;
    const recs = r.records?.length ? VP.summaryRecords(r.records) : r.prs ? `<p class="joy-in" style="--d:.4s">${I("trophy")} New best estimated max: ${plural(r.prs, "personal record")}</p>` : "";
    const extra = [
      r.flagged ? `<p class="warn">This session looked implausible, so it earned no XP.</p>` : "",
      r.achievements?.length ? `<p class="fin-row">${I("medal")} <span>Unlocked: ${r.achievements.map(a => esc(a.title)).join(", ")}</span></p>` : "",
      CKV.checkinBlock(ses),
      r.learned?.length ? `<details class="learned"><summary>${I("brain")} Your program learned ${plural(r.learned.length, "thing")}</summary>${r.learned.map(n => `<p class="caption">${esc(n)}</p>`).join("")}</details>` : "",
      s.credit?.parts.length ? `<div class="wk-credit"><b>${s.credit.complete ? "Today is covered" : "Counted toward today"}</b>${creditRows(s.credit.parts)}${s.credit.untimed.length ? `<p class="caption">${esc(s.credit.untimed.map(u => u.name).join(", "))} has no time yet. Add the minutes on the Workouts page.</p>` : ""}</div>` : "",
      s.next && !(s.credit?.parts.length && !s.credit.complete) ? `<p class="fin-row next-up">${I("arrow")} <span><b>Next: ${esc(s.next)}</b><small>Ready on your Workouts page, with new targets on each exercise.</small></span></p>` : "",
    ].filter(Boolean).join("");
    return `<div class="sheet-wrap"><div class="sheet small fin-sheet"><header><h2>${partly ? "Session Saved" : "Session Complete"}</h2></header>
    <section class="fin-card">${head}${stats}${recs}${extra ? `<div class="fin-more">${extra}</div>` : ""}</section>
    <footer class="fin-foot"><button class="btn primary wide" data-act="summaryDone">Done</button></footer></div></div>`;
  }
  if (s.name === "session") {
    const ses = T().sessions.find(x => x.id === s.id); if (!ses) return "";
    const fmtSet = (e, x) => {
      const main = e.tracking === "timed" ? (CL.logsDistance(e) ? CL.setLine(x, e, unit()) : mmss(x.durationSecs || 0))
        : BA.isBoxSquatMove(e) && !x.weight ? `${x.reps} reps${(x.boxIn ?? e.boxIn) > 0 ? ` @${SU.boxDisplay(x.boxIn ?? e.boxIn, unit())}${unit() === "kg" ? "cm" : "in"}` : ""}`
        : BA.isBodyweightSquat(e) && !x.weight ? `${x.reps} reps${x.angle != null ? ` @${x.angle}°` : ""}`
        : `${x.assistLb ? `−${disp(x.assistLb)}` : disp(x.weight)} ${unit()} × ${x.reps}${e.tracking === "bodyweight" && x.angle != null ? ` @${x.angle}°` : ""}`;
      const rt = EF.displayRating(x).aria;
      return rt && rt !== "done" ? `${main} · ${rt}` : main;
    };
    const draft = CAL.cleanPartialDraft(ses.partialDraft);
    const savedMore = draft?.exercises?.length ? `<h4>Saved for later</h4>${draft.exercises.map(e => `<p class="caption"><b>${esc(e.name)}</b>: ${e.sets.length ? e.sets.map(x => esc(fmtSet(e, x))).join(", ") : ""}${e.effort > 0 ? `${e.sets.length ? " · " : ""}RPE ${e.effort}` : ""}${e.note ? ` · ${esc(e.note)}` : ""}</p>`).join("")}` : "";
    return `<div class="sheet-wrap"><div class="sheet small"><header><h2>${esc(ses.programName || "Workout")}</h2><button class="btn sm" data-act="closeSheet">Close</button></header><p class="caption">${new Date(ses.date).toLocaleString()}</p>${CKV.checkinBlock(ses)}${ses.exercises.map(e => `<h4>${esc(e.name)}${e.effort > 0 ? ` <small class="muted">· RPE ${e.effort}</small>` : ""}${e.fatigue || e.limiter ? ` <small class="muted">· ${esc(FL.formatFatigueChip(e.fatigue, e.limiter))}</small>` : ""}</h4><ul class="list">${e.sets.map((x, i) => `<li><span>${i + 1}</span><b>${esc(fmtSet(e, x))}</b></li>`).join("")}</ul>`).join("")}${savedMore}${ses.notes ? `<p class="muted">${esc(ses.notes)}</p>` : ""}<div class="row-end"><button class="btn" data-act="editSession" data-id="${ses.id}">Edit Workout</button><button class="btn danger" data-act="deleteSession" data-id="${ses.id}">Delete Workout</button></div></div></div>`;
  }
  if (s.name === "editSession") return sessionEditor(s.draft);
  if (s.name === "history") {
    const list = [...T().sessions].sort((a, b) => new Date(b.date) - new Date(a.date));
    const skipped = SKV.skipHistoryHtml(T());
    return `<div class="sheet-wrap"><div class="sheet"><header><h2>History</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>${list.length ? list.map(x => `<button class="session-row" data-act="sessionDetail" data-id="${x.id}"><div><b>${esc(x.programName || "Workout")}</b><small>${new Date(x.date).toLocaleDateString()} · ${relTime(x.date)}</small></div><div class="right"><small>${plural(setsOf(x), "set")}${(p => p ? `<br>${esc(p)}` : x.continues ? "<br>Rest of an earlier workout" : "")(CAL.partlyText(x, T().sessions))}</small></div></button>`).join("") : skipped ? "" : `<h3>No workouts yet</h3><p class="muted">Finished workouts show up here. Tap one to see every set, edit it or delete it.</p>`}${skipped}</div></div>`;
  }
  return null;
}
/** SessionEditorView: name, date (not in the future), notes, sets; only ticked sets count. XP already earned is not recalculated. */
function sessionEditor(d) {
  const u = unit(), pad = n => String(n).padStart(2, "0"), dt = new Date(d.date);
  const local = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  const nowD = new Date(), max = `${nowD.getFullYear()}-${pad(nowD.getMonth() + 1)}-${pad(nowD.getDate())}T${pad(nowD.getHours())}:${pad(nowD.getMinutes())}`;
  return `<div class="sheet-wrap"><div class="sheet"><header><h2>Edit Workout</h2><button class="btn sm" data-act="closeSheet">Cancel</button></header>
  <label class="field">Workout name<input name="edName" value="${esc(d.programName || "")}" maxlength="80"></label>
  <label class="field">Date<input type="datetime-local" name="edDate" value="${local}" max="${max}"></label>
  <label class="field">Notes<textarea name="edNotes" rows="2" maxlength="1000">${esc(d.notes || "")}</textarea></label>
  ${d.exercises.map((e, ei) => `<section class="card soft"><div class="row-between"><b>${esc(e.name)}</b><button class="btn sm danger" data-act="edRemoveEx" data-ei="${ei}">Remove</button></div>
    ${e.sets.map((x, si) => `<div class="row-wrap edset"><span>${si + 1}</span>${e.tracking === "timed" ? `<label>Seconds<input name="ed-s-${ei}-${si}" inputmode="numeric" value="${x.durationSecs || 0}"></label>${CL.logsDistance(e) ? `<label>${CL.distUnit(u)}<input name="ed-d-${ei}-${si}" inputmode="decimal" value="${CL.distanceValue(x.distanceM, u)}" placeholder="0"></label><label>Steps<input name="ed-st-${ei}-${si}" inputmode="numeric" value="${x.steps || ""}" placeholder="0"></label><label>kcal<input name="ed-k-${ei}-${si}" inputmode="numeric" value="${x.calories || ""}" placeholder="0"></label><label>Avg bpm<input name="ed-h-${ei}-${si}" inputmode="numeric" value="${x.avgHr || ""}" placeholder="–"></label>` : ""}` : `<label>${u}<input name="ed-w-${ei}-${si}" inputmode="decimal" value="${disp(x.weight || 0)}"></label><label>Reps<input name="ed-r-${ei}-${si}" inputmode="numeric" value="${x.reps || 0}"></label>`}${EF.isRirExercise(e) ? `<label>RIR<input name="ed-rir-${ei}-${si}" inputmode="numeric" min="0" max="5" value="${x.rir ?? ""}"></label>` : EF.isRated(e) ? `<label>RPE<input name="ed-rpe-${ei}-${si}" inputmode="numeric" min="5" max="10" value="${x.rpe ?? ""}"></label>` : ""}<label class="check"><input type="checkbox" name="ed-c-${ei}-${si}" ${x.completed ? "checked" : ""}> Done</label><button class="btn sm" data-act="edRemoveSet" data-ei="${ei}" data-si="${si}" aria-label="Remove set">${I("close", { cls: "ico-sm" })}</button></div>`).join("")}
    <button class="btn sm" data-act="edAddSet" data-ei="${ei}">+ Add set</button></section>`).join("")}
  <div class="row2"><input name="edNewEx" placeholder="Add exercise by name" list="edLib"><button class="btn" data-act="edAddEx">Add Exercise</button></div><datalist id="edLib">${ui.library.slice(0, 900).map(e => `<option value="${esc(e.name)}">`).join("")}</datalist>
  <p class="caption">Only ticked sets are saved.</p>
  <footer class="row-end"><button class="btn" data-act="closeSheet">Cancel</button><button class="btn primary" data-act="edSave">Save</button></footer></div></div>`;
}
/** Reads the editor's inputs back into the draft (so add/remove don't lose typing). */
function syncDraft() {
  const d = ui.sheet.draft, q = n => document.querySelector(`[name="${n}"]`);
  if (q("edName")) d.programName = q("edName").value.trim() || null;
  if (q("edNotes")) d.notes = q("edNotes").value.trim() || null;
  const when = q("edDate")?.value ? new Date(q("edDate").value) : null;
  if (when && !isNaN(when)) d.date = new Date(Math.min(when.getTime(), Date.now())).toISOString();
  d.exercises.forEach((e, ei) => e.sets.forEach((x, si) => {
    if (q(`ed-w-${ei}-${si}`)) x.weight = Math.max(0, X.fromDisplay(Number(q(`ed-w-${ei}-${si}`).value) || 0, unit()));
    if (q(`ed-r-${ei}-${si}`)) x.reps = Math.max(0, Math.round(Number(q(`ed-r-${ei}-${si}`).value) || 0));
    if (q(`ed-s-${ei}-${si}`)) x.durationSecs = Math.max(0, Math.round(Number(q(`ed-s-${ei}-${si}`).value) || 0));
    if (q(`ed-d-${ei}-${si}`)) { const m = CL.toMeters(q(`ed-d-${ei}-${si}`).value, unit()); if (m === null) delete x.distanceM; else if (m !== undefined) x.distanceM = m; }
    if (q(`ed-st-${ei}-${si}`)) { const v = CL.cleanCount(q(`ed-st-${ei}-${si}`).value, 1_000_000); if (v === null) delete x.steps; else if (v !== undefined) x.steps = v; }
    if (q(`ed-k-${ei}-${si}`)) { const v = CL.cleanCount(q(`ed-k-${ei}-${si}`).value, 100_000); if (v === null) delete x.calories; else if (v !== undefined) x.calories = v; }
    if (q(`ed-h-${ei}-${si}`)) { const hr = CL.cleanHr(q(`ed-h-${ei}-${si}`).value); if (hr === null) delete x.avgHr; else x.avgHr = hr; }
    if (q(`ed-rir-${ei}-${si}`)) { const raw = q(`ed-rir-${ei}-${si}`).value.trim(); if (raw === "") x.rir = null; else { const v = Math.round(Number(raw)); if (Number.isFinite(v)) x.rir = Math.max(0, Math.min(5, v)); } }
    if (q(`ed-rpe-${ei}-${si}`)) { const raw = q(`ed-rpe-${ei}-${si}`).value.trim(); if (raw === "") delete x.rpe; else { const v = Math.round(Number(raw)); if (Number.isFinite(v)) { x.rpe = Math.max(5, Math.min(10, v)); x.rir = EF.rirFromRpe(x.rpe); } } }
    if (q(`ed-c-${ei}-${si}`)) x.completed = q(`ed-c-${ei}-${si}`).checked;
  }));
  return d;
}
/** Pure: the saved session after an edit. Drops unticked sets and empty exercises; keeps id; never dates into the future. */
export function applySessionEdit(original, draft, nowMs = Date.now()) {
  const exercises = draft.exercises.map(e => ({ ...e, sets: e.sets.filter(x => x.completed) })).filter(e => e.sets.length);
  const date = new Date(Math.min(new Date(draft.date).getTime() || new Date(original.date).getTime(), nowMs)).toISOString();
  return { ...original, programName: draft.programName ?? null, notes: draft.notes ?? null, date, exercises, updatedAt: new Date(nowMs).toISOString(), clientRev: (original.clientRev || 0) + 1 };
}
globalThis.__changes.pickMuscle = el => { ui.sheet.muscle = el.value; render(); };
/** A field of the pain sheet changed: keep it on the sheet and draw again, so the choice for today follows. The note is only kept (drawing again would take a tap on Save away). */
Object.assign(actions, {
  /** A chip on the Log pain form. Kind, place and muscle switch off when tapped again; a new kind starts its places over. */
  painPick(el) {
    const s = ui.sheet; if (s?.name !== "logPain") return;
    const k = el.dataset.k, v = el.dataset.v, f = painForm(s);
    if (k === "sev") s.sev = Number(v);
    else if (k === "kind") { s.kind = v; delete s.area; delete s.muscle; }
    else if (k === "area" || k === "muscle") s[k] = f[k] === v ? "" : v;
    render();
  },
  /** The set the pain came on at. A second tap on the one that is picked clears it. */
  painSet(el) { const s = ui.sheet; if (s?.name !== "logPain") return; s.set = painForm(s).setNo === String(el.dataset.v) ? "" : el.dataset.v; render(); },
  savePain() {
    const s = ui.sheet; if (s?.name !== "logPain") return;
    const p = cur(), exercise = s.exercise || "", ei = s.ei, f = painForm(s), area = f.area || null, muscle = f.muscle || null;
    // In a workout the player says what happens today: carry on, stop this exercise, or stop it and route around the area or the muscle (pain-skip.mjs).
    const today = f.inWorkout ? globalThis.document.querySelector('[name="painToday"]:checked')?.value || f.today : "keep";
    try { L.logPain(store, p.id, { exercise, severity: f.sev, area, kind: f.kind || null, muscle, set: f.setNo ? Number(f.setNo) : null, note: val("painNote") || s.note || "" }); }
    catch (err) { note(err.message.replace(/^Invalid pain event: /, "Pain entry: ")); return; }
    const acc = PM.accommodatePain(T(), Date.now());
    const changes = today === "route" ? actions.painInWorkout?.(ei, area, muscle) || "" : today === "stop" ? actions.painStopHere?.(ei) || "" : "";
    persist(); syncPainLog(p.id); if (acc.changed) saveAnswersToAccount({ edited: false, reason: "answers" });
    closeSheet();
    const held = muscle ? ` Lifts that train your ${muscle.toLowerCase()} are lighter for the next ${PR.musclePainDays(f.sev)} days.` : "";
    if (changes) return note(`Pain logged. ${changes}${acc.changed ? " " + acc.notes[0] : ""}${held}`);
    if (acc.changed) return note(`Pain logged. ${acc.notes[0]}${held}`);
    const r = L.painRestrictions(store, p.id)[PR.painKey(exercise)];
    note((r?.level === "stop" ? "Pain logged. That lift is already out of your program." : r?.level === "watch" ? "Pain logged. That lift is eased until it settles." : "Pain logged.") + held);
  },
});
globalThis.__changes.painField = el => { if (ui.sheet?.name !== "logPain") return; ui.sheet[el.dataset.k] = el.value; if (el.dataset.k !== "note") render(); };
globalThis.__changes.pickEquip = el => { ui.sheet.equipment = el.value; render(); };
