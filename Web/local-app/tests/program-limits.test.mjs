// program-limits.test.mjs — what one day, one lift and one player may be given, whatever answers the builder gets.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";
import * as SP from "../smart-planner.mjs";
import * as GO from "../goals.mjs";
import * as GY from "../gymnastics.mjs";
import * as GP from "../goal-plan.mjs";

// A fixed stream of answer sets from across the whole setup form (same seed, same players, every run).
function players(n, seed) {
  let s = seed >>> 0;
  const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const pick = a => a[Math.floor(rnd() * a.length)], chance = p => rnd() < p;
  const shuffle = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const some = (a, max) => shuffle(a).slice(0, Math.floor(rnd() * (max + 1)));
  const GEAR = [null, null, null, ["dumbbell"], ["band"], ["kettlebell"], ["barbell"], ["barbell", "rack", "bench"], ["dumbbell", "bench"], ["pullupBar"], ["dumbbell", "band", "pullupBar"], ["machine", "cable"], []];
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = { ...PG.defaultAnswers() };
    a.priorities = shuffle(PG.PRIORITY_IDS);
    a.age = pick([13, 14, 16, 17, 18, 22, 30, 39, 40, 47, 55, 62, 70, 80, 95]);
    a.sex = pick(["male", "female", "unspecified"]);
    a.trainingYears = pick([0, 0, 0.5, 1, 2, 3, 5, 8, 20]);
    a.equipment = pick(["Full Gym", "Full Gym", "Home Gym", "Minimal", "Bodyweight"]);
    const gear = pick(GEAR); if (gear) { a.gear = gear.filter(g => PG.GEAR_IDS.includes(g)); a.gearExact = true; }
    a.injuries = chance(0.45) ? some(PG.INJURY_AREAS, chance(0.2) ? 6 : 2) : [];
    a.focusAreas = chance(0.3) ? some(PG.FOCUS_IDS, 3) : [];
    if (chance(0.3)) { a.scheduleMode = "rolling"; a.daysOn = pick([1, 2, 3, 4, 5, 6, 7, 8]); a.daysOff = pick([0, 1, 1, 2, 3]); } else a.daysPerWeek = pick([2, 3, 4, 5, 6, 7]);
    a.sessionsPerDay = pick([1, 1, 2, 2, 3, 4]);
    if (chance(0.6)) a.dailyMinutes = pick([20, 30, 45, 60, 75, 90, 120, 180, 300]);
    else if (chance(0.3)) { a.sessionLengthAuto = false; a.sessionLength = pick([20, 30, 45, 60, 90, 120]); a.dailyMinutes = 0; }
    else a.dailyMinutes = 0;
    a.intensity = pick(["minimum", "light", "balanced", "balanced", "maxTime", "allOut", "maxTraining"]);
    if (chance(0.2)) { a.skills = some(GY.SKILL_IDS, 4); a.skillsAnswered = true; }
    if (chance(0.15)) a.sport = pick(["court", "mat"]);
    const m = rnd();
    if (m < 0.4) { a.priorityMode = "goal"; a.pursuitGoal = { id: pick(GO.PURSUIT_GOALS).id, level: pick(GO.LEVEL_IDS) }; }
    else if (m < 0.6) { a.priorityMode = "custom"; a.styles = some(GP.STYLE_IDS, 3); }
    out.push(a);
  }
  return out;
}
const lifts = days => days.flatMap(d => d.items.filter(it => it.kind === "lift"));
const LOADED = ["barbell", "dumbbell", "kettlebell", "cable", "machine", "landmine"];
const loaded = it => it.gear?.some(g => LOADED.includes(g)) && !it.gear.includes("bodyweight");
const low = it => parseInt(it.reps, 10);
const tell = a => JSON.stringify(Object.fromEntries(Object.entries(a).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(PG.defaultAnswers()[k]))));

