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
    if (e.skipped && e.autoSkip) continue; // folded away by the app before the first set (a pain stop, a ticked injury): never asked for
    const want = Number.isFinite(e.sets0) ? e.sets0 : (e.sets || []).length || (e.protocol === "amrap" ? 1 : 0);
    if (want <= 0) continue;
    sets += want; done += Math.min(want, (e.sets || []).filter(x => x.completed).length);
  }
  return sets > 0 ? { sets, done } : null;
}
/** A set the player takes off mid-workout (a headache set, one with no time for) shrinks today's plan with it:
 *  the workout can still finish; the set is not owed forever. Returns the removed set. */
export function dropPlannedSet(ex, si) {
  const gone = (ex?.sets || []).splice(si, 1)[0];
  if (ex && Number.isFinite(ex.sets0)) ex.sets0 = Math.max(0, (ex.sets || []).length);
  return gone;
}
/** "done" or "partly" for one finished workout. */
export const sessionStatus = s => { const f = sessionFill(s); return f.planned > 0 && f.done < f.planned ? STATUS.partly : STATUS.done; };

/**
 * Sessions as workouts, oldest first: one { id, planned, done } each. A session that picked up what an earlier one left carries that
 * session's id in `continues` and is not counted as a workout of its own. It was asked for everything still open, so what it left
 * open is what the workout has left: finishing all of it finishes the workout, even when the plan had eased a set in between.
 */
export function workFills(sessions) {
  const byId = new Map(), out = [];
  const list = (sessions || []).filter(Boolean).slice().sort((a, b) => new Date(a.date) - new Date(b.date));
  for (const s of list) {
    const f = sessionFill(s), root = s.continues ? byId.get(s.continues) : null;
    if (root) { root.done = Math.min(root.planned, Math.max(root.done, root.planned - Math.max(0, f.planned - f.done))); if (s.id) byId.set(s.id, root); continue; }
    const mine = { id: s.id ?? null, planned: f.planned, done: f.done };
    out.push(mine); if (s.id) byId.set(s.id, mine);
  }
  return out;
}
/**
 * How one planned workout stands after `sessions` (the ones trained from it): null when there are none, else
 * { status: "done" | "partly", planned, done, left, rootId }. One pass that finished every planned set makes it done.
 */
export function workStatus(sessions) {
  const fills = workFills(sessions);
  if (!fills.length) return null;
  const full = fills.find(f => !(f.planned > 0) || f.done >= f.planned);
  if (full) return { status: STATUS.done, planned: full.planned, done: full.done, left: 0, rootId: full.id };
  const best = fills.reduce((a, b) => (b.done / b.planned > a.done / a.planned ? b : a));
  return { status: STATUS.partly, planned: best.planned, done: best.done, left: best.planned - best.done, rootId: best.id };
}
/** "Partly done · 9 of 14 sets" for a saved workout whose plan was not finished, counting a later session that picked up the rest; else "". */
export function partlyText(s, sessions) {
  const root = s?.continues || s?.id;
  const st = workStatus((sessions || []).filter(x => x && (x === s || (root && (x.id === root || x.continues === root)))));
  return st?.status === STATUS.partly ? `Partly done · ${st.done} of ${st.planned} sets` : "";
}
const nameKey = x => String(x ?? "").replace(/\s+/g, " ").trim().toLowerCase();
/**
 * What is left of a workout that was partly done: the freshly built exercises with the sets already logged in `earlier` (the sessions
 * trained from the same planned workout today) taken off. An exercise with every set done is dropped with its ramp-up line, one that
 * was started keeps the sets still to do, and a substitute counts for the exercise it stood in for. Warm-ups stay.
 * Returns { exercises, dropped } and changes the exercises it keeps.
 */
