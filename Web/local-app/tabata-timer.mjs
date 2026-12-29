// tabata-timer.mjs — the Tabata clock: which part of the workout it is at any moment, and which beep belongs there.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
//
// Pure logic, no screens and no sound (views-tabata.mjs draws the timer and plays the cues).
//  - A Tabata is a short get-ready, then 8 rounds of 20 seconds all-out and 10 seconds rest. No rest after the last round.
//  - Every moment maps to a part (get ready, work, rest, done) and every change of part has its own beep, so a player can
//    keep their eyes off the screen: high rising beeps = go, low falling beeps = rest, short ticks = about to change,
//    three quick beeps = last round, a rising run of notes = finished.
//  - Reps are never asked per round. A player gives the total, or the lowest and highest round (see repsTotal / splitReps).
// Time is always a number of milliseconds since the timer first started (pauses are taken out), so a phone that slept
// catches up the moment the app is shown again.

/**
 * Time left as a colour band, shared by every countdown clock (this one and work-timer.mjs), so a glance tells you how long is left:
 *  "plenty" (green), "low" (amber: the second half of a part, at most its last minute), "final" (red: the last 10 seconds).
 * `leftSecs` is the whole seconds the clock shows (rounded up), so red starts the moment it reads 10. Parts of 20 s or less go
 * green, then red. The number always shows too: the colour is never the only signal.
 */
export const FINAL_SECS = 10;
export function timeLeftLevel(leftSecs, partSecs) {
  const left = Math.max(0, Number(leftSecs) || 0);
  if (left <= FINAL_SECS) return "final";
  const low = Math.min(60, Math.max(FINAL_SECS, Math.round((Number(partSecs) || 0) / 2)));
  return left <= low ? "low" : "plenty";
}

export const DEFAULTS = Object.freeze({ prep: 10, work: 20, rest: 10, rounds: 8 });
const clampInt = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };

/** The whole workout as a list of parts: [{ phase: "prep" | "work" | "rest", round, startMs, endMs, secs }]. */
export function buildPlan(opts = {}) {
  const prep = clampInt(opts.prep, 0, 60, DEFAULTS.prep), work = clampInt(opts.work, 5, 300, DEFAULTS.work);
  const rest = clampInt(opts.rest, 0, 300, DEFAULTS.rest), rounds = clampInt(opts.rounds, 1, 30, DEFAULTS.rounds);
  const segs = []; let t = 0;
  const add = (phase, round, secs) => { if (secs > 0) { segs.push({ phase, round, startMs: t, endMs: t + secs * 1000, secs }); t += secs * 1000; } };
  add("prep", 0, prep);
  for (let r = 1; r <= rounds; r++) { add("work", r, work); if (r < rounds) add("rest", r, rest); }
  return { segs, prep, work, rest, rounds, totalMs: t };
}

/** Where the clock is at `ms`: the part, the round, the seconds left in the part, and how far through the whole thing. */
export function stateAt(plan, ms) {
  const m = Math.max(0, Number(ms) || 0), { segs, rounds, totalMs } = plan;
  if (m >= totalMs) return { phase: "done", round: rounds, rounds, leftSecs: 0, leftMs: 0, pct: 100, doneRounds: rounds, done: true, elapsedMs: totalMs };
  const seg = segs.find(s => m < s.endMs), leftMs = seg.endMs - m;
  const doneRounds = segs.filter(s => s.phase === "work" && s.endMs <= m).length;
  return { phase: seg.phase, round: seg.round, rounds, leftSecs: Math.ceil(leftMs / 1000), leftMs, pct: Math.round((m / totalMs) * 100), doneRounds, done: false, elapsedMs: m };
}

/**
 * The beeps. Tones are in Hz with a start offset and length in seconds (the same shape rest-timer.mjs uses), `vibrate` is the
 * buzz in ms, `label` is the plain name shown on the "what the beeps mean" list.
 */
export const CUES = {
  ready: { label: "Get ready", means: "one soft note when the timer starts", tones: [{ hz: 523, at: 0, len: 0.3 }], vibrate: 120 },
  tick:  { label: "3-2-1", means: "three short high ticks before WORK starts", tones: [{ hz: 988, at: 0, len: 0.09 }], vibrate: 40 },
  work:  { label: "Work", means: "two rising beeps, the top one long: GO", tones: [{ hz: 784, at: 0, len: 0.14, type: "triangle" }, { hz: 1319, at: 0.17, len: 0.45, type: "triangle" }], vibrate: 300 },
  warn:  { label: "Almost over", means: "three short low ticks before REST starts", tones: [{ hz: 392, at: 0, len: 0.09 }], vibrate: 40 },
  rest:  { label: "Rest", means: "two falling beeps: breathe", tones: [{ hz: 523, at: 0, len: 0.16 }, { hz: 330, at: 0.2, len: 0.45 }], vibrate: [120, 60, 120] },
  last:  { label: "Last round", means: "three quick high beeps instead of the usual GO", tones: [{ hz: 1175, at: 0, len: 0.1, type: "triangle" }, { hz: 1175, at: 0.16, len: 0.1, type: "triangle" }, { hz: 1568, at: 0.32, len: 0.5, type: "triangle" }], vibrate: [100, 50, 100, 50, 300] },
  switch: { label: "Switch", means: "the movement changes here: switch sides or moves", tones: [{ hz: 660, at: 0, len: 0.14, type: "triangle" }, { hz: 990, at: 0.16, len: 0.14, type: "triangle" }, { hz: 660, at: 0.32, len: 0.3, type: "triangle" }], vibrate: [150, 70, 150, 70, 250] },
  done:  { label: "Finished", means: "a rising run of notes and a long buzz", tones: [{ hz: 523, at: 0, len: 0.16 }, { hz: 659, at: 0.18, len: 0.16 }, { hz: 784, at: 0.36, len: 0.16 }, { hz: 1047, at: 0.54, len: 0.7 }], vibrate: [200, 100, 200, 100, 500] },
};
export const CUE_ORDER = ["ready", "tick", "work", "switch", "warn", "rest", "last", "done"];
export const cueFor = name => CUES[name] || CUES.work;

