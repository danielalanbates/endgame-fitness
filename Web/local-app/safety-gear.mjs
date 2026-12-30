// safety-gear.mjs — safety gear the player logs per exercise (belt, knee sleeves, safety bars…). The app remembers it per
// lift, pre-fills it next time, and the coach uses it: it never relaxes an injury filter, but it flags heavy barbell work
// done without safeties or a spotter and suggests support for lifts that load a marked injury.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.

export const SAFETY_ITEMS = [
  ["belt", "Lifting belt", "🥋"], ["kneeSleeves", "Knee sleeves", "🦵"], ["kneeWraps", "Knee wraps", "🩹"], ["wristWraps", "Wrist wraps", "✋"],
  ["elbowSleeves", "Elbow sleeves", "💪"], ["straps", "Lifting straps", "🪢"], ["neckBrace", "Neck brace", "🧣"], ["backBrace", "Back brace", "🦺"],
  ["ankleBrace", "Ankle brace", "🦶"], ["safetyBars", "Safety bars / spotter arms", "🚧"], ["spotter", "Spotter", "🙋"], ["chalk", "Chalk", "🧂"],
  ["shoes", "Lifting shoes", "👟"], ["collars", "Barbell collars", "🔒"], ["padding", "Bar pad / squat pad", "🧽"],
];
export const SAFETY_IDS = SAFETY_ITEMS.map(s => s[0]);
export const safetyLabel = id => SAFETY_ITEMS.find(s => s[0] === id)?.[1] || id;

/** Last safety gear logged for this lift (by base name, then display name), newest session first. */
export function rememberedSafety(sessions, ex) {
  const keys = [ex.baseName, ex.name].filter(Boolean);
  for (const s of [...(sessions || [])].sort((a, b) => new Date(b.date) - new Date(a.date)))
    for (const e of s.exercises || []) if (keys.includes(e.baseName) || keys.includes(e.name)) if (Array.isArray(e.safety)) return e.safety.filter(x => SAFETY_IDS.includes(x));
  return [];
}
const HEAVY_BARBELL = /\b(back squats?|front squats?|box squats?|bench press|barbell bench)\b/i; // overhead pressing excluded: no pins to set, just re-rack or lower it
const AREA_SUPPORT = { "Low back": ["belt", "backBrace"], Knee: ["kneeSleeves", "kneeWraps"], Wrist: ["wristWraps"], Elbow: ["elbowSleeves"], Neck: ["neckBrace"] };
/** Coach notes for the gear (plain words; empty when nothing to say). flags = the lift's injury areas, injuries = the player's. */
export function safetyNotes(ex, gear, { implement = null, flags = [], injuries = [] } = {}) {
  const out = [], has = id => gear.includes(id);
  if (implement === "barbell" && HEAVY_BARBELL.test(ex.name) && !has("safetyBars") && !has("spotter")) out.push("Heavy barbell lift: set the safety bars or get a spotter before your working sets.");
  for (const area of flags.filter(f => injuries.includes(f))) {
    const sup = AREA_SUPPORT[area]; if (sup && !sup.some(has)) out.push(`This lift loads your ${area.toLowerCase()}: consider ${sup.map(safetyLabel).map(s => s.toLowerCase()).join(" or ")}, and keep the reps in reserve.`);
  }
  if (has("straps") && /deadlift|row|shrug|pull/i.test(ex.name)) out.push("Straps on: do your first set without them so your grip still gets trained.");
  return out;
}
/** How often each item is used across the log (for the Equipment/Progress pages and future programming). */
export function safetyUsage(sessions) {
  const n = {};
  for (const s of sessions || []) for (const e of s.exercises || []) for (const id of e.safety || []) n[id] = (n[id] || 0) + 1;
  return n;
}
