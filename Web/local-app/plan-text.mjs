// plan-text.mjs — exercise-target text helpers shared by the generator, the logger and the dashboard:
// "Bench Press 3x8-12" parsing (ProgramTargetParser in ProgressionEngine.swift), scheme text, name normalising,
// tracking inference (ExerciseLibrary.inferTracking) and today's scheduled workout.
// Engine-owned: no program definitions live here. Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.

import { rollingState } from "./rolling.mjs";
import { withSides } from "./sides.mjs";

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** ProgramTargetParser.parse */
const PATTERNS = [
  [/\s+(\d{1,2})\s*[x×]\s*(\d{1,3})\s*[-–]\s*(\d{1,3})$/i, n => ({ sets: n[0], repMin: n[1], repMax: n[2] })],
  [/\s+(\d{1,2})\s*[x×]\s*(\d{1,4})\s*s(?:ec)?$/i, n => ({ sets: n[0], seconds: n[1] })],
  [/\s+(\d{1,2})\s*[x×]\s*(\d{1,4})\s*m$/i, n => ({ sets: n[0] })],
  [/\s+(\d{1,2})\s*[x×]\s*(\d{1,3})\+?$/i, n => ({ sets: n[0], repMin: n[1], repMax: n[1] })],
  [/\s+(\d{1,3})\s*min(?:utes?)?$/i, n => ({ sets: 1, seconds: n[0] * 60 })],
  [/\s+(\d{1,3})\s*[-–]\s*(\d{1,3})$/i, n => ({ repMin: n[0], repMax: n[1] })],
];
/** Metcon + intensifier schemes (prefix or suffixed forms). Names round-trip: emit == parse. */
const parseMoves = s => String(s || "").split(",").map(x => x.trim()).filter(Boolean).map(x => {
  const m = x.match(/^(.*?)\s+(\d+)$/);
  return m ? { name: m[1].trim(), reps: +m[2] } : { name: x };
});
const PROTOCOL_PATTERNS = [
  [/^EMOM\s+(\d{1,2})\s*:\s*(.+)$/i, (m, text) => ({ name: text, kind: "metcon", protocol: "emom", minutes: +m[0], rounds: +m[0], seconds: +m[0] * 60, movements: parseMoves(m[1]) })],
  [/^AMRAP\s+(\d{1,3})\s*:\s*(.+)$/i, (m, text) => ({ name: text, kind: "metcon", protocol: "amrap", minutes: +m[0], seconds: +m[0] * 60, movements: parseMoves(m[1]) })],
  [/^Tabata\s*:\s*(.+)$/i, (m, text) => ({ name: text, kind: "metcon", protocol: "tabata", minutes: 4, rounds: 8, sets: 8, seconds: 20, movements: parseMoves(m[0]) })],
  [/^Chipper\s*:\s*(.+)$/i, (m, text) => { const movements = parseMoves(m[0]); const total = movements.reduce((s, x) => s + (x.reps || 0), 0); return { name: text, kind: "metcon", protocol: "chipper", minutes: Math.max(8, Math.min(30, Math.round(total / 12))), rounds: 1, sets: movements.length, movements }; }],
  [/^(.*?)\s+Myo\s+(\d{1,3})\+(\d)x(\d{1,2})$/i, m => ({ name: m[0].trim(), protocol: "myo", activation: +m[1], miniSets: +m[2], miniReps: +m[3], sets: 1 + +m[2] })],
  [/^(.*?)\s+Rest-Pause\s+(\d{1,3})$/i, m => ({ name: m[0].trim(), protocol: "restpause", activation: +m[1], miniSets: 2, sets: 3 })],
];
export function parseTarget(raw) {
  const text = String(raw).trim();
  for (const [rx, build] of PROTOCOL_PATTERNS) {
    const m = rx.exec(text);
    if (m) return build(m.slice(1), text);
  }
  for (const [rx, build] of PATTERNS) {
    const m = rx.exec(text);
    if (!m) continue;
    const plan = { name: text.slice(0, m.index).trim(), ...build(m.slice(1).map(Number)) };
    if (plan.repMin != null && plan.repMax != null && plan.repMin > plan.repMax) [plan.repMin, plan.repMax] = [plan.repMax, plan.repMin];
    if (!plan.name) return { name: text };
    return plan;
  }
  return { name: text };
}
export const hasTarget = p => p.sets != null || p.repMin != null || p.seconds != null;

