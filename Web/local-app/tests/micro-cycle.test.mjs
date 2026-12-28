// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Week-to-week regulation: a clean week earns a set or a load step (two steps for a big overshoot); missed sets
// trim a set and reps under the range drop the load a step so the range is hittable; pain holds the load and trims
// a set. Deload weeks and special protocols are left alone.
import test from "node:test";
import assert from "node:assert/strict";
import * as MC from "../micro-cycle.mjs";
import * as L from "../local-game.mjs";
import * as PM from "../program-model.mjs";
import * as PG from "../program-generator.mjs";
import { roundToLoadable, increment } from "../smart-coach.mjs";
import { painKey } from "../pain-rules.mjs";

const NOW = 1_800_000_000_000, DAY = 86400000;
const ex = { name: "Test Press", targetSets: 3, baseSets: 3, targetRepMin: 8, targetRepMax: 12 };
const rx = (weight = 110) => ({ sets: [1, 2, 3].map(() => ({ reps: 10, weight, completed: false })), note: "SmartCoach note." });
const last = (sets, planned = 3) => ({ sets, planned, repMin: 8, repMax: 12 });
const at = (reps, weight = 100) => ({ reps, weight });
const stepLb = roundToLoadable(100, "lb", "barbell") + increment("barbell", "lb");

// Builds the exercise the way core.mjs makeExercise() does from a day-plan entry (targetSets/targetRepMin/targetRepMax/key).
const asExercise = p => ({ ...p, key: `key-${p.name}`, targetSets: p.sets, targetRepMin: p.repMin, targetRepMax: p.repMax, targetRir: p.rir ?? null, sets: [] });
const sessionFor = (x, sets, daysAgo = 2) => [{ id: "s1", date: new Date(NOW - daysAgo * DAY).toISOString(), exercises: [{ name: x.name, key: x.key,
  plannedSets: x.targetSets, targetRepMin: x.targetRepMin, targetRepMax: x.targetRepMax, sets }] }];

test("a clean week (every set at the top of the range) adds a set and loads one step up", () => {
  const input = rx(), before = JSON.stringify(input);
  const out = MC.regulate(input, ex, { last: last([at(12), at(12), at(12)]), unit: "lb", equipment: "barbell" });
  assert.equal(out.sets.length, 4, "one more set, capped at targetSets + 1");
  assert.ok(out.sets.every(s => s.weight === Math.max(110, stepLb)), `every set at ${Math.max(110, stepLb)} lb`);
  assert.match(out.note, /more weight and one more set/);
  assert.equal(JSON.stringify(input), before, "the input is not changed");
});

test("a missed set trims one set and holds the load at last time's heaviest", () => {
  const out = MC.regulate(rx(), ex, { last: last([at(12), at(12)]), unit: "lb", equipment: "barbell" });
  assert.equal(out.sets.length, 2);
  assert.ok(out.sets.every(s => s.weight === 100), "110 is held back to last time's 100");
  assert.match(out.note, /One set fewer, same weight\./);
});

test("reps under the range drop the load a step so the range is hittable, keeping the set count", () => {
  const out = MC.regulate(rx(), ex, { last: last([at(6), at(6), at(6)]), unit: "lb", equipment: "barbell" });
  assert.equal(out.sets.length, 3);
  assert.ok(out.sets.every(s => s.weight === 95), "100 drops one 5 lb step");
  assert.match(out.note, /A little lighter so you can hit every rep/);
});

test("missed sets plus short reps trim a set and drop the load", () => {
  const out = MC.regulate(rx(), ex, { last: last([at(6), at(6)]), unit: "lb", equipment: "barbell" });
  assert.equal(out.sets.length, 2);
  assert.ok(out.sets.every(s => s.weight === 95));
  assert.match(out.note, /One set fewer and a little lighter/);
});

test("blowing past the top of the range on every set loads two steps up", () => {
  const out = MC.regulate(rx(), ex, { last: last([at(14), at(14), at(14)]), unit: "lb", equipment: "barbell" });
  assert.equal(out.sets.length, 4);
  assert.ok(out.sets.every(s => s.weight === 110), "100 jumps two 5 lb steps");
  assert.match(out.note, /more weight and one more set/);
});

test("bodyweight misses re-target to what was shown (there is no lighter load to drop to)", () => {
  const bw = { sets: [1, 2, 3].map(() => ({ reps: 10, weight: 0, completed: false })), note: "" };
  const out = MC.regulate(bw, ex, { last: last([at(6, 0), at(6, 0), at(3, 0)]), unit: "lb", equipment: "bodyweight" });
  assert.ok(out.sets.every(s => s.weight === 0));
  assert.ok(out.sets.every(s => s.reps === 6), "targets fall to the demonstrated 6, not the unmade 10");
  assert.match(out.note, /Matched to what you showed: 6 reps a set/);
});

