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
  pushUp: ["Incline Push-ups", 3, "8", [], ["Wrist", "Elbow", "Abdomen", "Chest"], null],
  pullUp: ["Pull-up Negatives", 3, "3 (5 s down)", BAR, ["Shoulder", "Elbow", "Abdomen", "Chest"], null],
  dip: ["Dip Negatives", 3, "4 (4 s down)", ["pullupBar", "suspension"], ["Shoulder", "Elbow", "Abdomen", "Chest"], "pushUp"],
  lsit: ["Tuck L-Sit Hold", 3, "15s", [], ["Wrist", "Abdomen", "Chest"], null],
  pistol: ["Box Pistol Squats", 3, "5 each leg", [], ["Knee", "Abdomen", "Chest", "Hip"], null],
  handstand: ["Wall-Facing Handstand Hold", 3, "20s", [], ["Wrist", "Shoulder", "Elbow", "Neck", "Head", "Abdomen", "Chest"], "pushUp"],
  t2b: ["Hanging Knee-to-Elbows", 3, "6", BAR, ["Shoulder", "Low back", "Abdomen", "Chest"], null],
  hspu: ["Feet-Elevated Pike Push-ups", 3, "5", [], ["Wrist", "Shoulder", "Elbow", "Neck", "Head", "Abdomen", "Chest"], "handstand"],
  muscleUp: ["Chest-to-Bar Pull-ups", 3, "4", BAR, ["Shoulder", "Elbow", "Abdomen", "Chest"], "pullUp"],
  frontLever: ["Tuck Front Lever Hold", 3, "10s", BAR, ["Shoulder", "Elbow", "Low back", "Abdomen", "Chest"], "pullUp"],
  nordic: ["Nordic Curl Negatives", 3, "4", [], ["Knee", "Abdomen", "Chest"], null],
  planche: ["Planche Lean", 3, "15s", [], ["Wrist", "Shoulder", "Elbow", "Abdomen", "Chest"], "pushUp"],
  backLever: ["Skin-the-Cat", 3, "3", BAR, ["Shoulder", "Elbow", "Neck", "Head", "Abdomen", "Chest"], "pullUp"],
  ropeClimb: ["Seated Rope Pull-ups", 3, "3", ["rope"], ["Shoulder", "Elbow", "Wrist", "Abdomen", "Chest"], "pullUp"],
};
/** The LADDER row behind a programmed drill name ("Skill: Tuck L-Sit Hold", with or without a qualifier like
 *  " (each leg)"), or null. Lets the rest of the app — injury flags, pain stops, substitutes — see a drill as the
 *  movement it is instead of an unknown name (Daniel, 2026-12-18: an L-sit drill stayed in the workout with live
 *  inputs while the app said not to do it for an injury). */
export function drillRow(name) {
  const base = String(name || "").replace(/^\s*skill:\s*/i, "").replace(/\s*\(.+\)\s*$/, "").trim().toLowerCase();
  if (!base) return null;
  for (const [skill, row] of Object.entries(LADDER)) if (String(row[0]).toLowerCase() === base) return { skill, row };
  return null;
}
/** Skills to practise, in order: not yet owned, gear present, injury-safe, prerequisite owned. */
export function skillTargets(skills = [], gear = [], injuries = []) {
  return SKILL_IDS.filter(id => {
    const [, , , needs, blocked, pre] = LADDER[id];
    return !skills.includes(id) && (!needs.length || needs.some(g => gear.includes(g))) && !blocked.some(b => injuries.includes(b)) && (!pre || skills.includes(pre));
  });
}
/**
 * The skills a goal asks for, as practice targets: a skill you do not own yet, or the step before it when its prerequisite is
 * missing (muscle-ups start with pull-ups). Equipment and injuries still apply: a step that cannot be done safely is reported in
 * `blocked` instead of being practised.
 */
export function goalSkillTargets(goalSkills = [], owned = [], gear = [], injuries = []) {
  const targets = [], blocked = [];
  for (const want of goalSkills) {
    let id = want;
    if (!LADDER[id] || owned.includes(id)) continue;
    for (let guard = 0; guard < 4; guard++) { const pre = LADDER[id][5]; if (pre && !owned.includes(pre)) id = pre; else break; }
    const [, , , needs, bad] = LADDER[id];
    const hit = bad.filter(b => injuries.includes(b));
    if (hit.length) blocked.push({ skill: want, injuries: hit });
    else if (needs.length && !needs.some(g => gear.includes(g))) blocked.push({ skill: want, gear: needs });
    else if (!targets.includes(id)) targets.push(id);
  }
  return { targets, blocked };
}
/** The drill for lifting day k (rotates through the targets). Null when there is nothing to practise. */
export function skillDrill(skills, gear, injuries, k, goalSkills = []) {
  // A goal that names skills practises those (and their prerequisites); otherwise the next skill the player ticked as missing.
  const t = goalSkills.length ? goalSkillTargets(goalSkills, skills, gear, injuries).targets : skillTargets(skills, gear, injuries); if (!t.length) return null;
  const id = t[k % t.length], [name, sets, reps] = LADDER[id];
  // "5 each leg" and "3 (5 s down)" are a rep count plus a qualifier: the count goes in reps (the planner reads it),
  // the qualifier goes in the name. Hold times ("15s") and plain counts are unchanged.
  const q = /^(\d+)\s+(.+)$/.exec(String(reps));
  if (!q) return { skill: id, name: `Skill: ${name}`, sets, reps };
  const label = q[2].startsWith("(") ? q[2] : `(${q[2]})`;
  return { skill: id, name: `Skill: ${name} ${label}`, sets, reps: q[1] };
}
