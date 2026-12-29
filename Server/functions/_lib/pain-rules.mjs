// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Per-exercise pain log rules. Pure and shared: Server/functions/_lib/pain-rules.mjs must stay byte-identical
// (tests enforce it). Heuristics, not medical advice: "stop" removes a movement from new programs and suggests a
// substitute; "review" marks severe or repeated pain, and the app's own pain plan (pain-plan.mjs) says what to do: nothing
// is sent to a person. Nothing here diagnoses anything.
export const PAIN_WINDOW_DAYS = 60;
// Timing is no longer asked (7.36.0): pain after a set and pain during it have the same effect on the program, and "next day" gave no extra
// information. New entries are stored as "during"; the other two stay valid so entries logged before that still load and sync.
export const PAIN_TIMINGS = Object.freeze(["during", "after", "next-day"]);
// "Chest" is pressure or tightness in the chest and is treated as urgent; a sore rib or chest-wall muscle is "Ribs".
export const PAIN_AREAS = Object.freeze(["Shoulder", "Knee", "Low back", "Wrist", "Hip", "Neck", "Elbow", "Ankle", "Head", "Abdomen", "Chest", "Ribs", "Other"]);
// What the pain felt like, when the player can tell. Optional: entries without it are "not sure". It picks the guidance shown, never a diagnosis.
export const PAIN_KINDS = Object.freeze(["muscle", "joint", "bone", "nerve"]);
// Muscle pain names the muscle it was in. The catalog's muscle names, so an entry can hold that muscle's other lifts back too.
export const PAIN_MUSCLES = Object.freeze(["Chest", "Upper back", "Lower back", "Shoulders", "Biceps", "Triceps", "Quads", "Hamstrings", "Glutes", "Calves", "Core"]);
// A logged muscle pain names a region; the program matches it to the Back group (backOf).
export const backOf = m => (m === "Upper back" || m === "Lower back" || m === "Back" ? "Back" : m);
/** How many days a muscle is held back after pain was logged in it: three for a twinge, a week for moderate, two weeks for severe. */
export const musclePainDays = severity => (severity >= 7 ? 14 : severity >= 4 ? 7 : 3);
/** Muscles with pain logged recently enough to still be held back, as of `now` (seconds). */
export function recentPainMuscles(events, now) {
  const out = new Set();
  for (const e of events || []) if (e?.muscle && PAIN_MUSCLES.includes(e.muscle) && e.at <= now + 300 && now - e.at <= musclePainDays(e.severity) * 86400) out.add(e.muscle);
  return [...out];
}
const DAY = 86400;
// How long a pain "stop" lasts. 28 days unless the caller passes `holdDays` (the app scales it by goal level: pain-hold.mjs).
// The server never passes it, so its restrictions stay on the 28-day rule.
export const DEFAULT_HOLD_DAYS = 28;
/** The "watch" window (one set fewer, load held) for a hold length: half of it, never under a week. 28 → 14 as before. */
export const watchDaysFor = holdDays => Math.max(7, Math.round(holdDays / 2));
const span = d => d === 7 ? "week" : d % 7 ? `${d} days` : `${d / 7} weeks`;

/** Matching key for an exercise: the catalog movement name, case and spacing ignored. */
export const painKey = name => String(name ?? "").toLowerCase().replace(/\s+/g, " ").trim();

/** Returns a clean event, or throws Error("Invalid pain event: ...") at the first field that fails. */
export function validatePainEvent(input, now) {
  const fail = what => { throw Error(`Invalid pain event: ${what}.`); };
  if (!input || typeof input !== "object") fail("missing");
  const id = typeof input.id === "string" && /^[\w-]{8,64}$/.test(input.id) ? input.id : fail("id");
  const exercise = typeof input.exercise === "string" ? input.exercise.trim().slice(0, 80) : "";
  if (!exercise) fail("exercise");
  const severity = Number(input.severity);
  if (!Number.isInteger(severity) || severity < 1 || severity > 10) fail("severity must be 1 to 10");
  const timing = input.timing == null || input.timing === "" ? "during" : PAIN_TIMINGS.includes(input.timing) ? input.timing : fail("timing");
  const area = input.area == null || input.area === "" ? null : input.area;
  if (area !== null && !PAIN_AREAS.includes(area)) fail("area");
  const at = Number(input.at);
  if (!Number.isSafeInteger(at) || at < now - 365 * DAY || at > now + 300) fail("time");
  const note = typeof input.note === "string" ? input.note.trim().slice(0, 280) : "";
  const kind = input.kind == null || input.kind === "" ? null : PAIN_KINDS.includes(input.kind) ? input.kind : fail("kind");
  // The set it came on at (1 = the first), when the player named one.
  const set = input.set == null || input.set === "" ? null : Number.isInteger(Number(input.set)) && Number(input.set) >= 1 && Number(input.set) <= 99 ? Number(input.set) : fail("set");
  // The muscle it was in, when the player named one.
  const muscle = input.muscle == null || input.muscle === "" ? null : PAIN_MUSCLES.includes(input.muscle) ? input.muscle : fail("muscle");
  return { id, exercise, key: painKey(exercise), area, severity, timing, note, at, kind, set, muscle };
}

