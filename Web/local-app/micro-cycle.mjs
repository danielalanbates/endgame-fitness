// micro-cycle.mjs — week-to-week regulation of one lift's prescription from how its last session went.
// Pure. It runs after SmartCoach has chosen the week's load and set count and changes only these:
//   • clean week (every set reached the top of the rep range, nothing missed): +1 set (capped) and load up one step;
//   • missed set, a set below the rep range, or pain flagged on the lift: load held (never above last time's heaviest);
//   • missed set or pain flagged: one set fewer (never below 2).
// Deload weeks, metcon and timed or intensifier protocols are left alone, and so is a lift with no session in 14 days.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { roundToLoadable, increment, trackOf } from "./smart-coach.mjs";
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
    if (s.deload) continue; // a deload week is lighter on purpose: the week before it is what the next one builds on
    const e = (s.exercises || []).find(x => keysFor(key).includes(keyOf(x)));
    if (!e || (trackOf(e) && trackOf(ex) && trackOf(e) !== trackOf(ex))) continue; // the same lift at another rep range has its own progression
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
export function regulate(rx, ex, { last, pain = "clear", deload = false, unit = "lb", equipment = "barbell", snap = null } = {}) {
  if (!rx?.sets?.length || deload || !last || ex.kind === "metcon" || ex.tracking === "timed" || ex.protocol) return rx;
  // 5/3/1 waves plan their own reps (a 3 or a 1 is not a miss) and move their own training max: only pain changes them here.
  if (rx.wave && pain !== "watch" && pain !== "stop") return rx;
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
  const snapFn = typeof snap === "function" ? snap : w => w;
  const raisedTo = raise ? snapFn(roundToLoadable(heaviest, unit, equipment) + stepLb * (bigRaise ? 2 : 1)) : null;
  const droppedTo = shortReps && !watch ? snapFn(roundToLoadable(heaviest, unit, equipment) - stepLb) : null;
  // Bodyweight has no load to drop: when reps fall short, the target falls to what was
  // actually shown (never below 1), so a stuck lift re-prescribes at a makable dose.
  const shown = heaviest > 0 ? null : Math.max(0, ...last.sets.map(s => s.reps || 0));
  const rows = Array.from({ length: count }, (_, i) => {
    const r = rx.sets[Math.min(i, rx.sets.length - 1)];
    let weight = r.weight || 0;
    if (weight > 0 && raisedTo) weight = Math.max(weight, raisedTo);
    if (weight > 0 && hold) weight = Math.min(weight, heaviest);
    if (weight > 0 && droppedTo != null && droppedTo > 0) weight = Math.min(weight, droppedTo);
    if (weight > 0) weight = snapFn(weight);
    const reps = shown != null && shortReps && shown > 0 ? Math.min(r.reps || lo, Math.max(shown, 1)) : r.reps;
    return { ...r, weight, reps, completed: false };
  });

  const parts = [];
  if (watch) parts.push("One set fewer while the pain settles.");
  else if (missed && shortReps && droppedTo > 0) parts.push("One set fewer and a little lighter. Hit every rep.");
  else if (missed) parts.push("One set fewer, same weight. Finish every set.");
  else if (shortReps) parts.push(droppedTo > 0 ? "A little lighter so you can hit every rep." : shown ? `Matched to what you showed: ${shown} reps a set. Build from here.` : `Same weight. Hit at least ${lo} reps on every set.`);
  if (raise) parts.push(count > rx.sets.length ? "Every set hit the top last time: more weight and one more set." : "Every set hit the top last time: more weight.");
  return { ...rx, sets: rows, raised: raise, note: parts.join(" ") || rx.note }; // one sentence: what is different today
}
