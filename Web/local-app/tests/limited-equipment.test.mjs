// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// Limited Equipment (limited-equipment.mjs): one day remade from the gear the player has today. The remade day uses only that
// gear, the other days and the program stay the same, the pick is for today only, and Undo puts the full day back.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as LE from "../limited-equipment.mjs";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as ST from "../short-on-time.mjs";
import * as SP from "../smart-planner.mjs";

const program = () => PG.generateProgram({ ...PG.defaultAnswers(), sessionLength: 60 });
const tFor = () => ({ customProgram: program(), sessions: [], prefs: {}, settings: {} });
const now = Date.UTC(2026, 11, 24, 18);
const liftsOf = day => day.items.filter(it => it.kind === "lift");
const dayWith = (t, di) => ({ dayIndex: di, workoutType: t.customProgram.days[di].label });

test("the pick is for today and this day of the plan only, and Undo removes it", () => {
  const t = tFor(), w = dayWith(t, 0);
  assert.equal(LE.limitedFor(t, w, now), null);
  LE.setLimited(t, { date: ST.dayKey(now), dayIndex: 0, workoutType: w.workoutType, gear: [], day: {}, at: now });
  assert.ok(LE.limitedFor(t, w, now), "kept for today");
  assert.equal(LE.limitedFor(t, dayWith(t, 1), now), null, "not for another day of the plan");
  assert.equal(LE.limitedFor(t, w, now + 2 * 86400e3), null, "gone the next day");
  LE.clearLimited(t);
  assert.equal(t.limitedDay, undefined, "Undo removes the choice");
});

test("a day remade from dumbbells and a bench uses no barbell, machine or cable lift", () => {
  const t = tFor(), di = t.customProgram.days.findIndex(d => liftsOf(d).length >= 2);
  assert.ok(di >= 0, "the program has a lifting day");
  const allowed = ["dumbbell", "bench", "bodyweight"];
  const lim = LE.remakeDay(t, dayWith(t, di), ["dumbbell", "bench"], now);
  assert.deepEqual(lim.gear, ["dumbbell", "bench"]);
  assert.equal(lim.dayIndex, di);
  assert.equal(lim.date, ST.dayKey(now));
  const lifts = liftsOf(lim.day);
  assert.ok(lifts.length >= 1, "the remade day still has lifts");
  for (const it of lifts) assert.ok(SP.usableGear(it, allowed).length > 0, `${it.name} needs gear the player does not have`);
});

test("nothing ticked means bodyweight only", () => {
  const t = tFor(), di = t.customProgram.days.findIndex(d => liftsOf(d).length >= 2);
  const lim = LE.remakeDay(t, dayWith(t, di), [], now);
  assert.deepEqual(lim.gear, []);
  for (const it of liftsOf(lim.day)) assert.ok(SP.usableGear(it, ["bodyweight"]).length > 0, `${it.name} needs equipment`);
});

test("the other days and the program are not changed by a remade day", () => {
  const t = tFor(), di = 0, before = t.customProgram.days.map(d => d.items.map(it => it.name).join("|"));
  const lim = LE.remakeDay(t, dayWith(t, di), ["dumbbell"], now);
  assert.deepEqual(t.customProgram.days.map(d => d.items.map(it => it.name).join("|")), before, "the stored program is the same");
  const other = t.customProgram.days.length - 1;
  const swapped = PM.withDay(t.customProgram, di, lim.day);
  assert.equal(swapped.days[other], t.customProgram.days[other], "a later day is the same object");
  assert.equal(swapped.days[di], lim.day, "only the chosen day is swapped");
  assert.equal(t.customProgram.days[di].items.length > 0, true);
});

test("the day's plan comes from the remade day, and Short on Time still works on top of it", () => {
  const t = tFor(), di = t.customProgram.days.findIndex(d => liftsOf(d).length >= 2);
  const lim = LE.remakeDay(t, dayWith(t, di), [], now);
  const plan = PM.workoutPlan(t, di, now, { limited: lim.day });
  assert.ok(plan.length > 0);
  assert.equal(plan.filter(p => p.kind === "lift").length, liftsOf(lim.day).length, "planned lifts are the remade day's lifts");
  const short = PM.workoutPlan(t, di, now, { short: 20, limited: lim.day });
  assert.equal(short.short?.minutes, 20, "Short on Time takes the remade day");
});

test("a day that is not in the generated program cannot be remade", () => {
  const t = tFor();
  assert.throws(() => LE.remakeDay(t, { dayIndex: 99, workoutType: "Nope" }, [], now), /not in the generated program/);
  assert.throws(() => LE.remakeDay(t, { workoutType: "Nope" }, [], now), /not in the generated program/);
});
