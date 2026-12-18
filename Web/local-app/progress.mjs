// progress.mjs — what the Progress page charts and what the weekly recap says, worked out from the workouts already logged.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Daniel (2026-12-17) asked for visible progress: charts for estimated 1-rep max and volume per muscle, PRs, and a weekly recap.
// Pure functions over saved sessions, nothing new is stored, so every player's history (old saves included) shows at once.
//  - Estimated 1-rep max: Epley (weight × (1 + reps / 30)) from completed loaded sets of 1 to 12 reps. Above 12 reps the estimate
//    drifts too far to chart, so those sets still count toward rep records but not the max line.
//  - A "max" record is a session whose best estimated max beats every earlier session of that lift. A "reps" record is more weight
//    at a rep count already done before. The first time a lift is logged is its starting point, never a record.
//  - Weekly volume per muscle is hard working sets per week (the usual measure in hypertrophy research), weeks start on Monday.
//    Warm-ups, ramp-up sets, mobility, cardio, timed holds and conditioning pieces are left out.

export const DAY = 864e5;
export const MAX_EST_REPS = 12;
/** Primary muscle (exercise library name) → the group the Progress page shows. Shared with the 7-day muscle card. */
export const MUSCLE_GROUP = { chest: "Chest", lats: "Back", "middle back": "Back", "lower back": "Back", traps: "Back", shoulders: "Shoulders", biceps: "Biceps", forearms: "Biceps", triceps: "Triceps", quadriceps: "Quads", hamstrings: "Hamstrings", glutes: "Glutes", adductors: "Glutes", abductors: "Glutes", calves: "Calves", abdominals: "Core", neck: "Shoulders" };

const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
const at = s => Date.parse(s?.date);
const done = x => x && x.completed !== false;
const NOT_WORK = /^\s*(warm-?up|cool-?down|mobility|stretch)\b\s*:?/i;
/** A loaded lift worth a strength record: not a ramp-up or warm-up block. */
export const isLift = e => !!e && !e.ramp && e.kind !== "warmup" && !NOT_WORK.test(e.name || "");
/** A working set block for the muscle chart: a lift that isn't timed, cardio or conditioning. */
export const isWorkBlock = e => isLift(e) && e.tracking !== "timed" && !["cardio", "walk", "intervals", "metcon"].includes(e.kind) && !e.protocol;
/** Estimated 1-rep max for one set, or 0 when the set can't give one. */
export const estMax = (w, r) => { w = num(w); r = Math.round(num(r)); return w > 0 && r >= 1 && r <= MAX_EST_REPS ? (r === 1 ? w : w * (1 + r / 30)) : 0; };
const keyOf = e => e?.key || e?.exerciseID || e?.name || "";
const r1 = n => Math.round(n * 10) / 10;

/** Sessions with a real date, oldest first (never changes the saved array). */
export function sorted(sessions) {
  return (Array.isArray(sessions) ? sessions : []).filter(s => s && Number.isFinite(at(s)) && Array.isArray(s.exercises)).sort((a, b) => at(a) - at(b));
}

/** One lift's best set in one session: { e1rm, weight, reps } (e1rm 0 when no set gives an estimate), plus best weight per rep count. */
function bestOf(e) {
  let best = { e1rm: 0, weight: 0, reps: 0 }; const byReps = new Map();
  for (const x of e.sets || []) {
    if (!done(x)) continue;
    const w = num(x.weight), r = Math.round(num(x.reps));
    if (!(w > 0 && r >= 1 && r <= 100)) continue;
    if ((byReps.get(r) ?? 0) < w) byReps.set(r, w);
    const m = estMax(w, r);
    if (m > best.e1rm || (m === best.e1rm && w > best.weight)) best = { e1rm: m, weight: w, reps: r };
  }
  return { best, byReps };
}

/**
 * Walk every session in order and note, per lift, its best estimated max and any records.
 * Returns { lifts: Map(key → { key, name, points: [{ at, id, e1rm, weight, reps, pr }] }), records: [{ at, id, key, name, kind, weight, reps, e1rm, prev }] }.
 * `points` only holds sessions where the lift gave an estimate; `pr` marks a new best estimated max.
 */
