// ramp.mjs — "Ramp-up Sets for Dumbbell Bench Press": real warm-up sets with weights, placed right before the lift they prepare.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Pure logic, no screens. Daniel (2026-12-15), on Day 3: "when we have warm-up sets, I have warm-up dumbbell press, and there's no weights
// given. There should be weights given. And there's nowhere for me to enter my weights or RPE or a timer. And my warm-up is occurring
// multiple exercises before I'll need to use arms, so I'm not sure why it's located before all my other exercises."
// The program names the drill "Warm-up: Ramp-up Sets for <lift> (2-3 lighter sets building to your working weight)". When a workout
// is started, that line becomes sets you can fill in (weight, reps, effort), worked out from the lift's own first working set, and it
// moves to sit directly above that lift. Ramp-up sets never count towards volume, XP or records (they are not working sets).
import { roundToLoadable } from "./smart-coach.mjs";
import { barLb, fmtWeight } from "./tools.mjs";

const RAMP = /^\s*warm-?up\s*:\s*ramp-?up sets?\s+for\s+(.+?)\s*(\(.*)?$/i;
const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** True for the ramp-up line of a program. */
export const isRampName = name => RAMP.test(String(name || ""));
/** The lift a ramp-up line is for ("Dumbbell Bench Press"), or null. */
export const rampTarget = name => (RAMP.exec(String(name || ""))?.[1] || "").trim() || null;

/**
 * The warm-up sets for a first working weight: about half, 70% and 85% of it, building to the load without ever reaching it.
 * Rounded to what can be loaded (and snapped to owned fixed-size weights when provided); repeats and anything at or above
 * the working weight are dropped. With no working weight the sets come back with no weight, for the player to fill in.
 * @returns {{reps:number, weight:number}[]}
 */
export function rampSets(workWeight, { unit = "lb", implement = "barbell", reps = 8, ownedWeights = null, weightsUnit = unit } = {}) {
  const w = Number(workWeight);
  // Heavy sets of 1 to 3 (a 2-rep clean and jerk, a heavy single): more, smaller jumps, so the last warm-up set is close to the work.
  const steps = reps <= 3 ? HEAVY_STEPS : [[0.5, Math.max(5, reps)], [0.7, 5], [0.85, 3]];
  if (!(w > 0)) return steps.map(([, r]) => ({ reps: r, weight: 0 }));
  const bar = implement === "barbell" ? barLb(unit) : 0;
  const fixedOwned = Array.isArray(ownedWeights) && ownedWeights.length && implement !== "barbell"
    ? ownedWeights.map(Number).filter(n => Number.isFinite(n) && n > 0).map(n => (weightsUnit === "kg" ? n * 2.20462 : n)).sort((a, b) => a - b)
    : null;
  const snap = lb => {
    if (!fixedOwned) return roundToLoadable(lb, unit, implement);
    const under = fixedOwned.filter(x => x <= lb + 0.01);
    return under.length ? Math.round(Math.max(...under) * 100) / 100 : Math.round(fixedOwned[0] * 100) / 100;
  };
  const out = [];
  for (const [pct, r] of steps) {
    let x = snap(w * pct);
    if (bar && x < bar) x = bar; // a barbell warm-up starts from the empty bar
    if (x >= w - 0.01 || out.some(o => Math.abs(o.weight - x) < 0.01)) continue;
    out.push({ reps: r, weight: x });
  }
  if (out.length) return out;
  if (bar) return w > bar ? [{ reps: 5, weight: bar }] : []; // the lift itself starts at the empty bar: nothing lighter to load
  const fb = snap(w * 0.6);
  return fb > 0 && fb < w - 0.01 ? [{ reps: 5, weight: fb }] : [];
}

const HEAVY_STEPS = [[0.4, 5], [0.55, 3], [0.7, 2], [0.8, 1], [0.9, 1]];

/** Names that are trained with a barbell (for the empty-bar floor) when the exercise carries no implement of its own. */
const BARBELL_WORDS = /barbell|\bbar\b|clean|snatch|jerk|push press|log|axle|deadlift|squat|bench|zercher/i;
/** The implement a lift is loaded with, guessed from its name when the exercise does not say. */
export function implementOf(ex) {
  if (ex?.implement) return ex.implement;
  const n = String(ex?.name || "");
  if (/dumbbell/i.test(n)) return "dumbbell";
  if (/kettlebell/i.test(n)) return "kettlebell";
  if (/cable|machine/i.test(n)) return "machine";
  if (/sandbag|stone|keg|yoke|farmer/i.test(n)) return "dumbbell"; // odd objects: no bar to start from, small steps
  return BARBELL_WORDS.test(n) ? "barbell" : "dumbbell";
}
/**
 * True when an exercise is heavy enough that it should never start cold: a power movement (Olympic lift or strongman event) done for
 * reps, or a loaded lift whose top of range is 5 or fewer. Daniel (2026-12-24): "It needs to build in warm-ups for things like clean
 * and jerk. The user cannot just go straight into a 2-rep max." Timed work, bodyweight work, warm-ups and circuits are left alone.
 */
export function needsRamp(ex) {
  if (!ex || ex.ramp || ex.kind === "warmup" || ex.kind === "metcon" || ex.targetSeconds || /^\s*warm-?up\s*:/i.test(ex.name || "")) return false;
  if ((ex.tracking && ex.tracking !== "weighted") || /^\s*(skill|rehab)\s*:/i.test(ex.name || "")) return false; // bodyweight drills and skill practice build differently
  const top = Number(ex.targetRepMax) || Number(ex.targetRepMin) || 0;
  if (!(top > 0) || top > 5) return false;
  if (ex.kind === "power") return true;
  return (!ex.kind || ex.kind === "lift") && (ex.sets || []).some(s => Number(s.weight) > 0);
}
/**
 * The names of the heavy lifts in a freshly built workout that have no ramp-up line yet (in workout order). The caller adds a
 * "Warm-up: Ramp-up Sets for X" line for each, and placeRamps turns it into sets above the lift.
 */
export function missingRamps(exercises) {
  const have = new Set(exercises.map((e, i) => (isRampName(e?.name) ? rampLiftIndex(exercises, i) : -1)).filter(j => j >= 0));
  return exercises.filter((e, j) => needsRamp(e) && !have.has(j)).map(e => e.name);
}

/** The exercise a ramp-up line is for: the first lift after it whose name matches the target. */
export function rampLiftIndex(exercises, i) {
  const target = norm(rampTarget(exercises[i]?.name)); if (!target) return -1;
  for (let j = 0; j < exercises.length; j++) {
    const e = exercises[j]; if (j === i || e.kind === "warmup" || /^\s*warm-?up\s*:/i.test(e.name || "")) continue;
    const names = [e.name, e.baseName].map(norm).filter(Boolean);
    if (names.some(n => n === target || n.includes(target) || target.includes(n))) return j;
  }
  return -1;
}

/**
 * Turns every ramp-up line of a freshly built workout into real sets and moves it directly above its lift (the lines whose lift is
 * not in the workout are left where they are, as a plain drill). Mutates and returns the same array.
 */
export function placeRamps(exercises, { unit = "lb", ownedFor = null, weightsUnit = unit } = {}) {
  const ramps = exercises.map((e, i) => (isRampName(e?.name) ? i : -1)).filter(i => i >= 0);
  const pairs = [], drop = []; // [ramp, the lift it prepares]; ramps with nothing lighter to load
  for (const i of ramps) {
    const e = exercises[i], j = rampLiftIndex(exercises, i); if (j < 0) continue;
    const lift = exercises[j], first = (lift.sets || []).find(s => s.weight > 0);
    const implement = implementOf(lift);
    const ownedWeights = typeof ownedFor === "function" ? ownedFor(implement) : null;
    const sets = rampSets(first?.weight, { unit, implement, reps: lift.targetRepMin ?? 8, ownedWeights, weightsUnit });
    if (!sets.length) { drop.push(e); continue; }
    Object.assign(e, { ramp: true, rampFor: lift.baseName || lift.name, tracking: "weighted", kind: "warmup", targetSeconds: null, targetRir: 5, implement, restOverride: sets.length > 3 ? 60 : 45,
      sets: sets.map(s => ({ reps: s.reps, weight: s.weight, rir: 5, completed: false })),
      coachNote: sets.length > 3 ? (first ? `Build up in small jumps to ${fmtWeight(first.weight, unit)}: smooth, fast reps, never a grind.` : `Build up in small jumps before ${lift.name}: smooth, fast reps, never a grind.`)
        : first ? `Easy sets on the way to ${fmtWeight(first.weight, unit)}.` : `2 or 3 easy sets before ${lift.name}.` });
    e.sets0 = e.sets.length;
    pairs.push([e, lift]);
  }
  for (const e of drop) exercises.splice(exercises.indexOf(e), 1);
  for (const [ramp, lift] of pairs) { // sit right above the lift
    exercises.splice(exercises.indexOf(ramp), 1);
    exercises.splice(exercises.indexOf(lift), 0, ramp);
  }
  return exercises;
}
