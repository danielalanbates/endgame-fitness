// Program generation: SmartPlanner port spot checks, priority weighting, age, sex, injuries, combiner, audit.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as SP from "../smart-planner.mjs";
import * as G from "../program-generator.mjs";
import * as P from "../programs.mjs";

const lifts = g => g.days.flatMap(d => d.items.filter(i => i.kind === "lift"));
const liftSets = g => lifts(g).reduce((a, i) => a + i.sets, 0);
const mobMinutes = g => g.days.reduce((a, d) => a + d.items.filter(i => ["mobility", "balance", "stability"].includes(i.kind)).reduce((x, i) => x + i.minutes, 0), 0);
const aerobic = g => g.days.reduce((a, d) => a + d.items.reduce((x, i) => x + (i.aerobic || 0), 0), 0);
const base = { age: 30, sex: "male", trainingYears: 3, daysPerWeek: 4, sessionLength: 60, equipment: "Full Gym", injuries: [] };

test("SmartPlanner port: constants match the Swift source", () => {
  assert.equal(SP.CATALOG.length, 97);
  const ctx = SP.makeCtx({ goal: "Get Stronger", experience: "Intermediate" });
  assert.equal(SP.reps("heavy", true, ctx), "4-6");
  assert.equal(SP.reps("foundation", true, SP.makeCtx({ experience: "Beginner" })), "10-15");
  assert.equal(SP.perSet("heavy", true), 3.5); assert.equal(SP.perSet("circuit", false), 1.5);
  assert.deepEqual(SP.targetRange("Chest", { goal: "Build Muscle", experience: "Intermediate" }), [10, 20]);
  assert.deepEqual(SP.targetRange("Biceps", { goal: "Longevity", experience: "Beginner" }), [0, 11]);
  assert.deepEqual(SP.targetRange("Quads", { goal: "Get Stronger", experience: "Beginner" }), [6, 12]);
  const { slots } = SP.slots({ daysPerWeek: 4, weekdays: ["Monday", "Tuesday", "Thursday", "Friday"] });
  assert.equal(SP.hardCapacity(slots), 4);
  assert.equal(SP.strengthLabel("upper", "hypertrophy", 1), "Upper Body Hypertrophy B");
  // Longevity is joint-safe: no barbell back squat / conventional deadlift.
  const lon = SP.build({ kind: "strength", template: "fullBody", intensity: "foundation" }, SP.makeCtx({ goal: "Longevity", experience: "Intermediate" }));
  assert.ok(!lon.items.some(i => ["Back Squats", "Deadlifts", "Barbell Bench Press"].includes(i.name)));
  const s = SP.build({ kind: "strength", template: "upper", intensity: "hypertrophy" }, SP.makeCtx({ goal: "Build Muscle", experience: "Intermediate" }));
  assert.ok(SP.sessionMinutes(s) <= 60);
  assert.ok(s.items[0].kind === "warmup");
});