export function restOf(exercises, earlier) {
  const pool = [];
  for (const s of earlier || []) for (const e of s?.exercises || []) {
    const n = (e.sets || []).filter(x => x.completed !== false).length;
    if (n && !isWarmup(e)) pool.push({ key: nameKey(e.swappedFrom || e.baseName || e.name), alt: nameKey(e.name), left: n });
  }
  const kept = [], dropped = [], gone = new Set();
  for (const ex of exercises || []) {
    const want = (ex?.sets || []).length || (ex?.protocol === "amrap" ? 1 : 0);
    if (!ex || isWarmup(ex) || !want) { kept.push(ex); continue; }
    const key = nameKey(ex.baseName || ex.name), alt = nameKey(ex.name);
    let got = 0;
    for (const d of pool) {
      if (got >= want) break;
      if (d.left > 0 && (d.key === key || d.alt === alt)) { const n = Math.min(d.left, want - got); d.left -= n; got += n; }
    }
    if (got >= want) { dropped.push(ex.name); gone.add(key); gone.add(alt); continue; }
    if (got > 0) { ex.sets = ex.sets.slice(got); ex.sets0 = ex.sets.length; }
    kept.push(ex);
  }
  const rampFor = ex => /ramp-up sets for (.+?)(?: \(|$)/i.exec(String(ex?.name || ""))?.[1];
  return { exercises: kept.filter(ex => { const r = rampFor(ex); return !r || !gone.has(nameKey(r)); }), dropped };
}

const cleanNum = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : null; };
const SET_NUM_BOUNDS = { weight: [0, 5000], reps: [0, 500], rir: [0, 10], rpe: [1, 10], angle: [0, 90], boxIn: [0, 60], durationSecs: [0, 86400], distanceM: [0, 200000], steps: [0, 1000000], calories: [0, 100000], avgHr: [30, 240], assistLb: [0, 1000] };
/** Sanitize one saved draft set so it survives persistence and account sync cleanly. */
function cleanDraftSet(s) {
  if (!s || typeof s !== "object") return null;
  const out = {};
  for (const [k, [lo, hi]] of Object.entries(SET_NUM_BOUNDS)) {
    if (s[k] == null || s[k] === "") continue;
    const n = cleanNum(s[k], lo, hi);
    if (n != null) out[k] = n;
  }
  if (s.tweaked === true) out.tweaked = true; // hand-edited loads survive a quit-and-resume; prescribed ones re-prescribe
  return Object.keys(out).length ? out : null;
}
/**
 * Snapshot of every non-skipped exercise's remaining uncompleted sets and exercise-level edits (weights, reps,
 * ratings, notes, box height, assist tension, effort, limiter, safety) so "Save as partly done" remembers them
 * for History and restores them when the player taps "Finish the Rest".
 */
