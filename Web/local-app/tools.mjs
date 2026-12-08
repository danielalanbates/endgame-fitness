// tools.mjs — ToolsView calculators, TrainingUnits/PlateMath and ProgressionEngine.suggestion.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
export const LB_PER_KG = 2.20462262;
export const toDisplay = (lb, unit) => (unit === "kg" ? lb / LB_PER_KG : lb);
export const fromDisplay = (v, unit) => (unit === "kg" ? v * LB_PER_KG : v);
export const fmtWeight = (lb, unit) => { const v = toDisplay(lb, unit); return (Math.round(v * 10) / 10).toLocaleString("en-US") + " " + unit; };

/** ProgressionEngine.e1RM (Epley); the Mac shows Int(result), i.e. truncated. */
export const oneRepMax = (w, r) => (!(r > 0) || !(w > 0) ? 0 : r === 1 ? w : w * (1 + r / 30));
export function bmi(lb, inches) {
  const v = 703 * lb / (inches * inches); // category from the unrounded value, shown "%.1f" (Mac)
  return { value: v.toFixed(1), category: v < 18.5 ? "Underweight" : v < 25 ? "Normal weight" : v < 30 ? "Overweight" : "Obese" };
}
export const ACTIVITY = { Sedentary: 1.2, Light: 1.375, Moderate: 1.55, Active: 1.725, "Very Active": 1.9 };
export function tdee(lb, inches, age, gender, activity) {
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
/** lastPerformance: completed sets from the most recent session containing ex.key. */
export function lastPerformance(key, sessions, excludingId) {
  let best = null;
  for (const s of sessions) {
    if (s.id === excludingId) continue;
    const sets = s.exercises.filter(x => x.key === key).flatMap(x => x.sets.filter(y => y.completed));
    if (sets.length && (!best || s.date > best.date)) best = { date: s.date, sets };
  }
  return best;
}
/** ProgressionEngine.suggestion (double progression). */
export function suggestion(ex, sessions, { unit = "lb", customRanges = {}, excludingId } = {}) {
  if (ex.tracking === "timed" || ex.protocol || ex.kind === "metcon") return null;
  const last = lastPerformance(ex.key, sessions, excludingId);
  if (!last) return null;
  const [lo, hi] = repRange(ex, customRanges);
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
  return Array.from({ length: count }, (_, i) => {
    const prev = last[i] || last[last.length - 1];
    if (ex.tracking === "timed") return { reps: 0, weight: 0, durationSecs: prev?.durationSecs ?? ex.targetSeconds ?? 60, completed: false };
    if (prev) return { reps: prev.reps, weight: prev.weight, completed: false };
    return { reps: ex.targetRepMin ?? 0, weight: ex.targetLoadLb ?? 0, completed: false };
  });
}