test("rank-decaying weights", () => {
  const w = G.priorityWeights(["strength", "muscle"]);
  assert.ok(w.strength > w.muscle && w.muscle > w.longevity);
  assert.ok(Math.abs(Object.values(w).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.ok(Math.abs(w.muscle / w.strength - G.DECAY) < 1e-9);
});

test("priority order changes the program", () => {
  const muscle = G.generateProgram({ ...base, priorities: ["muscle", "strength"] });
  const mobility = G.generateProgram({ ...base, priorities: ["mobility", "longevity"] });
  const strength = G.generateProgram({ ...base, priorities: ["strength", "muscle"] });
  const cond = G.generateProgram({ ...base, priorities: ["conditioning", "fatloss"] });
  assert.ok(liftSets(muscle) > liftSets(mobility), "muscle-first lifts more");
  assert.ok(mobMinutes(mobility) > mobMinutes(muscle), "mobility-first stretches more");
  assert.ok(aerobic(cond) > aerobic(muscle), "conditioning-first does more aerobic work");
  const heavyReps = g => lifts(g).filter(i => /^[3-5](-[4-6])?$/.test(i.reps)).length;
  assert.ok(heavyReps(strength) > heavyReps(muscle), "strength-first has more low-rep sets");
  assert.ok(G.volumeTargets({ ...base, priorities: ["muscle"] }).Chest.lo > G.volumeTargets({ ...base, priorities: ["mobility"] }).Chest.lo);
  assert.equal(muscle.primaryGoal, "Build Muscle");
  assert.equal(mobility.meso.templateGoal, "Longevity");
  assert.ok(strength.meso.endRir <= mobility.meso.endRir);
  assert.ok(muscle.meso.rampEnd > mobility.meso.rampEnd);
  assert.ok(G.generateProgram({ ...base, priorities: ["sport"] }).days.some(d => d.items.some(i => i.kind === "power")));
});

test("age tiers adjust volume, deloads, RIR and exercise choice", () => {
  const young = G.generateProgram({ ...base, priorities: ["muscle"], age: 25 });
  const mid = G.generateProgram({ ...base, priorities: ["muscle"], age: 45 });
  const old = G.generateProgram({ ...base, priorities: ["muscle"], age: 62 });
  assert.ok(young.targets.Chest.mrv > mid.targets.Chest.mrv && mid.targets.Chest.mrv > old.targets.Chest.mrv);
  assert.ok(young.targets.Chest.hi > old.targets.Chest.hi);
  assert.ok(young.meso.loadingWeeks > old.meso.loadingWeeks);
  assert.ok(old.meso.loadingWeeks <= 3 && mid.meso.loadingWeeks <= 4);
  assert.ok(old.meso.endRir >= 2);
  const risky = new Set(SP.CATALOG.filter(m => m.longevity < 0).map(m => m.name));
  assert.ok(!lifts(old).some(i => risky.has(i.name)), "55+ gets joint-safe variations only");
  assert.ok(lifts(young).some(i => risky.has(i.name)), "a young lifter can get the barbell lifts");
});

test("sex makes modest volume and rep adjustments", () => {
  const m = G.generateProgram({ ...base, priorities: ["muscle"], sex: "male" });
  const f = G.generateProgram({ ...base, priorities: ["muscle"], sex: "female" });
  assert.ok(f.targets.Quads.hi > m.targets.Quads.hi);
  assert.ok(f.targets.Quads.hi <= m.targets.Quads.hi * 1.11);
  const iso = g => lifts(g).filter(i => !SP.isCompound(i.pattern) && /^\d+-\d+$/.test(i.reps)).map(i => Number(i.reps.split("-")[1]));
  assert.ok(Math.max(...iso(f)) > Math.max(...iso(m)));
});

test("injuries filter or swap every flagged lift", () => {
  for (const area of G.INJURY_AREAS) {
    const g = G.generateProgram({ ...base, priorities: ["strength", "muscle"], age: 25, injuries: [area] });
    const bad = lifts(g).filter(i => G.injuryFlags(i.name).includes(area));
    assert.deepEqual(bad.map(i => i.name), [], area);
    assert.ok(lifts(g).length >= 4, `${area}: still a real program`);
  }
  const healthy = G.generateProgram({ ...base, priorities: ["strength"], age: 25 });
  assert.ok(lifts(healthy).some(i => G.injuryFlags(i.name).includes("Shoulder")));
});

test("MRV is never exceeded and audits score >= 90 with enough time", () => {
  let n = 0, low = [];
  for (const top of G.PRIORITY_IDS) for (const sec of G.PRIORITY_IDS) if (sec !== top)
    for (const age of [25, 45, 65]) for (const d of [3, 4, 5, 6]) for (const eq of ["Full Gym", "Bodyweight"]) {
      const g = G.generateProgram({ priorities: [top, sec], age, daysPerWeek: d, sessionLength: 60, equipment: eq, trainingYears: age > 40 ? 4 : 0, injuries: age > 60 ? ["Knee", "Shoulder"] : [] });
      const v = G.weeklySets(g);
      for (const k of SP.MUSCLE_GROUPS) assert.ok(v[k] <= g.targets[k].mrv + 1e-9, `${k} over MRV`);
      if (g.audit.score < 90) low.push(`${top}>${sec} ${age} ${d}d ${eq}: ${g.audit.score}`);
      n++;
    }
  assert.deepEqual(low, [], `${low.length}/${n} below 90`);
});

test("combiner merges programs into one with a single mesocycle", () => {
  const a = { ...base, priorities: ["muscle", "strength"], daysPerWeek: 4, injuries: ["Shoulder"] };
  const c = G.combinePrograms([{ type: "catalog", name: "5x5 Strength" }, { type: "catalog", name: "Bodybuilding Bro Split" }, { type: "generated" }], a);
  assert.equal(c.days.length, 4);
  assert.deepEqual(c.sources, ["5x5 Strength", "Bodybuilding Bro Split", "My priorities"]);
  assert.ok(c.days.some(d => d.label.includes("5x5")) && c.days.some(d => d.label.includes("Bro Split")) && c.days.some(d => d.label.includes("My priorities")));
  assert.ok(c.meso && c.meso.weeks.at(-1).deload && c.meso.totalWeeks === c.meso.weeks.length);
  const v = G.weeklySets(c);
  for (const k of SP.MUSCLE_GROUPS) assert.ok(v[k] <= c.targets[k].mrv + 1e-9, k);
  assert.ok(!lifts(c).some(i => G.injuryFlags(i.name).includes("Shoulder")), "shoulder-flagged catalog lifts swapped");
  assert.ok(c.audit.score >= 90, `audit ${c.audit.score}`);
  // Five programs on three days: extra sources fold into existing days.
  const many = G.combinePrograms(["Push-Pull-Legs", "Starting Strength", "Circuit Training", "Longevity & Mobility"].map(name => ({ type: "catalog", name })), { ...base, daysPerWeek: 3 });
  assert.equal(many.days.length, 3);
  assert.ok(many.days[0].label.includes("+ Longevity & Mobility"));
  assert.throws(() => G.combinePrograms([{ type: "catalog", name: "Nope" }], base));
});

test("edits keep every muscle at or under its cap", () => {
  const c = G.generateProgram({ ...base, priorities: ["muscle"] });
  const di = c.days.findIndex(d => d.items.some(i => i.kind === "lift" && i.muscles.Chest === 1));
  const ii = c.days[di].items.findIndex(i => i.kind === "lift" && i.muscles.Chest === 1);
  const tight = structuredClone(c); tight.targets.Chest.mrv = Math.ceil(G.weeklySets(c).Chest) + 1;
  const r = G.editProgram(tight, { type: "setSets", day: di, index: ii, sets: 10 });
  assert.ok(G.weeklySets(r.program).Chest <= tight.targets.Chest.mrv);
  assert.match(r.warning, /Capped/);
  const add = G.editProgram(c, { type: "add", day: di, name: "Cable Flyes", sets: 3 });
  assert.equal(add.program.days[di].items.at(-1).name, "Cable Flyes");
  const rm = G.editProgram(c, { type: "remove", day: di, index: ii });
  assert.equal(rm.program.days[di].items.length, c.days[di].items.length - 1);
  const mv = G.editProgram(c, { type: "moveDay", day: 0, to: 2 });
  assert.equal(mv.program.days[2].id, c.days[0].id);
  assert.equal(c.days[0].items.length, G.generateProgram({ ...base, priorities: ["muscle"] }).days[0].items.length, "original untouched");
});

test("mesocycle weeks, schedule export and next-session targets", () => {
  const g = G.generateProgram({ ...base, priorities: ["muscle"] });
  const w1 = G.dayForWeek(g, 0, 1), wl = G.dayForWeek(g, 0, g.meso.loadingWeeks), dl = G.dayForWeek(g, 0, g.meso.totalWeeks);
  const sum = d => d.items.filter(i => i.kind === "lift").reduce((a, i) => a + i.sets, 0);
  assert.ok(sum(wl) >= sum(w1) && sum(dl) < sum(w1));
  assert.ok(w1.week.rir > wl.week.rir && dl.week.rir === 4);
  assert.equal(g.meso.phases.reduce((a, p) => a + p.weeks, 0), g.meso.totalWeeks);
  assert.deepEqual(G.phaseSplit("Muscle", 6).map(p => p.weeks), P.mesoTemplate("Muscle", 6).map(p => p.weeks));
  const sched = G.toSchedule(g);
  assert.equal(sched.length, g.days.length);
  assert.ok(sched.every(s => s.exercises.length && s.plan.length === s.exercises.length && s.dayOfWeek));
  const t0 = 1794830400;
  const history = [{ id: "a", date: t0 - 7 * 86400, exercises: [{ name: "Barbell Bench Press", key: "Barbell Bench Press", sets: [8, 8, 8].map(r => ({ reps: r, weight: 185, completed: true })) }] }];
  const rx = G.nextTargets(g, { name: "Barbell Bench Press", key: "Barbell Bench Press", tracking: "weighted", primaryMuscles: ["chest"], targetSets: 3 }, history, { week: 1, now: t0 });
  assert.ok(rx === null || rx.sets.length >= 1);
});

test("answers normalise and keep the full priority ranking", () => {
  const a = G.normalizeAnswers({ priorities: ["fatloss", "bogus", "fatloss"], age: "200", daysPerWeek: 9, injuries: ["Knee", "Toe"] });
  assert.equal(a.priorities[0], "fatloss");
  assert.equal(a.priorities.length, 7);
  assert.equal(a.age, 100); assert.equal(a.daysPerWeek, 7); assert.deepEqual(a.injuries, ["Knee"]);
  assert.equal(G.experienceFor(0.5), "Beginner"); assert.equal(G.experienceFor(4), "Advanced");
});

test("wrist injury + bodyweight still gets a horizontal push (neutral-wrist push-ups), never a wrist-flagged one", () => {
  for (const age of [25, 62]) {
    const p = G.generateProgram({ priorities: ["mobility", "longevity"], age, injuries: ["Wrist"], equipment: "Bodyweight", daysPerWeek: 3 });
    const v = G.weeklySets(p);
    assert.ok(v.Chest > 0, `chest sets at age ${age}`);
    const lifts = p.days.flatMap(d => d.items.filter(it => it.kind === "lift"));
    assert.ok(lifts.some(it => it.name === G.NEUTRAL_WRIST_PUSH));
    assert.ok(!lifts.some(it => G.injuryFlags(it.name).includes("Wrist")));
    assert.ok(!p.audit.deficiencies.some(d => /Push:pull/.test(d)));
  }
});