function cleanFatigue(raw) {
  if (!raw || typeof raw !== "object" || !raw.muscle) return null;
  const muscle = String(raw.muscle).trim().slice(0, 40);
  if (!muscle) return null;
  const mode = raw.mode === "rpe" ? "rpe" : raw.mode === "rir" ? "rir" : null;
  const value = raw.value != null && Number.isFinite(Number(raw.value)) ? Math.max(0, Math.min(10, Math.round(Number(raw.value)))) : null;
  const rir = raw.rir != null && Number.isFinite(Number(raw.rir)) ? Math.max(0, Math.min(5, Math.round(Number(raw.rir)))) : null;
  const role = raw.role === "target" || raw.role === "secondary" || raw.role === "systemic" ? raw.role : null;
  return { muscle, ...(mode && value != null ? { mode, value } : {}), ...(rir != null ? { rir } : {}), ...(role ? { role } : {}) };
}
export function snapshotPartialDraft(exercises) {
  const out = [];
  for (const e of exercises || []) {
    if (!e || e.skipped || out.length >= 25) continue;
    const openSets = (e.sets || []).filter(s => !s?.completed).map(cleanDraftSet).filter(Boolean).slice(0, 12);
    const fatigue = cleanFatigue(e.fatigue);
    const hasMeta = e.effort > 0 || (e.note && String(e.note).trim()) || e.boxIn > 0 || e.limiter || fatigue || (e.safety && e.safety.length) || e.metric;
    if (!openSets.length && !hasMeta) continue;
    out.push({
      name: String(e.name || "").slice(0, 120),
      ...(e.baseName ? { baseName: String(e.baseName).slice(0, 120) } : {}),
      ...(e.swappedFrom ? { swappedFrom: String(e.swappedFrom).slice(0, 120) } : {}),
      ...(e.key ? { key: String(e.key).slice(0, 120) } : {}),
      ...(e.tracking ? { tracking: String(e.tracking).slice(0, 20) } : {}),
      ...(Number.isFinite(Number(e.targetRir)) ? { targetRir: Math.max(0, Math.min(5, Math.round(Number(e.targetRir)))) } : {}),
      ...(Number(e.effort) > 0 ? { effort: Math.max(1, Math.min(10, Math.round(Number(e.effort)))) } : {}),
      ...(e.note ? { note: String(e.note).slice(0, 120) } : {}),
      ...(Number(e.boxIn) > 0 ? { boxIn: Math.round(Number(e.boxIn) * 10) / 10 } : {}),
      ...(e.assistFrom ? { assistFrom: String(e.assistFrom).slice(0, 16) } : {}),
      ...(e.metric ? { metric: String(e.metric).slice(0, 20) } : {}),
      ...(e.limiter ? { limiter: String(e.limiter).slice(0, 40) } : {}),
      ...(fatigue ? { fatigue } : {}),
      ...(Array.isArray(e.safety) && e.safety.length ? { safety: e.safety.map(x => String(x).slice(0, 32)).slice(0, 10) } : {}),
      sets: openSets,
    });
  }
  return out.length ? { exercises: out, savedAt: Date.now() } : null;
}
/** Validate/sanitize a partialDraft coming back from sync/storage. */
export function cleanPartialDraft(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.exercises)) return null;
  const exercises = raw.exercises.filter(e => e && typeof e === "object" && e.name).slice(0, 25).map(e => {
    const fatigue = cleanFatigue(e.fatigue);
    return {
      name: String(e.name).slice(0, 120),
      ...(e.baseName ? { baseName: String(e.baseName).slice(0, 120) } : {}),
      ...(e.swappedFrom ? { swappedFrom: String(e.swappedFrom).slice(0, 120) } : {}),
      ...(e.key ? { key: String(e.key).slice(0, 120) } : {}),
      ...(e.tracking ? { tracking: String(e.tracking).slice(0, 20) } : {}),
      ...(Number.isFinite(Number(e.targetRir)) ? { targetRir: Math.max(0, Math.min(5, Math.round(Number(e.targetRir)))) } : {}),
      ...(Number(e.effort) > 0 ? { effort: Math.max(1, Math.min(10, Math.round(Number(e.effort)))) } : {}),
      ...(e.note ? { note: String(e.note).slice(0, 120) } : {}),
      ...(Number(e.boxIn) > 0 ? { boxIn: Math.round(Number(e.boxIn) * 10) / 10 } : {}),
      ...(e.assistFrom ? { assistFrom: String(e.assistFrom).slice(0, 16) } : {}),
      ...(e.metric ? { metric: String(e.metric).slice(0, 20) } : {}),
      ...(e.limiter ? { limiter: String(e.limiter).slice(0, 40) } : {}),
      ...(fatigue ? { fatigue } : {}),
      ...(Array.isArray(e.safety) && e.safety.length ? { safety: e.safety.map(x => String(x).slice(0, 32)).slice(0, 10) } : {}),
      sets: (Array.isArray(e.sets) ? e.sets : []).map(cleanDraftSet).filter(Boolean).slice(0, 12),
    };
  }).filter(e => e.sets.length || e.effort > 0 || e.note || e.boxIn > 0 || e.limiter || e.fatigue || e.safety?.length || e.metric);
  if (!exercises.length) return null;
  return { exercises, savedAt: Number.isFinite(Number(raw.savedAt)) ? Number(raw.savedAt) : 0 };
}
/**
 * Reapply a saved partialDraft onto the remaining exercises built by `restOf`. Ratings, notes, box height,
 * assist setup, cardio metrics, fatigue and extra uncompleted sets always come back; saved reps and weight
 * come back only for sets the player hand-edited (tweaked) — everything else re-prescribes fresh, so quitting
 * to refresh a stale prescription actually refreshes it. Returns how many exercises had saved values restored.
 */
