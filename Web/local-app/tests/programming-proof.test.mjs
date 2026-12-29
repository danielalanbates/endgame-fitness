// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// The program generator, held to what a coach would check by eye across many kinds of player: the gear is really there, a hard week is
// really harder and a light one lighter, nothing is listed twice, and doing every set as written moves the loads up at a sane pace.
import test from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as SP from "../smart-planner.mjs";

const ALL = ["muscle", "strength", "longevity", "fatloss", "conditioning", "sport", "mobility"];
const rank = first => [first, ...ALL.filter(x => x !== first)];
const answers = o => ({ ...PG.defaultAnswers(), age: 30, sex: "male", trainingYears: 3, daysPerWeek: 4, equipment: "Full Gym", ...o });
const lifts = d => d.items.filter(i => i.kind === "lift"), sets = p => p.days.reduce((n, d) => n + lifts(d).reduce((x, i) => x + i.sets, 0), 0);
const PEOPLE = [];
for (const first of ALL) for (const [daysPerWeek, sessionsPerDay, dailyMinutes, trainingYears, age, equipment, intensity, injuries] of [
  [2, 1, 60, 3, 30, "Full Gym", "minimum", []], [3, 2, 0, 0.3, 45, "Home Gym", "balanced", []], [4, 1, 45, 1.5, 62, "Minimal", "balanced", ["Low back"]],
  [5, 2, 90, 6, 28, "Full Gym", "maxTraining", []], [6, 3, 120, 4, 38, "Full Gym", "allOut", ["Shoulder"]], ["2on1off", 2, 90, 3, 25, "Bodyweight", "balanced", ["Knee"]],
  [4, 2, 75, 3, 33, "Home Gym", "allOut", ["Neck"]],
]) PEOPLE.push(answers({ priorities: rank(first), daysPerWeek, sessionsPerDay, dailyMinutes, trainingYears, age, equipment, intensity, injuries }));
const PROGRAMS = PEOPLE.map(a => PG.generateProgram(a));
const label = (p, d) => `${p.answers.priorities[0]} ${p.answers.daysPerWeek}d ${p.answers.equipment} / ${d.label}`;

test("a list of gear with no bench, rack or bar never gets a lift that needs one", () => {
  for (const gear of [["dumbbell"], ["bandHandle", "bandLoop"], ["barbell"], ["dumbbell", "bandHandle", "bandLoop", "kettlebell"]]) for (const first of ["muscle", "strength", "longevity"]) {
    const p = PG.generateProgram(answers({ priorities: rank(first), gear, gearExact: true }));
    for (const d of p.days) for (const it of lifts(d)) {
      const m = SP.CATALOG.find(x => x.name === it.name);
      assert.ok(m && SP.usableGear(m, [...gear, "bodyweight"]).length, `${it.name} with only ${gear.join(", ")}`);
    }
  }
});

