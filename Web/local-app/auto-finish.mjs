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
import { rollingState, dayGroups, sameWorkout } from "./rolling.mjs";

const logsItself = e => e?.protocol === "tabata" || e?.protocol === "amrap";
const isWarmupLike = e => e?.kind === "warmup" || e?.ramp === true || /^\s*warm-?up\s*:/i.test(String(e?.name || ""));
/** True when the exercise was skipped or finished. Warm-ups and ramp sets are not the plan, so unticked ones never hold the workout open. */
export const isResolved = e => {
  if (!e) return true;
  if (e.skipped || isWarmupLike(e)) return true;
  const sets = e.sets || [];
  if (!sets.length) return true; // nothing to do on it
  return logsItself(e) ? sets.some(s => s.completed) : sets.every(s => s.completed);
};
/** True when every exercise is done or skipped and at least one set was done. */
export const workoutResolved = a => !!a && (a.exercises || []).length > 0 && a.exercises.every(isResolved) && a.exercises.some(e => (e.sets || []).some(s => s.completed));

const dayLabel = w => String(w?.dayOfWeek || "").split("·")[0].trim();
/** The schedule entry the finished session was trained from, or null for off-plan work. */
const entryOfSession = (t, session) => (t?.schedule || []).find(w => sameWorkout(w.workoutType, session?.programName)
  && (Number.isInteger(session?.dayIndex) ? w.dayIndex === session.dayIndex : w.dayIndex == null)) || null;

/** Done-ness for one schedule entry on the session's day. Mirrors views-train.mjs doneToday. */
const entryDoneOn = (t, w, dayStr) => {
  const wd = String(w?.dayOfWeek || "").split("·")[0].trim() || null;
  return (t.sessions || []).some(s => {
    if (new Date(s.date).toDateString() !== dayStr || !sameWorkout(s.programName, w.workoutType)) return false;
    if (Number.isInteger(s.dayIndex) && Number.isInteger(w.dayIndex)) return s.dayIndex === w.dayIndex;
    if (!wd || /^Day \d+$/i.test(wd)) return true;
    return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date(s.date).getDay()] === wd;
  });
};

/**
 * Another session of the finished session's own day with nothing logged on it, or null. Finishing workout 1 of a
 * two-session day lines that one up next — not the next day (Daniel, 2026-12-19).
 */
export function undoneSameDay(t, session, now = Date.now(), covered = new Set()) {
  const sched = t?.schedule || []; if (!sched.length || !session) return null;
  const mine = entryOfSession(t, session);
  if (!mine) return null;
  const group = dayGroups(t).find(g => g.entries.some(e => sched[e.idx] === mine));
  if (!group) return null;
  const dayStr = new Date(session?.date ?? now).toDateString();
  for (const e of group.entries) {
    const w = sched[e.idx];
    if (w !== mine && !covered.has(e.idx) && !entryDoneOn(t, w, dayStr)) return { index: e.idx, workout: w };
  }
  return null;
}

/**
 * What comes after `session` (already saved on `t`): { index, workout, label } or null when it cannot be told.
 * `index` is the position in `t.schedule`; the Workouts page shows the day that holds it (rolling.mjs groupIndexOf).
 * A still-undone session of the same day wins over the next day — until the cycle is done, when the boundary wins
 * (rest day(s), then the next cycle's Day 1; leftover extras stay startable on their day pages).
 */
export function nextWorkout(t, session, now = Date.now(), covered = new Set()) {
  const sched = t?.schedule || []; if (!sched.length) return null;
  let w = null, roll = null;
  try { roll = rollingState(t, now); w = roll?.nextEntry || null; } catch { w = null; }
  if (!roll?.cycleDone) {
    const same = undoneSameDay(t, session, now, covered); // `covered`: sessions today's other work already did (manual-credit.mjs)
    if (same) { const day = dayLabel(same.workout); return { index: same.index, workout: same.workout, label: [day, same.workout.workoutType].filter(Boolean).join(" · ") }; }
  }
  if (!w) { // a weekly program: the entry after the one actually done (not the first entry of its day)
    const done = entryOfSession(t, session);
    if (!done || sched.length < 2) return null;
    w = sched[(sched.indexOf(done) + 1) % sched.length];
  }
  const index = sched.indexOf(w); if (index < 0) return null;
  const day = dayLabel(w);
  // opensAt: the cycle just finished, so the next workout (the next cycle's Day 1) waits for the rest day(s).
  const opensAt = roll?.cycleDone && roll.off > 0 ? roll.openFrom : null;
  return { index, workout: w, label: [day, w.workoutType].filter(Boolean).join(" · "), opensAt, restDays: opensAt ? roll.off : 0 };
}
