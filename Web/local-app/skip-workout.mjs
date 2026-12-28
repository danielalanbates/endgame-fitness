// skip-workout.mjs — carries out a skip: which workout today's skip is for, and the program changes its reason calls for.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// No screens (views-skip.mjs draws the reason list and the dragon pop-up). The rules live in skip-reasons.mjs; this file applies them
// to a player's training state. Progress is never touched: a skipped day is passed over (rolling.mjs skipDay), never ticked, never
// renumbered, and the finished days keep their day numbers through any rebuild this causes (installProgram stamps them first).
import * as SR from "./skip-reasons.mjs";
import * as RL from "./rolling.mjs";
import * as PM from "./program-model.mjs";
import * as PG from "./program-generator.mjs";
import { todaysWorkout } from "./plan-text.mjs";

const dayKey = ms => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
/** True when a weekly-program player already skipped a workout today (days-on / days-off players move on to the next day instead). */
export const skippedToday = (t, now = Date.now()) => (t?.workoutSkips || []).some(s => dayKey(s.at) === dayKey(now));
/** The weekly schedule entry skipped today, or null (for the "Skipped today" tag). */
export function skippedTodayWorkout(t, now = Date.now()) {
  if (!skippedToday(t, now) || RL.rollingState(t, now)) return null;
  const w = todaysWorkout(t, new Date(now));
  return w && (t.workoutSkips || []).some(s => dayKey(s.at) === dayKey(now) && RL.sameWorkout(s.label, w.workoutType)) ? w : null;
}

/**
 * The workout a Skip today would skip, or null when there is none: { label, k, dayIndex, w }.
 * Days on / days off: the day the cycle is waiting on (not on a rest day, not once today's day is done).
 * Weekly: today's scheduled workout, unless it was done or skipped today. Never while a workout is open.
 */
export function skippable(t, now = Date.now()) {
  if (!t?.schedule?.length || t.active) return null;
  const roll = RL.rollingState(t, now);
  if (roll) return !roll.rest && !roll.trainedToday && roll.k && roll.entry ? { label: roll.entry.workoutType, k: roll.k, dayIndex: roll.entry.dayIndex ?? null, w: roll.entry } : null;
  if (t.scheduleMode === "rolling" && t.customProgram) return null; // a rolling program whose schedule cannot be read as Day 1..N: nothing safe to skip
  const w = todaysWorkout(t, new Date(now));
  if (!w || skippedToday(t, now)) return null;
  const today = new Date(now).toDateString();
  if ((t.sessions || []).some(s => new Date(s.date).toDateString() === today && RL.sameWorkout(s.programName, w.workoutType))) return null;
  return { label: w.workoutType, k: null, dayIndex: w.dayIndex ?? null, w };
}

/** Minutes the skipped day asks for: its main session plus the extra sessions that day (two-a-days). */
export function dayMinutes(t, dayIndex) {
  const days = t?.customProgram?.days;
  if (!Number.isInteger(dayIndex) || !days?.[dayIndex]) return null;
  let m = PG.minutesOf(days[dayIndex]);
  for (let j = dayIndex + 1; j < days.length && days[j].session; j++) m += PG.minutesOf(days[j]);
  return Math.round(m);
}
/** Where the program's deload week is (1-based), or null. */
const deloadWeek = t => { const i = t?.customProgram?.meso?.weeks?.findIndex(w => w.deload) ?? -1; return i >= 0 ? i + 1 : null; };

/** What a skip for `reason` would do, without doing it (the pop-up shows `lines`). */
export function previewSkip(t, reason, { area = null, hurt = null, now = Date.now() } = {}) {
  const target = skippable(t, now);
  return { target, ...SR.planSkip(reason, t?.workoutSkips || [], { now, pos: PM.mesoPosition(t, now), deloadWeek: deloadWeek(t), area, hurt,
    dayMinutes: target ? dayMinutes(t, target.dayIndex) : null, dailyMinutes: t?.programming?.dailyMinutes || 0, rolling: !!target?.k }) };
}