/** PlannedExercise.schemeText: "4 × 8–12", "3 × 30s", "10 min"; metcon/intensifier schemes lead with the protocol. */
/** One-sided movements say whose count it is: "2 × 10 each side" (sides.mjs). */
export const schemeText = p => withSides(schemeCore(p), p.protocol ? "" : p.name);
function schemeCore(p) {
  if (p.protocol === "emom") return `EMOM ${p.rounds || p.minutes}`;
  if (p.protocol === "amrap") return `AMRAP ${p.minutes}`;
  if (p.protocol === "tabata") return `Tabata 8×20s`;
  if (p.protocol === "chipper") return `Chipper ${(p.movements || []).length} moves`;
  if (p.protocol === "myo") return `${p.activation} + ${p.miniSets}×${p.miniReps}`;
  if (p.protocol === "restpause") return `${p.activation} + RP×${p.miniSets ?? 2}`;
  if (p.seconds != null) {
    if ((p.sets ?? 1) <= 1 && p.seconds >= 60 && p.seconds % 60 === 0) return `${p.seconds / 60} min`;
    return `${p.sets ?? 1} × ${p.seconds}s`;
  }
  if (p.repMin != null) {
    const reps = p.repMax != null && p.repMax !== p.repMin ? `${p.repMin}–${p.repMax}` : `${p.repMin}`;
    return p.sets != null ? `${p.sets} × ${reps}` : `${reps} reps`;
  }
  return p.sets != null ? `${p.sets} sets` : "";
}