export function history(sessions) {
  const lifts = new Map(), records = [], seen = new Map(); // seen: key → { best e1rm, Map reps → best weight }
  for (const s of sorted(sessions)) {
    const t = at(s), merged = new Map(); // the same lift twice in one session (a back-off block) counts once
    for (const e of s.exercises) {
      if (!isLift(e)) continue;
      const k = keyOf(e); if (!k) continue;
      const { best, byReps } = bestOf(e);
      if (!best.weight && !byReps.size) continue;
      const m = merged.get(k) || { name: e.name || k, best: { e1rm: 0, weight: 0, reps: 0 }, byReps: new Map() };
      if (best.e1rm > m.best.e1rm) m.best = best;
      for (const [r, w] of byReps) if ((m.byReps.get(r) ?? 0) < w) m.byReps.set(r, w);
      merged.set(k, m);
    }
    for (const [k, m] of merged) {
      const prior = seen.get(k), lift = lifts.get(k) || { key: k, name: m.name, points: [] };
      lift.name = m.name;
      let pr = false;
      if (prior) {
        if (m.best.e1rm > 0 && m.best.e1rm > prior.e1rm + 1e-9 && prior.e1rm > 0) {
          pr = true;
          records.push({ at: t, id: s.id ?? null, key: k, name: m.name, kind: "max", weight: m.best.weight, reps: m.best.reps, e1rm: r1(m.best.e1rm), prev: r1(prior.e1rm) });
        } else {
          let top = null; // the heaviest new weight at a rep count done before
          for (const [r, w] of m.byReps) { const old = prior.byReps.get(r); if (old != null && w > old && (!top || w > top.weight)) top = { reps: r, weight: w, prev: old }; }
          if (top) records.push({ at: t, id: s.id ?? null, key: k, name: m.name, kind: "reps", weight: top.weight, reps: top.reps, e1rm: r1(estMax(top.weight, top.reps)), prev: top.prev });
        }
      }
      if (m.best.e1rm > 0) lift.points.push({ at: t, id: s.id ?? null, e1rm: r1(m.best.e1rm), weight: m.best.weight, reps: m.best.reps, pr });
      lifts.set(k, lift);
      const next = prior || { e1rm: 0, byReps: new Map() };
      next.e1rm = Math.max(next.e1rm, m.best.e1rm);
      for (const [r, w] of m.byReps) if ((next.byReps.get(r) ?? 0) < w) next.byReps.set(r, w);
      seen.set(k, next);
    }
  }
  return { lifts, records };
}

/** Lifts that can be charted (at least `min` sessions with an estimate), most logged first, then most recent. */
export function liftChoices(sessions, { min = 2, hist = history(sessions) } = {}) {
  return [...hist.lifts.values()].filter(l => l.points.length >= min)
    .map(l => ({ key: l.key, name: l.name, exposures: l.points.length, best: Math.max(...l.points.map(p => p.e1rm)), lastAt: l.points.at(-1).at, first: l.points[0].e1rm, last: l.points.at(-1).e1rm }))
    .sort((a, b) => b.exposures - a.exposures || b.lastAt - a.lastAt || (a.name < b.name ? -1 : 1));
}

/** The latest `limit` points of one lift, oldest first, for the chart. */
export function liftSeries(sessions, key, { limit = 16, hist = history(sessions) } = {}) {
  const l = hist.lifts.get(key);
  return l ? l.points.slice(-limit) : [];
}

/** The records one just-finished session set, given the sessions before it (one per lift, "max" before "reps"). */
export function sessionRecords(session, earlier = []) {
  if (!session) return [];
  const before = (earlier || []).filter(s => s !== session && (session.id == null || s.id !== session.id)).map(s => ({ ...s, id: "__old" }));
  return history([...before, { ...session, id: "__me" }]).records.filter(r => r.id === "__me").map(({ id, ...r }) => r)
    .sort((a, b) => (a.kind === b.kind ? b.e1rm - a.e1rm : a.kind === "max" ? -1 : 1));
}

/** Monday 00:00 (local time) of the week holding `ms`. */
export function weekStart(ms) {
  const d = new Date(ms); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}
const addDays = (ms, n) => { const d = new Date(ms); d.setDate(d.getDate() + n); return d.getTime(); };

/** Hard working sets per muscle group in one session list: { Chest: 9, Back: 12, … }. */
export function muscleSets(sessions) {
  const out = {};
  for (const s of sessions || []) for (const e of s.exercises || []) {
    if (!isWorkBlock(e)) continue;
    const g = MUSCLE_GROUP[e.primaryMuscles?.[0]]; if (!g) continue;
    const n = (e.sets || []).filter(x => done(x) && (num(x.reps) > 0 || num(x.weight) > 0)).length;
    if (n) out[g] = (out[g] || 0) + n;
  }
  return out;
}

/**
 * Working sets per muscle group for the last `weeks` weeks (this week last, so far).
 * Returns { weeks: [{ start, end, label, sets: { group: n }, total }], groups: [names, most sets first] }.
 */
export function weeklyMuscleSets(sessions, { weeks = 8, now = Date.now() } = {}) {
  const list = sorted(sessions), thisWeek = weekStart(now), out = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = addDays(thisWeek, -7 * i), end = addDays(start, 7);
    const sets = muscleSets(list.filter(s => at(s) >= start && at(s) < end));
    out.push({ start, end, label: new Date(start).toLocaleDateString(undefined, { month: "short", day: "numeric" }), sets, total: Object.values(sets).reduce((a, b) => a + b, 0) });
  }
  const totals = {};
  for (const w of out) for (const [g, n] of Object.entries(w.sets)) totals[g] = (totals[g] || 0) + n;
  return { weeks: out, groups: Object.keys(totals).sort((a, b) => totals[b] - totals[a] || (a < b ? -1 : 1)) };
}

