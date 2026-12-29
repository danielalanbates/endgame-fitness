// today-card.mjs — the Today card at the top of Home (GUI idea 1, 8.15.0).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
//
// Until 8.15.0 Home had no way to start today's training: the player went to Train, then Workout, then found the day.
// The card says what today is and gives one button for it:
//   a workout in progress  -> Resume (and End, as the old banner did)
//   a training day         -> the workout's name, minutes, its first exercises and Start Workout
//   a training day, done   -> "Done for today" and a link to the week
//   partly done today      -> Finish the Rest
//   a rest day             -> the easy walk (rest-day.mjs), the same card the Workouts page shows
// todayModel() decides; todayCardHtml() draws. Both are pure so they can be tested without a page.
import * as P from "./plan-text.mjs";
import * as RL from "./rolling.mjs";
import * as CAL from "./calendar.mjs";
import * as RD from "./rest-day.mjs";
import * as SW from "./skip-workout.mjs";
import { esc, plural } from "./core.mjs";
import { icon as I } from "./icons.mjs";

const WARM = /^(warm-?up|ramp-up sets|practice set|skill)\b|warm-up:/i;
const recovery = s => s?.programName === "Recovery Session";

/**
 * What Home's Today card shows.
 * @param t player training state ({ schedule, sessions, active, ... })
 * @param plan (w) => planned exercises [{ name, sets, ... }] for a schedule entry (views pass PM.workoutPlan via plansFor)
 */
export function todayModel(t, { now = new Date(), plan = w => (w?.exercises || []).map(P.parseTarget) } = {}) {
  if (!t) return { kind: "none" };
  if (t.active) {
    const done = (t.active.exercises || []).reduce((n, e) => n + (e.sets || []).filter(s => s.completed).length, 0);
    const planned = (t.active.exercises || []).reduce((n, e) => n + (e.sets || []).length, 0);
    return { kind: "active", name: t.active.name || "Workout", done, planned };
  }
  if (!t.schedule?.length) return { kind: "none" };
  const w = P.todaysWorkout(t, now);
  if (!w) {
    const roll = RL.rollingState(t, +now);
    return { kind: "rest", next: roll?.rest && roll.nextEntry ? { day: roll.next, name: roll.nextEntry.workoutType, from: roll.openFrom } : null, ...missedLine(t, now) };
  }
  const todayStr = new Date(now).toDateString();
  const mine = (t.sessions || []).filter(s => !recovery(s) && RL.matchesScheduledDay(s, w.workoutType, w.dayIndex, todayStr));
  const st = CAL.workStatus(mine);
  const items = (plan(w) || []).filter(p => p && p.name);
  const main = items.filter(p => !WARM.test(p.name));
  const base = { name: w.workoutType, minutes: Math.round(Number(w.estimatedDuration) || 0) || null, count: main.length,
    first: main.slice(0, 3).map(p => ({ name: p.name, scheme: P.schemeText(p) })), more: Math.max(0, main.length - 3) };
  if (st?.status === CAL.STATUS.done) return { ...base, kind: "done" };
  if (st?.status === CAL.STATUS.partly) return { ...base, kind: "partly", left: st.left };
  const skipped = !!SW.skippedTodayWorkout(t, +now);
  return { ...base, kind: "workout", ...(skipped ? { skipped: true } : { canSkip: !!SW.skippable(t, +now) }), ...missedLine(t, now) };
}
/** Yesterday's workout, when it was a training day with nothing logged: the Home replan. Weekly programs only
 *  (days-on/off cycles simply wait), never for a day already skipped or on planned time off, never twice. */
function missedLine(t, now) {
  if (t?.scheduleMode === "rolling" || RL.rollingState(t, +now)) return {};
  const y = new Date(now); y.setDate(y.getDate() - 1); y.setHours(12, 0, 0, 0);
  const w = P.todaysWorkout(t, y);
  if (!w) return {};
  const st = CAL.dayStatuses(t, y.getTime(), y.getTime(), +now).get(CAL.dayKey(y.getTime()));
  if (!st || st.status !== CAL.STATUS.missed || st.skipped) return {};
  return { missed: { name: w.workoutType } };
}

