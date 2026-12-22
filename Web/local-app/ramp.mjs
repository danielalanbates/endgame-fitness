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
 * Rounded to what can be loaded; repeats and anything at or above the working weight are dropped. With no working weight the
 * sets come back with no weight, for the player to fill in.
 * @returns {{reps:number, weight:number}[]}
 */
export function rampSets(workWeight, { unit = "lb", implement = "barbell", reps = 8 } = {}) {
  const w = Number(workWeight);
  const steps = [[0.5, Math.max(5, reps)], [0.7, 5], [0.85, 3]];
  if (!(w > 0)) return steps.map(([, r]) => ({ reps: r, weight: 0 }));
  const bar = implement === "barbell" ? barLb(unit) : 0;
  const out = [];
  for (const [pct, r] of steps) {
    let x = roundToLoadable(w * pct, unit, implement);
    if (bar && x < bar) x = bar; // a barbell warm-up starts from the empty bar
    if (x >= w || out.some(o => o.weight === x)) continue;
    out.push({ reps: r, weight: x });
  }
  if (out.length) return out;
  if (bar) return w > bar ? [{ reps: 5, weight: bar }] : []; // the lift itself starts at the empty bar: nothing lighter to load
  return [{ reps: 5, weight: roundToLoadable(w * 0.6, unit, implement) }];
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
export function placeRamps(exercises, { unit = "lb" } = {}) {
  const ramps = exercises.map((e, i) => (isRampName(e?.name) ? i : -1)).filter(i => i >= 0);
  const pairs = [], drop = []; // [ramp, the lift it prepares]; ramps with nothing lighter to load
  for (const i of ramps) {
    const e = exercises[i], j = rampLiftIndex(exercises, i); if (j < 0) continue;
    const lift = exercises[j], first = (lift.sets || []).find(s => s.weight > 0);
    const implement = lift.implement || (/dumbbell/i.test(lift.name) ? "dumbbell" : /kettlebell/i.test(lift.name) ? "kettlebell" : /cable|machine/i.test(lift.name) ? "machine" : "barbell");
    const sets = rampSets(first?.weight, { unit, implement, reps: lift.targetRepMin ?? 8 });
    if (!sets.length) { drop.push(e); continue; }
    Object.assign(e, { ramp: true, rampFor: lift.baseName || lift.name, tracking: "weighted", kind: "warmup", targetSeconds: null, implement, restOverride: 45,
      sets: sets.map(s => ({ reps: s.reps, weight: s.weight, completed: false })),
      coachNote: first ? `Easy sets on the way to ${fmtWeight(first.weight, unit)}.` : `2 or 3 easy sets before ${lift.name}.` });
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
