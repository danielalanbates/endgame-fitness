// minimums-first.test.mjs — what a player ranked first gets its weekly minimum before anything ranked lower gets extras.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
//
// The answers that shape a week multiply: days, a daily time limit, sessions a day, how hard to train, age and what is
// ranked where. Each is reasonable alone; together they could leave the calves or the core of a muscle-first player with no
// sets at all while a conditioning finisher ranked fifth kept its six minutes. These tests hold the rules that stop that.
import test from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";
import * as SP from "../smart-planner.mjs";

const ALL = ["muscle", "strength", "longevity", "fatloss", "conditioning", "sport", "mobility"];
const rank = (...first) => [...first, ...ALL.filter(x => !first.includes(x))];
const player = extra => ({ ...PG.defaultAnswers(), age: 30, trainingYears: 3, equipment: "Full Gym", ...extra });
const served = p => { const v = PG.weeklySets(p); v.Core += PG.coreDrillSets(p); return v; };
const liftSets = p => p.days.flatMap(d => d.items).filter(i => i.kind === "lift").reduce((n, i) => n + i.sets, 0);

test("nothing a player ranked first is left with no sets, across days, time limits, sessions a day and intensity", () => {
  let n = 0, short = 0;
  for (const first of ["muscle", "strength"]) for (const days of [3, 4, 5, 6]) for (const cap of [45, 60, 90]) for (const intensity of ["balanced", "maxTime", "allOut"]) for (const spd of [1, 2]) {
    const p = PG.generateProgram(player({ priorities: rank(first), daysPerWeek: days, dailyMinutes: cap, sessionsPerDay: spd, intensity })), v = served(p), t = p.targets; n++;
    for (const g of SP.MUSCLE_GROUPS) {
      if (t[g].priority && t[g].lo >= 2) assert.ok(v[g] >= 1, `${first} ${days}d ${cap}min x${spd} ${intensity}: ${g} has no sets (minimum ${t[g].lo})`);
      if (t[g].lo >= 2 && v[g] < t[g].lo - 1) short++;
    }
  }
  assert.equal(n, 144);
  // Some weeks cannot hold every minimum in the time given. Then the shortfall is shared, and it stays rare.
  assert.ok(short <= 20, `${short} muscle groups are more than a set under their minimum in ${n} programs`);
});

test("a week short on time shares the shortfall: no top-priority group sits far under its minimum while another is full", () => {
  for (const [days, cap, intensity] of [[3, 60, "balanced"], [3, 90, "allOut"], [5, 45, "allOut"], [4, 45, "maxTime"]]) {
    const p = PG.generateProgram(player({ priorities: rank("muscle"), daysPerWeek: days, dailyMinutes: cap, intensity })), v = served(p), t = p.targets;
    const top = SP.MUSCLE_GROUPS.filter(g => t[g].priority && t[g].lo >= 2), share = g => v[g] / t[g].lo;
    const worst = Math.min(...top.map(share));
    assert.ok(worst >= 0.5, `${days}d ${cap}min ${intensity}: the worst-served group has ${Math.round(worst * 100)}% of its minimum`);
  }
});

test("a week that already delivers its minimums is not rearranged", () => {
  // Default answers, no time limit: the conditioning finishers a fifth-ranked goal earned stay on every lifting day.
  const p = PG.generateProgram(player({ priorities: rank("muscle", "strength", "longevity", "fatloss", "conditioning", "sport", "mobility"), sessionsPerDay: 2 }));
  const mains = p.days.filter(d => !d.session && d.kind === "strength");
  assert.ok(mains.length >= 3);
  for (const d of mains) assert.ok(d.items.some(it => /^Conditioning Finisher/.test(it.name)), `${d.label} keeps its finisher`);
  // And two sessions a day still hold exactly the work of one.
  assert.deepEqual(PG.weeklySets(p), PG.weeklySets(PG.generateProgram({ ...p.answers, sessionsPerDay: 1 })));
});

test("a finisher ranked low steps aside for the minimum of what was ranked first; one ranked high does not", () => {
  const tight = { daysPerWeek: 3, dailyMinutes: 45, intensity: "allOut" };
  const low = PG.generateProgram(player({ ...tight, priorities: rank("muscle", "strength", "longevity", "mobility", "sport", "fatloss", "conditioning") }));
  const v = served(low);
  for (const g of SP.MUSCLE_GROUPS) if (low.targets[g].priority && low.targets[g].lo >= 2) assert.ok(v[g] >= 1, `${g} is trained`);
  const high = PG.generateProgram(player({ ...tight, priorities: rank("muscle", "conditioning") }));
  const fin = p => p.days.flatMap(d => d.items).filter(it => /^Conditioning Finisher/.test(it.name)).length;
  assert.ok(fin(high) >= fin(low), "conditioning ranked second keeps at least as many finishers as conditioning ranked last");
});

test("older and injured players keep their closing stretches whatever else is short", () => {
  // Mobility ranked third earns closing stretches on lifting days; they may make way for a minimum only for a young, uninjured player.
  const tight = { priorities: rank("muscle", "strength", "mobility"), daysPerWeek: 3, dailyMinutes: 45, intensity: "allOut" };
  const closers = p => p.days.filter(d => !d.session && d.kind === "strength").map(d => d.items.filter(it => ["mobility", "balance", "stability"].includes(it.kind)).length);
  for (const extra of [{ age: 62 }, { injuries: ["Knee"] }]) {
    const p = PG.generateProgram(player({ ...tight, ...extra }));
    assert.equal(p.config.jointCare, true);
    assert.ok(closers(p).length >= 2 && closers(p).every(n => n >= 1), `${JSON.stringify(extra)}: every lifting day still closes with joint care (${closers(p)})`);
  }
});

