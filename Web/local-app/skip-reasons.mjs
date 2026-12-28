// skip-reasons.mjs — skipping a workout: the reasons a player can pick, and what each one changes in the program from then on.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Pure logic, no screens. Daniel (2026-12-16): "there needs to be an option to skip a workout and the user should have to say why and
// choose from a list. the list should effect the program in the future." Why each rule is what it is: Docs/SKIP_WORKOUT.md.
//
// A reason turns into a list of effects (planSkip); skip-workout.mjs carries them out. Effects:
//   { type: "trim", factor, rirAdd, workouts, days }  the next `workouts` programmed workouts start with lighter loads and more reps in reserve
//   { type: "deload" } / { type: "repeatWeek" }       the mesocycle moves to its deload week, or steps back one week (loads wait)
//   { type: "pain", area, severity }                  a pain entry on that joint: at 7+ the program routes around the joint for 4 weeks
//   { type: "dailyMinutes", from, to }                the daily time limit comes down (the player's own Build Your Program answer)
//   { type: "volume", from, to }                      weekly sets per muscle come down (volumeFactor), rebuilt now, back up after 4 weeks
// Nothing here ever drops a day from the plan: the skip only moves the cycle on (rolling.mjs) and is remembered (t.workoutSkips).

export const DAY = 864e5;
export const MAX_LOG = 60; // skips kept on the player's save (a few bytes each)

/** The list the player picks from. Every skip requires one of these; players may also add a written note. */
export const SKIP_REASONS = Object.freeze([
  { id: "tired", icon: "battery1", label: "Too tired or sore", hint: "Low energy, bad sleep, still sore from last time" },
  { id: "sick", icon: "medical", label: "I'm sick", hint: "Cold, flu, stomach bug" },
  { id: "pain", icon: "bandage", label: "Pain or injury", hint: "A joint or an old injury is bothering you" },
  { id: "busy", icon: "calendar", label: "No time today", hint: "Life got in the way today" },
  { id: "long", icon: "clock", label: "Workouts are too long", hint: "They don't fit in your day" },
  { id: "hard", icon: "flame", label: "Workouts are too hard", hint: "You dread them or can't finish them" },
  { id: "away", icon: "compass", label: "Away from my gym", hint: "Travelling, or no equipment today" },
  { id: "other", icon: "pen", label: "Other", hint: "Something else came up — write why below" },
]);
export const REASON_IDS = Object.freeze(SKIP_REASONS.map(r => r.id));
export const reasonById = id => SKIP_REASONS.find(r => r.id === id) || null;
/** For pain: how bad. "bad" counts as a severe report (7/10), "achy" as a moderate one (4/10); pain-rules.mjs decides what that stops. */
export const HURT = Object.freeze([["bad", "It hurts a lot", 7], ["achy", "It's achy", 4]]);
export const severityFor = hurt => (HURT.find(h => h[0] === hurt) || HURT[1])[2];

// The numbers, in one place (Docs/SKIP_WORKOUT.md says where each comes from).
export const RULES = Object.freeze({
  tiredTrim: { factor: 0.9, rirAdd: 1, workouts: 1, days: 7 },
  sickTrim: { factor: 0.85, rirAdd: 1, workouts: 2, days: 14 },
  achyTrim: { factor: 0.95, rirAdd: 1, workouts: 1, days: 7 },
  hardTrim: { factor: 0.95, rirAdd: 1, workouts: 1, days: 7 },
  fatigueWindowDays: 14, fatigueSkips: 2, // two "tired" or "sick" skips in 14 days: the fatigue is more than one bad night
  busyWindowDays: 14, busySkips: 2,       // two "no time" skips in 14 days: the plan does not fit the week
  minutesStep: 15, minutesFloor: 30,
  volumeStep: 0.9, volumeFloor: 0.7, volumeWindowDays: 28,
});

const within = (skips, now, days, pred) => (skips || []).filter(s => s && Number.isFinite(s.at) && now - s.at <= days * DAY && now - s.at >= -DAY && pred(s));
const hadEffect = (s, type) => (s.effects || []).some(e => e.type === type);
const floor5 = m => Math.floor(m / 5) * 5;

