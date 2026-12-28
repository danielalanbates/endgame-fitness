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
import * as BW from "./bodyweight.mjs";

const RAMP = /^\s*warm-?up\s*:\s*(?:ramp-?up sets?\s+for|practice set\s+of)\s+(.+?)\s*(\(.*)?$/i;
const RAMP_ONLY = /^\s*warm-?up\s*:\s*ramp-?up sets?\s+for\s+(.+?)\s*(\(.*)?$/i;
const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** True for the ramp-up line of a program. */
export const isRampName = name => RAMP_ONLY.test(String(name || ""));
/** The lift a ramp-up line is for ("Dumbbell Bench Press"), or null. */
export const rampTarget = name => (RAMP_ONLY.exec(String(name || ""))?.[1] || "").trim() || null;
const prepTarget = name => (RAMP.exec(String(name || ""))?.[1] || "").trim() || null;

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
 * True when an exercise should never start cold:
 * - a high-demand bodyweight movement (chin-ups, pull-ups, dips, ring dips, muscle-ups, handstand/pike push-ups,
 *   pistol squats, nordic curls, archer/weighted push-ups), regardless of rep range;
 * - a power movement (Olympic lift or strongman event) done for 5 reps or fewer;
 * - a loaded lift whose top of range is 5 reps or fewer.
 * Skill/rehab drills, timed work, warm-ups and metcons are left alone.
 */
export function needsRamp(ex) {
  if (!ex || ex.ramp || ex.kind === "warmup" || ex.kind === "metcon" || ex.targetSeconds || /^\s*warm-?up\s*:/i.test(ex.name || "")) return false;
  if (/^\s*(skill|rehab)\s*:/i.test(ex.name || "")) return false;
  if (BW.requiresBodyweightRamp(ex)) return true;
  if (ex.tracking && ex.tracking !== "weighted") return false;
  const top = Number(ex.targetRepMax) || Number(ex.targetRepMin) || 0;
  if (!(top > 0) || top > 5) return false;
  if (ex.kind === "power") return true;
  return (!ex.kind || ex.kind === "lift") && (ex.sets || []).some(s => Number(s.weight) > 0);
}
/**
 * The names of lifts in a freshly built workout that have no ramp-up line yet (in workout order).
 * For high-demand bodyweight moves, an old "Practice Set" is upgraded in place by `placeRamps`.
 */
export function missingRamps(exercises) {
  const have = new Set(exercises.map((e, i) => {
    if (isRampName(e?.name)) return rampLiftIndex(exercises, i);
    const pt = prepTarget(e?.name);
    if (!pt) return -1;
    const j = rampLiftIndex(exercises, i);
    return j >= 0 && BW.requiresBodyweightRamp(exercises[j]) ? j : -1;
  }).filter(j => j >= 0));
  return exercises.filter((e, j) => needsRamp(e) && !have.has(j)).map(e => e.name);
}

/** The exercise a ramp-up (or practice-set) line is for: the matching non-warmup lift. */
export function rampLiftIndex(exercises, i) {
  const target = norm(prepTarget(exercises[i]?.name)); if (!target) return -1;
  for (let j = 0; j < exercises.length; j++) {
    const e = exercises[j]; if (j === i || e.kind === "warmup" || /^\s*warm-?up\s*:/i.test(e.name || "")) continue;
    const names = [e.name, e.baseName].map(norm).filter(Boolean);
    if (names.some(n => n === target || n.includes(target) || target.includes(n))) return j;
  }
  return -1;
}

/**
 * Turns every ramp-up line (and any practice set for a high-demand bodyweight move) into real warm-up sets
 * and moves it directly above its lift. Mutates and returns the same array.
 */
export function placeRamps(exercises, { unit = "lb", ownedFor = null, weightsUnit = unit, profile = null, weighins = null, answers = null, bwMemory = null, bodyweightLb = 0, age = null, pain = null, gear = null, sessions = null, now = Date.now() } = {}) {
  const ramps = exercises.map((e, i) => {
    if (isRampName(e?.name)) return i;
    const pt = prepTarget(e?.name);
    if (!pt) return -1;
    const j = rampLiftIndex(exercises, i);
    return j >= 0 && BW.requiresBodyweightRamp(exercises[j]) ? i : -1;
  }).filter(i => i >= 0);
  const pairs = [], drop = []; // [ramp, the lift it prepares]; ramps with nothing lighter to load
  for (const i of ramps) {
    const e = exercises[i], j = rampLiftIndex(exercises, i); if (j < 0) continue;
    const lift = exercises[j], first = (lift.sets || []).find(s => s.weight > 0);
    const bwSpec = BW.bwMoveSpec(lift);
    // Exercise-specific bodyweight ramp (chin-ups, pull-ups, dips, muscle-ups, HSPU, pistol squats, nordic curls, etc.)
    if (bwSpec && (lift.tracking === "bodyweight" || lift.assisted || bwSpec.requiresRamp || !first)) {
      const liftPain = typeof pain === "function" ? pain(lift.baseName || lift.name) : pain || "clear";
      const plan = BW.bodyweightWarmupPlan(lift, { unit, profile, weighins, answers, bwMemory, bodyweightLb, age, pain: liftPain, gear, sessions, now });
      if (plan?.sets?.length) {
        Object.assign(e, {
          name: `Warm-up: Ramp-up Sets for ${lift.name}`,
          ramp: true,
          bodyweightRamp: true,
          effectiveBwLb: plan.effectiveLb,
          bwSource: plan.estimate.source,
          rampFor: lift.baseName || lift.name,
          tracking: "bodyweight",
          kind: "warmup",
          targetSeconds: null,
          targetRir: 5,
          implement: lift.implement || "bodyweight",
          restOverride: plan.restOverride,
          sets: plan.sets,
          coachNote: plan.coachNote,
        });
        e.sets0 = e.sets.length;
        pairs.push([e, lift]);
        continue;
      }
    }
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
