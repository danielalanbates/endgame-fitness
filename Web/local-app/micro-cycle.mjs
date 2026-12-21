// micro-cycle.mjs — week-to-week regulation of one lift's prescription from how its last session went.
// Pure. It runs after SmartCoach has chosen the week's load and set count and changes only these:
//   • clean week (every set reached the top of the rep range, nothing missed): +1 set (capped) and load up one step;
//   • missed set, a set below the rep range, or pain flagged on the lift: load held (never above last time's heaviest);
//   • missed set or pain flagged: one set fewer (never below 2).
// Deload weeks, metcon and timed or intensifier protocols are left alone, and so is a lift with no session in 14 days.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { roundToLoadable, increment } from "./smart-coach.mjs";
import { fromDisplay, keysFor } from "./tools.mjs";

export const LOOKBACK_DAYS = 14, MIN_SETS = 2;
const DAY_MS = 86400000;
const keyOf = e => e.key || e.exerciseID || e.name;

/** What the newest session in the last 14 days did for this lift: completed sets (lb) and the plan it was run to. */
export function lastExposure(sessions, ex, now = Date.now()) {
  const key = keyOf(ex);
  const recent = (sessions || [])
    .map(s => ({ s, at: typeof s.date === "number" ? s.date * 1000 : Date.parse(s.date) }))
    .filter(x => Number.isFinite(x.at) && now - x.at <= LOOKBACK_DAYS * DAY_MS && x.at <= now + DAY_MS)
    .sort((a, b) => b.at - a.at);
  for (const { s } of recent) {
    const e = (s.exercises || []).find(x => keysFor(key).includes(keyOf(x)));
    if (!e) continue;
    const sets = (e.sets || []).filter(x => x && x.completed !== false && Number(x.reps) > 0)
      .map(x => ({ reps: Number(x.reps), weight: Number(x.weight) || 0 }));
    if (!sets.length) return null;
    return { sets, planned: Number.isInteger(e.plannedSets) ? e.plannedSets : null, repMin: e.targetRepMin ?? null, repMax: e.targetRepMax ?? null };
  }
  return null;
}

/**
 * rx: { sets: [{ reps, weight, completed }], note } from prescribeSets. ex: the planned lift. last: lastExposure().
 * pain: "clear" | "watch" | "stop" for this lift. Returns a new rx; the input is not changed.
 */
export function regulate(rx, ex, { last, pain = "clear", deload = false, unit = "lb", equipment = "barbell" } = {}) {
  if (!rx?.sets?.length || deload || !last || ex.kind === "metcon" || ex.tracking === "timed" || ex.protocol) return rx;
  const lo = last.repMin ?? ex.targetRepMin, hi = last.repMax ?? ex.targetRepMax;
  if (!(lo > 0) || !(hi >= lo)) return rx;

  const planned = last.planned ?? rx.sets.length, done = last.sets.length;
  const heaviest = Math.max(...last.sets.map(s => s.weight));
  const watch = pain === "watch" || pain === "stop";
  const missed = done < planned;
  const shortReps = last.sets.some(s => s.reps < lo);
  const raise = !watch && !missed && last.sets.every(s => s.reps >= hi);
  const bigRaise = raise && last.sets.every(s => s.reps >= hi + 2);
  const hold = watch || missed || shortReps;

  const cap = Math.max(ex.targetSets ?? 0, ex.baseSets ?? 0, rx.sets.length) + 1;
  const fewer = watch || missed, count = Math.min(cap, Math.max(MIN_SETS, rx.sets.length + (fewer ? -1 : raise ? 1 : 0)));
  const stepLb = fromDisplay(increment(equipment, unit), unit);
  const raisedTo = raise ? roundToLoadable(heaviest, unit, equipment) + stepLb * (bigRaise ? 2 : 1) : null;
  const droppedTo = shortReps && !watch ? roundToLoadable(heaviest, unit, equipment) - stepLb : null;
  const rows = Array.from({ length: count }, (_, i) => {
    const r = rx.sets[Math.min(i, rx.sets.length - 1)];
    let weight = r.weight || 0;
    if (weight > 0 && raisedTo) weight = Math.max(weight, raisedTo);
    if (weight > 0 && hold) weight = Math.min(weight, heaviest);
    if (weight > 0 && droppedTo != null && droppedTo > 0) weight = Math.min(weight, droppedTo);
    return { ...r, weight, completed: false };
  });

  const parts = [];
  if (watch) parts.push("Recent pain on this lift: one set fewer and load held.");
  else if (missed) parts.push(`Last time ${done} of ${planned} sets: one set fewer${shortReps && droppedTo > 0 ? " and load down so you can hit the range" : " and load held"}.`);
  else if (shortReps) parts.push(droppedTo > 0 ? `Last time a set fell under ${lo} reps: load down so you can hit the range.` : `Last time a set fell under ${lo} reps: load held.`);
  if (raise) parts.push(`Last time every set reached ${hi} reps: ${count > rx.sets.length ? "one more set and " : ""}load up${bigRaise ? " two steps" : ""}.`);
  return { ...rx, sets: rows, note: [parts.join(" "), rx.note].filter(Boolean).join(" ") || rx.note };
}