test("Minimum and Light keep every group's own weekly minimum, with a small range above it", () => {
  for (const first of ALL) {
    const a = PG.normalizeAnswers(player({ priorities: rank(first), intensity: "balanced" })), w = PG.priorityWeights(a.priorities);
    const balanced = PG.volumeTargets(a, w), minimum = PG.volumeTargets({ ...a, intensity: "minimum" }, w), light = PG.volumeTargets({ ...a, intensity: "light" }, w);
    for (const g of SP.MUSCLE_GROUPS) {
      assert.equal(minimum[g].lo, balanced[g].lo, `${first} ${g}: Minimum has the same floor as Balanced`);
      assert.equal(light[g].lo, balanced[g].lo, `${first} ${g}: Light has the same floor as Balanced`);
      assert.ok(minimum[g].hi <= minimum[g].lo + 2 + 1e-9, `${first} ${g}: Minimum stops two sets above its floor`);
      assert.ok(minimum[g].hi >= minimum[g].lo && light[g].hi >= minimum[g].hi - 1e-9 && light[g].hi <= balanced[g].hi + 1e-9, `${first} ${g}: Minimum <= Light <= Balanced`);
    }
  }
});

test("full sessions use the day: unused minutes of a daily limit go back to lifting", () => {
  const p = PG.generateProgram(player({ priorities: rank("muscle"), daysPerWeek: 3, dailyMinutes: 90, sessionsPerDay: 2, intensity: "allOut" })), v = served(p);
  const byDay = new Map();
  for (const d of p.days) byDay.set(d.weekday, (byDay.get(d.weekday) || 0) + PG.minutesOf(d));
  for (const [day, m] of byDay) { assert.ok(m <= 90 + 1e-6, `${day} is inside the limit (${m.toFixed(1)})`); assert.ok(m >= 75, `${day} uses the time it was given (${m.toFixed(1)} of 90)`); }
  assert.ok(liftSets(p) >= 50, `${liftSets(p)} working sets in three 90-minute days`);
  assert.ok(v.Calves >= 2 && v.Core >= p.targets.Core.lo - 1, "the small muscles are trained");
});

test("a daily limit holds in every week of the block when full sessions are asked for", () => {
  let n = 0;
  for (const intensity of ["maxTime", "allOut"]) for (const cap of [45, 60, 90]) for (const spd of [1, 2, 3]) for (const first of ["muscle", "fatloss", "longevity"]) for (const days of [3, 5]) {
    const p = PG.generateProgram(player({ priorities: rank(first), dailyMinutes: cap, sessionsPerDay: spd, daysPerWeek: days, intensity })); n++;
    for (const wk of p.meso.weeks) {
      const byDay = new Map();
      for (const x of PG.weekForMeso(p, wk.week)) byDay.set(x.weekday, (byDay.get(x.weekday) || 0) + PG.minutesOf(x));
      for (const [day, m] of byDay) assert.ok(m <= cap + 1e-6, `${first} ${intensity} cap ${cap} x${spd} ${days}d week ${wk.week} ${day}: ${m.toFixed(1)} min`);
    }
    const v = PG.weeklySets(p);
    for (const g of SP.MUSCLE_GROUPS) assert.ok(v[g] <= p.targets[g].mrv + 1e-9, `${first} ${intensity} cap ${cap} x${spd} ${days}d: ${g} stays within what it recovers from`);
  }
  assert.equal(n, 108);
});

test("without a daily limit there is nothing to hand back", () => {
  const p = PG.generateProgram(player({ priorities: rank("muscle"), sessionsPerDay: 2, intensity: "allOut" }));
  const before = JSON.stringify(p.days.map(d => d.items.map(it => [it.name, it.sets])));
  assert.equal(PG.reclaim(p), false);
  assert.equal(JSON.stringify(p.days.map(d => d.items.map(it => [it.name, it.sets]))), before);
});

test("core drills count as core work: the audit does not say the core went untrained on a week with a core day", () => {
  const p = PG.generateProgram(player({ priorities: rank("muscle", "mobility"), age: 60, trainingYears: 0.5, daysPerWeek: 3, dailyMinutes: 45 }));
  assert.ok(PG.coreDrillSets(p) >= 2, "the week has dead bugs, bird dogs or side planks");
  assert.ok(!p.audit.deficiencies.some(x => /^Core: nothing/.test(x)), p.audit.deficiencies.join(" | "));
  // What a muscle can recover from is still counted on lifts alone.
  assert.equal(PG.coreDrillSets({ days: [{ items: [{ kind: "lift", sets: 3, muscles: { Core: 1 } }, { kind: "mobility", minutes: 3 }] }] }), 0);
});

test("injuries still rule: making room for a minimum never brings back a lift the injury holds out", () => {
  for (const area of ["Knee", "Shoulder", "Lower Back", "Elbow"]) {
    const p = PG.generateProgram(player({ priorities: rank("muscle"), daysPerWeek: 3, dailyMinutes: 45, intensity: "allOut", injuries: [area] }));
    for (const it of p.days.flatMap(d => d.items).filter(i => i.kind === "lift")) assert.ok(!PG.injuryFlags(it.name).includes(area), `${area}: ${it.name}`);
  }
});