test("one day never holds more than its ceiling of sets, lifts or minutes, whatever the answers", () => {
  // The two that used to break it: all the time in the world, "as much as possible", two sessions a day.
  const worst = [
    { ...PG.defaultAnswers(), age: 80, trainingYears: 8, daysPerWeek: 3, dailyMinutes: 300, sessionsPerDay: 2, intensity: "allOut", priorities: ["muscle", "strength", "longevity", "mobility", "fatloss", "conditioning", "sport"] },
    { ...PG.defaultAnswers(), age: 30, trainingYears: 8, daysPerWeek: 2, dailyMinutes: 300, sessionsPerDay: 2, intensity: "allOut", priorities: ["muscle", "strength", "longevity", "mobility", "fatloss", "conditioning", "sport"] },
  ];
  for (const a of [...worst, ...players(260, 7)]) {
    const p = PG.generateProgram(a), lim = PG.dayLimits(p.answers), who = tell(a);
    assert.deepEqual(p.dayLimits, lim);
    for (const group of PG.dayGroups(p.days)) {
      const ls = lifts(group).filter(it => !it.rehab), total = ls.reduce((n, it) => n + it.sets, 0);
      assert.ok(total <= lim.sets, `${total} sets in a day, ceiling ${lim.sets}: ${who}`);
      assert.ok(ls.length <= lim.lifts, `${ls.length} lifts in a day, ceiling ${lim.lifts}: ${who}`);
      assert.ok(PG.minutesOf(group[0]) <= PG.SESSION_MAX_MINUTES + PG.SLACK + 0.5, `main session ${Math.round(PG.minutesOf(group[0]))} min: ${who}`);
    }
    // One lift, in the base week and in every week of the block.
    const top = SP.makeCtx(p.config).liftCeiling;
    for (let w = 0; w <= p.meso.totalWeeks; w++) for (const it of lifts(w ? PG.weekForMeso(p, w) : p.days)) {
      assert.ok(it.sets >= 1 && it.sets <= top, `${it.name} ${it.sets} sets in week ${w}, ceiling ${top}: ${who}`);
    }
    for (const d of p.days) assert.ok(d.kind !== "accessory" || d.items.some(it => it.kind === "lift"), `an accessory session with no lift: ${who}`);
  }
});

test("the ceilings step down for beginners, under 18 and from 40, and step up when the player asks for more", () => {
  const of = (age, trainingYears, intensity) => PG.dayLimits(PG.normalizeAnswers({ ...PG.defaultAnswers(), age, trainingYears, intensity }));
  assert.deepEqual(of(30, 5, "balanced"), { sets: 30, group: 12, lifts: 10 });
  assert.deepEqual(of(30, 5, "maxTime"), { sets: 34, group: 14, lifts: 11 });
  assert.deepEqual(of(30, 5, "allOut"), { sets: 38, group: 14, lifts: 12 });
  assert.ok(of(30, 0, "balanced").sets < of(30, 5, "balanced").sets);
  assert.ok(of(45, 5, "balanced").sets < of(30, 5, "balanced").sets);
  assert.ok(of(62, 5, "allOut").sets < of(45, 5, "allOut").sets);
  assert.equal(of(15, 5, "allOut").sets, of(15, 5, "maxTime").sets, "under 18, all-out builds as fill-my-time");
  assert.equal(SP.makeCtx({ experience: "Advanced", intensity: "allOut", age: 30 }).liftCeiling, 6);
  assert.equal(SP.makeCtx({ experience: "Advanced", intensity: "balanced", age: 30 }).liftCeiling, 5);
  assert.equal(SP.makeCtx({ experience: "Advanced", intensity: "allOut", age: 70 }).liftCeiling, 5);
  assert.equal(SP.makeCtx({ experience: "Beginner", intensity: "allOut", age: 30 }).liftCeiling, 5);
});

test("under 18: no loaded lift under 6 reps (8 under 16), never to failure, and the hardest settings build as fill-my-time", () => {
  assert.equal(PG.ageTier(13).id, "youth"); assert.equal(PG.ageTier(17).id, "youth"); assert.equal(PG.ageTier(18).id, "under40");
  assert.equal(PG.ageTier(15).repFloor, 8); assert.equal(PG.ageTier(16).repFloor, 6);
  for (const intensity of ["allOut", "maxTraining"]) assert.equal(PG.normalizeAnswers({ ...PG.defaultAnswers(), age: 15, intensity }).intensity, "maxTime");
  assert.equal(PG.normalizeAnswers({ ...PG.defaultAnswers(), age: 18, intensity: "allOut" }).intensity, "allOut");
  let seen = 0;
  for (const age of [13, 15, 16, 17]) for (const top of ["strength", "muscle", "sport"]) for (const equipment of ["Full Gym", "Home Gym"]) for (const trainingYears of [0, 3, 8]) for (const intensity of ["balanced", "allOut"]) {
    const p = PG.generateProgram({ ...PG.defaultAnswers(), priorities: [top], age, equipment, trainingYears, intensity, daysPerWeek: 4 });
    const floor = age < 16 ? 8 : 6;
    for (let w = 0; w <= p.meso.totalWeeks; w++) for (const it of lifts(w ? PG.weekForMeso(p, w) : p.days)) {
      if (loaded(it) && Number.isFinite(low(it))) { seen++; assert.ok(low(it) >= floor, `${it.name} ${it.reps} at ${age} (${top}, ${equipment}, ${trainingYears} y)`); }
    }
    assert.ok(p.meso.weeks.every(w => w.rir >= 2), `a week under 2 in reserve at ${age}`);
    assert.ok(p.meso.phases.every(ph => !/single|double|^[1-5]-/.test(ph.repRange + " " + ph.focus)), `a phase promises low reps at ${age}: ${p.meso.phases.map(ph => ph.repRange).join(", ")}`);
  }
  assert.ok(seen > 500);
  // An adult with the same answers still gets the heavy low-rep work.
  const adult = PG.generateProgram({ ...PG.defaultAnswers(), priorities: ["strength"], age: 25, equipment: "Full Gym", trainingYears: 3, daysPerWeek: 4 });
  assert.ok(lifts(adult.days).some(it => low(it) <= 5));
});

