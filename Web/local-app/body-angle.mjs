// body-angle.mjs — which exercises log an angle (Daniel, 2026-12-24: "Pull-ups ... don't need an angle. You need to go
// through all the angle movements"). The angle column came in 7.93.8 for every bodyweight move; it now shows only where
// an angle changes the exercise: how steep the body is (incline and decline push-ups, pike push-ups, rows under a bar or
// straps) or how the bench is set (incline and decline bench work, back extensions).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. Questions: help@batesai.org · batesai.org

const words = list => new RegExp(`\\b(?:${list.join("|")})(?:s|es)?\\b`, "i");
const ANGLED = words(["incline", "decline", "feet-elevated", "elevated", "wall push-up", "pike push-up", "pike", "inverted row", "suspension row", "suspension push-up", "ring row", "ring push-up", "trx row", "trx push-up", "doorframe row", "towel row", "body row", "bodyweight row", "australian pull-up", "sissy squat", "back extension", "hyperextension", "45-degree"]);

/** True when the set rows of this exercise should carry an angle input. */
export function angleMatters(ex) {
  const e = typeof ex === "string" ? { name: ex } : ex || {};
  const name = String(e.baseName || e.name || "");
  if (!name || /^(warm-?up|skill|rehab):/i.test(name) || /\b(walk|walking|treadmill|run|running|bike)\b/i.test(name)) return false;
  if (e.tracking === "timed" || ["cardio", "walk", "intervals", "mobility", "stability", "balance", "metcon", "warmup"].includes(e.kind)) return false;
  return ANGLED.test(name);
}
