// setup.mjs — the "setup" of an exercise that depends on gear you set up yourself: how high the box is, how much help a band gives.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Pure logic, no screens. Two things (Daniel, 2026-12-15: "anything to a box needs the height of a box prescribed in the workout and
// the ability to change it", and for assisted pull-ups "the weight should be subtraction ... recommend a subtracted weight that the
// user can edit, because my band is minus 50 pounds at 200% length. I'd like to note that"):
//  - BOX exercises (box squats, box pistol squats, box jumps, step-ups, feet-elevated work) get a box height: the last one used for
//    that exercise, else a sensible one for the movement (snapped to a height the player owns), always changeable.
//  - ASSISTED exercises (band-assisted or machine-assisted pull-ups, dips) record the help in pounds, taken OFF the bodyweight. It is
//    stored per set as `assistLb` (positive pounds of help) and the set's `weight` stays 0, so no strength maths ever sees a negative load.
//    The suggested help is last time's, or less when every rep target was hit with reps to spare.
//  - A short NOTE ("red band, doubled over, 200% length") is remembered per exercise and shown next time.
// What was used last is kept in `t.setupMemory[key]` = { boxIn?, assistLb?, note? }.

export const IN_PER_CM = 1 / 2.54;
/** The memory key of an exercise: its plain name, lower case. */
export const setupKey = e => String(e?.baseName || e?.name || "").toLowerCase().replace(/\s+/g, " ").trim();

/** What kind of box work this is: "squat" | "pistol" | "jump" | "stepup" | "elevated", or null when the exercise uses no box. */
export function boxKind(nameOrEx) {
  const n = String(typeof nameOrEx === "string" ? nameOrEx : nameOrEx?.baseName || nameOrEx?.name || "");
  if (/box breathing|lunchbox|inbox/i.test(n)) return null;
  if (/pistol/i.test(n) && /\b(box|bench)\b/i.test(n)) return "pistol";
  if (/\bbox jumps?\b|\bplyo\b|depth jump/i.test(n)) return "jump";
  if (/\bbox squats?\b/i.test(n)) return "squat";
  if (/step.?ups?\b/i.test(n)) return "stepup";
  if (/\b(feet|foot|legs?)[- ]elevated|\bbox\b/i.test(n)) return "elevated";
  return null;
}
/** A starting box height in inches for the movement (a low box jump starts lower). */
export function boxStartIn(name) {
  const k = boxKind(name);
  if (k === "jump") return /\blow\b/i.test(String(name)) ? 12 : 20;
  return ({ squat: 16, pistol: 20, stepup: 12, elevated: 12 })[k] ?? 16;
}
/** The owned height closest to `inches`, or `inches` itself when the player has told us no heights. */
export function snapBoxIn(inches, ownedIn = []) {
  const own = (ownedIn || []).filter(Number.isFinite);
  return own.length ? own.reduce((b, h) => (Math.abs(h - inches) < Math.abs(b - inches) ? h : b), own[0]) : inches;
}
/** Heights the player ticked on the Equipment tab (stored in inches or cm depending on their unit), as inches. */
export function ownedBoxIn(answers) {
  const list = answers?.weights?.plyoBox;
  if (!Array.isArray(list)) return [];
  const f = answers.weightsUnit === "kg" ? IN_PER_CM : 1;
  return list.map(Number).filter(Number.isFinite).map(h => Math.round(h * f * 10) / 10);
}
/** inches → what the player reads (inches, or whole centimetres for a metric player). */
export const boxDisplay = (inches, unit) => (!Number.isFinite(inches) ? "" : unit === "kg" ? String(Math.round(inches * 2.54)) : String(Math.round(inches * 10) / 10));
/** what the player typed (inches or cm) → inches. */
export const boxFromDisplay = (v, unit) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(60, Math.round((unit === "kg" ? n * IN_PER_CM : n) * 10) / 10) : null; };
export const boxStep = unit => (unit === "kg" ? 5 : 2);