const volumeOf = s => (s.exercises || []).filter(e => !e.ramp).reduce((v, e) => v + (e.sets || []).reduce((a, x) => a + (done(x) ? num(x.reps) * num(x.weight) : 0), 0), 0);
const setsOf = s => (s.exercises || []).reduce((n, e) => n + (e.sets || []).filter(done).length, 0);

/** One week's numbers: { start, end, workouts, days, sets, volume (lb), minutes, groups, records }. */
export function weekNumbers(sessions, start, { records = [], until } = {}) {
  const end = Math.min(addDays(start, 7), until ?? Infinity);
  const list = sorted(sessions).filter(s => at(s) >= start && at(s) < end);
  return {
    start, end, workouts: list.length,
    days: new Set(list.map(s => new Date(at(s)).toDateString())).size,
    sets: list.reduce((n, s) => n + setsOf(s), 0),
    volume: Math.round(list.reduce((v, s) => v + volumeOf(s), 0)),
    minutes: Math.round(list.reduce((m, s) => m + num(s.duration), 0) / 60),
    groups: muscleSets(list),
    records: records.filter(r => r.at >= start && r.at < end),
  };
}

/** Percent change from `before` to `now` (whole number), or null when there was nothing before. */
export const change = (now, before) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);

/**
 * The weekly recap. `which` is "last" (the full week before this one, compared with the week before it) or "this" (Monday to now,
 * compared with the same days of last week, so a Wednesday is never measured against a whole week).
 * Returns { which, start, end, label, cur, prev, workouts, sets, volume, minutes (each { now, before, pct }), top, records, lines }.
 */
export function weeklyRecap(sessions, { which = "last", now = Date.now(), unit = "lb", toUnit = v => v } = {}) {
  const hist = history(sessions), thisWeek = weekStart(now);
  const start = which === "this" ? thisWeek : addDays(thisWeek, -7);
  const prevStart = addDays(start, -7);
  const span = which === "this" ? now - thisWeek : Infinity; // "this week so far" is compared over the same stretch of last week
  const cur = weekNumbers(sessions, start, { records: hist.records, until: which === "this" ? now + 1 : undefined });
  const prev = weekNumbers(sessions, prevStart, { records: hist.records, until: which === "this" ? prevStart + span + 1 : undefined });
  const pair = k => ({ now: cur[k], before: prev[k], pct: change(cur[k], prev[k]) });
  const top = Object.entries(cur.groups).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0] || null;
  const end = addDays(start, 6);
  const fmtD = ms => new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const label = which === "this" ? `This week so far (since ${fmtD(start)})` : `Week of ${fmtD(start)} to ${fmtD(end)}`;
  // One record per lift: its best of the week (a max record beats a rep record, then the higher estimate).
  const better = (a, b) => (a.kind === b.kind ? b.e1rm - a.e1rm : a.kind === "max" ? -1 : 1);
  const bestByLift = new Map();
  for (const r of cur.records) { const o = bestByLift.get(r.key); if (!o || better(r, o) < 0) bestByLift.set(r.key, r); }
  const recs = [...bestByLift.values()].sort(better);
  const lines = [];
  if (!cur.workouts) lines.push(which === "this" ? "No workouts logged yet this week." : "No workouts logged that week.");
  else {
    const vs = which === "this" ? "the same days last week" : "the week before";
    const v = pair("volume");
    lines.push(`${cur.workouts} workout${cur.workouts === 1 ? "" : "s"} on ${cur.days} day${cur.days === 1 ? "" : "s"}, ${cur.sets} set${cur.sets === 1 ? "" : "s"}, ${cur.minutes} minutes.`);
    if (v.pct != null && cur.volume > 0) lines.push(v.pct === 0 ? `Volume matched ${vs}.` : `Volume ${v.pct > 0 ? "up" : "down"} ${Math.abs(v.pct)}% on ${vs}.`);
    if (top) lines.push(`Most work went to ${top[0]}: ${top[1]} working set${top[1] === 1 ? "" : "s"}.`);
    if (recs.length) lines.push(`${recs.length} new record${recs.length === 1 ? "" : "s"}: ${recs.slice(0, 3).map(r => `${r.name} ${Math.round(toUnit(r.weight))} ${unit} × ${r.reps}`).join(", ")}${recs.length > 3 ? ` and ${recs.length - 3} more` : ""}.`);
    else lines.push("No new records this time. Steady weeks build the next ones.");
  }
  return { which, start, end, label, cur, prev, workouts: pair("workouts"), sets: pair("sets"), volume: pair("volume"), minutes: pair("minutes"), top, records: recs, lines };
}

/** Records in the last `days` days, newest first, for the Progress page list. */
export function recentRecords(sessions, { days = 90, now = Date.now(), limit = 8, hist = history(sessions) } = {}) {
  return hist.records.filter(r => now - r.at <= days * DAY).sort((a, b) => b.at - a.at || b.e1rm - a.e1rm).slice(0, limit);
}
