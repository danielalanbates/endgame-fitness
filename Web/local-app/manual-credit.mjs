// manual-credit.mjs — what a manual (or off-plan) workout already covers of today's planned training. Pure, no DOM.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Until 7.91.0 any manual workout was stamped onto today's open day without looking at it: a walk ticked off a squat day.
// Now the logged work is measured (cardio minutes, interval minutes, mobility minutes, hard sets per muscle group) and matched
// against every planned session of the day. A session counts as done only when its own main work is covered, and what is left
// is what the Workouts page shows and what "Start" loads.
//
// ctx = { planOf(scheduleEntry) → planned items, info(name, exerciseID) → { category, primary, secondary, muscles } | null }
import { MUSCLE_GROUP } from "./progress.mjs";
import { normalizeName, parseTarget, todaysWorkout } from "./plan-text.mjs";
import { dayGroups, sameWorkout, isMainEntry, dayNumberOf } from "./rolling.mjs";
import { isCardioExercise } from "./tools.mjs";

/** Share of the planned work that counts as "done". */
export const STRENGTH_DONE = 0.7, MINUTES_DONE = 0.8;
/** A cardio block shorter than this inside a lifting session is a finisher: it never holds the session open. */
export const CARDIO_REQUIRED_MIN = 10;

const MOBILITY_NAME = /\b(mobility|stretch(es|ing)?|yoga|pilates|foam roll(ing)?|cat[- ]cow|breathing)\b/i;
const HARD_NAME = /\b(intervals?|sprints?|hiit|tabata)\b/i;
const isWarm = (name, kind) => kind === "warmup" || /^(warm-?up|skill:)/i.test(name || "");
const keyOf = name => normalizeName(parseTarget(String(name || "")).name);
const sum = (list, f) => list.reduce((a, x) => a + f(x), 0);

/** A manual workout: logged without starting a planned session. */
export const isManual = s => s?.programName === "Workout";

/** "warmup" | "lift" | "cardio" | "intervals" | "mobility" for a planned item or a logged exercise. */
export function kindOf(x, info) {
  const name = String(x?.name || "");
  if (isWarm(name, x?.kind)) return "warmup";
  if (x.kind === "lift" || x.kind === "metcon") return "lift";
  if (x.kind === "intervals" || x.kind === "mobility") return x.kind;
  if (x.kind === "cardio" || x.kind === "walk" || info?.category === "cardio" || isCardioExercise(x)) return HARD_NAME.test(name) ? "intervals" : "cardio";
  if (info?.category === "stretching" || MOBILITY_NAME.test(name)) return "mobility";
  return "lift";
}

/** Muscle groups worked: 1 for a main mover, 0.5 for a helper. */
function groupsOf(x, info) {
  if (info?.muscles && Object.keys(info.muscles).length) return info.muscles; // the program's own table for its lifts
  const out = {};
  for (const m of x.primaryMuscles?.length ? x.primaryMuscles : info?.primary || []) if (MUSCLE_GROUP[m]) out[MUSCLE_GROUP[m]] = 1;
  for (const m of info?.secondary || []) if (MUSCLE_GROUP[m]) out[MUSCLE_GROUP[m]] ??= 0.5;
  return out;
}
const mainGroups = g => Object.keys(g).filter(k => g[k] >= 1);

/** Everything logged in `sessions`, measured. `untimed` lists cardio logged with no time: it cannot be counted until it has one. */
export function measure(sessions, ctx) {
  const out = { cardio: 0, intervals: 0, mobility: 0, lifts: [], names: [], untimed: [] };
  for (const s of sessions) (s.exercises || []).forEach((e, ei) => {
    const info = ctx.info(e.baseName || e.name, e.exerciseID), kind = kindOf(e, info);
    if (kind === "warmup" || e.ramp) return;
    const sets = (e.sets || []).filter(x => x.completed !== false);
    if (!sets.length) return;
    out.names.push(e.name);
    if (kind === "lift") { out.lifts.push({ key: keyOf(e.baseName || e.name), alt: keyOf(e.name), groups: groupsOf(e, info), left: sets.length }); return; }
    const min = sum(sets, x => Number(x.durationSecs) || 0) / 60 || Number(e.minutes) || 0;
    if (min > 0) out[kind] += min;
    else if (kind === "mobility") out.mobility += sets.length;
    else out.untimed.push({ id: s.id, ei, name: e.name });
  });
  return out;
}