/**
 * Status for one exercise from its own events (any order; other exercises are ignored by the caller).
 * stop:  what stopReason says: a severe entry (7+) within the hold (4 weeks by default), bone or nerve pain at 4+, or
 *        moderate entries (4+) twice (three times for muscle pain or pain that only came on late in the sets).
 * watch: any entry within the watch window (2 weeks by default): cut a set and hold load until it settles.
 * review: a severe entry, or three moderate ones within the hold: the pain plan says to wait out the full window.
 */
/**
 * Why a run of entries inside the hold means stop, or null when it does not.
 *  - Severe pain (7+) once.
 *  - Bone or nerve pain at 4+ once: neither is trained through.
 *  - Moderate pain (4+) twice. Three times when every one of those entries was muscle pain or came on in the third set or
 *    later: that is fatigue more often than the movement itself, so the lift first drops a set and holds its load (watch).
 */
export function stopReason(entries, holdDays = DEFAULT_HOLD_DAYS) {
  const moderate = entries.filter(e => e.severity >= 4);
  if (entries.some(e => e.severity >= 7)) return `severe pain in the last ${span(holdDays)}`;
  if (moderate.some(e => e.kind === "bone" || e.kind === "nerve")) return `bone or nerve pain in the last ${span(holdDays)}`;
  const need = moderate.length && moderate.every(e => e.kind === "muscle" || (e.set != null && e.set >= 3)) ? 3 : 2;
  return moderate.length >= need ? `moderate pain ${need === 3 ? "three times" : "twice"} in the last ${span(holdDays)}` : null;
}
export function restrictionFor(events, now, { holdDays = DEFAULT_HOLD_DAYS } = {}) {
  // Head pain is a same-day headache, not caused by the exercise it was logged on, so it never stops that one lift — and, like stopAreas, it never routes future programs either.
  const mine = events.filter(e => e.area !== "Head" && now - e.at <= PAIN_WINDOW_DAYS * DAY && e.at <= now + 300);
  const within = days => mine.filter(e => now - e.at <= days * DAY);
  const last4 = within(holdDays), reasons = [];
  const severe = last4.filter(e => e.severity >= 7), moderate = last4.filter(e => e.severity >= 4);
  let level = "clear";
  const why = stopReason(last4, holdDays);
  if (why) { level = "stop"; reasons.push(why); }
  if (level === "clear" && within(watchDaysFor(holdDays)).length) { level = "watch"; reasons.push(`pain logged in the last ${span(watchDaysFor(holdDays))}`); }
  return {
    level, reasons,
    review: severe.length > 0 || moderate.length >= 3,
    lastAt: mine.length ? Math.max(...mine.map(e => e.at)) : null,
    count: mine.length,
  };
}

/** key → restriction, for every exercise whose status is not "clear". */
export function restrictionsByKey(events, now, opts = {}) {
  const out = {};
  const keys = new Set(events.map(e => e.key));
  for (const key of keys) {
    const r = restrictionFor(events.filter(e => e.key === key), now, opts);
    if (r.level !== "clear") out[key] = { key, ...r };
  }
  return out;
}

/** Keys of the movements to keep out of new programs (level "stop"). */
export const avoidKeys = restrictions => Object.values(restrictions).filter(r => r.level === "stop").map(r => r.key);

/**
 * Areas with a "stop"-level signal, same thresholds as restrictionFor (stopReason), from the entries naming that area. The area is what the player said hurt, not the
 * lift: every movement that loads it is routed around, not just the one named lift.
 */
export function stopAreas(events, now, { holdDays = DEFAULT_HOLD_DAYS } = {}) {
  // Head pain is a same-day headache, circumstantial to the day rather than the lift:
  // it adjusts today (pain-skip.mjs headache triggers, check-in headache tiers) and never
  // routes future programs on its own. A ticked Head injury still avoids those moves.
  const mine = (events || []).filter(e => e.area && e.area !== "Head" && now - e.at <= PAIN_WINDOW_DAYS * DAY && e.at <= now + 300);
  return [...new Set(mine.map(e => e.area))].filter(area => {
    const last4 = mine.filter(e => e.area === area && now - e.at <= holdDays * DAY);
    return !!stopReason(last4, holdDays);
  });
}
