// goal-plan.mjs — what a pursuit goal asks of the training, read from the goal's own benchmarks.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
//
// Daniel, 2026-12-13: "The goal should be driving the workout, but the user should be driving the limitations."
//
// Two sides, kept apart on purpose:
//  - The GOAL decides what the training is for: how much of the week is cardio, how long the long session should be,
//    which lifts are the main lifts, how many metcon / mobility sessions, which skills to practise, how many days it
//    ideally wants. All of it comes from the goal's benchmarks at the program's level (goals.mjs benchmarksFor), so the
//    Goals page and the program can never disagree about what the goal needs.
//  - The USER decides the limits: days per week or on/off schedule, session length and daily time, equipment, injuries.
//    The generator treats those as hard walls. The plan never changes them; when a goal asks for more than the limits
//    allow, program-generator reports the gap ("Where this program falls short") instead of breaking a limit.
import { benchmarksFor, goalById, LEVEL_IDS } from "./goals.mjs";
import { DEFAULT_EVENTS } from "./strongman.mjs";

const CARDIO_SESSION_MIN = 60; // minutes of cardio in a typical cardio session
const MAX_CARDIO_SHARE = 0.7;
/** A goal that is four-fifths lifting or more keeps cardio to one training day in six; the rest of its cardio minutes ride
 *  along as extra sessions and finishers, never in place of a lifting day. */
const LIFT_LED = 0.8, LIFT_LED_CARDIO = 1 / 6;
const PRIORITY_KEYS = ["muscle", "strength", "longevity", "mobility", "fatloss", "conditioning", "sport"];
/** The share of the training each priority gets under this goal ({ muscle: 0.85, ... }, summing to 1), or null when the goal
 *  leaves that to the order of its priorities. */
export function goalMix(goal) {
  const mix = goal && goalById(goal.id)?.mix;
  if (!mix) return null;
  const sum = PRIORITY_KEYS.reduce((n, k) => n + (Number(mix[k]) || 0), 0);
  return sum > 0 ? Object.fromEntries(PRIORITY_KEYS.map(k => [k, (Number(mix[k]) || 0) / sum])) : null;
}
/** The catalog's skill ids → the gymnastics ladder ids (gymnastics.mjs). */
const SKILL_ID = { muscleup: "muscleUp", frontlever: "frontLever" };

/**
 * The training a goal asks for, or null without a goal.
 * `level` is the level the program is built at (programLevel ?? level), so a level-up shows in the plan only once the
 * program has stepped up.
 * @returns {{ goalId, level, cardioMinutes, longestMinutes, metconSessions, mobilitySessions, idealDays, cardioShare,
 *            featured: string[], skills: string[], olympic: string[], eventSessions: number, events: string[], enduranceLed: boolean }}
 */