test("a warm-up builds up to a lift the session has, and no drill or cardio block is listed twice", () => {
  for (const p of PROGRAMS) for (const d of p.days) {
    const names = lifts(d).map(i => i.name), other = d.items.filter(i => i.kind !== "lift" && i.kind !== "power").map(i => i.name);
    for (const n of other) { const m = /(?:Ramp-up Sets for|Practice Set of) (.+?)(?: \(.*)?$/.exec(n); if (m) assert.ok(names.includes(m[1]), `${label(p, d)}: ${n}`); }
    assert.equal(new Set(other).size, other.length, `${label(p, d)}: ${other.filter((n, i) => other.indexOf(n) !== i)}`);
  }
});

test("big lifts come before small ones, and core work comes last", () => {
  const at = i => (["core", "carry"].includes(i.pattern) ? 2 : SP.isCompound(i.pattern) ? 0 : 1);
  for (const p of PROGRAMS) for (const d of p.days) {
    const order = lifts(d).filter(i => !i.superset).map(at);
    assert.deepEqual(order, [...order].sort((a, b) => a - b), label(p, d));
  }
});

test("no week of any block goes over what a muscle recovers from", () => {
  for (const p of PROGRAMS) for (let w = 1; w <= p.meso.totalWeeks; w++) {
    const v = PG.weeklySets({ days: PG.weekForMeso(p, w) });
    for (const g of SP.MUSCLE_GROUPS) assert.ok(v[g] <= p.targets[g].mrv + 0.01, `${p.answers.priorities[0]} ${p.answers.daysPerWeek}d week ${w}: ${g} ${v[g]} of ${p.targets[g].mrv}`);
  }
});

test("asking for all the training you can do gets clearly more of it; inside a time limit, all-out means harder sets, not more", () => {
  for (const first of ["muscle", "strength"]) for (const daysPerWeek of [4, 5, 6]) {
    const make = (intensity, dailyMinutes) => PG.generateProgram(answers({ priorities: rank(first), daysPerWeek, dailyMinutes, intensity })), of = (i, m) => sets(make(i, m)), plain = of("balanced", 0), rir = p => p.meso.weeks.filter(w => !w.deload).reduce((n, w) => n + w.rir, 0);
    assert.ok(of("maxTraining", 0) >= plain * 1.3, `${first} ${daysPerWeek}d: max time ${of("maxTraining", 0)} against ${plain}`);
    assert.ok(of("allOut", 0) >= plain * 1.3, `${first} ${daysPerWeek}d: all-out ${of("allOut", 0)} against ${plain}`);
    assert.ok(of("allOut", 60) >= of("balanced", 60) * 0.9, `${first} ${daysPerWeek}d in an hour: all-out ${of("allOut", 60)} against ${of("balanced", 60)}`);
    assert.ok(rir(make("allOut", 60)) < rir(make("balanced", 60)), "all-out leaves fewer reps in reserve");
  }
});

test("a lifting day always has lifts in it", () => {
  for (const p of PROGRAMS) for (const d of p.days) if (!d.session && /Strength|Hypertrophy|Heavy/.test(d.label)) assert.ok(lifts(d).length > 0, label(p, d));
});

/** One lift, done exactly as written every time, over `n` sessions. */
function replay(ex, n, { years = 1.5, every = 3.5, plan = null } = {}) {
  const t0 = new Date(2026, 0, 5, 12).getTime(), program = PG.generateProgram(answers({ trainingYears: years })), total = program.meso.totalWeeks, sessions = [], out = [];
  for (let i = 0; i < n; i++) {
    const now = t0 + i * every * 864e5, week = Math.floor((now - t0) / (7 * 864e5)) % total + 1, deload = !!program.meso.weeks[week - 1].deload;
    const e = { key: ex.name, baseName: ex.name, tracking: "weighted", kind: "lift", targetSets: 3, baseSets: 3, targetRir: 2, ...ex };
    const rx = PM.prescribeSets(e, program, { week, rir: 2, deload }, { sessions, profile: { initialWeight: 180, sex: "male" }, unit: "lb", now, implement: ex.implement });
    out.push({ weight: rx.sets[0].weight, reps: rx.sets[0].reps, deload });
    sessions.push({ id: "s" + i, date: new Date(now).toISOString(), deload, exercises: [{ ...e, plannedSets: rx.sets.length, sets: rx.sets.map(s => ({ ...s, rir: 2, completed: true })) }] });
  }
  return out;
}
test("doing every set as written for five months moves a lift up, block after block, and never walks it down", () => {
  for (const [name, implement, lo, hi] of [["Barbell Bench Press", "barbell", 6, 10], ["Dumbbell Curls", "dumbbell", 10, 15], ["Back Squats", "barbell", 5, 8]]) for (const years of [0.5, 1.5]) {
    const run = replay({ name, implement, targetRepMin: lo, targetRepMax: hi }, 44, { years }).filter(x => !x.deload);
    let peak = 0;
    for (const x of run) { assert.ok(x.weight >= peak * 0.89, `${name}, ${years} years: ${x.weight} after ${peak}`); peak = Math.max(peak, x.weight); }
    assert.ok(run.at(-1).weight > run[0].weight, `${name}, ${years} years: ${run[0].weight} to ${run.at(-1).weight}`);
  }
});
test("short-rest sets add reps before weight, so a small lift does not gain 5 lb every session", () => {
  const run = replay({ name: "Cable Lateral Raises", implement: "cable", protocol: "myo", activation: 12, targetRepMax: 12, targetSets: 4 }, 12).filter(x => !x.deload);
  assert.ok(run.at(-1).weight > run[0].weight, "it still climbs");
  for (let i = 1; i < run.length; i++) assert.ok(run[i].weight === run[i - 1].weight || run[i - 1].reps >= 15 || run[i].weight < run[i - 1].weight, `${run[i - 1].reps}x${run[i - 1].weight} to ${run[i].reps}x${run[i].weight}`);
  assert.ok(run.at(-1).weight <= run[0].weight + 20, `${run[0].weight} to ${run.at(-1).weight} in six weeks`);
});

test("a lighter week says how it is lighter", () => {
  for (const p of PROGRAMS) p.meso.weeks.forEach((w, k) => {
    if (!w.deload) return;
    const total = days => days.reduce((n, d) => n + lifts(d).reduce((x, i) => x + i.sets, 0), 0), now = total(PG.weekForMeso(p, k + 1)), base = total(PG.weekForMeso(p, 1)), text = JSON.stringify(w);
    if (base > 6 && now > base * 0.8) assert.doesNotMatch(text, /half the sets|fewer sets/i, `${label(p, p.days[0])}: ${now} of ${base} sets, ${text.slice(0, 160)}`);
  });
});

test("age moves on a year at a time, and an edit starts the clock again", () => {
  const t = { profile: { age: 34 }, programming: { age: 34 } };
  assert.equal(PM.keepAge(t, "2026-12-21"), true); assert.equal(t.profile.age, 34);
  assert.equal(PM.keepAge(t, "2027-12-20"), false, "a day short of a year");
  assert.equal(PM.keepAge(t, "2027-12-21"), true); assert.deepEqual([t.profile.age, t.programming.age], [35, 35]);
  assert.equal(PM.keepAge(t, "2027-12-22"), false, "once");
  assert.equal(PM.keepAge(t, "2030-12-25"), true); assert.equal(t.profile.age, 38, "three years away");
  t.programming.age = 41; assert.equal(PM.keepAge(t, "2031-01-05"), true); assert.deepEqual([t.profile.age, t.profile.ageAsOf.date], [41, "2031-01-05"], "typed on the Program page");
  t.profile.age = t.programming.age = 29; PM.keepAge(t, "2031-02-01"); assert.deepEqual(t.profile.ageAsOf, { age: 29, date: "2031-02-01" }, "typed in the goal check");
  assert.equal(PM.keepAge({ profile: { age: 30, assumed: ["age"] } }, "2031-02-01"), false, "a guess from a skipped setup is not an age");
});
