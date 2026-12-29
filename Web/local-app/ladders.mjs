// ladders.mjs — easier and harder versions of the bodyweight and skill moves, and when a player steps down or back up.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Pure logic, no screens. Daniel (2026-12-24): "if a user is failing to do the required minimum number of reps for internal programming,
// it should downgrade them to an easier movement for following workouts until they do an adequate number of reps. And then they should be
// able to bump them back up to a harder movement. Example, handstand push-up. Free handstand push-up is the hardest, and inverted push-up is
// an easier variant. Wall push-up is the easiest variant."
//
// The rules:
//  - Missed: in one workout, more than half of a move's working sets ended below the bottom of its rep range. One sloppy last set is not
//    a miss. The next workouts use the rung below (the program changes on every day that has the move).
//  - Earned: two workouts in a row with every working set at the top of the rep range on the easier rung. The program climbs one rung back
//    toward the move it built, never past it on its own.
//  - The player can step up or down one rung any time from the workout card, past the built move too.
//  - Missed on the easiest rung, or on a bodyweight move with no ladder, two workouts in a row: the move is set aside for eight weeks
//    along with its harder rungs, and the next build gives its place to another lift for the same muscles (learning.mjs).
//  - A rung is skipped when the gear is missing or it loads a marked injury. A loaded set (any added weight) is not judged: the weight is
//    doing the progressing then.
// Every rung is a catalog lift (smart-planner.mjs). The rungs that only exist here carry skill "ladder", so the generator never builds
// them on its own; they only arrive by stepping.

/** Easiest first. A move can sit on two ladders (a wall push-up starts both the push-up and the handstand push-up ladder). */
export const LADDERS = [
  { id: "hspu", label: "Handstand push-up", rungs: ["Wall Push-ups", "Incline Pike Push-ups", "Pike Push-ups", "Feet-Elevated Pike Push-ups", "Handstand Push-ups", "Freestanding Handstand Push-ups"] },
  { id: "pushUp", label: "Push-up", rungs: ["Wall Push-ups", "Incline Push-ups", "Knee Push-ups", "Push-ups", "Archer Push-ups"] },
  { id: "pullUp", label: "Pull-up", rungs: ["Band-Assisted Pull-ups", "Pull-up Negatives", "Chin-ups", "Pull-ups"] },
  { id: "row", label: "Bodyweight row", rungs: ["Towel Rows", "Doorframe Rows", "Suspension Rows", "Inverted Rows"] },
  { id: "squat", label: "Squat", rungs: ["Box Squats", "Bodyweight Squats", "Box Pistol Squats", "Pistol Squats"] },
  { id: "lunge", label: "Split squat", rungs: ["Split Squats", "Reverse Lunges", "Bulgarian Split Squats"] },
  { id: "hang", label: "Hanging core", rungs: ["Hanging Knee Raises", "Toes-to-Bar"] },
  { id: "hamstring", label: "Hamstring curl", rungs: ["Hamstring Walkouts", "Sliding Leg Curls", "Nordic Curls"] },
  { id: "bridge", label: "Glute bridge", rungs: ["Glute Bridges", "Single-Leg Glute Bridges"] },
];
export const LADDER_NAMES = [...new Set(LADDERS.flatMap(l => l.rungs))];
/** Workouts in a row at the top of the range that earn the next rung back up. */
export const EARN_STREAK = 2;

/**
 * The ladder a move climbs. `root` is the move the program built (the step started there): the ladder that holds both wins, so a wall
 * push-up stepped down from a handstand push-up climbs back toward the handstand, not the push-up.
 */
export function ladderOf(name, root = null) {
  const has = l => l.rungs.includes(name);
  return (root && LADDERS.find(l => has(l) && l.rungs.includes(root))) || LADDERS.find(has) || null;
}
/**
 * The next usable rung one step easier (dir -1) or harder (+1) from `name`, or null. `ok(rung)` says whether a rung can be done
 * (gear, injuries); rungs that cannot are stepped over.
 */
export function nextRung(name, dir, { root = null, ok = () => true } = {}) {
  const l = ladderOf(name, root); if (!l) return null;
  for (let i = l.rungs.indexOf(name) + dir; i >= 0 && i < l.rungs.length; i += dir) if (ok(l.rungs[i])) return l.rungs[i];
  return null;
}
/** Every rung above `name` on the ladders that hold it. */
export const harderRungs = name => [...new Set(LADDERS.filter(l => l.rungs.includes(name)).flatMap(l => l.rungs.slice(l.rungs.indexOf(name) + 1)))];
/** True when `a` sits below `b` on a ladder they share. */
export function isEasier(a, b) {
  const l = LADDERS.find(x => x.rungs.includes(a) && x.rungs.includes(b));
  return !!l && l.rungs.indexOf(a) < l.rungs.indexOf(b);
}

/**
 * How one finished exercise went against its rep range: "missed" (more than half the working sets short of the minimum), "earned"
 * (every working set at the top), "ok", or null when it cannot be judged (no range, no reps logged, a timed hold, any added weight).
 */
export function judge(ex) {
  const lo = Number(ex?.targetRepMin), hi = Number(ex?.targetRepMax) || lo;
  if (!(lo > 0) || ex?.ramp || ex?.kind === "warmup" || ex?.targetSeconds) return null;
  const sets = (ex.sets || []).filter(s => s.completed !== false && Number(s.reps) > 0);
  if (!sets.length || sets.some(s => Number(s.weight) > 0)) return null;
  const short = sets.filter(s => Number(s.reps) < lo).length;
  if (short * 2 > sets.length) return "missed";
  if (sets.every(s => Number(s.reps) >= hi)) return "earned";
  return "ok";
}

/**
 * The step a finished workout calls for on one move. `state` is the saved step for this move ({ at, root, streak }) or null.
 * Returns { to, state, reason } with `to` the rung the program should use from now on (null: no change) and the state to keep.
 */
export function stepAfter(name, verdict, state, { ok = () => true } = {}) {
  const root = state?.root || name;
  if (!ladderOf(name, root) || !verdict) return { to: null, state, reason: null };
  if (verdict === "missed") {
    const down = nextRung(name, -1, { root, ok });
    if (!down) return { to: null, state: state ? { ...state, streak: 0 } : null, reason: null };
    return { to: down, state: { at: down, root, streak: 0 }, reason: "missed" };
  }
  if (!state || name === root || !isEasier(name, root)) return { to: null, state, reason: null };
  if (verdict !== "earned") return { to: null, state: { ...state, at: name, streak: 0 }, reason: null };
  const streak = (state.streak || 0) + 1;
  if (streak < EARN_STREAK) return { to: null, state: { ...state, at: name, streak }, reason: null };
  const up = nextRung(name, 1, { root, ok });
  if (!up) return { to: null, state: { ...state, at: name, streak: 0 }, reason: null };
  return { to: up, state: up === root ? null : { at: up, root, streak: 0 }, reason: "earned" };
}