test("from 55 every lift stays at 8 reps or more, the wrist-safe push-up included, and no phase promises less", () => {
  for (const age of [55, 70]) for (const equipment of ["Bodyweight", "Full Gym"]) for (const injuries of [[], ["Wrist"]]) for (const top of ["strength", "muscle"]) {
    const p = PG.generateProgram({ ...PG.defaultAnswers(), priorities: [top], age, equipment, injuries, daysPerWeek: 4, trainingYears: 3 });
    for (const it of lifts(p.days)) if (Number.isFinite(low(it)) && !/s$|m$/.test(it.reps)) assert.ok(low(it) >= 8, `${it.name} ${it.reps} at ${age}`);
    assert.ok(p.meso.phases.every(ph => !/single|double|^[1-7]-/.test(ph.repRange + " " + ph.focus)), p.meso.phases.map(ph => ph.repRange).join(", "));
  }
  const wrist = PG.generateProgram({ ...PG.defaultAnswers(), priorities: ["muscle"], age: 62, equipment: "Bodyweight", injuries: ["Wrist"], daysPerWeek: 4 });
  const push = lifts(wrist.days).find(it => it.name === PG.NEUTRAL_WRIST_PUSH);
  assert.ok(push, "the wrist-safe push-up is in the week"); assert.equal(push.reps, "8-15");
});

test("joint-safe building falls back to the gentlest allowed lift before it leaves a muscle with nothing", () => {
  // 62, a barbell, a rack and a bench, a sore abdomen: push-ups and overhead work are out, and the bench press is all that is left for the chest.
  const a = { ...PG.defaultAnswers(), priorities: ["muscle", "fatloss"], age: 62, gear: ["barbell", "rack", "bench"], gearExact: true, injuries: ["Abdomen"], daysPerWeek: 3, trainingYears: 2 };
  const p = PG.generateProgram(a), chest = lifts(p.days).filter(it => (it.muscles.Chest || 0) >= 1);
  assert.ok(chest.length, "the chest is trained");
  for (const it of chest) { assert.ok(low(it) >= 8, `${it.name} ${it.reps}`); assert.ok(!PG.injuryFlags(it.name).includes("Abdomen")); }
  // With a joint-friendly choice on hand, that one is still what gets picked.
  const full = PG.generateProgram({ ...a, gear: [], gearExact: false, equipment: "Full Gym", injuries: [] });
  assert.ok(!lifts(full.days).some(it => it.name === "Barbell Bench Press"));
});

test("a lifting session under half an hour is a warm-up and its lifts: nothing is tacked on, and lifts keep two sets where they can", () => {
  for (const sessionLength of [20, 25]) for (const top of ["strength", "conditioning", "sport"]) {
    const p = PG.generateProgram({ ...PG.defaultAnswers(), priorities: [top], sessionLengthAuto: false, sessionLength, dailyMinutes: 0, sessionsPerDay: 1, daysPerWeek: 4, trainingYears: 3 });
    for (const d of p.days.filter(d => d.kind === "strength")) {
      assert.ok(!d.items.some(it => it.kind === "power" || it.kind === "intervals" || it.kind === "metcon"), `${d.label}: ${d.items.map(it => it.kind).join(",")}`);
      assert.ok(!d.items.some(it => it.kind === "cardio" && !/cool-down/i.test(it.name)), `${d.label} has cardio tacked on`);
    }
  }
  // Half an hour and up keeps its add-ons.
  const longer = PG.generateProgram({ ...PG.defaultAnswers(), priorities: ["sport", "conditioning"], sessionLengthAuto: false, sessionLength: 60, dailyMinutes: 0, sessionsPerDay: 1, daysPerWeek: 4, trainingYears: 3 });
  assert.ok(longer.days.some(d => d.kind === "strength" && d.items.some(it => ["power", "intervals", "metcon", "cardio"].includes(it.kind))));
});