/** True for exercises where the weight is help taken off: "Band-Assisted Pull-ups", "Assisted Dips". */
export const isAssisted = nameOrEx => /(^|[^a-z])assisted\b/i.test(String(typeof nameOrEx === "string" ? nameOrEx : nameOrEx?.baseName || nameOrEx?.name || ""));
const round5 = n => Math.max(5, Math.round(n / 5) * 5);
/** Pounds of help to start with when there is no history: about a third of bodyweight, snapped to a band the player owns. */
export function assistStartLb({ bodyweightLb, ownedBandsLb = [] } = {}) {
  const raw = Number(bodyweightLb) > 0 ? Number(bodyweightLb) * 0.35 : 30;
  const target = Math.min(100, round5(raw)), own = (ownedBandsLb || []).filter(n => Number.isFinite(n) && n > 0);
  return own.length ? own.reduce((b, h) => (Math.abs(h - target) < Math.abs(b - target) ? h : b), own[0]) : target;
}
/**
 * The help to suggest next: last time's, or 10% less (at least 5 lb less) when every set reached the top of the rep range with at
 * least one rep to spare. `lastSets` are the completed sets of the last workout for this exercise.
 */
export function nextAssistLb(lastAssistLb, lastSets = [], repMax = 8) {
  const last = Number(lastAssistLb);
  if (!(last > 0)) return null;
  const done = (lastSets || []).filter(s => s && s.completed !== false && s.reps > 0);
  const easy = done.length > 0 && done.every(s => s.reps >= repMax && (s.rir == null || s.rir >= 1));
  return easy ? Math.max(0, round5(last - Math.max(5, last * 0.1))) : last;
}

/**
 * Puts the setup on a freshly built exercise: box height, help per set, the remembered note. `memory` is t.setupMemory;
 * `ctx` = { unit, bodyweightLb, answers, lastSets }. Never overwrites what is already on the exercise. Returns the exercise.
 */
export function applySetup(e, memory, ctx = {}) {
  const key = setupKey(e), mem = (memory && memory[key]) || {};
  if (boxKind(e) && !(e.boxIn > 0)) {
    e.boxIn = mem.boxIn > 0 ? mem.boxIn : snapBoxIn(boxStartIn(e.baseName || e.name), ownedBoxIn(ctx.answers));
    e.boxFrom = mem.boxIn > 0 ? "last" : "start";
  }
  if (isAssisted(e)) {
    e.assisted = true;
    const owned = (ctx.answers?.weights?.band || []).map(Number).filter(Number.isFinite).map(n => (ctx.answers?.weightsUnit === "kg" ? n * 2.20462 : n));
    const lastAssist = mem.assistLb > 0 ? mem.assistLb : (ctx.lastSets || []).find(s => s.assistLb > 0)?.assistLb;
    const start = lastAssist > 0 ? nextAssistLb(lastAssist, ctx.lastSets, e.targetRepMax ?? 8) : assistStartLb({ bodyweightLb: ctx.bodyweightLb, ownedBandsLb: e.implement === "band" ? owned : [] });
    e.assistFrom = lastAssist > 0 ? (start < lastAssist ? "less" : "last") : "start";
    e.assistWas = lastAssist > 0 ? lastAssist : null;
    for (const s of e.sets || []) if (!s.completed && !(s.assistLb > 0)) { s.assistLb = start; s.weight = 0; }
  }
  if (mem.note && !e.note) e.note = mem.note;
  if (!e.metric && typeof mem.metric === "string") e.metric = mem.metric;
  return e;
}
/** Remembers what was used on this exercise (call after the player edits a field and when a workout is finished). */
export function remember(memory, e) {
  if (!memory || !e) return memory;
  const key = setupKey(e); if (!key) return memory;
  const mem = (memory[key] ||= {});
  if (e.boxIn > 0) mem.boxIn = e.boxIn;
  if (isAssisted(e)) { const s = [...(e.sets || [])].reverse().find(x => x.assistLb > 0); if (s) mem.assistLb = s.assistLb; }
  if (typeof e.note === "string") { if (e.note.trim()) mem.note = e.note.trim().slice(0, 120); else delete mem.note; }
  if (typeof e.metric === "string" && e.metric) mem.metric = e.metric;
  if (!Object.keys(mem).length) delete memory[key];
  return memory;
}
