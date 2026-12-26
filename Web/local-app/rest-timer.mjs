// rest-timer.mjs — which exercises get a rest timer, how long it runs, and how its alert sounds.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
//
// Pure logic, no screens (views-train.mjs draws the bar and plays the alert).
//  - BETWEEN SETS: a short rest before the next set of the same exercise. One short beep.
//  - BETWEEN EXERCISES: a break to set up the next exercise. Three rising beeps and a longer buzz, and the bar names what is next.
//  - SUPERSETS: no rest after the first exercise of a pair; the rest comes after the second.
//  - NO TIMER at all for warm-ups, stretches, cardio and walks, for the last exercise of a workout, or when a player turns it off.
// Nothing here is medical advice; rest lengths are judgement.

/** Kinds that are easy and self-paced: no rest between their sets, and no break before them. */
export const SELF_PACED = new Set(["warmup", "mobility", "cardio", "walk"]);
/** Kinds with no rest between sets. Intervals carry their own work/rest pattern. */
export const NO_SET_REST = new Set([...SELF_PACED, "intervals"]);
const NO_REST_CATEGORY = new Set(["stretching", "cardio"]);
const NO_REST_NAME = /^\s*(warm-?up|cool-?down)\b|\bcool-?down\b|\b(stretch|foam roll)\b/i;
const MAX_REST = 900, MAX_BREAK = 120;

const finite = n => typeof n === "number" && Number.isFinite(n);
const clamp = n => Math.max(0, Math.min(MAX_REST, Math.round(n)));

/** True when this exercise never needs a rest timer between its sets (warm-up drills, stretches, cardio, walks). */
export function needsNoRest(e) {
  if (!e) return false;
  if (NO_SET_REST.has(e.kind)) return true;
  if (e.kind == null && NO_REST_CATEGORY.has(String(e.category || "").toLowerCase())) return true;
  return NO_REST_NAME.test(String(e.name || ""));
}
const selfPaced = e => !!e && (SELF_PACED.has(e.kind) || (e.kind == null && needsNoRest(e)));

/**
 * Seconds to rest after a set of `e` before its next set. 0 = no timer.
 * A player's own choice (`restOverride`) wins, then the program's number for the exercise (0 counts), then the exercise's
 * type, then the Default Rest Time setting.
 */
export function setRestSecs(e, defaultSecs = 90) {
  if (finite(e?.restOverride)) return clamp(e.restOverride);
  if (finite(e?.restSec) && e.restSec >= 0) return clamp(e.restSec);
  if (needsNoRest(e)) return 0;
  if (/^skill:/i.test(String(e?.name || ""))) return 60;
  if (e?.kind === "stability" || e?.kind === "balance") return 30;
  return clamp(finite(defaultSecs) ? defaultSecs : 90);
}

/** The exercises that go together as a superset or giant set with the one at `i`, in order (just `i` when it stands alone). */
export function supersetGroup(exercises, i) {
  const key = exercises[i]?.superset;
  if (!key) return [i];
  const same = exercises.map((x, j) => (x.superset === key ? j : -1)).filter(j => j >= 0);
  if (typeof key === "string") return same;                       // a giant set: everything with that label
  const at = same.indexOf(i), start = at - (at % 2);               // `true`: members pair up in order
  return same.slice(start, start + 2);
}
const doneSets = e => e.sets.filter(s => s.completed).length;

/** Where to go next without resting: the next member of the superset that is behind this exercise, or null. */
export function supersetPartner(exercises, i) {
  const group = supersetGroup(exercises, i), at = group.indexOf(i);
  if (group.length < 2 || at < 0) return null;
  const e = exercises[i];
  for (const j of group.slice(at + 1)) {
    const p = exercises[j];
    if (p && !p.skipped && p.sets.some(s => !s.completed) && doneSets(p) < doneSets(e)) return j;
  }
  return null;
}

/**
 * Where the page goes after a set is ticked on exercise `i`: the index of the exercise holding the next box, or null when
 * nothing further down is left. Inside a superset that is the partner, then the first of the group with sets left;
 * otherwise this exercise while it has sets left, then the next one further down the page. An exercise left undone
 * higher up is never the answer: the player chose to work lower down, and the page stays with them.
 */
export function nextStop(exercises, i) {
  const e = exercises[i];
  if (!e) return null;
  const open = x => x && !x.skipped && x.kind !== "metcon" && x.sets.some(s => !s.completed);
  if (e.superset) {
    const partner = supersetPartner(exercises, i);
    if (partner != null) return partner;
    const group = supersetGroup(exercises, i), j = group.length > 1 ? group.find(k => open(exercises[k])) : undefined;
    if (j !== undefined) return j;
  }
  if (open(e)) return i;
  for (let j = i + 1; j < exercises.length; j++) if (open(exercises[j])) return j;
  return null;
}

/** The next exercise with sets still to do, after `i` first, then any earlier one. Null when the workout is finished.
 *  A folded-away card still counts: collapsing is not finishing (only a skip is). */
export function nextOpen(exercises, i) {
  const open = x => x && !x.skipped && x.sets.some(s => !s.completed);
  for (let j = i + 1; j < exercises.length; j++) if (open(exercises[j])) return j;
  for (let j = 0; j < i; j++) if (open(exercises[j])) return j;
  return null;
}

