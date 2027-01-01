// limited-equipment.mjs — "Limited Equipment": one day's workout remade from only the gear the player has today.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Pure logic, no screens. The player ticks the equipment they can use today (nothing ticked means bodyweight only), and
// `remakeDay` runs the program generator with only that gear and keeps the one day it builds for that day of the plan.
// Like Short on Time (short-on-time.mjs) the choice is for today and this day only: it is stored as
// `t.limitedDay = { date, dayIndex, workoutType, gear, day, at }`, `limitedFor` reads it only while `date` is today, and
// Undo removes it. The rest of the program, its week and `MODEL_VERSION` are not changed.
import * as PG from "./program-generator.mjs";
import * as PM from "./program-model.mjs";
import * as ST from "./short-on-time.mjs";

/** The day's remade entry for this schedule entry, or null. A choice for another day, or from an earlier day, is ignored. */
export function limitedFor(t, w, now = Date.now()) {
  const s = t?.limitedDay;
  if (!s || !w || s.date !== ST.dayKey(now)) return null;
  if (Number.isInteger(w.dayIndex) || Number.isInteger(s.dayIndex)) return s.dayIndex === w.dayIndex ? s : null;
  return s.workoutType === w.workoutType ? s : null;
}

/**
 * Rebuilds one day of the generated program from the gear given (ids from `PG.GEAR_ITEMS`). Bodyweight moves are always
 * allowed. An empty list means bodyweight only: the generator reads an empty gear list as "every piece", so the equipment
 * preset "Bodyweight" is set instead. Throws when the day cannot be rebuilt on its own (the split changed, or the day is missing).
 */
export function remakeDay(t, w, gear, now = Date.now()) {
  const program = t?.customProgram, di = w?.dayIndex;
  if (!Number.isInteger(di) || !program?.days?.[di]) throw new Error("This day is not in the generated program, so it cannot be remade.");
  const picked = PG.GEAR_IDS.filter(g => (gear || []).includes(g));
  const answers = { ...(program.answers || t.answers || {}), gear: picked, gearExact: true, ...(picked.length ? {} : { equipment: "Bodyweight" }) };
  const built = PG.generateProgram(answers, PM.generatorOptions(t, now).opts);
  const day = built.days?.[di];
  if (!day || day.label !== program.days[di].label) throw new Error("With this equipment the program splits the week differently, so this day cannot be remade on its own.");
  return { date: ST.dayKey(now), dayIndex: di, workoutType: w.workoutType, gear: picked, day: JSON.parse(JSON.stringify(day)), at: now };
}

/** Keeps the remade day for today. One at a time: a new choice replaces the old one. */
export function setLimited(t, lim) { t.limitedDay = lim; return lim; }
/** Undo: the full day comes back. */
export function clearLimited(t) { if (t) delete t.limitedDay; }
