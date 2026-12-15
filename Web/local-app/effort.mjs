// effort.mjs — "how hard was that set?" on one scale (RPE 5 to 10), and how it maps to reps in reserve.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Pure logic, no screens. The workout screen asks for ONE tap per set: the effort box (RPE). Picking it finishes the set, and the
// reps in reserve the engine uses everywhere (progression, e1RM, readiness, the micro-cycle) is stored as 10 minus the RPE, so
// nothing downstream changed; it simply gets a value on every set now, instead of on the few sets where a player opened a menu.
export const RPE_STEPS = [5, 6, 7, 8, 9, 10];
export const RPE_WORDS = { 5: "5 or more reps left: easy", 6: "about 4 reps left", 7: "about 3 reps left", 8: "about 2 reps left", 9: "1 rep left", 10: "nothing left: all-out" };
/** Reps in reserve (0..5) → RPE (5..10), or null when none was given. */
export const rpeFromRir = rir => (rir == null || rir === "" || !Number.isFinite(Number(rir)) ? null : Math.max(5, Math.min(10, 10 - Math.round(Number(rir)))));
/** RPE (5..10, anything lower counts as 5) → reps in reserve (0..5). */
export const rirFromRpe = rpe => Math.max(0, Math.min(5, 10 - Math.round(Number(rpe))));
/** The words on a box and a finished set: reps left in the tank (RIR) first, the matching RPE small. 5 or more left reads "5+". */
export const rirText = rir => (rir == null || rir === "" || !Number.isFinite(Number(rir)) ? "" : Number(rir) >= 5 ? "5+" : String(Math.max(0, Math.round(Number(rir)))));
/** The six boxes, easiest first (5+ RIR … 0 RIR): [{ r (the RPE the tap sends), rir, label ("5+"), rpe }]. */
export const BOXES = RPE_STEPS.map(r => ({ r, rir: rirFromRpe(r), label: rirText(rirFromRpe(r)), rpe: r }));
/**
 * Which exercises finish with an effort box. Since 7.31.0 every set does (Daniel: "I still want to take out the check mark"):
 * lifts, power work, skills, warm-up and ramp-up sets, mobility, balance, holds and cardio blocks. Only the club-style blocks
 * (EMOM / AMRAP / Tabata / chipper) keep their own round-by-round flow.
 */
export const isRated = e => !!e && e.kind !== "metcon" && !e.protocol;
