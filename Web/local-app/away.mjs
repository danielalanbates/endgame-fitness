// away.mjs — what the program does when the player has been away: it waits for them, and the first workouts back are lighter.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Pure logic, no screens.
//  - Whole calendar weeks with no workout do not count as mesocycle weeks (the program waits at the week you were on), so a
//    two-week trip does not land you in the deload or the peak week. This is the "Repeat this week" button, done for you.
//  - The first workout after a break starts lighter: the longer the break, the bigger the trim, and one more rep in reserve
//    after two weeks. Nothing is skipped and every number can still be edited.
export const DAY = 864e5;
const dayStart = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
const weekStart = ms => { const d = new Date(dayStart(ms)); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
const isRecovery = s => /recovery|steps|breathing|before bed|stretch|^rehab$/i.test(String(s?.programName || ""));

/** Time of the last real workout (recovery and steps do not count), or null. */
export function lastTrainingAt(sessions) {
  let best = null;
  for (const s of sessions || []) { if (isRecovery(s)) continue; const at = new Date(s?.date).getTime(); if (Number.isFinite(at) && (best == null || at > best)) best = at; }
  return best;
}
/** Whole days since the last real workout (null when there has been none). */
export function daysAway(sessions, now = Date.now()) {
  const last = lastTrainingAt(sessions);
  return last == null ? null : Math.max(0, Math.round((dayStart(now) - dayStart(last)) / DAY));
}
/** The trim for the first workout back: { days, factor, rirAdd, text } or null when the break was short (under 8 days). */
export function layoffTrim(days) {
  if (!(days >= 8)) return null;
  const [factor, rirAdd] = days >= 56 ? [0.8, 1] : days >= 28 ? [0.85, 1] : days >= 14 ? [0.9, 1] : [0.95, 0];
  const pct = Math.round((1 - factor) * 100);
  return { days, factor, rirAdd, text: `Welcome back: ${days} days since your last workout, so today's loads start ${pct}% lighter${rirAdd ? " and every set should end with one more rep in reserve" : ""}. Add the weight back over the next sessions.` };
}
/**
 * Slide the mesocycle later by the empty calendar weeks since the last workout, so the program waits at the week you were on.
 * Safe to call any number of times: what it did is remembered (t.awaySlid) and only the difference is applied. A new workout, a
 * rebuild that restarts the mesocycle, or "Repeat this week" starts the count fresh. Returns the weeks added by this call.
 */
export function settleAway(t, now = Date.now()) {
  if (!t?.customProgram?.meso?.weeks?.length || t.cycleStartDay == null) return 0;
  const last = lastTrainingAt(t.sessions);
  if (last == null) return 0;
  const m = t.awaySlid && t.awaySlid.last === last && t.awaySlid.to === t.cycleStartDay ? t.awaySlid : null;
  const base = m ? m.base : t.cycleStartDay, had = m ? m.weeks : 0;
  const from = Math.max(weekStart(last), weekStart(base));
  const need = Math.max(0, Math.round((weekStart(now) - from) / (7 * DAY)) - 1);
  if (need === had) return 0;
  const start = new Date(weekStart(base)); start.setDate(start.getDate() + need * 7);
  t.cycleStartDay = start.getTime();
  t.awaySlid = { last, base, weeks: need, to: t.cycleStartDay };
  return need - had;
}