test("no lift is left on a single set when its day and the week have room for a second", () => {
  let programs = 0, lone = 0;
  for (const a of players(260, 11)) {
    const p = PG.generateProgram(a);
    if (p.answers.intensity === "minimum" || p.answers.sessionLength < 45) continue; // single sets by design, or all a short session holds
    programs++;
    const t = p.targets, v = PG.weeklySets(p);
    for (const d of p.days) for (const it of d.items.filter(x => x.kind === "lift" && x.sets === 1 && !x.rehab && !x.essential)) {
      lone++;
      // What is left is the one lift holding a muscle's weekly minimum, or a muscle's second day of the week.
      assert.ok(Object.entries(it.muscles).some(([g, k]) => t[g] && v[g] - k < t[g].lo - 0.01) || !PG.keepsFrequency(p, it) || it.name === PG.NEUTRAL_WRIST_PUSH, `${it.name} on one set in ${d.label}: ${tell(a)}`);
    }
  }
  assert.ok(programs > 100);
  assert.ok(lone <= programs * 0.03, `${lone} lone sets across ${programs} programs`);
  // The case that showed it: 62, five days, 90 minutes, a home gym.
  const p = PG.generateProgram({ priorities: ["muscle", "strength"], age: 62, sex: "male", daysPerWeek: 5, sessionLength: 90, equipment: "Home Gym", trainingYears: 2 });
  assert.deepEqual(lifts(p.days).filter(it => it.sets === 1).map(it => it.name), []);
  assert.ok(PG.weeklySets(p).Hamstrings >= p.targets.Hamstrings.lo - 0.01, "trimming the glutes left the hamstrings their minimum");
});

test("a muscle under its weekly minimum is fitted in before the day's ceiling is spent on a fourth set elsewhere", () => {
  let zero = 0, n = 0;
  for (const age of [16, 25, 45]) for (const d of [3, 4, 5]) for (const equipment of ["Full Gym", "Home Gym", "Minimal"]) for (const intensity of ["light", "balanced", "maxTime"]) for (const trainingYears of [0, 3]) {
    const p = PG.generateProgram({ ...PG.defaultAnswers(), priorities: ["muscle", "strength"], age, daysPerWeek: d, equipment, intensity, trainingYears, dailyMinutes: 0, sessionsPerDay: 1 }); n++;
    const v = { ...PG.weeklySets(p) }; v.Core += PG.coreDrillSets(p);
    for (const g of SP.MUSCLE_GROUPS) if (p.targets[g].lo >= 2 && v[g] <= 0 && PG.trainable(p, g)) zero++;
  }
  assert.equal(zero, 0, `${zero} trainable muscle groups with nothing across ${n} programs`);
});

test("what the week does not cover is said in whole sets, and a muscle nothing can train is explained once", () => {
  for (const a of players(200, 3)) {
    const p = PG.generateProgram(a);
    for (const line of p.audit.deficiencies) {
      assert.ok(!/at least 0(\.\d+)? set/.test(line) && !/\d\.\d+ sets?\.$/.test(line.replace(/^.*Aim for at least /, "")), line);
      assert.ok(!/at least 1 sets|: 1 sets/.test(line), line);
    }
    assert.ok(p.audit.score >= 0 && p.audit.score <= 100 && Number.isFinite(p.audit.score));
  }
  // Elbow hurt and only dumbbells: no chest lift fits, and the week says so instead of asking for sets it cannot have.
  const p = PG.generateProgram({ ...PG.defaultAnswers(), priorities: ["muscle", "strength"], gear: ["dumbbell"], gearExact: true, injuries: ["Elbow"], daysPerWeek: 4, trainingYears: 3 });
  assert.equal(PG.trainable(p, "Chest"), false);
  assert.ok(p.audit.deficiencies.includes("Chest: nothing this week. No lift for it fits your injuries and equipment right now."), p.audit.deficiencies.join(" | "));
  assert.equal(PG.trainable(PG.generateProgram({ ...PG.defaultAnswers(), priorities: ["muscle"] }), "Chest"), true);
});
