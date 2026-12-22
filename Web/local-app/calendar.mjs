// calendar.mjs — what each day on the Progress calendar was: done, partly done, missed, or just a day off. Pure logic, no screens.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// The words, as the player sees them in the legend:
//  - "Done":      a workout was finished and every set that was planned for it was done.
//  - "Partly":    a workout was finished but some of its planned sets were not (an exercise skipped, sets left out, stopped early).
//  - "Missed":    nothing was logged on a day the program had a workout waiting (or the player pressed Skip on that day).
//  - nothing:     a rest day, a day before the program began, or a day that has not happened yet.
// Which days "had a workout waiting" comes from the program itself: for days-on / days-off players the cycle is replayed from what
// was actually done (rolling.mjs), so a day the plan was resting is never called missed; for a weekly program it is the weekdays
// in the schedule.
import { rollingState, DAY } from "./rolling.mjs";

export const STATUS = Object.freeze({ done: "done", partly: "partly", missed: "missed" });
export const LEGEND = Object.freeze([
  { key: "done", label: "Done", means: "Every planned set finished" },
  { key: "partly", label: "Partly done", means: "Some of the workout, not all of it" },
  { key: "missed", label: "Missed", means: "A workout day with nothing logged (or skipped)" },
  { key: "rest", label: "Rest / no plan", means: "Nothing was due" },
]);

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** Local midnight `n` days later. Adding 24 hours drifts by an hour at a clock change; this never does. */
export const addDays = (ms, n) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return d.getTime(); };
export const dayStart = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const dayKey = ms => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const isWarmup = e => e?.kind === "warmup" || /^\s*warm-?up\s*:/i.test(String(e?.name || ""));

/**
 * How much of a finished workout was done: { planned, done } in sets. Workouts finished from 7.31.0 on carry the count with them
 * (`session.plan`, which also counts exercises that were skipped). Older ones are read from the exercises they kept: each exercise
 * remembers how many sets were planned. A workout with nothing planned (an empty workout, one logged by hand) counts as done.
 */
export function sessionFill(s) {
  if (s?.plan && Number(s.plan.sets) > 0) return { planned: Number(s.plan.sets), done: Math.min(Number(s.plan.sets), Number(s.plan.done) || 0) };
  let planned = 0, done = 0;
  for (const e of s?.exercises || []) {
    if (isWarmup(e)) continue;
    const have = (e.sets || []).filter(x => x.completed !== false).length, want = Number(e.plannedSets) > 0 ? Number(e.plannedSets) : have;
    planned += Math.max(want, have); done += have;
  }
  return planned > 0 ? { planned, done: Math.min(planned, done) } : { planned: 0, done: 0 };
}
/**
 * The count that goes into a finished workout as `session.plan`, worked out from the live workout: every planned, non-warm-up
 * exercise counts the sets it started with (`sets0`), and what was done is capped at that, so extra sets never hide a skipped
 * exercise. Null when nothing was planned (an empty workout).
 */
export function planCounts(exercises) {
  let sets = 0, done = 0;
  for (const e of exercises || []) {
    if (!e?.planned || isWarmup(e)) continue;
    const want = Number.isFinite(e.sets0) ? e.sets0 : (e.sets || []).length || (e.protocol === "amrap" ? 1 : 0);
    if (want <= 0) continue;
    sets += want; done += Math.min(want, (e.sets || []).filter(x => x.completed).length);
  }
  return sets > 0 ? { sets, done } : null;
}
/** "done" or "partly" for one finished workout. */
export const sessionStatus = s => { const f = sessionFill(s); return f.planned > 0 && f.done < f.planned ? STATUS.partly : STATUS.done; };

/** When the player's program began (the first day a workout could be missed), or null when they have no program. */
export function programStart(t) {
  if (!(t?.schedule || []).length) return null;
  const a = t.scheduleMode === "rolling" ? t.rollingStartDay : t.cycleStartDay;
  const first = (t.sessions || []).map(s => new Date(s?.date).getTime()).filter(Number.isFinite).sort((x, y) => x - y)[0];
  const cands = [a, first].filter(Number.isFinite);
  return cands.length ? dayStart(Math.min(...cands)) : null;
}

/** The weekdays (0 Sunday … 6) a weekly program trains on, from its schedule; an empty set when it cannot be told. */
export function plannedWeekdays(t) {
  const out = new Set();
  for (const w of t?.schedule || []) {
    if (/·\s*(afternoon|evening|midday|morning)/i.test(String(w.dayOfWeek || "")) || t.customProgram?.days?.[w.dayIndex]?.session) continue; // a second session of a day
    const name = String(w.dayOfWeek || "").split("·")[0].trim();
    const i = WEEKDAYS.findIndex(d => d.toLowerCase() === name.toLowerCase() || d.slice(0, 3).toLowerCase() === name.slice(0, 3).toLowerCase() && name.length <= 4);
    if (i >= 0) out.add(i);
  }
  return out;
}

/**
 * The status of every day from `fromMs` to `toMs`: Map of "YYYY-MM-DD" → { status, sets?, skipped? }. Days that are neither done, partly
 * nor missed are left out of the map. `now` is today; today itself is never "missed" (the day is not over).
 */
export function dayStatuses(t, fromMs, toMs, now = Date.now()) {
  const out = new Map(), today = dayStart(now), start = programStart(t);
  const sessions = (t?.sessions || []).map(s => ({ s, at: new Date(s?.date).getTime() })).filter(x => Number.isFinite(x.at)).sort((a, b) => a.at - b.at);
  const byDay = new Map();
  for (const x of sessions) { const k = dayKey(x.at); (byDay.get(k) || byDay.set(k, []).get(k)).push(x.s); }
  const skips = new Set([...(t?.rollSkips || []), ...(t?.workoutSkips || [])].map(x => dayKey(x.at))); // days-on/off skips and skips with a reason (skip-workout.mjs)
  const weekdays = t?.scheduleMode === "rolling" ? null : plannedWeekdays(t);
  for (let d = dayStart(fromMs); d <= toMs && d <= today; d = addDays(d, 1)) {
    const k = dayKey(d), list = byDay.get(k);
    if (list?.length) {
      const fills = list.map(sessionFill), planned = fills.reduce((n, f) => n + f.planned, 0), done = fills.reduce((n, f) => n + f.done, 0);
      out.set(k, { status: list.some(s => sessionStatus(s) === STATUS.partly) ? STATUS.partly : STATUS.done, sets: planned ? `${done} of ${planned} sets` : "", count: list.length });
      continue;
    }
    if (start == null || d < start || d >= today) { if (skips.has(k)) out.set(k, { status: STATUS.missed, skipped: true }); continue; } // today is not over; before the program there was nothing to miss
    if (skips.has(k)) { out.set(k, { status: STATUS.missed, skipped: true }); continue; }
    if (weekdays) { if (weekdays.has(new Date(d).getDay())) out.set(k, { status: STATUS.missed }); continue; }
    // Days on / days off: replay the cycle as it stood that morning, from what had been done before it.
    const before = { ...t, sessions: sessions.filter(x => x.at < d).map(x => x.s), rollSkips: (t.rollSkips || []).filter(x => x.at < d) };
    const r = rollingState(before, d + 12 * 3600e3);
    if (r && !r.rest && !r.trainedToday) out.set(k, { status: STATUS.missed });
  }
  return out;
}