/**
 * Skip today's workout for `reason`. h.logPain({ exercise, area, severity, timing }) writes a pain entry (local-game.mjs logPain, which
 * needs the store). Returns { ok, label, k, lines, rebuilt, changes } or { ok: false, why }. The caller saves and syncs.
 */
export function applySkip(t, { reason, area = null, hurt = null, note = "" }, h = {}, now = Date.now()) {
  if (!SR.REASON_IDS.includes(reason)) return { ok: false, why: "Pick a reason first." };
  if (reason === "pain" && !area) return { ok: false, why: "Pick where it hurts." };
  const noteText = String(note || "").replace(/\s+/g, " ").trim().slice(0, 200);
  const plan = previewSkip(t, reason, { area, hurt, now });
  if (!plan.target) return { ok: false, why: "There's no workout to skip today." };
  const { target, effects, lines } = plan, before = t.customProgram;
  // 1. The skip itself. Days on / days off: the cycle moves on (rolling.mjs). Weekly: the day is marked skipped (calendar.mjs).
  if (target.k) RL.skipDay(t, now);
  const entry = SR.skipEntry({ at: now, label: target.label, k: target.k, dayIndex: target.dayIndex, reason, area, hurt, note: noteText, effects });
  t.workoutSkips = [...(t.workoutSkips || []), entry].slice(-SR.MAX_LOG); // before any rebuild: the volume factor reads it
  // 2. What the reason changes.
  let rebuild = false, painChanged = false;
  for (const e of effects) {
    if (e.type === "trim") {
      const was = t.skipTrim && now <= t.skipTrim.until && t.skipTrim.left > 0 ? t.skipTrim : null;
      t.skipTrim = was ? { factor: Math.min(was.factor, e.factor), rirAdd: Math.max(was.rirAdd, e.rirAdd), left: Math.max(was.left, e.workouts), until: Math.max(was.until, now + e.days * SR.DAY), text: lightText(Math.min(was.factor, e.factor)) }
        : { factor: e.factor, rirAdd: e.rirAdd, left: e.workouts, until: now + e.days * SR.DAY, text: lightText(e.factor) };
    } else if (e.type === "deload") PM.skipToDeload(t, now);
    else if (e.type === "repeatWeek") PM.pushBackWeek(t);
    else if (e.type === "pain") {
      h.logPain?.({ exercise: `Skipped workout: ${target.label}`.slice(0, 80), area: e.area, severity: e.severity, timing: "during" });
      painChanged = true;
    } else if (e.type === "dailyMinutes" && t.programming) {
      t.programming = { ...t.programming, dailyMinutes: e.to, sessionLengthAuto: true };
      t.answersAt = now; // an answer changed: the account save takes this device's answers (account-sync.mjs syncDecision)
      rebuild = true;
    } else if (e.type === "volume") rebuild = true;
  }
  // 3. Rebuild once, keeping the mesocycle week. Pain rebuilds through accommodatePain so its notes land in "What your program learned".
  let rebuilt = false, changes = [];
  if (before?.source === "generated" && t.programming) {
    if (rebuild) {
      PM.buildFromAnswers(t, t.programming, now, { continueMeso: true }); rebuilt = true;
      changes = PM.explainChanges(before, t.customProgram);
      t.lastRebuild = { at: now, changes };
    } else if (painChanged) { const acc = PM.accommodatePain(t, now); rebuilt = !!acc.changed; changes = acc.changed ? acc.notes || [] : []; }
  }
  t.prefs ||= {}; t.prefs.log ||= [];
  const whyLabel = `${SR.reasonById(reason).label.toLowerCase()}${noteText ? `: ${noteText}` : ""}`;
  t.prefs.log.unshift({ at: now, kind: "skip", text: `Skipped ${target.label} (${whyLabel}). ${lines.slice(1, 2).join(" ")}`.trim().slice(0, 300) });
  t.prefs.log = t.prefs.log.slice(0, 20);
  return { ok: true, label: target.label, k: target.k, lines, rebuilt, changes, note: noteText };
}
const lightText = f => `You skipped your last workout, so today's loads start ${Math.round((1 - f) * 100)}% lighter and every set should end with one more rep in reserve.`;