/** Weekly volume factor from "too hard" skips in the last 4 weeks: 0.9 each, never below 0.7. 1 when there are none. */
export function volumeFactor(skips, now = Date.now()) {
  const n = within(skips, now, RULES.volumeWindowDays, s => s.reason === "hard").length;
  return Math.max(RULES.volumeFloor, Math.round(RULES.volumeStep ** n * 100) / 100);
}

/** Scales the generator's per-muscle calibration (program-generator.mjs calibrateGroups) by `factor`. MEV floors and MRV caps still apply there. */
export function scaleCalibration(cal, factor) {
  if (!(factor > 0) || factor === 1) return cal;
  const out = {};
  for (const [g, v] of Object.entries(cal || {})) out[g] = { ...(v && typeof v === "object" ? v : {}), factor: (Number(v?.factor ?? v ?? 1) || 1) * factor };
  return out;
}

/** The shorter daily time limit after a time skip, or null when it cannot come down any more. */
export function shorterDay(dayMinutes, dailyMinutes) {
  const have = [Number(dayMinutes) || 0, Number(dailyMinutes) || 0].filter(m => m > 0);
  if (!have.length) return null;
  const from = Math.min(...have), to = Math.max(RULES.minutesFloor, floor5(from) - RULES.minutesStep);
  return to < from ? { from: Math.round(from), to } : null;
}

/**
 * What a skip for `reason` changes. `prior` is the skip log before this one (t.workoutSkips).
 * ctx: { now, pos (program-model.mjs mesoPosition or null), deloadWeek (1-based, or null), area, hurt, dayMinutes, dailyMinutes, rolling }
 * Returns { effects, lines }: lines are the plain words for the pop-up, in order.
 */
export function planSkip(reason, prior = [], ctx = {}) {
  const now = ctx.now ?? Date.now(), effects = [], lines = [];
  const moveOn = ctx.rolling ? "Your cycle moves on to the next day, so nothing in your plan is lost." : "Today is marked as skipped. Your next workout stays on its usual day.";
  const trim = (r, why) => {
    effects.push({ type: "trim", ...r });
    const pct = Math.round((1 - r.factor) * 100);
    lines.push(`${r.workouts === 1 ? "Your next workout" : `Your next ${r.workouts} workouts`} ${r.workouts === 1 ? "starts" : "start"} ${pct}% lighter, with one more rep in reserve on every set${why ? ` (${why})` : ""}.`);
  };
  const fatigue = () => {
    const recent = within(prior, now, RULES.fatigueWindowDays, s => s.reason === "tired" || s.reason === "sick");
    if (recent.length + 1 < RULES.fatigueSkips || recent.some(s => hadEffect(s, "deload") || hadEffect(s, "repeatWeek"))) return;
    const p = ctx.pos;
    if (!p || p.deload) return;
    const toDeload = ctx.deloadWeek ? ctx.deloadWeek - p.week : null;
    if (toDeload != null && toDeload <= 1) return lines.push("Your deload week starts next week anyway, so the rest of this week stays as planned.");
    if (p.week <= 1) return lines.push("You're in the first and lightest week of your mesocycle, so the lighter workouts above are enough.");
    if (p.week === 2) { effects.push({ type: "repeatWeek" }); return lines.push("That's your second skip for tiredness or illness in two weeks, so your mesocycle steps back to week 1: loads don't go up until you've recovered."); }
    effects.push({ type: "deload" });
    lines.push("That's your second skip for tiredness or illness in two weeks, so your program moves to its deload week now: fewer sets and lighter loads, then a fresh start.");
  };
  const timeCut = why => {
    const c = shorterDay(ctx.dayMinutes, ctx.dailyMinutes);
    if (!c) return lines.push("Your workouts are already as short as the program goes. Fewer training days a week is the next step: change it in Build Your Program.");
    effects.push({ type: "dailyMinutes", from: c.from, to: c.to });
    lines.push(`${why} your daily training time comes down from about ${c.from} to ${c.to} minutes. The program keeps the most important work and trims the rest. You can change this in Build Your Program.`);
  };
  switch (reason) {
    case "tired":
      trim(RULES.tiredTrim);
      fatigue();
      break;
    case "sick":
      trim(RULES.sickTrim, "easing back in after being sick");
      fatigue();
      lines.push("Rest until you feel better. Train again when a fever is gone and you're eating and sleeping normally. General guidance, not medical advice.");
      break;
    case "pain": {
      const area = ctx.area || "Other", sev = severityFor(ctx.hurt), joint = area !== "Other";
      effects.push({ type: "pain", area, severity: sev });
      if (!joint) lines.push("Your pain is logged. Log it on the exercise that hurts next time, so the program can swap that lift out.");
      else if (sev >= 7) lines.push(`Your ${area.toLowerCase()} is logged as hurting a lot, so exercises that load it come out of your program for about 4 weeks. They come back on their own if you log no new pain.`);
      else {
        lines.push(`Your ${area.toLowerCase()} is logged as achy. If it happens again in the next 4 weeks, exercises that load it come out of your program.`);
        trim(RULES.achyTrim);
      }
      lines.push("If the pain is sharp, keeps getting worse or comes with numbness or swelling, see a clinician. General guidance, not medical advice.");
      break;
    }
    case "busy": {
      const recent = within(prior, now, RULES.busyWindowDays, s => s.reason === "busy" || s.reason === "long");
      if (recent.length + 1 >= RULES.busySkips && !recent.some(s => hadEffect(s, "dailyMinutes"))) timeCut("That's your second skip for time in two weeks, so");
      else lines.push("Nothing else changes for one busy day. If time runs short again in the next two weeks, your workouts get shorter.");
      break;
    }
    case "long":
      timeCut("You said they're too long, so");
      break;
    case "hard": {
      const from = volumeFactor(prior, now), to = volumeFactor([...(prior || []), { reason: "hard", at: now }], now);
      if (to < from) {
        effects.push({ type: "volume", from, to });
        lines.push(`Your weekly sets per muscle come down to about ${Math.round(to * 100)}% of the plan for the next 4 weeks, then build back up.`);
      } else lines.push("Your weekly sets are already at the lowest the program goes. Stepping your goal level down is the next step.");
      trim(RULES.hardTrim);
      break;
    }
    case "away":
      lines.push("Your program stays the same: a trip is no reason to train less when you're back. If you're away a whole week, your mesocycle waits for you.");
      break;
    case "other":
      lines.push("Your program stays the same, and your note is saved with this skipped workout.");
      break;
    default:
      throw Error(`Unknown skip reason: ${reason}`);
  }
  return { effects, lines: [moveOn, ...lines] };
}

