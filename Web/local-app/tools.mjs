// tools.mjs — ToolsView calculators, TrainingUnits/PlateMath and ProgressionEngine.suggestion.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
export const LB_PER_KG = 2.20462262;
export const toDisplay = (lb, unit) => (unit === "kg" ? lb / LB_PER_KG : lb);
export const fromDisplay = (v, unit) => (unit === "kg" ? v * LB_PER_KG : v);
/** A typed number: "62.5", "62,5" (decimal comma) or "1,000" (thousands). NaN when it is not a number; blank is NaN too. */
export function typedNumber(text) {
  const t = String(text ?? "").trim().replace(/\s/g, "");
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) return Number(t.replace(/,/g, ""));
  return /^(\d+([.,]\d*)?|[.,]\d+)$/.test(t) ? Number(t.replace(",", ".")) : NaN;
}
/** A typed time in seconds: "45" (seconds), "12:30" or "1:05:00". NaN when it is not a time. */
export function typedSeconds(text) {
  const p = String(text ?? "").trim().split(":");
  if (p.length > 3 || p.some(x => !/^\d+(\.\d+)?$/.test(x))) return NaN;
  return Math.round(p.reduce((n, x) => n * 60 + Number(x), 0));
}
/** A time on screen: "4:05" under an hour, "1:05:00" from an hour up (so typed hours are shown, not folded into minutes). */
export function clockText(secs) {
  const s = Math.max(0, Math.round(Number(secs) || 0)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const pad = n => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`;
}
/** Seconds a workout's timed blocks took, from the sets the player completed: the time they typed in, whether or not they timed it live. */
export function loggedSeconds(exercises) {
  return (exercises || []).filter(e => e.tracking === "timed")
    .reduce((n, e) => n + (e.sets || []).filter(s => s.completed !== false).reduce((m, s) => m + (Number(s.durationSecs) || 0), 0), 0);
}
/** The empty bar in pounds: 45 lb, or 20 kg for a kilogram player. */
export const barLb = unit => (unit === "kg" ? 20 * LB_PER_KG : 45);
export const fmtWeight = (lb, unit) => { const v = toDisplay(lb, unit); return (Math.round(v * 10) / 10).toLocaleString("en-US") + " " + unit; };

/** ProgressionEngine.e1RM (Epley); the Mac shows Int(result), i.e. truncated. */
export const oneRepMax = (w, r) => (!(r > 0) || !(w > 0) ? 0 : r === 1 ? w : w * (1 + r / 30));
export function bmi(lb, inches) {
  if (!(lb > 0) || !(inches > 0)) return null;
  const v = 703 * lb / (inches * inches); // category from the unrounded value, shown "%.1f" (Mac)
  return { value: v.toFixed(1), category: v < 18.5 ? "Underweight" : v < 25 ? "Normal weight" : v < 30 ? "Overweight" : "Obese" };
}
export const ACTIVITY = { Sedentary: 1.2, Light: 1.375, Moderate: 1.55, Active: 1.725, "Very Active": 1.9 };
export function tdee(lb, inches, age, gender, activity) {
  if (!(lb > 0) || !(inches > 0) || !(age > 0)) return null;
  const kg = lb * 0.453592, cm = inches * 2.54;
  const bmr = 10 * kg + 6.25 * cm - 5 * age + (gender === "Male" ? 5 : -161);
  return Math.trunc(bmr * (ACTIVITY[activity] ?? 1.55)); // Mac: Int(tdee)
}
export const MACRO_SPLITS = { "Weight Loss": [40, 30, 30], Maintenance: [30, 40, 30], "Muscle Gain": [30, 50, 20] };
export function macros(cal, goal) {
  const [p, c, f] = MACRO_SPLITS[goal];
  return { protein: Math.trunc(cal * p / 100 / 4), carbs: Math.trunc(cal * c / 100 / 4), fats: Math.trunc(cal * f / 100 / 9) }; // Mac: Int()
}
export const PLATES = { lb: [45, 35, 25, 10, 5, 2.5], kg: [25, 20, 15, 10, 5, 2.5, 1.25] };
/** Greedy per side; target/bar in the display unit. */
export function plateMath(target, bar, unit) {
  if (target < bar) return { underBar: true, plates: [], exact: false, short: 0 };
  let side = (target - bar) / 2;
  const plates = [];
  for (const p of PLATES[unit]) while (side + 1e-9 >= p) { plates.push(p); side -= p; }
  const short = Math.max(0, Math.round(side * 1000) / 1000);
  return { underBar: false, plates, exact: short < 1e-6, short, closest: target - short * 2 };
}
export const repMaxChart = orm => Array.from({ length: 11 }, (_, i) => 100 - i * 5).map(pct => ({ pct, weight: Math.floor(orm * pct / 100) }));

const LOWER = new Set(["quadriceps", "hamstrings", "glutes", "calves", "adductors", "abductors", "lower back"]);
export const isLowerBody = muscles => (muscles || []).some(m => LOWER.has(m));
export const progressionStepLb = (lower, unit) => (unit === "kg" ? (lower ? 5 : 2.5) * LB_PER_KG : lower ? 10 : 5);
export function repRange(ex, customRanges = {}) {
  if (ex.targetRepMin >= 1 && ex.targetRepMax >= ex.targetRepMin) return [ex.targetRepMin, ex.targetRepMax];
  if (customRanges[ex.key]) return customRanges[ex.key];
  return ex.mechanic === "compound" ? [6, 10] : ex.mechanic === "isolation" ? [10, 15] : [8, 12];
}
/** A renamed lift keeps reading the history logged under its old key (7.93.11 renamed the Romanian deadlift). */
const KEY_ALIASES = { "barbell stiff legged deadlift": ["barbell romanian deadlift"], "dumbbell stiff legged deadlift": ["dumbbell romanian deadlift"] };
export const keysFor = key => [key, ...(KEY_ALIASES[key] || [])];
/** Acceptable rep window around a target rep range so "Previous" compares like with like (e.g. 5s vs 5s, not 15s). */
export function repBand(repMin, repMax) {
  const a = Number(repMin), b = Number(repMax);
  const hasA = Number.isFinite(a) && a > 0, hasB = Number.isFinite(b) && b > 0;
  if (!hasA && !hasB) return null;
  const lo = Math.min(hasA ? a : b, hasB ? b : a), hi = Math.max(hasA ? a : b, hasB ? b : a);
  const pad = Math.max(2, Math.round((hi - lo) * 0.5));
  return [Math.max(1, lo - pad), hi + pad];
}
/** lastPerformance: completed sets from the most recent session containing ex.key (filtered to a similar rep range when given). */
export function lastPerformance(key, sessions, excludingId, opts = null) {
  const keys = keysFor(key);
  const band = opts?.range || repBand(opts?.repMin, opts?.repMax);
  const matches = y => {
    if (!y.completed) return false;
    if (!band || (y.durationSecs > 0 && !(y.reps > 0))) return true;
    return y.reps > 0 && y.reps >= band[0] && y.reps <= band[1];
  };
  let best = null;
  for (const s of sessions) {
    if (s.id === excludingId) continue;
    const sets = s.exercises.filter(x => keys.includes(x.key)).flatMap(x => x.sets.filter(matches));
    if (sets.length && (!best || s.date > best.date)) best = { date: s.date, sets };
  }
  return best;
}
/** The limiter logged on the most recent session containing ex.key ("what gave out first"), or null when the
 *  newest session names none — a fresh log clears the old one, so the fix is suggested once, next programming. */
export function lastLimiter(key, sessions) {
  const keys = keysFor(key);
  let best = null;
  for (const s of sessions || []) {
    if (!(s.exercises || []).some(x => keys.includes(x.key))) continue;
    if (!best || s.date > best.date) best = s;
  }
  const found = best?.exercises.find(x => keys.includes(x.key));
  return found?.limiter ? { muscle: found.limiter } : null;
}
/** ProgressionEngine.suggestion (double progression). */
export function suggestion(ex, sessions, { unit = "lb", customRanges = {}, excludingId } = {}) {
  if (ex.tracking === "timed" || ex.protocol || ex.kind === "metcon") return null;
  const [lo, hi] = repRange(ex, customRanges);
  const last = lastPerformance(ex.key, sessions, excludingId, ex.targetRepMin > 0 ? { range: repBand(lo, hi) } : null);
  if (!last) return null;
  const top = Math.max(...last.sets.map(s => s.weight));
  const working = last.sets.filter(s => Math.abs(s.weight - top) < 0.01 && s.reps > 0);
  if (!working.length) return null;
  const reachedTop = working.every(s => s.reps >= hi && (s.rir ?? 1) >= 1);
  const bestReps = Math.max(...working.map(s => s.reps));
  if (reachedTop) {
    if (ex.tracking === "weighted" || top > 0) return { kind: "increaseLoad", weightLb: top + progressionStepLb(isLowerBody(ex.primaryMuscles), unit), targetReps: lo, range: [lo, hi] };
    return { kind: "topOfRangeBodyweight", weightLb: null, targetReps: hi, range: [lo, hi] };
  }
  return { kind: "addReps", weightLb: top > 0 ? top : null, targetReps: Math.min(bestReps + 1, hi), range: [lo, hi] };
}
/** ProgressionEngine.plannedSets without SmartCoach. */
export function plannedSets(ex, sessions, excludingId) {
  const last = lastPerformance(ex.key, sessions, excludingId)?.sets || [];
  const count = Math.max(1, Math.min(ex.targetSets ?? (last.length ? last.length : ex.tracking === "timed" ? 1 : 3), 10));
  const rxRir = ex.targetRir != null && Number.isFinite(Number(ex.targetRir)) ? Math.max(0, Math.min(5, Math.round(Number(ex.targetRir)))) : null;
  const rxRpe = rxRir != null ? Math.max(5, Math.min(10, 10 - rxRir)) : null;
  return Array.from({ length: count }, (_, i) => {
    const prev = last[i] || last[last.length - 1];
    if (ex.tracking === "timed") return { reps: 0, weight: 0, durationSecs: prev?.durationSecs ?? ex.targetSeconds ?? 60, ...(rxRir != null ? { rir: rxRir, rpe: rxRpe } : {}), completed: false };
    if (prev) return { reps: prev.reps, weight: prev.weight, angle: prev.angle ?? null, ...(rxRir != null ? { rir: rxRir } : {}), completed: false };
    return { reps: ex.targetRepMin ?? 0, weight: ex.targetLoadLb ?? 0, angle: null, ...(rxRir != null ? { rir: rxRir } : {}), completed: false };
  });
}

// ---------- Session headline (7.50.0): what a finished workout's row shows on Home and in the summary ----------
// Daniel (Dec 17 2026): "The Home Screen shouldn't show pounds next to cardio sessions but maybe distance".
// The app logs cardio as time (durationSecs, or the block's planned minutes), not distance, so a cardio
// session shows its distance only when a set carries one (distanceM, metres) and its cardio time otherwise.
const AEROBIC_NAME = /\b(cardio|zone 2|bike|biking|bicycling|cycle|cycling|row|rower|rowing|run|running|jog|jogging|walk|walking(?! lunge)|hike|hiking|swim|swimming|elliptical|stair|stairs|stairmaster|step mill|ski|skiing|skating|paddling|kayaking|treadmill|jump rope)\b/i;
// "Seated Cable Row" and "Farmer's Walk" read like cardio but are lifts.
const CARRY_NAME = /\b(farmer'?s?|carry|monster|lunge)\b/i;
const weighted = e => (e.sets || []).some(x => x.weight > 0 && x.reps > 0) && !(e.sets || []).some(x => x.durationSecs > 0);
/** A cardio exercise: kind cardio / intervals / walk, or an aerobic name. Warm-ups never count. */
export const isCardioExercise = e => !!e && e.kind !== "warmup" && !/^warm-up\b/i.test(e.name || "") &&
  (["cardio", "intervals", "walk"].includes(e.kind) || (e.kind !== "lift" && AEROBIC_NAME.test(e.name || "") && !CARRY_NAME.test(e.name || "") && !weighted(e)));
const done = x => x && x.completed !== false;
/** Pounds lifted (completed sets, ramp-up sets left out). */
export const liftVolume = s => (s?.exercises || []).filter(e => !e.ramp).reduce((v, e) => v + (e.sets || []).reduce((a, x) => a + (done(x) ? (x.reps || 0) * (x.weight || 0) : 0), 0), 0);
/** Seconds of cardio in a session: logged times, else the block's planned minutes for blocks with a completed set. */
export function cardioSeconds(s) {
  let secs = 0;
  for (const e of s?.exercises || []) {
    if (!isCardioExercise(e)) continue;
    const sets = (e.sets || []).filter(done);
    const logged = sets.reduce((a, x) => a + (Number(x.durationSecs) || 0), 0);
    secs += logged > 0 ? logged : sets.length && Number(e.minutes) > 0 ? Number(e.minutes) * 60 : 0;
  }
  return secs;
}
/** Metres of cardio, from sets that carry a distance (distanceM). 0 when none do. */
export const cardioMeters = s => (s?.exercises || []).filter(isCardioExercise).reduce((m, e) => m + (e.sets || []).filter(done).reduce((a, x) => a + (Number(x.distanceM) || 0), 0), 0);
/** A cardio session: some cardio was done and either nothing was lifted, or cardio filled most of the session
 *  (a 5-minute cool-down after a strength day does not make it a cardio session). */
export function isCardioSession(s) {
  const c = cardioSeconds(s) + (cardioMeters(s) > 0 ? 1 : 0);
  if (!(c > 0)) return false;
  if (liftVolume(s) <= 0) return true;
  const total = Number(s?.duration) || 0;
  return total > 0 && cardioSeconds(s) >= 0.6 * total;
}
/** "32 min", "1 h 5 min"; "under 1 min" for a few seconds. */
export const fmtMinutes = secs => { const m = Math.round((Number(secs) || 0) / 60); if (m < 1) return "under 1 min"; return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`; };
/** "3.1 mi" / "5 km": miles when weights are in lb, kilometres when in kg. */
export const fmtDistance = (meters, unit) => { const v = unit === "kg" ? meters / 1000 : meters / 1609.344; return `${(Math.round(v * 10) / 10).toLocaleString("en-US")} ${unit === "kg" ? "km" : "mi"}`; };
/** The headline of a finished workout: { label, value }. Cardio sessions: distance, else cardio time. Sessions
 *  with nothing lifted (mobility, recovery): their length. Everything else: pounds (or kg) lifted, as before. */
export function sessionHeadline(s, unit) {
  if (isCardioSession(s)) {
    const m = cardioMeters(s);
    return m > 0 ? { label: "Distance", value: fmtDistance(m, unit) } : { label: "Cardio", value: fmtMinutes(cardioSeconds(s)) };
  }
  const v = liftVolume(s);
  if (v <= 0 && Number(s?.duration) > 0) return { label: "Time", value: fmtMinutes(s.duration) };
  return { label: "Volume", value: fmtWeight(v, unit) };
}
