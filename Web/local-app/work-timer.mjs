// work-timer.mjs — the clock for timed work: holds, cardio blocks, stretches, intervals, AMRAP and EMOM.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
//
// Pure logic, no screens and no sound (views-work.mjs draws the bar, plays the beeps and ticks the sets).
// What the app does when you start a timed exercise (a plank, a 25 minute Zone 2 block, a stretch, an interval session):
//  - A STEADY block (hold, cardio, stretch) counts down the time on the next set and ticks that set when it ends.
//  - INTERVALS count down every hard part and every easy part in turn, and tick each set as its hard part ends.
//  - An AMRAP counts down its minutes; an EMOM ticks 3-2-1 and beeps at the start of every minute and says which minute it is.
//    Both leave the score to you.
//  - Every countdown is coloured by the time left in the part you are in (green, amber, red for the last 10 seconds; see
//    timeLeftLevel in tabata-timer.mjs). An EMOM colours each minute, so it goes green to red once a minute.
//  - A STOPWATCH (a hold or a cardio set with no target, or a chipper for time) counts up and logs what you did.
//  - Rep drills (leg swings, scapular push-ups) get no timer: they are done by reps, not by the clock. Tabata has its own timer.
// The beeps are the same language as the Tabata timer: high rising = go, low falling = easy, short ticks = about to change,
// a rising run = finished. Time is a number of milliseconds since the timer first started (pauses are taken out), so a phone
// that slept catches up the moment the app is shown again.
import { CUES as TABATA, timeLeftLevel } from "./tabata-timer.mjs";

export const CUES = {
  ready: TABATA.ready, tick: TABATA.tick, work: TABATA.work, warn: TABATA.warn, rest: TABATA.rest, last: TABATA.last, done: TABATA.done,
  switch: TABATA.switch,
  minute: { label: "New minute", means: "two rising beeps at the start of every EMOM minute, after 3-2-1 ticks", tones: [{ hz: 880, at: 0, len: 0.14, type: "triangle" }, { hz: 1175, at: 0.17, len: 0.4, type: "triangle" }], vibrate: [120, 60, 200] },
  half: { label: "Halfway", means: "two soft notes at the halfway point of a long block", tones: [{ hz: 587, at: 0, len: 0.14 }, { hz: 740, at: 0.2, len: 0.3 }], vibrate: [90, 60, 90] },
  oneMin: { label: "One minute left", means: "three soft low notes with a minute to go", tones: [{ hz: 440, at: 0, len: 0.12 }, { hz: 440, at: 0.2, len: 0.12 }, { hz: 440, at: 0.4, len: 0.12 }], vibrate: [80, 60, 80, 60, 80] },
};
export const CUE_ORDER = ["ready", "tick", "work", "switch", "warn", "rest", "last", "half", "oneMin", "minute", "done"];
export const cueFor = name => CUES[name] || CUES.work;

