// timed-set.mjs — countdown for a timed set (plank, hold, cardio, mobility). Pure: the workout view owns the DOM and the
// one-per-page interval. A run is { wid, ei, si, ms, at }: ms is the time left when it was last paused or started, and at
// is the wall-clock moment the current running stretch began (null while paused). Wall-clock math keeps the count right
// when a phone throttles timers in the background.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.

/** New run for one set. wid is the workout id, ei/si the exercise and set indexes. */
export function startRun({ wid, ei, si, seconds, now }) {
  return { wid, ei, si, ms: Math.max(0, Math.round(Number(seconds) * 1000)), at: now };
}

/** Time left in ms at `now`. */
export function remainingMs(run, now) {
  if (!run) return 0;
  return run.at == null ? run.ms : Math.max(0, run.ms - (now - run.at));
}

/** Pause a running countdown or resume a paused one. Returns a new run. */
export function togglePause(run, now) {
  if (run.at == null) return { ...run, at: now };
  return { ...run, ms: remainingMs(run, now), at: null };
}

export function isDone(run, now) {
  return remainingMs(run, now) <= 0;
}

/** m:ss, rounded up so the display reads 0:01 until the moment it reaches 0:00. */
export function fmtLeft(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