/**
 * Every beep that falls after `fromMs` up to and including `toMs`, in order: [{ at, cue, phase, round }].
 * Pass fromMs = -1 on the first call so the beep at time zero is included.
 */
export function cuesBetween(plan, fromMs, toMs, movements = []) {
  const out = [], inRange = at => at > fromMs && at <= toMs;
  const moveOf = r => (movements.length > 1 ? movements[(r - 1) % movements.length] : null);
  for (const s of plan.segs) {
    const switchMove = s.phase === "work" && s.round > 1 && moveOf(s.round) && moveOf(s.round) !== moveOf(s.round - 1);
    const start = s.phase === "prep" ? "ready" : s.phase === "rest" ? "rest" : switchMove ? "switch" : s.round === plan.rounds ? "last" : "work";
    if (inRange(s.startMs)) out.push({ at: s.startMs, cue: start, phase: s.phase, round: s.round });
    const next = s.phase === "work" ? "warn" : "tick"; // ticks before WORK come from a get-ready or a rest; before REST (or the end) from a work part
    for (const k of [3, 2, 1]) {
      const at = s.endMs - k * 1000;
      if (at > s.startMs && inRange(at)) out.push({ at, cue: next, phase: s.phase, round: s.round });
    }
  }
  if (inRange(plan.totalMs)) out.push({ at: plan.totalMs, cue: "done", phase: "done", round: plan.rounds });
  return out.sort((a, b) => a.at - b.at);
}

/** What the screen says at `ms` (or when it has not started): the big word, the round line, the clock digits, and (in WORK) the time-left band. */
export function readout(plan, ms, { started = false, paused = false, movements = [] } = {}) {
  const name = round => { const n = movements.length; return n ? movements[(round - 1) % n] : ""; };
  const tail = round => (name(round) ? ` · ${name(round)}` : "");
  if (!started) return { key: "idle", word: "READY?", clock: fmtClock(plan.totalMs / 1000), line: `${plan.rounds} rounds · ${plan.work}s work, ${plan.rest}s rest`, pct: 0 };
  const st = stateAt(plan, ms);
  const pausedWord = w => (paused ? `PAUSED · ${w}` : w);
  if (st.done) return { key: "done", word: "DONE!", clock: "0", line: `${plan.rounds} rounds complete`, pct: 100 };
  if (st.phase === "prep") return { key: "prep", word: pausedWord("GET READY"), clock: String(st.leftSecs), line: `Round 1 of ${plan.rounds} next${tail(1)}`, pct: st.pct };
  if (st.phase === "rest") return { key: "rest", word: pausedWord("REST"), clock: String(st.leftSecs), line: `Next: round ${st.round + 1} of ${plan.rounds}${tail(st.round + 1)}`, pct: st.pct };
  return { key: "work", left: timeLeftLevel(st.leftSecs, plan.work), word: pausedWord("WORK"), clock: String(st.leftSecs), line: `Round ${st.round} of ${plan.rounds}${tail(st.round)}${st.round === plan.rounds ? " · last one!" : ""}`, pct: st.pct };
}
export const fmtClock = secs => `${Math.floor(secs / 60)}:${String(Math.round(secs % 60)).padStart(2, "0")}`;

// ---------- Reps: a total, or the lowest and highest round. Never one box per round. ----------
const cap = v => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(999, n) : 0; };
/** The total reps for the whole Tabata from what the player typed: { total, low, high }. Total wins; else the lowest and highest round
 *  (both needed) give the middle of the two times the rounds done; else 0. */
export function repsTotal(r = {}, rounds = DEFAULTS.rounds) {
  const total = cap(r.total);
  if (total) return total;
  const low = cap(r.low), high = cap(r.high);
  if (low && high) return Math.round(((Math.min(low, high) + Math.max(low, high)) / 2) * Math.max(1, rounds));
  return 0;
}
/** True when the total was worked out from the lowest and highest round rather than typed. */
export const repsEstimated = r => !cap(r?.total) && !!(cap(r?.low) && cap(r?.high));
/** Spread `total` over `n` rounds so they add up exactly (the first rounds take the leftovers). */
export function splitReps(total, n) {
  const count = Math.max(0, Math.floor(n)); if (!count) return [];
  const t = Math.max(0, Math.floor(total) || 0), base = Math.floor(t / count), extra = t - base * count;
  return Array.from({ length: count }, (_, i) => base + (i < extra ? 1 : 0));
}
