// move-swap.mjs — swap one move inside an EMOM, AMRAP, Tabata or chipper, and pick any exercise as a substitute.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Pure logic, no screens. Why it exists (7.35.0): Daniel, "All exercises that are programmed should be swappable. And today,
// instead of doing 12 sit-ups, I am doing 12 hanging leg raises." Circuit blocks (kind "metcon") hold their moves in
// `movements` and had no swap at all. A swap keeps the rep count (12 sit-ups become 12 hanging leg raises): the rounds,
// the timer and the score stay the same, and the player types the reps they actually got as always.
// This workout only: the saved program is not changed (a program-level swap for circuit moves is a next step, HANDOFF_MUSE.md).

/** Circuit-friendly families. Every name is a library name (exercise_library.json) or a generator catalog name. */
export const FAMILIES = {
  core: ["Hanging Leg Raise", "Sit-Up", "Crunches", "Reverse Crunch", "Jackknife Sit-Up", "Flat Bench Lying Leg Raise", "Dead Bug", "Russian Twist", "Cross-Body Crunch", "Flutter Kicks", "Mountain Climbers", "Air Bike"],
  push: ["Pushups", "Push-Up Wide", "Push-Ups - Close Triceps Position", "Pushups (Close and Wide Hand Positions)"],
  legs: ["Bodyweight Squats", "Bodyweight Squat", "Freehand Jump Squat", "Goblet Squats", "Bodyweight Walking Lunge", "Split Squats", "Knee Tuck Jump"],
  hinge: ["Kettlebell Swings", "Superman", "Butt Lift (Bridge)", "Hyperextensions With No Hyperextension Bench", "Flutter Kicks"],
  pull: ["Pull-ups", "Chin-Up", "Inverted Row"],
  engine: ["Mountain Climbers", "Air Bike", "Knee Tuck Jump", "Freehand Jump Squat"],
};
/** Which families each programmed circuit move belongs to (its own family first). */
const MOVE_FAMILY = {
  "Sit-Up": ["core"], "Flutter Kicks": ["core", "hinge"], "Mountain Climbers": ["engine", "core"], Pushups: ["push"],
  "Bodyweight Squats": ["legs"], "Bodyweight Walking Lunge": ["legs"], "Goblet Squats": ["legs"], Superman: ["hinge"],
  "Kettlebell Swings": ["hinge", "legs"], "Pull-ups": ["pull"],
};
/** Gear a move needs (Equipment tab ids). Moves not listed need nothing. */
export const MOVE_GEAR = {
  "Hanging Leg Raise": "pullupBar", "Pull-ups": "pullupBar", "Chin-Up": "pullupBar", "Inverted Row": "pullupBar",
  "Goblet Squats": "kettlebell", "Kettlebell Swings": "kettlebell", "Flat Bench Lying Leg Raise": "bench",
};
const LIB_PRIMARY_FALLBACK = { abdominals: "core", chest: "push", triceps: "push", quadriceps: "legs", hamstrings: "legs", glutes: "hinge", "lower back": "hinge", lats: "pull", "middle back": "pull" };

/** The families a move belongs to: the table above, else the library's primary muscle, else every family. */
export function familiesOf(name, library = []) {
  if (MOVE_FAMILY[name]) return MOVE_FAMILY[name];
  const own = Object.keys(FAMILIES).filter(f => FAMILIES[f].includes(name));
  if (own.length) return own;
  const lib = library.find(x => x.name === name), f = lib && LIB_PRIMARY_FALLBACK[lib.primary?.[0]];
  return f ? [f] : Object.keys(FAMILIES);
}
/**
 * Swap choices for one circuit move: the same job first, then the rest of the circuit-friendly moves.
 * gear: owned Equipment ids, or null when unknown (nothing is hidden then). injuries: ticked areas; flagsOf(name) → areas a move loads.
 * exclude: names already in the block. Up to `limit` names, never the move itself.
 */
export function moveOptions(name, { gear = null, injuries = [], flagsOf = () => [], exclude = [], library = [], limit = 12 } = {}) {
  const fams = familiesOf(name, library), seen = new Set([name, ...exclude]), out = [];
  const ok = n => !seen.has(n) && (gear == null || !MOVE_GEAR[n] || gear.includes(MOVE_GEAR[n])) && !flagsOf(n).some(f => injuries.includes(f));
  for (const n of [...fams.flatMap(f => FAMILIES[f]), ...Object.values(FAMILIES).flat()]) if (ok(n)) { seen.add(n); out.push(n); }
  return out.slice(0, limit);
}
/** Library search for "pick any exercise": every word must appear in the name; at most `limit` names. */
export function searchNames(q, library = [], { exclude = [], limit = 30 } = {}) {
  const words = String(q || "").toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const skip = new Set(exclude);
  return library.filter(x => !skip.has(x.name) && words.every(w => x.name.toLowerCase().includes(w))).slice(0, limit).map(x => x.name);
}
/**
 * The circuit block with move `mi` replaced by `to`, same reps. Returns a new exercise object (the old one is untouched).
 * The block's name follows ("EMOM 10: Sit-Up 12, …" → "EMOM 10: Hanging Leg Raise 12, …"), sets and the score stay,
 * and `swappedMoves` records what changed so history shows it.
 */
export function swapMove(ex, mi, to) {
  const moves = ex?.movements || [];
  if (!moves[mi] || !to || moves[mi].name === to) return ex;
  const from = moves[mi].name, movements = moves.map((m, i) => (i === mi ? { ...m, name: to } : { ...m }));
  const old = String(ex.name || ""), head = old.match(/^((?:EMOM|AMRAP)\s+\d+|Tabata|Chipper)\s*:\s*/i);
  const list = movements.map(m => (m.reps && ex.protocol !== "tabata" ? `${m.name} ${m.reps}` : m.name)).join(", ");
  const name = head ? `${head[1]}: ${list}` : old.includes(from) ? old.replace(from, to) : old;
  return { ...ex, name, movements, swappedMoves: [...(ex.swappedMoves || []), { from, to, index: mi }] };
}
