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
  return { id, exercise, key: painKey(exercise), area, severity, timing, note, at, kind, set };
}

/**
 * Status for one exercise from its own events (any order; other exercises are ignored by the caller).
 * stop:  a severe entry (7+) within the hold (4 weeks by default), or two moderate entries (4+) within it.
 * watch: any entry within the watch window (2 weeks by default): cut a set and hold load until it settles.
 * review: a severe entry, or three moderate ones within the hold: the pain plan says to wait out the full window.
 */
export function restrictionFor(events, now, { holdDays = DEFAULT_HOLD_DAYS } = {}) {
  // Head pain (a migraine, say) is not caused by the exercise it was logged on, so it never stops that one lift; it acts through its area (stopAreas).
  const mine = events.filter(e => e.area !== "Head" && now - e.at <= PAIN_WINDOW_DAYS * DAY && e.at <= now + 300);
  const within = days => mine.filter(e => now - e.at <= days * DAY);
  const last4 = within(holdDays), reasons = [];
  const severe = last4.filter(e => e.severity >= 7), moderate = last4.filter(e => e.severity >= 4);
  let level = "clear";
  if (severe.length) { level = "stop"; reasons.push(`severe pain in the last ${span(holdDays)}`); }
  if (moderate.length >= 2) { level = "stop"; reasons.push(`moderate pain twice in the last ${span(holdDays)}`); }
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
 * Areas with a "stop"-level signal, same thresholds as restrictionFor: a severe entry (7+) within the hold, or
 * two moderate entries (4+) within it, naming that area. The area is what the player said hurt, not the
 * lift: every movement that loads it is routed around, not just the one named lift.
 */
export function stopAreas(events, now, { holdDays = DEFAULT_HOLD_DAYS } = {}) {
  const mine = (events || []).filter(e => e.area && now - e.at <= PAIN_WINDOW_DAYS * DAY && e.at <= now + 300);
  return [...new Set(mine.map(e => e.area))].filter(area => {
    const last4 = mine.filter(e => e.area === area && now - e.at <= holdDays * DAY);
    return last4.some(e => e.severity >= 7) || last4.filter(e => e.severity >= 4).length >= 2;
  });
}
