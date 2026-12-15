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
/** The exercises that get effort boxes: loaded rep work (lifts, power work, exercises the player added). Mobility, balance, stability and warm-ups keep a plain tick; timed sets tick themselves from the timer. */
export const isRated = e => e.tracking !== "timed" && (!e.kind || e.kind === "lift" || e.kind === "power") && !/^(warm-?up|skill):/i.test(e.name || "");
