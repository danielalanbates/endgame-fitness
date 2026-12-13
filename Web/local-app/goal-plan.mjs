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

const CARDIO_SESSION_MIN = 60; // minutes of cardio in a typical cardio session
const MAX_CARDIO_SHARE = 0.7;
/** The catalog's skill ids → the gymnastics ladder ids (gymnastics.mjs). */
const SKILL_ID = { muscleup: "muscleUp", frontlever: "frontLever" };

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
  const metconSessions = best("sessions-week"), mobilitySessions = best("mobility-week");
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
  const cardioShare = cardioSessions > 0 ? Math.min(MAX_CARDIO_SHARE, cardioSessions / (cardioSessions + strengthSessions)) : null;
  return { goalId: goal.id, level, cardioMinutes, longestMinutes, metconSessions, mobilitySessions, idealDays, cardioShare,
    featured, lifts, skills, olympic, enduranceLed: cardioShare != null && cardioShare >= 0.5 };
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