/** Word-level normaliser from ExerciseLibrary.normalize (plural stripping simplified). */
export function normalizeName(text) {
  let s = String(text).toLowerCase().replace(/&/g, " and ").replace(/[’']/g, "");
  s = s.replace(/[^\p{L}\p{N}]+/gu, " ");
  return s.split(" ").filter(Boolean).map(w => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w)).join(" ");
}

/** Search by name: every word typed must start a word of the name ("run" finds Running, not Crunch), and names that
 *  start with what was typed come first. Letters from the middle of a word only count when nothing else matches. */
export function searchByName(items, query, nameOf = x => x.name) {
  const typed = normalizeName(query).split(" ").filter(Boolean);
  if (!typed.length) return [...items];
  const phrase = typed.join(" "), joined = typed.join(""), ranked = [], loose = [];
  for (const item of items) {
    const name = normalizeName(nameOf(item)), words = name.split(" ");
    if (typed.every(t => words.some(w => w.startsWith(t)))) ranked.push([name.startsWith(phrase) ? 0 : 1, item]);
    else if (joined.length >= 4 && name.replaceAll(" ", "").includes(joined)) ranked.push([2, item]); // "pull up" finds Pullups
    else if (typed.every(t => name.includes(t))) loose.push(item);
  }
  return ranked.length ? ranked.sort((a, b) => a[0] - b[0]).map(r => r[1]) : loose;
}

const TIMED_PHRASES = ["plank", "hold", "wall sit", "side bridge", "dead hang", "cardio", "mobility", "stretch", "flow", "yoga",
  "incline walk", "jog", "jogging", "run", "running", "treadmill", "bike", "cycling", "elliptical", "min", "minute",
  "hike", "hiking", "swim", "swimming", "skiing", "skating", "kayaking", "paddling", "bike ride", "outdoor walk", "battle rope", "battling rope", "sled push", "sled drag", "carry", "warm up", "cool down", "brisk walk", "easy walk",
  "foam rolling", "breathing"];
const STRAP_PHRASES = ["suspension", "trx", "inverted row", "ring row", "ring dip", "ring push up", "australian pull up", "body row"];
/** ExerciseLibrary.inferTracking (name-only path plus library entry when known). */
export function inferTracking(name, entry) {
  // A warm-up that names its reps ("1 easy set of 5 reps") is rep-based: the timer is for timed blocks, not counted reps.
  const raw = String(name || ""), stripped = raw.replace(/^warm-?up:\s*/i, "");
  const counted = /\b\d+\s*reps?\b/i.test(stripped) && !/\b\d+\s*(min|mins|minutes|sec|secs|seconds)\b/i.test(stripped);
  if (counted) name = stripped;
  if (entry && (entry.category === "cardio" || entry.category === "stretching")) return "timed";
  // normalizeName keeps a 3-letter "ups" (only longer words lose a trailing s), so "Push-ups" would never match "push up".
  // Compare on the singular here only; normalizeName itself keys saved history and must not change.
  const single = t => t.replace(/\bups\b/g, "up");
  const words = " " + single(normalizeName(parseTarget(name).name)) + " ";
  const has = p => words.includes(" " + single(normalizeName(p)) + " ");
  if (TIMED_PHRASES.some(has) || /^ (walk|walking) $/.test(words)) return "timed";
  // Straps, rings and inverted rows are your own bodyweight on the gear. The library files several of them under "other" or no
  // equipment, which would otherwise read as a loaded lift, so these names win before the library entry is consulted.
  if (STRAP_PHRASES.some(has)) return "bodyweight";
  if (entry) {
    if (entry.force === "static" && (!entry.equipment || entry.equipment === "body only")) return "timed";
    if (entry.equipment === "body only") return "bodyweight";
    return "weighted";
  }
  if (["push up", "pull up", "chin up", "dip", "burpee", "lunge", "jumping jack", "mountain climber", "inverted row", "bodyweight", "air squat", "glute bridge", "step up", "jump squat", "box jump", "jump rope", "pike push up", "handstand push up", "sit up", "crunch"].some(has)) return "bodyweight";
  return "weighted";
}

/** A rep count written in a drill's name: "Leg Swings (10 each leg)" is 10, "Wall Slides (10)" is 10. */
export const namedReps = name => { const m = /\((\d{1,3})(?: each (?:side|leg|way|arm))?\)/i.exec(String(name || "")); return m ? Number(m[1]) : null; };
/** A warm-up drill planned as a minute whose name counts its reps is one set of those reps, not a timed block. */
export function repCounted(plan) {
  const n = namedReps(plan?.name);
  if (n == null || plan.repMin != null || plan.protocol) return plan;
  const { seconds, ...rest } = plan;
  return { ...rest, sets: 1, repMin: n, repMax: n, repDrill: true };
}
/** How a planned exercise is logged. Anything with reps to count is logged in reps, whatever its name suggests
 *  ("World's Greatest Stretch 1x5" is five reps, not a hold): only a plan with seconds is timed. */
export function planTracking(plan, entry) {
  if (plan.seconds != null) return "timed";
  if (plan.tracking) return plan.tracking;
  if (/^(Skill|Rehab):/.test(plan.name)) return "bodyweight";
  const t = inferTracking(plan.name, entry);
  if (t !== "timed" || plan.repMin == null) return t;
  return entry?.equipment && entry.equipment !== "body only" && entry.category !== "stretching" && entry.category !== "cardio" ? "weighted" : "bodyweight";
}
/** Counted drills (warm-up drills, stretches done for reps) log reps only: no load column. */
export const isRepDrill = (plan, entry) => !!plan.repDrill || (plan.seconds == null && !plan.tracking && plan.repMin != null && !/^(Skill|Rehab):/.test(plan.name) && inferTracking(plan.name, entry) === "timed");

/** CatalogProgram.plan(for:scheme:) */
export function planFor(name, scheme) {
  const parsed = parseTarget(name);
  if (hasTarget(parsed)) return parsed;
  const lower = name.toLowerCase();
  if (inferTracking(name) === "timed") {
    const long = ["walk", "cardio", "flow", "zone", "run", "bike", "mobility"].some(k => lower.includes(k));
    return { name, sets: long ? 1 : 3, seconds: long ? 600 : 30 };
  }
  if (["carry", "farmer", "sled"].some(k => lower.includes(k))) return { name, sets: 3 };
  return { ...parseTarget(`${name} ${scheme}`), name };
}

let uid = 0;
export const newId = () => (globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${++uid}`);


/** Training-day index → today's workout (generateProgram step 5). null = rest day. */
export function todaysWorkout(state, now = new Date()) {
  const s = state.schedule || [];
  if (!s.length) return null;
  const roll = rollingState(state, +now); // generated rolling programs follow what has been done, not the calendar (rolling.mjs)
  if (roll) return roll.entry;
  const start = new Date((state.scheduleMode === "rolling" && state.rollingStartDay) || state.cycleStartDay || now); start.setHours(0, 0, 0, 0);
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const diff = Math.round((today - start) / 86400000);
  if (state.scheduleMode === "rolling") {
    const cycle = state.cycleDaysOn + state.cycleDaysOff;
    const slot = ((diff % cycle) + cycle) % cycle;
    if (slot >= state.cycleDaysOn) return null;
    const named = s.find(w => w.dayOfWeek === `Day ${slot + 1}`); // generated programs: one cycle, labelled Day 1..N (main session first)
    if (named) return named;
    return s[(Math.floor(diff / cycle) * state.cycleDaysOn + slot) % s.length];
  }
  const name = WEEKDAYS[(today.getDay() + 6) % 7];
  const weekdays = state.trainingWeekdays?.length ? state.trainingWeekdays : [...new Set(s.map(w => w.dayOfWeek.split(" · ")[0]))];
  if (!weekdays.includes(name)) return null;
  if (!state.rotationIndexed) return s.find(w => w.dayOfWeek.split(" · ")[0] === name) || null;
  let count = 0;
  for (let d = new Date(start); d < today; d.setDate(d.getDate() + 1)) if (weekdays.includes(WEEKDAYS[(d.getDay() + 6) % 7])) count++;
  return s[count % s.length];
}