test("pain flagged on the lift: one set fewer and the load held, even after a clean week", () => {
  const out = MC.regulate(rx(), ex, { last: last([at(12), at(12), at(12)]), pain: "watch", unit: "lb", equipment: "barbell" });
  assert.equal(out.sets.length, 2);
  assert.ok(out.sets.every(s => s.weight === 100));
  assert.match(out.note, /One set fewer while the pain settles/);
});

test("the set count never drops below two", () => {
  const out = MC.regulate({ ...rx(), sets: [rx().sets[0], rx().sets[1]] }, ex, { last: last([at(12)], 2), pain: "stop", unit: "lb", equipment: "barbell" });
  assert.equal(out.sets.length, 2);
});

test("deload weeks, metcon, timed and intensifier protocols are left alone", () => {
  const input = rx(), l = last([at(12), at(12), at(12)]);
  assert.equal(MC.regulate(input, ex, { last: l, deload: true }), input);
  assert.equal(MC.regulate(input, { ...ex, kind: "metcon" }, { last: l }), input);
  assert.equal(MC.regulate(input, { ...ex, tracking: "timed" }, { last: l }), input);
  assert.equal(MC.regulate(input, { ...ex, protocol: "myo" }, { last: l }), input);
  assert.equal(MC.regulate(input, ex, { last: null }), input, "no last session: unchanged");
});

test("lastExposure reads the newest session in the last 14 days, completed sets only", () => {
  const sessions = [
    { id: "old", date: new Date(NOW - 20 * DAY).toISOString(), exercises: [{ name: "Test Press", plannedSets: 3, sets: [at(9)] }] },
    { id: "mid", date: new Date(NOW - 6 * DAY).toISOString(), exercises: [{ name: "Test Press", plannedSets: 3, targetRepMin: 8, targetRepMax: 12, sets: [at(10), { reps: 0, weight: 100 }] }] },
    { id: "newest-other-lift", date: (NOW - DAY) / 1000, exercises: [{ name: "Other", sets: [at(5)] }] },
  ];
  const got = MC.lastExposure(sessions, ex, NOW);
  assert.deepEqual(got.sets, [at(10)], "completed sets only, from the newest session that did this lift");
  assert.equal(got.planned, 3);
  assert.equal(got.repMin, 8);
  assert.equal(MC.lastExposure(sessions.slice(0, 1), ex, NOW), null, "older than 14 days");
});

const generated = () => {
  const t = L.training(L.freshStore(), "hero");
  PM.buildFromAnswers(t, PG.defaultAnswers(), NOW);
  return { t, program: t.customProgram };
};

test("a real generated program: a clean week adds a set through prescribeSets", () => {
  const { program } = generated();
  const p = PM.dayPlan(program, 0, 1).find(x => x.kind === "lift" && !x.protocol);
  assert.ok(p, "the first day has a plain lift");
  const x = asExercise(p);
  const pos = { week: 2, deload: false, rir: 2 };
  const base = PM.prescribeSets(x, program, pos, { sessions: [], unit: "lb", now: NOW }).sets.length;
  const up = PM.prescribeSets(x, program, pos, { sessions: sessionFor(x, Array.from({ length: x.targetSets }, () => at(x.targetRepMax, 100))), unit: "lb", now: NOW });
  assert.equal(up.sets.length, Math.min(base + 1, Math.max(x.targetSets, x.baseSets ?? 0) + 1));
  assert.match(up.note, /Every set hit the top last time/);
});

test("a real generated program: pain flagged on the lift takes a set away through prescribeSets", () => {
  const { program } = generated();
  const p = PM.dayPlan(program, 0, 1).find(x => x.kind === "lift" && !x.protocol && x.sets >= 3);
  assert.ok(p, "the first day has a lift with three or more sets");
  const x = asExercise(p);
  const pos = { week: 2, deload: false, rir: 2 };
  const base = PM.prescribeSets(x, program, pos, { sessions: [], unit: "lb", now: NOW }).sets.length;
  const pain = { [painKey(p.baseName || p.name)]: { key: "x", level: "watch" } };
  const rx2 = PM.prescribeSets(x, program, pos, { sessions: sessionFor(x, Array.from({ length: x.targetSets }, () => at(x.targetRepMax, 100))), unit: "lb", now: NOW, pain });
  assert.equal(rx2.sets.length, Math.max(2, base - 1), "pain: one set fewer than this week's plan");
  assert.match(rx2.note, /One set fewer while the pain settles/);
});
