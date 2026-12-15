// sides.mjs — which exercises are done one side at a time, so the app always says "each side" instead of leaving a count to guess.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Pure logic, no screens. Why it exists (7.29.0): "Thoracic Rotations 2 x 10" read as 20 reps, so a player did 10. A count for a
// one-sided movement now always carries who it is for: "2 × 10 each side", "3 × 8–12 each leg". Display only: the generated programs
// and the saved history are not changed (names stay the same, so progress on a lift is never lost).
const LEG = /(?:pistol|split squat|lunge|step-?up|single-?leg|leg swing|knee hug|hamstring floss|ankle rock|clock reach|leg lower)/i;
const ARM = /(?:one-arm|single-arm|half-kneeling landmine|shoulder cars)/i;
const SIDE = /(?:thoracic rotation|thread the needle|world'?s greatest|hip flexor stretch|couch stretch|90\/90|bird dog|side plank|dead bug|pallof|archer push|t-spine|open-book|tandem|suitcase|copenhagen|side-lying|windmill|turkish)/i;
// Names that carry their own count in the text, or that are not one exercise (protocol blocks and warm-ups spell out their sides).
const SKIP = /^(?:warm-?up:|skill:|amrap\b|emom\b|tabata\b|chipper\b|conditioning finisher|vo2max)|\beach\b|\bper (?:side|leg|arm)\b/i;

/** "leg" | "arm" | "side" when the movement is done on one side at a time and its name does not already say so; else null. */
export function sideOf(name) {
  const n = String(name || "");
  if (!n || SKIP.test(n)) return null;
  if (LEG.test(n)) return "leg";
  if (ARM.test(n)) return "arm";
  if (SIDE.test(n)) return "side";
  return null;
}
/** "each side" / "each leg" / "each arm", or "". */
export const eachWord = name => { const s = sideOf(name); return s ? `each ${s}` : ""; };
/** The scheme with its side words: "2 × 10" → "2 × 10 each side". Anything that is not one-sided comes back unchanged. */
export const withSides = (text, name) => (text && eachWord(name) ? `${text} ${eachWord(name)}` : text);
/** One line for the workout screen: tells the player to do the whole count on each side. */
export function sideHint(name) {
  const s = sideOf(name);
  return !s ? "" : s === "side" ? "Each side: do the full count on the left, then on the right"
    : `Each ${s}: do the full count on the left ${s}, then on the right ${s}`;
}
// Circuit moves that alternate sides: the count is the total, so say how it splits.
/** "Bodyweight Walking Lunge 10" → "Bodyweight Walking Lunge 10 steps (5 each leg)"; other moves unchanged. */
export function metconMoveText(name, reps) {
  if (!reps) return String(name);
  if (/walking lunge/i.test(name)) return `${name} ${reps} steps (${Math.ceil(reps / 2)} each leg)`;
  if (/mountain climber|flutter kick/i.test(name)) return `${name} ${reps} (${Math.ceil(reps / 2)} each leg)`;
  return `${name} ${reps}`;
}