export function applyPartialDraft(exercises, draft) {
  const clean = cleanPartialDraft(draft);
  if (!clean || !Array.isArray(exercises)) return 0;
  const used = new Set();
  let matched = 0;
  for (const ex of exercises) {
    if (!ex) continue;
    const keys = new Set([ex.key, ex.baseName, ex.swappedFrom, ex.name].map(nameKey).filter(Boolean));
    const di = clean.exercises.findIndex((d, idx) => !used.has(idx) && [d.key, d.baseName, d.swappedFrom, d.name].map(nameKey).filter(Boolean).some(k => keys.has(k)));
    if (di < 0) continue;
    used.add(di);
    const d = clean.exercises[di];
    if (d.targetRir != null) ex.targetRir = d.targetRir;
    if (d.effort > 0) ex.effort = d.effort;
    if (d.note) ex.note = d.note;
    if (d.boxIn > 0) { ex.boxIn = d.boxIn; ex.boxFrom = "set"; }
    if (d.assistFrom) ex.assistFrom = d.assistFrom;
    if (d.metric) ex.metric = d.metric;
    if (d.limiter) ex.limiter = d.limiter;
    if (d.fatigue) ex.fatigue = { ...d.fatigue };
    if (d.safety?.length) ex.safety = [...d.safety];
    if (d.sets.length) {
      d.sets.forEach((ds, i) => {
        if (i < ex.sets.length) {
          // Untouched sets keep the fresh prescription (reps, weight, RIR target);
          // hand-edited sets keep the player's numbers. Ratings always come back.
          const keep = { completed: false };
          if (ds.tweaked) for (const k of ["reps", "weight", "durationSecs", "distanceM", "steps", "calories", "avgHr", "assistLb"]) if (ds[k] != null) keep[k] = ds[k];
          if (ds.rpe != null) keep.rpe = ds.rpe;
          if (ds.angle != null) keep.angle = ds.angle;
          Object.assign(ex.sets[i], keep);
        } else ex.sets.push({ reps: 0, weight: 0, ...ds, completed: false });
      });
      if (d.sets.length > (ex.sets0 ?? 0)) ex.sets0 = ex.sets.length;
    }
    matched++;
  }
  return matched;
}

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
  // Planned time off never counts as missed, however the week was scheduled.
  const off = new Set();
  for (const w of t?.timeOff || []) { const f = new Date(w.from); f.setHours(0, 0, 0, 0); for (let d = f.getTime(); d <= w.to; d += 864e5) off.add(dayKey(d)); }
  const weekdays = t?.scheduleMode === "rolling" ? null : plannedWeekdays(t);
  for (let d = dayStart(fromMs); d <= toMs && d <= today; d = addDays(d, 1)) {
    const k = dayKey(d), list = byDay.get(k);
    if (list?.length) {
      const fills = workFills(list), planned = fills.reduce((n, f) => n + f.planned, 0), done = fills.reduce((n, f) => n + f.done, 0); // a session that finished the rest of an earlier one counts with it
      out.set(k, { status: fills.some(f => f.planned > 0 && f.done < f.planned) ? STATUS.partly : STATUS.done, sets: planned ? `${done} of ${planned} sets` : "", count: list.length });
      continue;
    }
    if (off.has(k)) continue; // planned time off: the plan waited, nothing was missed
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
