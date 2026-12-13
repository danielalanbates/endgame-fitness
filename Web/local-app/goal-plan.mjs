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
import { benchmarksFor, goalById } from "./goals.mjs";

const METCON_MIN = 20; // minutes a metcon session adds to the week's conditioning
const STRENGTH_FLOOR_MIN = 90; // every goal keeps some strength work: about two short sessions
const STRENGTH_PER_LIFT_MIN = 25; // each benchmark lift or skill asks for more strength time, up to the cap
const STRENGTH_CAP_MIN = 200;
const MAX_CARDIO_SHARE = 0.7;

/**
 * The training a goal asks for, or null without a goal.
 * `level` is the level the program is built at (programLevel ?? level), so a level-up shows in the plan only once the
 * program has stepped up.
 * @returns {{ goalId, level, cardioMinutes, longestMinutes, metconSessions, mobilitySessions, idealDays, cardioShare,
 *            featured: string[], skills: string[], enduranceLed: boolean }}
 */
export function goalPlan(goal) {
  if (!goal || !goalById(goal.id)) return null;
  const level = goal.programLevel || goal.level;
  const marks = benchmarksFor(goal.id, level);
  const ctx = { goalTimeSecs: goal.goalTimeSecs ?? null };
  const num = b => { const t = typeof b.target === "function" ? b.target(ctx) : b.target; return Number.isFinite(t) ? t : 0; };
  const best = kind => Math.max(0, ...marks.filter(b => b.kind === kind).map(num));
  const cardioMinutes = best("minutes-week"), longestMinutes = best("minutes-session");
  const metconSessions = best("sessions-week"), mobilitySessions = best("mobility-week"), idealDays = best("days-week");
  const featured = [...new Set(marks.filter(b => b.kind === "lift" || b.kind === "reps").flatMap(b => b.match || []))];
  const lifts = marks.filter(b => b.kind === "lift" || b.kind === "reps").map(b => ({ label: b.label, match: b.match || [] }));
  const skills = marks.filter(b => b.kind === "skill").map(b => b.skill);
  const strengthItems = marks.filter(b => b.kind === "lift" || b.kind === "reps" || b.kind === "skill").length;
  const cardioTotal = cardioMinutes + metconSessions * METCON_MIN;
  const strengthMinutes = Math.min(STRENGTH_CAP_MIN, Math.max(STRENGTH_FLOOR_MIN, strengthItems * STRENGTH_PER_LIFT_MIN));
  // The share of the week's sessions that are cardio. A goal with no cardio benchmark leaves the share to the usual mix.
  const cardioShare = cardioTotal > 0 ? Math.min(MAX_CARDIO_SHARE, cardioTotal / (cardioTotal + strengthMinutes)) : null;
  return { goalId: goal.id, level, cardioMinutes, longestMinutes, metconSessions, mobilitySessions, idealDays, cardioShare,
    featured, lifts, skills, enduranceLed: cardioShare != null && cardioShare >= 0.5 };
}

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