export function goalPlan(goal) {
  if (!goal || !goalById(goal.id)) return null;
  const level = goal.programLevel || goal.level;
  const marks = benchmarksFor(goal.id, level);
  const ctx = { goalTimeSecs: goal.goalTimeSecs ?? null };
  const num = b => { const t = typeof b.target === "function" ? b.target(ctx) : b.target; return Number.isFinite(t) ? t : 0; };
  const best = kind => Math.max(0, ...marks.filter(b => b.kind === kind).map(num));
  const cardioMinutes = best("minutes-week"), longestMinutes = best("minutes-session");
  const metconSessions = best("sessions-week"), mobilitySessions = best("mobility-week");
  // Strongman events (strongman.mjs): how many event sessions a week, and which events the goal trains.
  const eventSessions = best("events-week"), events = eventSessions > 0 ? (goalById(goal.id).events || DEFAULT_EVENTS) : [];
  // Days: the goal's own days benchmark, or a `trainDays` hint on goals that do not measure days (CrossFit).
  const idealDays = best("days-week") || goalById(goal.id).trainDays?.[LEVEL_IDS.indexOf(level)] || 0;
  const featured = [...new Set(marks.filter(b => b.kind === "lift" || b.kind === "reps").flatMap(b => b.match || []))];
  const lifts = marks.filter(b => b.kind === "lift" || b.kind === "reps").map(b => ({ label: b.label, match: b.match || [] }));
  const skills = marks.filter(b => b.kind === "skill").map(b => SKILL_ID[b.skill] || b.skill);
  // Clean and jerk / snatch are practised as power work (they are not in the lift catalog): library-exact names, in benchmark order.
  const olympic = marks.filter(b => b.kind === "lift" && b.key === "cleanjerk").map(() => "Clean and Jerk").concat(marks.filter(b => b.kind === "lift" && b.key === "snatch").map(() => "Power Snatch"));
  const strengthItems = marks.filter(b => b.kind === "lift" || b.kind === "reps" || b.kind === "skill").length;
  // The share of the week's sessions that are cardio. Cardio minutes become sessions (about an hour each; a metcon replaces a cardio
  // day); the lifts and skills the goal measures set how many lifting sessions it needs (2 to 4). A goal with no cardio or
  // metcon benchmark leaves the share to the usual mix.
  const cardioSessions = Math.max(cardioMinutes / CARDIO_SESSION_MIN, metconSessions);
  const strengthSessions = Math.min(4, Math.max(2, Math.ceil(strengthItems / 2)));
  const mix = goalMix(goal), liftLed = !!mix && mix.muscle + mix.strength >= LIFT_LED;
  const cardioShare = cardioSessions > 0 ? Math.min(liftLed ? LIFT_LED_CARDIO : MAX_CARDIO_SHARE, cardioSessions / (cardioSessions + strengthSessions)) : null;
  return { goalId: goal.id, level, cardioMinutes, longestMinutes, metconSessions, mobilitySessions, idealDays, cardioShare,
    featured, lifts, skills, olympic, eventSessions, events, enduranceLed: cardioShare != null && cardioShare >= 0.5 };
}

// ---------- Training styles: what a player adds when they set their own priorities ----------
// Daniel, 2026-12-18: the player picks between following a goal and setting priorities themselves. Without a goal, these styles
// bring in the specialised work a goal would otherwise ask for. A goal, when followed, decides all of this on its own.
/** [id, label, icon, what it adds] */
export const STYLES = [
  ["strongman", "Strongman events", "stone", "Two event sessions a week: yoke, log, farmer's walk, stones and sled, with a substitute when an implement is missing."],
  ["olympic", "Olympic lifts", "barbell", "Clean and jerk and power snatch as technical power work on two lifting days."],
  ["metcon", "Metcons", "flame", "CrossFit-style AMRAPs, EMOMs and chippers in place of two interval days."],
];
export const STYLE_IDS = STYLES.map(s => s[0]);
/** The plan a set of styles asks for, shaped like goalPlan's (null with no styles). Styles never change days, cardio share or lifts. */
export function stylePlan(styles) {
  const on = (Array.isArray(styles) ? styles : []).filter(id => STYLE_IDS.includes(id));
  if (!on.length) return null;
  const has = id => on.includes(id);
  return { goalId: null, styles: on, level: null, cardioMinutes: 0, longestMinutes: 0, metconSessions: has("metcon") ? 2 : 0, mobilitySessions: 0, idealDays: 0,
    cardioShare: null, featured: [], lifts: [], skills: [], olympic: has("olympic") ? ["Clean and Jerk", "Power Snatch"] : [],
    eventSessions: has("strongman") ? 2 : 0, events: has("strongman") ? [...DEFAULT_EVENTS] : [], enduranceLed: false };
}
/** What the program follows: the goal when there is one, otherwise the player's own training styles (or nothing). */
export const planFor = a => (a?.pursuitGoal ? goalPlan(a.pursuitGoal) : stylePlan(a?.styles));

/** Weekly cardio minutes a built week actually holds (sessions of cardio, intervals and conditioning blocks). */
export function cardioMinutesOf(days) {
  let m = 0;
  for (const d of days || []) for (const it of d.items || []) if (it.kind === "cardio" || it.kind === "intervals" || it.kind === "metcon") m += Number(it.minutes) || 0;
  return Math.round(m);
}

/** The week's session mix (shares of strength / cardio / mobility sessions) once the goal has had its say. A goal with no
 *  cardio or conditioning benchmark leaves the usual mix alone. */
export function mixFor(plan, base) {
  if (!plan || plan.cardioShare == null) return base;
  const c = plan.cardioShare, rest = base.strength + base.mobility || 1;
  return { strength: (1 - c) * base.strength / rest, cardio: c, mobility: (1 - c) * base.mobility / rest };
}
