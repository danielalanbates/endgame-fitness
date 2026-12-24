// variants.mjs — the other ways to train a power movement (Olympic lifts and strongman events), with any implement the player owns.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Pure logic, no screens. Daniel (2026-12-24): "we're missing a lot of variants, like for clean and jerk. A good variant is dumbbell clean
// and jerk, or single arm dumbbell push press, or double push press, double bar dumbbell push press, things like that. We're missing
// modality variants." And: "I don't want the user to be able to search from any exercise to replace the one that is being substituted.
// I just want a straight list."
// Power movements are not catalog lifts (smart-planner.mjs), so Find Substitute had no list of its own for them and fell back to every
// library exercise for the same muscle. Each family below is one job (the clean and jerk, the snatch, the overhead drive, the loading,
// the carry), its members in the order they are offered: the barbell first, then dumbbells, kettlebells and the odd objects.

/** @typedef {{ name: string, any: string[], flags: string[] }} Variant */
const WHOLE = ["Head", "Chest", "Abdomen"];
const OLY = ["Low back", "Shoulder", "Wrist", "Knee", ...WHOLE]; // the same areas that keep the barbell lifts out (program-generator.mjs OLYMPIC_FLAGS)
const PRESS = ["Shoulder", "Elbow", "Wrist", "Neck", "Low back", ...WHOLE];
const LOADING = ["Low back", "Knee", "Hip", "Elbow", ...WHOLE];
const CARRY = ["Low back", "Wrist", "Elbow", ...WHOLE];
const V = (name, any, flags) => ({ name, any, flags });

/** @type {Record<string, { label: string, members: Variant[] }>} */
export const FAMILIES = {
  cleanJerk: { label: "Clean and jerk", members: [
    V("Clean and Jerk", ["barbell"], OLY), V("Power Clean and Push Jerk", ["barbell"], OLY), V("Hang Power Clean and Push Press", ["barbell"], OLY),
    V("Dumbbell Clean and Jerk", ["dumbbell"], OLY), V("Single-Arm Dumbbell Clean and Jerk", ["dumbbell"], OLY),
    V("Double Dumbbell Push Press", ["dumbbell"], PRESS), V("Single-Arm Dumbbell Push Press", ["dumbbell"], PRESS),
    V("Double Kettlebell Clean and Jerk", ["kettlebell"], OLY), V("Single-Arm Kettlebell Clean and Jerk", ["kettlebell"], OLY),
    V("Double Kettlebell Push Press", ["kettlebell"], PRESS), V("Single-Arm Kettlebell Push Press", ["kettlebell"], PRESS),
    V("Sandbag Clean and Press", ["sandbag"], OLY),
  ] },
  snatch: { label: "Snatch", members: [
    V("Power Snatch", ["barbell"], OLY), V("Hang Power Snatch", ["barbell"], OLY), V("Muscle Snatch", ["barbell"], OLY),
    V("Dumbbell Snatch", ["dumbbell"], OLY), V("Kettlebell Snatch", ["kettlebell"], OLY),
  ] },
  overhead: { label: "Overhead press", members: [
    V("Log Lift", ["log"], PRESS), V("Axle Clean and Press", ["axle"], PRESS), V("Push Press", ["barbell"], PRESS), V("Push Jerk", ["barbell"], PRESS),
    V("Double Dumbbell Push Press", ["dumbbell"], PRESS), V("Single-Arm Dumbbell Push Press", ["dumbbell"], PRESS),
    V("Double Kettlebell Push Press", ["kettlebell"], PRESS), V("Single-Arm Kettlebell Push Press", ["kettlebell"], PRESS),
    V("Sandbag Clean and Press", ["sandbag"], OLY),
  ] },
  loading: { label: "Loading", members: [
    V("Atlas Stones", ["atlasStone"], LOADING), V("Sandbag Load", ["sandbag"], LOADING), V("Keg Load", ["keg"], LOADING), V("Zercher Squats", ["barbell"], LOADING),
  ] },
  carry: { label: "Carry", members: [
    V("Yoke Walk", ["yoke"], ["Low back", "Knee", "Hip", "Neck", ...WHOLE]), V("Zercher Carry", ["barbell"], LOADING), V("Sandbag Bear Hug Carry", ["sandbag"], ["Low back", "Knee", "Hip", ...WHOLE]),
    V("Farmer's Walk", ["farmersHandles", "dumbbell", "kettlebell"], CARRY), V("Suitcase Carry", ["dumbbell", "kettlebell"], CARRY),
    V("Front Rack Kettlebell Carry", ["kettlebell"], ["Low back", "Wrist", "Shoulder", ...WHOLE]),
  ] },
};
/** Names the program already uses for a family member (strongman.mjs "Dumbbell Push Press" is two dumbbells). */
const ALIAS = { "Dumbbell Push Press": "Double Dumbbell Push Press" };
const canon = name => ALIAS[String(name || "").trim()] || String(name || "").trim();
/** Which family a movement belongs to: the first one that lists it (a push press drives the overhead family, not the clean). */
const HOME = { "Double Dumbbell Push Press": "overhead", "Single-Arm Dumbbell Push Press": "overhead", "Double Kettlebell Push Press": "overhead", "Single-Arm Kettlebell Push Press": "overhead", "Sandbag Clean and Press": "cleanJerk" };
export function familyOf(name) {
  const n = canon(name);
  if (HOME[n]) return HOME[n];
  return Object.keys(FAMILIES).find(id => FAMILIES[id].members.some(m => m.name === n)) || null;
}
/** Every name a family can offer (guides and tests check each one). */
export const VARIANT_NAMES = [...new Set(Object.values(FAMILIES).flatMap(f => f.members.map(m => m.name)))];
/** The areas a variant loads, or [] when the name is not one (program-generator.mjs injuryFlags reads this). */
export function variantFlags(name) {
  const n = canon(name);
  for (const f of Object.values(FAMILIES)) { const m = f.members.find(x => x.name === n); if (m) return m.flags; }
  return [];
}
/**
 * The straight list Find Substitute shows for a power movement: the other members of its family that the gear allows (null gear: not
 * known, nothing hidden) and that load nothing in `injuries`. [] when the name has no family.
 */
export function variantOptions(name, { gear = null, injuries = [], exclude = [] } = {}) {
  const id = familyOf(name); if (!id) return [];
  const self = canon(name), skip = new Set([self, name, ...exclude].map(canon));
  return FAMILIES[id].members.filter(m => !skip.has(m.name) && (gear == null || m.any.some(g => gear.includes(g))) && !m.flags.some(f => injuries.includes(f))).map(m => m.name);
}