/**
 * Seconds for the break between exercise `done` and `next`. 0 = no timer.
 * The Rest Between Exercises setting, or half of the finished exercise's own rest when that is longer (heavy squats still get
 * time), never above two minutes. None after an easy exercise or before an easy one, or when the setting is 0.
 */
export function breakSecs(done, next, { restSeconds = 90, exerciseRestSeconds = 60 } = {}) {
  const base = finite(exerciseRestSeconds) ? exerciseRestSeconds : 60;
  if (base <= 0 || !done || !next) return 0;
  if (done.restOverride === 0 || (needsNoRest(done) && !finite(done.restOverride))) return 0; // turned off, or an easy exercise
  if (selfPaced(next)) return 0;
  const own = setRestSecs(done, restSeconds);
  return Math.min(MAX_BREAK, Math.max(clamp(base), Math.round(own / 2 / 5) * 5));
}

/**
 * What the app does after a set is ticked on exercises[i]:
 *  { kind: "set", secs, setNo, setTotal }          rest before this exercise's next set
 *  { kind: "exercise", secs, next }                break before the next exercise
 *  { kind: "superset", next }                      no rest, go to the partner exercise
 *  { kind: "none", reason, next? }                 no timer; `reason` says why (see noteFor)
 * reasons: noRest (an easy exercise), timerOff (the player turned it off), last (nothing left to do),
 *          easyNext (the next exercise is easy), breakOff (Rest Between Exercises is 0)
 */
export function afterSet(exercises, i, settings = {}) {
  const e = exercises[i];
  if (!e) return { kind: "none", reason: "noRest" };
  const partner = e.superset ? supersetPartner(exercises, i) : null;
  if (partner != null) return { kind: "superset", next: exercises[partner].name, nextIndex: partner };
  const easy = needsNoRest(e) && !finite(e.restOverride);
  if (e.sets.some(s => !s.completed)) {
    const secs = setRestSecs(e, settings.restSeconds);
    return secs > 0 ? { kind: "set", secs, setNo: doneSets(e) + 1, setTotal: e.sets.length } : { kind: "none", reason: easy ? "noRest" : "timerOff" };
  }
  const j = nextOpen(exercises, i);
  if (j == null) return { kind: "none", reason: "last" };
  const next = exercises[j], secs = breakSecs(e, next, settings);
  if (secs > 0) return { kind: "exercise", secs, next: next.name, nextIndex: j };
  const base = finite(settings.exerciseRestSeconds) ? settings.exerciseRestSeconds : 60;
  const reason = e.restOverride === 0 ? "timerOff" : easy ? "noRest" : base <= 0 ? "breakOff" : "easyNext";
  return { kind: "none", reason, next: next.name, nextIndex: j };
}
/** A name for a pop-up: without the "(10 each leg)" tail. */
const shortName = n => String(n).replace(/\s*\(.*$/, "").trim();
/** The pop-up for a tick that starts no timer, so the player can see the tap worked and why nothing is counting. Kept short. */
export function noteFor(d) {
  const next = d?.next ? ` Next: ${shortName(d.next)}.` : "";
  switch (d?.reason) {
    case "noRest": return `✓ Done. No rest needed.${next}`;
    case "timerOff": return `✓ Done. Rest timer is off here.${next}`;
    case "last": return "✓ Last exercise done. Tap Finish when you're ready.";
    case "easyNext": return `✓ Exercise done.${next} No rest needed.`;
    case "breakOff": return `✓ Exercise done.${next}`;
    default: return "";
  }
}

/** How each kind of rest ends: tones in Hz with start offsets and lengths in seconds, and the vibration pattern in ms.
 *  - set: a 3-2-1 ding-ding-dong pattern (two crisp high dings, then a resonant lower dong) at modest volume.
 *  - exercise: three rising beeps and a longer buzz (distinct from set rest). */
export const REST_TICK_TONE = Object.freeze([{ hz: 660, at: 0, len: 0.14, gain: 0.38 }]);
export const REST_DONE_TONE = Object.freeze([{ hz: 494, at: 0, len: 0.36, gain: 0.5 }]);
export const ALERTS = {
  set: { tones: [{ hz: 660, at: 0, len: 0.14, gain: 0.38 }, { hz: 660, at: 0.32, len: 0.14, gain: 0.38 }, { hz: 494, at: 0.64, len: 0.36, gain: 0.5 }], vibrate: [140, 80, 140, 80, 260] },
  exercise: { tones: [{ hz: 523, at: 0, len: 0.14 }, { hz: 659, at: 0.22, len: 0.14 }, { hz: 784, at: 0.44, len: 0.28 }], vibrate: [200, 100, 200, 100, 450] },
};
export const alertFor = kind => ALERTS[kind] || ALERTS.set;
/** The words on the bar while the timer runs, and in the pop-up when it ends. */
export function labelFor(d) {
  if (d.kind === "exercise") return { running: `Next exercise: ${d.next}`, over: `Next up: ${d.next}` };
  if (d.kind === "superset") return { running: `Superset: go straight to ${d.next}`, over: "" };
  return { running: d.setNo ? `Rest before set ${d.setNo} of ${d.setTotal}` : "Rest", over: d.setNo ? `Rest over: set ${d.setNo} of ${d.setTotal}` : "Rest over" };
}
