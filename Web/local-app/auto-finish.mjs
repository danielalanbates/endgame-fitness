// auto-finish.mjs — "every exercise is done or skipped": the workout finishes by itself, and the next workout is lined up.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Pure logic, no screens. Daniel (2026-12-15): "When a user finishes the last exercise of a workout, and all of them are either
// skipped or done, it should automatically advance to the next workout, and it should congratulate them."
//  - An exercise is RESOLVED when it was skipped, or every one of its sets is done. A Tabata or AMRAP counts once it has been logged
//    (it logs the rounds it did, not a fixed number of sets). Folding a card away is NOT the same as finishing it.
//  - The workout is RESOLVED when every exercise is, and at least one set was really done (all skipped = nothing to save).
//  - The next workout is the one the program has waiting after this one: the next day of a days-on / days-off cycle, else the next
//    entry of the schedule.
import { rollingState } from "./rolling.mjs";

const logsItself = e => e?.protocol === "tabata" || e?.protocol === "amrap";
/** True when the exercise was skipped or finished. */
export const isResolved = e => {
  if (!e) return true;
  if (e.skipped) return true;
  const sets = e.sets || [];
  if (!sets.length) return true; // nothing to do on it
  return logsItself(e) ? sets.some(s => s.completed) : sets.every(s => s.completed);
};
/** True when every exercise is done or skipped and at least one set was done. */
export const workoutResolved = a => !!a && (a.exercises || []).length > 0 && a.exercises.every(isResolved) && a.exercises.some(e => (e.sets || []).some(s => s.completed));

const dayLabel = w => String(w?.dayOfWeek || "").split("·")[0].trim();
/**
 * What comes after `session` (already saved on `t`): { index, workout, label } or null when it cannot be told.
 * `index` is the position in `t.schedule`; the Workouts page shows the day that holds it (rolling.mjs groupIndexOf).
 */
export function nextWorkout(t, session, now = Date.now()) {
  const sched = t?.schedule || []; if (!sched.length) return null;
  let w = null, roll = null;
  try { roll = rollingState(t, now); w = roll?.nextEntry || null; } catch { w = null; }
  if (!w) { // a weekly program: the entry after the one just done
    const i = sched.findIndex(x => (Number.isInteger(session?.dayIndex) ? x.dayIndex === session.dayIndex : x.workoutType === session?.programName));
    if (i < 0 || sched.length < 2) return null;
    w = sched[(i + 1) % sched.length];
  }
  const index = sched.indexOf(w); if (index < 0) return null;
  const day = dayLabel(w);
  // opensAt: the cycle just finished, so the next workout (the next cycle's Day 1) waits for the rest day(s).
  const opensAt = roll?.cycleDone && roll.off > 0 ? roll.openFrom : null;
  return { index, workout: w, label: [day, w.workoutType].filter(Boolean).join(" · "), opensAt, restDays: opensAt ? roll.off : 0 };
}