/** A session's planned work (warm-ups left out). `pi` is the item's place in the plan. */
function planned(items, ctx) {
  return (items || []).flatMap((p, pi) => {
    const info = ctx.info(p.baseName || p.name, p.exerciseID), kind = kindOf(p, info);
    if (kind === "warmup") return [];
    if (kind === "lift") return [{ pi, name: p.name, base: p.baseName, kind, need: Number(p.sets) || 1, got: 0, groups: groupsOf(p, info) }];
    const min = p.seconds ? (p.seconds * (p.sets || 1)) / 60 : Number(p.minutes) || 0;
    const moves = !min && kind === "mobility"; // the plan lists moves, not minutes
    return [{ pi, name: p.name, kind, need: min || (moves ? Number(p.sets) || 1 : CARDIO_REQUIRED_MIN), got: 0, moves }];
  });
}

/** Spend the measured work on the planned items: the same exercise first, then the same main muscle; minutes on the longest block first. */
function fill(items, did) {
  const pool = did.lifts.map(d => ({ ...d }));
  const lifts = items.filter(i => i.kind === "lift");
  const take = (it, match) => {
    for (const d of pool) {
      if (it.got >= it.need) return;
      if (d.left > 0 && match(d)) { const n = Math.min(d.left, it.need - it.got); d.left -= n; it.got += n; }
    }
  };
  for (const it of lifts) take(it, d => d.key === keyOf(it.base || it.name) || d.alt === keyOf(it.name));
  for (const it of lifts) { const want = mainGroups(it.groups); take(it, d => mainGroups(d.groups).some(g => want.includes(g))); }
  for (const it of lifts) it.done = it.got >= it.need;
  for (const kind of ["cardio", "intervals", "mobility"]) {
    const list = items.filter(i => i.kind === kind).sort((a, b) => b.need - a.need);
    let left = did[kind];
    for (const it of list) { it.got = Math.min(left, it.need); left -= it.got; it.done = it.got >= it.need * MINUTES_DONE; }
    // Enough of the day's total counts as all of it: 25 of 31 minutes does not leave a 6-minute finisher hanging.
    if (list.length && did[kind] >= sum(list, i => i.need) * MINUTES_DONE) for (const it of list) it.done = true;
  }
}

/** True when this session's main work is covered: enough of its sets, and every real cardio block. */
function entryDone(items) {
  const lifts = items.filter(i => i.kind === "lift");
  const cardio = items.filter(i => (i.kind === "cardio" || i.kind === "intervals") && (i.need >= CARDIO_REQUIRED_MIN || !lifts.length));
  const required = lifts.length || cardio.length ? cardio : items.filter(i => i.kind === "mobility");
  if (!lifts.length && !required.length) return false;
  return (!lifts.length || sum(lifts, i => i.got) >= STRENGTH_DONE * sum(lifts, i => i.need)) && required.every(i => i.done);
}

const onDay = (s, now) => new Date(s.date).toDateString() === new Date(now).toDateString();
/** A saved session that was started from this schedule entry. */
const fromEntry = (s, w) => !isManual(s) && sameWorkout(s.programName, w.workoutType)
  && (!Number.isInteger(s.dayIndex) || !Number.isInteger(w.dayIndex) || s.dayIndex === w.dayIndex);

/** The day being trained today. Manual workouts are set aside first: whether they finish a day is what is being decided. */
function todayGroup(t, now) {
  const bare = { ...t, sessions: (t.sessions || []).filter(s => !(isManual(s) && onDay(s, now))) };
  const w = todaysWorkout(bare, new Date(now));
  return w ? dayGroups(t).find(g => g.entries.some(e => e.w === w)) || null : null;
}

