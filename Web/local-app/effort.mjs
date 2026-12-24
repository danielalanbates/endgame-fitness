// effort.mjs — "how hard was that set?" on one scale (RPE 5 to 10), and how it maps to reps in reserve.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Pure logic, no screens. The workout screen finishes a set from ONE box with a drop-down menu: pick the RPE and the set
// is done (Daniel, 2026-12-18: "The RPE selection in the workout should still be a single box with a drop down menu" —
// the six tap-boxes of 7.30.0–7.63.0 are gone). The reps in reserve the engine uses everywhere (progression, e1RM,
// readiness, the micro-cycle) is stored as 10 minus the RPE, so nothing downstream changed.
export const RPE_STEPS = [5, 6, 7, 8, 9, 10];
export const RPE_WORDS = { 5: "5 or more reps left: easy", 6: "about 4 reps left", 7: "about 3 reps left", 8: "about 2 reps left", 9: "1 rep left", 10: "nothing left: all-out" };
/** Reps in reserve (0..5) → RPE (5..10), or null when none was given. */
export const rpeFromRir = rir => (rir == null || rir === "" || !Number.isFinite(Number(rir)) ? null : Math.max(5, Math.min(10, 10 - Math.round(Number(rir)))));
/** RPE (5..10, anything lower counts as 5) → reps in reserve (0..5). */
export const rirFromRpe = rpe => Math.max(0, Math.min(5, 10 - Math.round(Number(rpe))));
/** The menu's choices, easiest first: [{ rpe, rir, label ("RPE 8 — about 2 reps left") }]. */
export const OPTIONS = RPE_STEPS.map(r => ({ rpe: r, rir: rirFromRpe(r), label: `RPE ${r} — ${RPE_WORDS[r]}` }));
/** Effort words for work with no reps to count (holds, carries, timed lifts): "reps left" means nothing there. */
export const RPE_EFFORT = { 5: "easy", 6: "light", 7: "fairly hard", 8: "hard", 9: "very hard", 10: "all-out" };
export const EFFORT_OPTIONS = RPE_STEPS.map(r => ({ rpe: r, rir: rirFromRpe(r), label: `RPE ${r} — ${RPE_EFFORT[r]}` }));
/** The menu an exercise gets: reps-left words where reps are counted, effort words everywhere else. */
export const optionsFor = rir => (rir ? OPTIONS : EFFORT_OPTIONS);
/** The reps in reserve a set's control starts at: what was already picked, else the exercise's target, else 2. */
export const startRir = (rir, target = null) => Math.max(0, Math.min(5, Math.round(Number(rir ?? target ?? 2)) || 0));
/** − and + move the number by one, 0..5. They never finish the set: the button between them does (7.97.1). Until then the first
 *  tap on either one logged "2 RIR" and closed the set, so an all-out set took five taps and most sets were saved as 2. */
export const stepRir = (rir, d, target = null) => Math.max(0, Math.min(5, startRir(rir, target) + (d > 0 ? 1 : -1)));
/** Every exercise that has reps finishes on RIR numbers (Daniel, 2026-12-24: "keep RIR in replace of RPE for all
 *  exercises that has reps, period. That's the only qualifier."). Lifts, power work, accessories, warm-up and mobility
 *  drills counted in reps, rehab moves and exercises added by hand all count. Timed work (holds, carries, cardio by
 *  the clock), cardio and interval blocks, walks and club-style blocks (EMOM, AMRAP, Tabata) finish on the RPE menu. */
const NO_REPS = new Set(["cardio", "intervals", "walk", "metcon"]);
export const hasReps = e => !!e && typeof e === "object" && !!(e.kind || e.name) && e.tracking !== "timed" && !e.protocol && !NO_REPS.has(e.kind);
export const isRirExercise = hasReps;
/** The effort to aim for, in the words its own control uses: "2 RIR" where reps are counted, "RPE 8" for timed lifts (planks, carries).
 *  Cardio, stretches, drills and club-style blocks carry their pace or their timer instead, so they have none. */
export const targetText = e => {
  if (e?.targetRir == null) return "";
  if (isRirExercise(e)) return `${e.targetRir} RIR`;
  return e.kind === "lift" && isRated(e) ? `RPE ${rpeFromRir(e.targetRir)}` : "";
};
/** RPE as the user picked it (5..10), or "" when none was picked. Cardio, distance and calorie work is rated
 *  this way: reps in reserve means nothing when there are no reps to count. */
export const rpeText = rpe => (rpe == null || rpe === "" || !Number.isFinite(Number(rpe)) ? "" : `RPE ${Math.max(5, Math.min(10, Math.round(Number(rpe))))}`);
/** How a finished set reads: the RPE it was rated with when it has one (cardio, distance, calories), else its
 *  reps in reserve, else plain Done. Returns { text, aria } for the pill and its label. */
export const displayRating = s => {
  const rpe = rpeText(s?.rpe);
  if (rpe) return { text: `<b>${rpe}</b>`, aria: rpe };
  const lab = rirText(s?.rir);
  if (lab) return { text: `<b>${lab}</b> RIR`, aria: `${lab} reps in reserve` };
  return { text: "Done", aria: "done" };
};
/** The RPE a set's stepper starts at: what was already picked, else the exercise's target as RPE, else 7. */
export const startRpe = (rpe, targetRir = null) => {
  const r = Number(rpe ?? rpeFromRir(targetRir) ?? 7);
  return Number.isFinite(r) ? Math.max(5, Math.min(10, Math.round(r))) : 7;
};
/** − and + on an RPE stepper move it by one, 5..10, and never finish the set. */
export const stepRpe = (rpe, d, targetRir = null) => Math.max(5, Math.min(10, startRpe(rpe, targetRir) + (d > 0 ? 1 : -1)));
/** The exercise-level effort (cardio, intervals, conditioning blocks): 1..10, starting at 6 when none is set. */
export const stepEffort = (effort, d) => Math.max(1, Math.min(10, (Number(effort) > 0 ? Math.round(Number(effort)) : d > 0 ? 5 : 7) + (d > 0 ? 1 : -1)));
/** The words on a finished set: reps left in the tank (RIR). 5 or more left reads "5+". */
export const rirText = rir => (rir == null || rir === "" || !Number.isFinite(Number(rir)) ? "" : Number(rir) >= 5 ? "5+" : String(Math.max(0, Math.round(Number(rir)))));
/**
 * Which exercises finish with the effort menu. Since 7.31.0 every set does (Daniel: "I still want to take out the check mark"):
 * lifts, power work, skills, warm-up and ramp-up sets, mobility, balance, holds and cardio blocks. Only the club-style blocks
 * (EMOM / AMRAP / Tabata / chipper) keep their own round-by-round flow.
 */
export const isRated = e => !!e && e.kind !== "metcon" && !e.protocol;
