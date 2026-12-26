// body-angle.mjs — which exercises log an angle (Daniel, 2026-12-24: "Pull-ups ... don't need an angle. You need to go
// through all the angle movements"). The angle column came in 7.93.8 for every bodyweight move; it now shows only where
// an angle changes the exercise: how steep the body is (incline and decline push-ups, pike push-ups, rows under a bar or
// straps), how the bench is set (incline and decline bench work, back extensions), or bodyweight squats including box
// squats (no load column — preset degrees of incline instead).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. Questions: help@batesai.org · batesai.org

export const INCLINE_ANGLES = Object.freeze([0, 5, 10, 15, 20, 25, 30, 35, 45, 60]);
const words = list => new RegExp(`\\b(?:${list.join("|")})(?:s|es)?\\b`, "i");
const ANGLED = words(["incline", "decline", "feet-elevated", "elevated", "wall push-up", "pike push-up", "pike", "inverted row", "suspension row", "suspension push-up", "ring row", "ring push-up", "trx row", "trx push-up", "doorframe row", "towel row", "body row", "bodyweight row", "australian pull-up", "sissy squat", "back extension", "hyperextension", "45-degree"]);
const LOADED_IMPS = new Set(["barbell", "dumbbell", "kettlebell", "machine", "cable", "band"]);
const LOADED_SQUAT_NAME = /\b(barbell|dumbbell|kettlebell|goblet|cable|machine|smith|hack|pendulum|belt|safety bar|front|back|overhead|zercher|landmine|trap bar|weighted|with bands|with chains|reverse band|speed box)\b/i;
const BW_SQUAT_NAME = /\b(bodyweight|air|freehand|prisoner|pistol|sissy|cossack|hindu|shrimp|skater|deck)\b/i;

/** True for unloaded box/chair squats (including box pistol squats): they track box height, not load or incline angle. */
export function isBoxSquatMove(ex) {
  const e = typeof ex === "string" ? { name: ex } : ex || {};
  const name = String(e.baseName || e.name || "");
  if (!name || !/\b(?:box|chair)\s+(?:pistol\s+)?squats?\b/i.test(name)) return false;
  if (/^(warm-?up|skill|rehab):/i.test(name) || e.tracking === "timed") return false;
  if (LOADED_IMPS.has(e.implement) || LOADED_SQUAT_NAME.test(name)) return false;
  if (e.tracking === "weighted" && e.implement !== "bodyweight") return false;
  return true;
}

/** True for bodyweight squats (excluding box squats, which use box height): they use preset incline angle instead of load. */
export function isBodyweightSquat(ex) {
  const e = typeof ex === "string" ? { name: ex } : ex || {};
  const name = String(e.baseName || e.name || "");
  if (!name || !/\bsquats?\b/i.test(name) || isBoxSquatMove(e)) return false;
  if (/^(warm-?up|skill|rehab):/i.test(name) || e.tracking === "timed") return false;
  if (LOADED_IMPS.has(e.implement) || LOADED_SQUAT_NAME.test(name)) return false;
  if (e.tracking === "weighted" && e.implement !== "bodyweight") return false;
  return e.tracking === "bodyweight" || e.implement === "bodyweight" || BW_SQUAT_NAME.test(name);
}

/** Preset incline degrees (0..60), keeping a custom logged angle if it falls outside the presets. */
export function angleOptions(current = null) {
  const list = [...INCLINE_ANGLES];
  const n = current != null && current !== "" ? Math.round(Number(current)) : null;
  if (n != null && Number.isFinite(n) && n >= 0 && n <= 90 && !list.includes(n)) {
    list.push(n);
    list.sort((a, b) => a - b);
  }
  return list;
}

/** True when the set rows of this exercise should carry an angle input. */
export function angleMatters(ex) {
  const e = typeof ex === "string" ? { name: ex } : ex || {};
  const name = String(e.baseName || e.name || "");
  if (!name || /^(warm-?up|skill|rehab):/i.test(name) || /\b(walk|walking|treadmill|run|running|bike)\b/i.test(name)) return false;
  if (e.tracking === "timed" || ["cardio", "walk", "intervals", "mobility", "stability", "balance", "metcon", "warmup"].includes(e.kind)) return false;
  if (isBoxSquatMove(e)) return false;
  return isBodyweightSquat(e) || ANGLED.test(name);
}