/** Totals per kind of work across the sessions not already done the normal way. */
function partsOf(items, did) {
  return ["lift", "cardio", "intervals", "mobility"].flatMap(kind => {
    const list = items.filter(i => i.kind === kind);
    if (!list.length) return [];
    const need = sum(list, i => i.need), got = sum(list, i => i.got);
    const done = kind === "lift" ? got >= STRENGTH_DONE * need : list.every(i => i.done);
    const groups = {};
    if (kind === "lift") for (const i of list) if (i.got < i.need) { const g = mainGroups(i.groups)[0] || "Other"; groups[g] = (groups[g] || 0) + i.need - i.got; }
    return [{ kind, done, need: Math.round(need), got: Math.round(got), logged: kind === "lift" ? got : Math.round(did[kind]), moves: list.every(i => i.moves), groups }];
  });
}

/**
 * What today's manual and off-plan work covers, or null when there is none (or nothing is planned today).
 *   { entries: [{ w, idx, recorded, done, items }], parts, names, untimed, complete }
 */
export function todayCredit(t, ctx, now = Date.now()) {
  if (!t?.schedule?.length) return null;
  const today = (t.sessions || []).filter(s => onDay(s, now));
  if (!today.length) return null;
  const group = todayGroup(t, now);
  if (!group) return null;
  const extra = today.filter(s => !group.entries.some(e => fromEntry(s, e.w)));
  if (!extra.length) return null;
  const did = measure(extra, ctx);
  const entries = group.entries.map(({ w, idx }) => {
    const recorded = today.some(s => fromEntry(s, w));
    return { w, idx, recorded, items: recorded ? [] : planned(ctx.planOf(w), ctx) };
  });
  const items = entries.flatMap(e => e.items);
  fill(items, did);
  for (const e of entries) e.done = e.recorded || entryDone(e.items);
  return { entries, parts: partsOf(items, did), names: did.names, untimed: did.untimed, complete: entries.every(e => e.done) };
}

/**
 * Stamp today's manual workouts from what is in them: the day's markers go on only when the work covers the main session
 * (that is what moves a days-on / days-off cycle). Stamps left by older versions are removed. True when anything changed.
 */
export function settle(t, ctx, now = Date.now()) {
  const mine = (t?.sessions || []).filter(s => isManual(s) && onDay(s, now));
  if (!mine.length) return false;
  const main = todayCredit(t, ctx, now)?.entries.find(e => isMainEntry(t, e.w));
  const winner = main?.done && !main.recorded ? mine.reduce((a, b) => (new Date(b.date) >= new Date(a.date) ? b : a)) : null;
  let changed = false;
  for (const s of mine) {
    const di = s === winner && Number.isInteger(main.w.dayIndex) ? main.w.dayIndex : null;
    const rd = s === winner && t.scheduleMode === "rolling" ? dayNumberOf(t, main.w) : null;
    if ((s.dayIndex ?? null) !== di) { s.dayIndex = di; changed = true; }
    if ((s.rollDay ?? null) !== rd) { if (rd) s.rollDay = rd; else delete s.rollDay; changed = true; }
  }
  return changed;
}

/** A session's plan with the work already done taken out: covered blocks and lifts dropped, part-done lifts cut to the sets left. */
export function remaining(plan, entry) {
  if (!entry || entry.done) return { plan, dropped: [] }; // starting a covered session anyway means doing all of it
  const byPi = new Map(entry.items.map(i => [i.pi, i])), dropped = [];
  let out = plan.flatMap((p, pi) => {
    const it = byPi.get(pi);
    if (!it) return [p];
    if (it.done) { dropped.push(p.name); return []; }
    return it.kind === "lift" && it.got > 0 ? [{ ...p, sets: it.need - it.got }] : [p];
  });
  const gone = dropped.map(keyOf);
  out = out.filter(p => { const m = /ramp-up sets for (.+?)(?: \(|$)/i.exec(p.name); return !m || !gone.includes(keyOf(m[1])); });
  return { plan: out, dropped };
}

/** "Put a time on it" for cardio logged without one. False when the entry is gone or the minutes make no sense. */
export function setMinutes(t, sessionId, ei, minutes, nowMs = Date.now()) {
  const s = (t.sessions || []).find(x => x.id === sessionId), e = s?.exercises?.[ei], min = Number(minutes);
  const set = e?.sets?.find(x => x.completed !== false);
  if (!set || !(min >= 1 && min <= 1440)) return false;
  set.durationSecs = Math.round(min * 60);
  e.tracking = "timed";
  s.clientRev = (s.clientRev || 1) + 1;
  s.updatedAt = new Date(nowMs).toISOString();
  return true;
}