const dateLine = now => new Date(now).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });

/** The card, as HTML. */
export function todayCardHtml(m, { now = new Date() } = {}) {
  if (!m || m.kind === "none") return "";
  const kicker = `<small class="today-kicker">Today · ${esc(dateLine(now))}</small>`;
  if (m.kind === "active") {
    return `<section class="card today-card today-live" aria-label="Workout in progress">${kicker}<h2 class="today-name">${esc(m.name)}</h2>
      <div class="today-meta">${I("stopwatch")} Workout in progress · ${plural(m.done, "set")} done${m.planned ? ` of ${m.planned}` : ""}</div>
      ${m.planned ? `<div class="today-bar" role="progressbar" aria-label="Sets done" aria-valuemin="0" aria-valuemax="${m.planned}" aria-valuenow="${m.done}"><i style="width:${Math.round(m.done / m.planned * 100)}%"></i></div>` : ""}
      <div class="today-actions"><button class="btn" data-act="endWorkoutAsk">End</button><button class="btn primary" data-act="resumeWorkout">Resume</button></div></section>`;
  }
  if (m.kind === "rest") {
    return `<section class="card today-card today-rest">${kicker}<h2 class="today-name">${I("battery1")} Rest day</h2>
      <p class="today-meta">${esc(RD.restDayTarget())} ${esc(RD.restDayWhy)}${m.next ? ` Next up: Day ${m.next.day}, ${esc(m.next.name)}.` : ""}</p>${missHtml(m)}
      <div class="today-actions"><button class="btn primary" data-act="startSteps">${esc(RD.restWalkButton())}</button></div></section>`;
  }
  const meta = [m.count ? plural(m.count, "exercise") : "", m.minutes ? `~${m.minutes} min` : ""].filter(Boolean).join(" · ");
  const list = m.first.length ? `<ol class="today-list">${m.first.map(p => `<li><span>${esc(p.name)}</span>${p.scheme ? `<small class="scheme-pill">${esc(p.scheme)}</small>` : ""}</li>`).join("")}${m.more ? `<li class="today-more"><small>+ ${plural(m.more, "more exercise")}</small></li>` : ""}</ol>` : "";
  if (m.kind === "done") {
    return `<section class="card today-card today-done">${kicker}<h2 class="today-name">${esc(m.name)} <span class="tag green">${I("check")} Done</span></h2>
      <p class="today-meta">Done for today. Rest up for the next one.</p>
      <div class="today-actions"><button class="btn" data-act="tab" data-tab="workouts">See Your Week</button></div></section>`;
  }
  const start = m.kind === "partly" ? `Finish the Rest · ${plural(m.left, "set")}` : "Start Workout";
  const skipTag = m.skipped ? ` <span class="tag">Skipped today</span>` : "";
  const skipBtn = m.kind === "workout" && !m.skipped && m.canSkip !== false ? `<button class="btn" data-act="skipOpen">Skip</button>` : "";
  return `<section class="card today-card">${kicker}<h2 class="today-name">${esc(m.name)}${skipTag}</h2>${meta ? `<div class="today-meta">${meta}</div>` : ""}${list}${missHtml(m)}
    <div class="today-actions"><button class="btn" data-act="tab" data-tab="workouts">See the Day</button>${skipBtn}<button class="btn primary today-start" data-act="startToday">${start}</button></div></section>`;
}
/** "Missed yesterday" replan: do the missed workout today, or leave it skipped so the plan moves on. */
const missHtml = m => m?.missed ? `<p class="today-miss">Yesterday's ${esc(m.missed.name)} was missed. <button class="btn link sm" data-act="missDoToday">Do it today</button> <button class="btn link sm" data-act="missSkipIt">Leave skipped</button></p>` : "";
