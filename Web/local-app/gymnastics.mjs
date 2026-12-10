// gymnastics.mjs — bodyweight skills the player can do (Equipment tab) and the skill-practice block the generator adds to
// lifting days: the next progression toward a skill they can't do yet, filtered by equipment and injuries.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.

export const SKILLS = [
  ["pushUp", "Push-ups"], ["pullUp", "Strict pull-ups"], ["dip", "Dips"], ["lsit", "L-sit"], ["pistol", "Pistol squat"],
  ["handstand", "Freestanding handstand"], ["t2b", "Toes-to-bar"], ["hspu", "Handstand push-ups"], ["muscleUp", "Muscle-ups"],
  ["frontLever", "Front lever"], ["nordic", "Nordic curl"], ["planche", "Planche"], ["backLever", "Back lever"], ["ropeClimb", "Rope climb"],
];
export const SKILL_IDS = SKILLS.map(s => s[0]);
const BAR = ["pullupBar", "suspension"];
/** Progression toward each skill: [drill, sets, reps, needs (any gear), blocked by injuries, prerequisite skill]. */
export const LADDER = {
  pushUp: ["Incline Push-ups", 3, "8", [], ["Wrist"], null],
  pullUp: ["Pull-up Negatives", 3, "3 (5 s down)", BAR, ["Shoulder", "Elbow"], null],
  dip: ["Dip Negatives", 3, "4 (4 s down)", ["pullupBar", "suspension"], ["Shoulder", "Elbow"], "pushUp"],
  lsit: ["Tuck L-Sit Hold", 3, "15s", [], ["Wrist"], null],
  pistol: ["Box Pistol Squats", 3, "5 each leg", [], ["Knee"], null],
  handstand: ["Wall-Facing Handstand Hold", 3, "20s", [], ["Wrist", "Shoulder", "Neck"], "pushUp"],
  t2b: ["Hanging Knee-to-Elbows", 3, "6", BAR, ["Shoulder"], null],
  hspu: ["Feet-Elevated Pike Push-ups", 3, "5", [], ["Wrist", "Shoulder", "Neck"], "handstand"],
  muscleUp: ["Chest-to-Bar Pull-ups", 3, "4", BAR, ["Shoulder", "Elbow"], "pullUp"],
  frontLever: ["Tuck Front Lever Hold", 3, "10s", BAR, ["Shoulder", "Low back"], "pullUp"],
  nordic: ["Nordic Curl Negatives", 3, "4", [], ["Knee"], null],
  planche: ["Planche Lean", 3, "15s", [], ["Wrist", "Shoulder"], "pushUp"],
  backLever: ["Skin-the-Cat", 3, "3", BAR, ["Shoulder"], "pullUp"],
  ropeClimb: ["Seated Rope Pull-ups", 3, "3", ["rope"], ["Shoulder"], "pullUp"],
};
/** Skills to practise, in order: not yet owned, gear present, injury-safe, prerequisite owned. */
export function skillTargets(skills = [], gear = [], injuries = []) {
  return SKILL_IDS.filter(id => {
    const [, , , needs, blocked, pre] = LADDER[id];
    return !skills.includes(id) && (!needs.length || needs.some(g => gear.includes(g))) && !blocked.some(b => injuries.includes(b)) && (!pre || skills.includes(pre));
  });
}
/** The drill for lifting day k (rotates through the targets). Null when there is nothing to practise. */
export function skillDrill(skills, gear, injuries, k) {
  const t = skillTargets(skills, gear, injuries); if (!t.length) return null;
  const id = t[k % t.length], [name, sets, reps] = LADDER[id];
  // "5 each leg" and "3 (5 s down)" are a rep count plus a qualifier: the count goes in reps (the planner reads it),
  // the qualifier goes in the name. Hold times ("15s") and plain counts are unchanged.
  const q = /^(\d+)\s+(.+)$/.exec(String(reps));
  if (!q) return { skill: id, name: `Skill: ${name}`, sets, reps };
  const label = q[2].startsWith("(") ? q[2] : `(${q[2]})`;
  return { skill: id, name: `Skill: ${name} ${label}`, sets, reps: q[1] };
}
