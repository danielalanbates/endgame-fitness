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
/** RIR wording for the lift menu (Daniel, 2026-12-18): rep-based lifts ask reps left, everything else asks RPE. */
export const RIR_WORDS = { 5: "5 or more left: easy", 4: "about 4 left", 3: "about 3 left", 2: "about 2 left", 1: "1 left", 0: "nothing left: all-out" };
/** The lift menu's choices, easiest first: [{ rir, label ("RIR 2 — about 2 left") }]. Stored as-is (0..5). */
export const RIR_OPTIONS = [5, 4, 3, 2, 1, 0].map(r => ({ rir: r, label: `RIR ${r} — ${RIR_WORDS[r]}` }));
/** Rep-based strength work (lifts and power work with countable reps) finishes on RIR numbers; time-based and
 *  cardio-flavoured work — running, jumping jacks, holds, drills, blocks — finishes on the RPE menu. */
export const isRirExercise = e => !!e && (e.kind === "lift" || e.kind === "power") && e.tracking !== "timed";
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
/** The words on a finished set: reps left in the tank (RIR). 5 or more left reads "5+". */
export const rirText = rir => (rir == null || rir === "" || !Number.isFinite(Number(rir)) ? "" : Number(rir) >= 5 ? "5+" : String(Math.max(0, Math.round(Number(rir)))));
/**
 * Which exercises finish with the effort menu. Since 7.31.0 every set does (Daniel: "I still want to take out the check mark"):
 * lifts, power work, skills, warm-up and ramp-up sets, mobility, balance, holds and cardio blocks. Only the club-style blocks
 * (EMOM / AMRAP / Tabata / chipper) keep their own round-by-round flow.
 */
export const isRated = e => !!e && e.kind !== "metcon" && !e.protocol;