/** True when carrying out these effects rebuilds the saved program (the pop-up says "remaking your program"). */
export const rebuilds = effects => (effects || []).some(e => e.type === "volume" || e.type === "dailyMinutes" || (e.type === "pain" && e.severity >= 7 && e.area !== "Other"));

/** The skip entry kept on the save: when, which day, why, optional note, what it changed. Junk is dropped. */
export function skipEntry({ at, label, k, dayIndex, reason, area, hurt, note, effects }) {
  if (!REASON_IDS.includes(reason) || !Number.isFinite(at)) return null;
  const cleanNote = String(note || "").replace(/\s+/g, " ").trim().slice(0, 200);
  return { at, reason, label: String(label || "Workout").slice(0, 120), ...(Number.isInteger(k) ? { k } : {}), ...(Number.isInteger(dayIndex) ? { dayIndex } : {}),
    ...(reason === "pain" && area ? { area: String(area).slice(0, 20), hurt: hurt === "bad" ? "bad" : "achy" } : {}),
    ...(cleanNote ? { note: cleanNote } : {}),
    effects: (effects || []).map(e => ({ type: e.type })) };
}
/** A skip log from a save or the cloud: valid entries only, oldest first, at most MAX_LOG. */
export function cleanSkips(list) {
  return (Array.isArray(list) ? list : []).map(s => s && skipEntry({ ...s, effects: (s.effects || []).map(e => ({ type: String(e?.type || "") })) }))
    .filter(Boolean).sort((a, b) => a.at - b.at).slice(-MAX_LOG);
}

/** The trim to use on the workout starting now (and spend one use of it), or null. Mutates t.skipTrim. */
export function takeSkipTrim(t, now = Date.now()) {
  const s = t?.skipTrim;
  if (!s) return null;
  if (!(s.left > 0) || !(now <= s.until)) { delete t.skipTrim; return null; }
  s.left -= 1;
  const out = { factor: s.factor, rirAdd: s.rirAdd, text: s.text };
  if (s.left <= 0) delete t.skipTrim;
  return out;
}