const MAX_SECS = 4 * 3600, STOPWATCH_CAP = 3600;
const finite = n => typeof n === "number" && Number.isFinite(n);
const secsOf = n => (finite(n) && n > 0 ? Math.min(MAX_SECS, Math.round(n)) : 0);
export const fmtClock = secs => {
  const s = Math.max(0, Math.round(secs)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
};
/** "25 min", "45 s", "1:30": how long a block is, in the fewest words. */
export const lengthText = secs => {
  const s = Math.round(secs);
  if (s >= 60 && s % 60 === 0) return `${s / 60} min`;
  return s < 60 ? `${s} s` : fmtClock(s);
};

// ---------- Which exercises get a timer ----------
/** Warm-ups that are aerobic work (an easy bike, a build to Zone 2) are timed; drills with a rep count are not. */
const AEROBIC = /\b(cardio|easy build|zone 2|bike|cycle|cycling|row|rower|rowing|run|jog|walk|swim|elliptical|stair|ski|jump rope|skip)\b/i;
const HOLD = /\b(plank|hold|hang|wall sit|l-sit|hollow|isometric|carry|bridge|stretch|pose|support|wall squat)\b/i;
const isWarmup = e => e?.kind === "warmup" || /^\s*warm-?up\s*:/i.test(String(e?.name || ""));
/** A drill done for reps ("Leg Swings (10 each leg)", ramp-up sets, build-up efforts): the clock has nothing to say. */
export const isRepDrill = e => isWarmup(e) && !AEROBIC.test(String(e?.name || "").replace(/\bbuild-?up efforts\b/i, ""));

const UNIT = { s: 1, sec: 1, secs: 1, second: 1, seconds: 1, min: 60, mins: 60, minute: 60, minutes: 60 };
/** "4 min hard / 3 min easy" gives { hard: "hard", easySecs: 180 }; null when the name has no pattern. */
export function parsePattern(name) {
  const m = String(name || "").match(/(\d+(?:\.\d+)?)\s*(s|secs?|seconds?|mins?|minutes?)\s+([a-z]+)\s*\/\s*(\d+(?:\.\d+)?)\s*(s|secs?|seconds?|mins?|minutes?)\s+([a-z]+)/i);
  if (!m) return null;
  return { workSecs: Math.round(Number(m[1]) * UNIT[m[2].toLowerCase()]), hard: m[3].toLowerCase(), easySecs: Math.round(Number(m[4]) * UNIT[m[5].toLowerCase()]), easy: m[6].toLowerCase() };
}

/**
 * The timer an exercise gets, or null when none makes sense. The spec is plain data (it is saved with the workout):
 *  { kind: "steady" | "intervals" | "amrap" | "emom" | "stopwatch", label, word, prep, work: [secs…], easy, sets: [set index…], hard,
 *    minutes, countUp, moves }
 * `sets` are the sets the timer ticks as they finish.
 */
export function timerSpec(e) {
  if (!e || e.closed || !Array.isArray(e.sets)) return null;
  const name = String(e.name || ""), moves = (e.movements || []).map(m => m.name).filter(Boolean);
  if (e.kind === "metcon" || e.protocol) {
    if (e.protocol === "tabata") return null; // it has its own timer (views-tabata.mjs)
    const minutes = Math.max(0, Number(e.minutes) || 0);
    if (e.protocol === "amrap" && minutes > 0 && !e.sets.some(s => s.completed)) return { kind: "amrap", label: `AMRAP ${minutes}`, word: "GO", prep: 10, work: [minutes * 60], easy: 0, sets: [], minutes, moves };
    if (e.protocol === "emom" && minutes > 0 && !e.sets.some(s => s.completed)) return { kind: "emom", label: `EMOM ${minutes}`, word: "GO", prep: 10, work: Array.from({ length: minutes }, () => 60), easy: 0, sets: [], minutes, moves };
    if (e.protocol === "amrap" || e.protocol === "emom") return null;
    if (e.sets.length && e.sets.every(s => s.completed)) return null;
    const cap = minutes ? minutes * 60 : STOPWATCH_CAP;
    return { kind: "stopwatch", label: minutes ? `Time cap ${minutes} min` : "For time", word: "GO", prep: 5, work: [Math.min(MAX_SECS, cap)], easy: 0, sets: [], minutes, moves, countUp: true };
  }
  if (e.tracking !== "timed" || isRepDrill(e)) return null;
  const open = e.sets.map((s, i) => (s.completed ? -1 : i)).filter(i => i >= 0);
  if (!open.length) return null;
  if (e.kind === "intervals" && e.sets.length >= 2) {
    const pat = parsePattern(name), work = open.map(i => secsOf(e.sets[i].durationSecs) || pat?.workSecs || 30);
    const easy = pat?.easySecs || Math.max(10, Math.round(work[0] / 2));
    return { kind: "intervals", label: name.replace(/\s*\(.*$/, ""), word: (pat?.hard || "hard").toUpperCase(), prep: 5, work, easy, sets: open, minutes: 0, moves: [] };
  }
  const si = open[0], target = secsOf(e.sets[si].durationSecs);
  const cardio = e.kind === "cardio" || e.kind === "intervals" || AEROBIC.test(name);
  if (target) return { kind: "steady", label: name, word: cardio ? "STEADY" : "HOLD", prep: target < 300 ? 5 : 0, work: [target], easy: 0, sets: [si], minutes: 0, moves: [] };
  if (!cardio && !HOLD.test(name)) return null; // no target time and no reason to time it (Cat-Cow, thoracic rotations…)
  return { kind: "stopwatch", label: name, word: cardio ? "STEADY" : "HOLD", prep: 5, work: [STOPWATCH_CAP], easy: 0, sets: [si], minutes: 0, moves: [], countUp: true };
}

/** The words on the Start button. */
export function startLabel(spec, e) {
  if (!spec) return "";
  const many = (e?.sets?.length || 1) > 1;
  switch (spec.kind) {
    case "steady": return many ? `Start set ${spec.sets[0] + 1} · ${lengthText(spec.work[0])}` : `Start ${lengthText(spec.work[0])} timer`;
    case "intervals": return `Start intervals · ${spec.work.length} × ${lengthText(spec.work[0])}`;
    case "amrap": return `Start ${spec.minutes} min AMRAP clock`;
    case "emom": return `Start ${spec.minutes} min EMOM clock`;
    default: return many && spec.sets.length ? `Start stopwatch · set ${spec.sets[0] + 1}` : "Start stopwatch";
  }
}

// ---------- The plan: the whole run as parts ----------
/** [{ phase: "prep" | "work" | "easy", n, startMs, endMs, secs, setIndex }] and the total length. */
export function buildPlan(spec) {
  const segs = []; let t = 0;
  const add = (phase, n, secs, setIndex = null) => { if (secs > 0) { segs.push({ phase, n, startMs: t, endMs: t + secs * 1000, secs, setIndex }); t += secs * 1000; } };
  add("prep", 0, secsOf(spec.prep));
  spec.work.forEach((w, i) => {
    add("work", i + 1, secsOf(w), spec.sets[i] ?? null);
    if (i < spec.work.length - 1) add("easy", i + 1, secsOf(spec.easy));
  });
  return { kind: spec.kind, segs, totalMs: t, count: spec.work.length, countUp: !!spec.countUp, workMs: segs.filter(s => s.phase === "work").reduce((n, s) => n + s.secs * 1000, 0) };
}

/** Where the clock is at `ms`: the part, which one it is, the seconds left in it, how far through the whole run. */
export function stateAt(plan, ms) {
  const m = Math.max(0, Number(ms) || 0), { segs, totalMs } = plan;
  const finished = segs.filter(s => s.phase === "work" && s.endMs <= m);
  const workDoneMs = Math.min(plan.workMs, segs.filter(s => s.phase === "work").reduce((n, s) => n + Math.max(0, Math.min(m, s.endMs) - s.startMs), 0));
  if (m >= totalMs) return { phase: "done", n: plan.count, leftSecs: 0, leftMs: 0, elapsedSecs: Math.round(workDoneMs / 1000), pct: 100, done: true, doneWork: finished, ms: totalMs };
  const seg = segs.find(s => m < s.endMs), leftMs = seg.endMs - m;
  return { phase: seg.phase, n: seg.n, leftSecs: Math.ceil(leftMs / 1000), leftMs, elapsedSecs: Math.floor(workDoneMs / 1000), pct: Math.round((m / totalMs) * 100), done: false, doneWork: finished, ms: m, setIndex: seg.setIndex };
}

/**
 * Every beep after `fromMs` up to and including `toMs`: [{ at, cue }]. Pass fromMs = -1 on the first call so time zero is included.
 *  - the get-ready part: one soft note, then 3-2-1 ticks; each hard part: GO (the last one gets three quick beeps), low ticks at
 *    the end; each easy part: falling beeps, then ticks before the next hard part; EMOM: 3-2-1 ticks and a beep every minute; long blocks: a
 *    "halfway" chime and a "one minute left" chime; the end: the rising run.
 */
export function cuesBetween(plan, fromMs, toMs, moves = []) {
  const out = [], inRange = at => at > fromMs && at <= toMs, emom = plan.kind === "emom";
  const switchMid = emom && moves.length > 1; // two moves share the minute: the beep halfway through means switch
  const works = plan.segs.filter(s => s.phase === "work"), lastWork = works[works.length - 1];
  for (const s of plan.segs) {
    let start = s.phase === "prep" ? "ready" : s.phase === "easy" ? "rest" : emom ? (s === lastWork ? "last" : "minute") : works.length > 1 && s === lastWork ? "last" : "work";
    if (inRange(s.startMs)) out.push({ at: s.startMs, cue: start });
    if (switchMid && s.phase === "work") { const at = s.startMs + Math.round(s.secs / 2) * 1000; if (at > s.startMs && at < s.endMs && inRange(at)) out.push({ at, cue: "switch" }); }
    const quietEnd = s.phase === "work" && plan.countUp; // a stopwatch has no end to count down to (an EMOM minute ticks 3-2-1 into the next one)
    if (!quietEnd) for (const k of [3, 2, 1]) {
      const at = s.endMs - k * 1000;
      if (at > s.startMs && inRange(at)) out.push({ at, cue: s.phase === "work" && !(emom && s !== lastWork) ? "warn" : "tick" }); // into a new EMOM minute: the high "go is coming" ticks
    }
    if (s.phase === "work" && works.length === 1 && !emom && !plan.countUp) {
      if (s.secs >= 480) { const at = s.startMs + Math.round(s.secs / 2) * 1000; if (inRange(at)) out.push({ at, cue: "half" }); }
      if (s.secs >= 180) { const at = s.endMs - 60000; if (inRange(at)) out.push({ at, cue: "oneMin" }); }
    }
  }
  if (inRange(plan.totalMs)) out.push({ at: plan.totalMs, cue: "done" });
  return out.sort((a, b) => a.at - b.at);
}

/**
 * What the bar says at `ms`: the big word, the clock digits, the second line, the colour key, how far through, and `left`, the
 * time-left band of the part you are in ("plenty" | "low" | "final"; "open" for a stopwatch with no time cap; null outside work).
 */
export function readout(spec, plan, ms, { paused = false } = {}) {
  const st = stateAt(plan, ms), many = spec.work.length > 1;
  const pausedWord = w => (paused ? `PAUSED · ${w}` : w);
  const clock = secs => fmtClock(secs);
  const moveLine = () => (spec.moves.length ? ` · ${spec.moves.join(" + ")}` : "");
  if (st.done) return { key: "done", word: "DONE!", clock: spec.countUp ? clock(st.elapsedSecs) : "0:00", line: `${spec.label} complete`, pct: 100, st };
  if (st.phase === "prep") return { key: "prep", word: pausedWord("GET READY"), clock: String(st.leftSecs), line: `${spec.label}${many && spec.kind !== "emom" ? ` · ${spec.work.length} intervals` : ""}`, pct: st.pct, st };
  if (st.phase === "easy") return { key: "rest", word: pausedWord("EASY"), clock: clock(st.leftSecs), line: `Next: ${spec.word.toLowerCase()} ${st.n + 1} of ${spec.work.length}`, pct: st.pct, st };
  const word = pausedWord(spec.kind === "emom" ? "GO" : spec.word);
  const left = spec.countUp ? clock(st.elapsedSecs) : clock(st.leftSecs);
  let line = spec.label;
  if (spec.kind === "intervals") line = `${spec.word[0]}${spec.word.slice(1).toLowerCase()} ${st.n} of ${spec.work.length} · ${lengthText(spec.work[st.n - 1])}`;
  else if (spec.kind === "emom") line = `Minute ${st.n} of ${spec.work.length}${moveLine()}${st.n === spec.work.length ? " · last one!" : ""}`;
  else if (spec.kind === "amrap") line = `AMRAP ${spec.minutes} min${moveLine()}`;
  else if (spec.countUp) line = spec.minutes ? `${spec.label}: stop when you finish` : `${spec.label}: stop when you are done`;
  else if (spec.sets.length) line = `${spec.label}${spec.sets[0] != null ? ` · set ${spec.sets[0] + 1}` : ""}`;
  const band = spec.countUp ? (spec.minutes ? timeLeftLevel(st.leftSecs, spec.work[0]) : "open") : timeLeftLevel(st.leftSecs, spec.work[st.n - 1]);
  return { key: spec.word === "STEADY" ? "steady" : "work", left: band, word, clock: left, line, pct: st.pct, st };
}

/** The sets whose hard part is over at `ms` (set index list, in order): the timer ticks these. */
export const setsFinished = (plan, ms) => plan.segs.filter(s => s.phase === "work" && s.setIndex != null && s.endMs <= ms).map(s => s.setIndex);
