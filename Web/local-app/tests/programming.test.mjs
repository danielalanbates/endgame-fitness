// Program generation: SmartPlanner port spot checks, priority weighting, age, sex, injuries, mesocycle, audit.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as SP from "../smart-planner.mjs";
import * as G from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import { schemeText } from "../plan-text.mjs";

const lifts = g => g.days.flatMap(d => d.items.filter(i => i.kind === "lift"));
const liftSets = g => lifts(g).reduce((a, i) => a + i.sets, 0);
const mobMinutes = g => g.days.reduce((a, d) => a + d.items.filter(i => ["mobility", "balance", "stability"].includes(i.kind)).reduce((x, i) => x + i.minutes, 0), 0);
const aerobic = g => g.days.reduce((a, d) => a + d.items.reduce((x, i) => x + (i.aerobic || 0), 0), 0);
const base = { age: 30, sex: "male", trainingYears: 3, daysPerWeek: 4, sessionLength: 60, equipment: "Full Gym", injuries: [] };

test("SmartPlanner port: constants match the Swift source", () => {
  assert.equal(SP.CATALOG.length, 119); // 97 from the Swift source + 9 web-only (equipment gear, gymnastics) + 7 ladder-only rungs (ladders.mjs) + 2 stair calf raises + 2 shrugs + 1 reverse curl + 1 thigh toner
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

test("mesocycle weeks, schedule export and next-session targets", () => {
  const g = G.generateProgram({ ...base, priorities: ["muscle"] });
  const w1 = G.dayForWeek(g, 0, 1), wl = G.dayForWeek(g, 0, g.meso.loadingWeeks), dl = G.dayForWeek(g, 0, g.meso.totalWeeks);
  const sum = d => d.items.filter(i => i.kind === "lift").reduce((a, i) => a + i.sets, 0);
  assert.ok(sum(wl) >= sum(w1) && sum(dl) < sum(w1));
  assert.ok(w1.week.rir > wl.week.rir && dl.week.rir === 4);
  assert.equal(g.meso.phases.reduce((a, p) => a + p.weeks, 0), g.meso.totalWeeks);
  assert.deepEqual(G.phaseSplit("Muscle", 6).map(p => p.weeks), [3, 2, 1]);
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

test("Program tab nudges single-session programs toward the 2-a-day optimal default", async () => {
  const { store } = await import("../core.mjs");
  const L = await import("../local-game.mjs");
  const PM = await import("../program-model.mjs");
  const { programView } = await import("../views-programming.mjs");
  const htmlFor = spd => {
    const pl = L.addPlayer(store, { name: `Nudge${spd}-${Math.floor(Math.random() * 1e9)}` });
    store.currentPlayerId = pl.id;
    PM.buildFromAnswers(L.training(store, pl.id), { ...G.defaultAnswers(), sessionsPerDay: spd, daysPerWeek: 4 });
    return programView(t => t);
  };
  assert.ok(htmlFor(1));
  assert.match(htmlFor(1), /Add a Second Session/);
  assert.doesNotMatch(htmlFor(2), /One session a day/);
});

test("volume calibration: fast responders get more, grinders get less, strangers get population targets", () => {
  const ago = d => new Date(Date.now() - d * 864e5).toISOString();
  const ses = (d, w, r, rir, name = "Barbell Bench Press") => ({ date: ago(d), programName: "Upper", exercises: [{ key: name, name, sets: [{ weight: w, reps: r, rir, completed: true }] }] });
  const rising = [56, 49, 42, 35, 28, 21, 14, 7].map((d, i) => ses(d, 180 + i * 5, 8, 3));
  const cal = G.calibrateGroups(rising);
  assert.equal(cal.Chest.factor, 1.15);
  assert.equal(cal.Quads.factor, 1);
  assert.ok(cal.Chest.trendPct > 0 && cal.Chest.rir === 3);
  const grinding = [56, 49, 42, 35, 28, 21, 14, 7].map((d, i) => ses(d, 200 - i * 2, 8, 0));
  assert.equal(G.calibrateGroups(grinding).Chest.factor, 0.85);
  assert.ok(Object.values(G.calibrateGroups([])).every(c => c.factor === 1));
  assert.ok(Object.values(G.calibrateGroups(rising.slice(0, 2))).every(c => c.factor === 1));
  const base = G.volumeTargets({ ...G.defaultAnswers(), priorities: ["muscle"] });
  const tuned = G.volumeTargets({ ...G.defaultAnswers(), priorities: ["muscle"] }, undefined, { Chest: { factor: 1.15 }, Quads: { factor: 0.85 } });
  assert.ok(tuned.Chest.hi > base.Chest.hi && tuned.Chest.lo >= base.Chest.lo);
  assert.ok(tuned.Quads.hi <= base.Quads.hi);
  assert.equal(tuned.Chest.mrv, base.Chest.mrv);
});

test("ROM screen: restricted areas steer mobility drills, answers round-trip through normalize", () => {
  const ctx = units => SP.makeCtx({ equipment: "Full Gym", injuries: [], romAreas: units });
  const names = c => SP.drills(15, false, false, 0, c, new Set()).map(d => d.name);
  assert.equal(names(ctx([]))[0], "Cat-Cow");
  const shoulder = names(ctx(["shoulder"]));
  assert.equal(shoulder[0], "Shoulder CARs");
  assert.ok(shoulder.indexOf("Thread the Needle") < shoulder.indexOf("Cat-Cow"));
  const ankle = names(ctx(["ankle"]));
  assert.equal(ankle[0], "Deep Squat Hold");
  assert.ok(ankle.indexOf("Ankle Rocks") < ankle.indexOf("Cat-Cow"));
  const n = G.normalizeAnswers({ rom: { shoulder: "fail", hip: "bogus", ankle: "pass", tspine: null }, romAnswered: 1 });
  assert.deepEqual(n.rom, { shoulder: "fail", hip: null, ankle: "pass", tspine: null });
  assert.equal(n.romAnswered, true);
  assert.ok(Object.values(G.normalizeAnswers({}).rom).every(v => v === null));
});

test("peaking: a date in the cycle's final week appends a low-RIR test week", () => {
  const thursdayOfWeekOut = weeksOut => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + weeksOut * 7 + 3);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const base = { ...G.defaultAnswers(), priorities: ["strength"], sessionsPerDay: 1 };
  const plain = G.generateProgram(base);
  const loading = plain.meso.loadingWeeks;
  assert.ok(!plain.meso.weeks.some(w => w.peak));
  const peak = G.generateProgram({ ...base, peakDate: thursdayOfWeekOut(loading + 1) });
  assert.equal(peak.meso.weeks.length, plain.meso.weeks.length + 1);
  const wk = peak.meso.weeks.at(-1);
  assert.ok(wk.peak && wk.rir <= 1 && wk.volumeFactor <= 0.5);
  assert.ok(peak.meso.phases.some(p => p.name === "Peak"));
  const far = G.generateProgram({ ...base, peakDate: thursdayOfWeekOut(loading + 10) });
  assert.equal(far.meso.weeks.length, plain.meso.weeks.length);
  assert.equal(G.normalizeAnswers({ peakDate: "not-a-date" }).peakDate, null);
});

test("zone 2 dose: HR-anchored bands and RPE-driven length", () => {
  const c0 = SP.makeCtx({ equipment: "Full Gym", injuries: [] });
  assert.ok(!/bpm/.test(SP.zone2(20, c0).name));
  const c1 = SP.makeCtx({ equipment: "Full Gym", injuries: [], maxHR: 190 });
  assert.ok(SP.zone2(20, c1).name.includes("114-133 bpm"));
  const ago = d => new Date(Date.now() - d * 864e5).toISOString();
  const z = (d, effort) => ({ date: ago(d), programName: "Zone 2", exercises: [{ kind: "cardio", name: "Zone 2 Cardio (brisk walk or easy jog)", sets: [{ durationSecs: 1200, completed: true }], effort }] });
  const easy = [30, 23, 16, 9, 2].map(d => z(d, 3));
  const adj = G.zone2Adjustment(easy);
  assert.equal(adj.delta, 5); assert.equal(adj.sessions, 5);
  assert.equal(G.zone2Adjustment([30, 23, 16, 9, 2].map(d => z(d, 8))).delta, -5);
  assert.equal(G.zone2Adjustment(easy.slice(0, 2)).delta, 0);
  const withAdj = G.generateProgram({ ...G.defaultAnswers(), priorities: ["conditioning"], sessionsPerDay: 2 }, { zone2: adj });
  const zday = withAdj.days.find(d => d.session && d.kind === "zone2");
  assert.ok(zday && Math.round(G.minutesOf(zday)) === 35);
  assert.equal(G.normalizeAnswers({ maxHR: "190" }).maxHR, 190);
  assert.equal(G.normalizeAnswers({ maxHR: "300" }).maxHR, null);
});

test("sport templates specialize the athleticism work", () => {
  const base = { ...G.defaultAnswers(), priorities: ["sport", "muscle"], sessionsPerDay: 2, daysPerWeek: 4 };
  const finishers = p => p.days.filter(d => !d.session).flatMap(d => d.items).filter(i => i.kind === "power").map(i => i.name);
  const generic = G.generateProgram(base);
  assert.ok(!finishers(generic).some(n => /Repeat Sprints|Grappling/.test(n)));
  const court = G.generateProgram({ ...base, sport: "court" });
  assert.ok(finishers(court).some(n => /Repeat Sprints/.test(n)), "court gets repeat-sprint finishers");
  assert.ok(court.days.some(d => d.session && d.kind === "zone2"), "court keeps a Zone 2 floor");
  const mat = G.generateProgram({ ...base, sport: "mat" });
  assert.ok(finishers(mat).some(n => /Grappling/.test(n)), "mat gets grip/isometric finishers");
  assert.equal(G.normalizeAnswers({ sport: "bogus" }).sport, null);
});

test("metcon notation parses and round-trips through itemLine", () => {
  const cases = [
    ["EMOM 12: Deadlift 5, Push-ups 10", "emom"],
    ["AMRAP 15: Burpees 8, Squats 12", "amrap"],
    ["Tabata: Air Squats", "tabata"],
    ["Chipper: Pushups 20, Bodyweight Squats 30, Mountain Climbers 20", "chipper"],
    ["Lateral Raises Myo 15+2x5", "myo"],
    ["Bench Press Rest-Pause 8", "restpause"],
  ];
  for (const [text, proto] of cases) {
    const p = G.parseTarget ? G.parseTarget(text) : null;
    assert.ok(p && p.protocol === proto, `${text} parses as ${proto}`);
  }
  const em = G.metconItem("emom", { minutes: 12, seed: 1 });
  assert.equal(em.protocol, "emom"); assert.equal(em.rounds, 12); assert.equal(em.sets.length, undefined);
  const back = G.parseTarget(em.name);
  assert.equal(back.protocol, "emom"); assert.equal(back.rounds, 12); assert.equal(back.movements.length, 2);
  const tb = G.metconItem("tabata", {});
  assert.equal(tb.rounds, 8); assert.equal(G.parseTarget(tb.name).protocol, "tabata");
  const am = G.metconItem("amrap", { minutes: 15, seed: 2 });
  assert.ok(am.minutes >= 8 && am.movements.length === 3);
  const ch = G.metconItem("chipper", { minutes: 20, seed: 1 });
  assert.equal(ch.protocol, "chipper");
  assert.ok(ch.movements.length >= 3, "chipper has multiple movements");
  assert.ok(ch.minutes >= 8 && ch.minutes <= 30, "chipper estimates a sane time box");
  assert.ok(ch.sets === ch.movements.length, "one set per movement");
  const chBack = G.parseTarget(ch.name);
  assert.equal(chBack.protocol, "chipper");
  assert.equal(chBack.movements.length, ch.movements.length);
  assert.match(schemeText(chBack), /Chipper \d+ moves/);
  assert.equal(schemeText(G.parseTarget("EMOM 12: Deadlift 5, Push-ups 10")), "EMOM 12");
});

test("style scoring follows the user's desires, not a fixed hierarchy", () => {
  const wMuscle = G.priorityWeights(["muscle", "strength", "longevity", "mobility", "fatloss", "conditioning", "sport"]);
  const wCond = G.priorityWeights(["conditioning", "fatloss", "longevity", "mobility", "sport", "muscle", "strength"]);
  assert.ok(G.styleScore("metcon", wCond) > G.styleScore("zone2", wCond), "conditioning-first favors metcon over zone 2");
  assert.ok(G.styleScore("zone2", wMuscle) > G.styleScore("metcon", wMuscle), "muscle-first keeps zone 2 over metcon");
  assert.ok(G.styleScore("hypertrophy", wMuscle) >= G.styleScore("strength", wMuscle), "muscle-first favors hypertrophy style");
});

test("conditioning-first programs get metcon finishers and a metcon main; muscle-first keeps classics", () => {
  const base = { age: 30, sex: "male", trainingYears: 3, daysPerWeek: 4, sessionLength: 60, equipment: "Full Gym", injuries: [] };
  const cond = PG_generate({ ...base, priorities: ["conditioning", "fatloss", "longevity", "mobility", "sport", "muscle", "strength"] });
  function PG_generate(a) { return G.generateProgram(a); }
  const kinds = cond.days.flatMap(d => d.items.map(i => i.kind));
  assert.ok(kinds.includes("metcon"), "conditioning-first gets metcon work");
  assert.ok(cond.days.some(d => !d.session && d.items.some(i => i.kind === "metcon") && /Metcon/.test(d.label)), "a cardio main becomes a metcon session");
  const musc = PG_generate({ ...base, priorities: ["muscle", "strength", "longevity", "mobility", "fatloss", "conditioning", "sport"] });
  assert.ok(!musc.days.flatMap(d => d.items).some(i => i.kind === "metcon"), "muscle-first keeps classic finishers");
  assert.ok(musc.days.some(d => !d.session && d.items.some(i => i.protocol === "myo" || (typeof i.superset === "string"))), "muscle-first gets intensifiers or giant sets");
});

test("metcon respects injuries: flagged moves are filtered, with fallback when nothing fits", () => {
  assert.ok(G.injuryFlags("Pushups").includes("Wrist"), "push-ups load the wrist");
  assert.ok(G.injuryFlags("Bodyweight Walking Lunge").includes("Knee"), "lunges load the knee");
  const it = G.metconItem("amrap", { minutes: 12, injuries: ["Wrist", "Knee"] });
  for (const m of it.movements) assert.deepEqual(G.injuryFlags(m.name).filter(f => ["Wrist", "Knee"].includes(f)), [], `${m.name} is safe`);
  assert.ok(!it.movements.some(m => m.name === "Pushups" || m.name === "Bodyweight Walking Lunge"), "flagged moves are out");
  const empty = G.metconItem("amrap", { minutes: 12, injuries: ["Shoulder", "Knee", "Low back", "Wrist", "Hip", "Neck", "Elbow"] });
  assert.ok(empty === null || empty.movements.every(m => G.injuryFlags(m.name).filter(f => ["Shoulder", "Knee", "Low back", "Wrist", "Hip", "Neck", "Elbow"].includes(f)).length === 0));
});

test("desire-weighted programming: metcon mains for conditioning-first, myo/rest-pause/giants by top priority", () => {
  const base = { age: 30, sex: "male", trainingYears: 3, daysPerWeek: 4, sessionLength: 60, equipment: "Full Gym", injuries: [] };
  const cond = G.generateProgram({ ...base, priorities: ["conditioning", "fatloss", "longevity", "mobility", "sport", "muscle", "strength"] });
  const metDays = cond.days.filter(d => !d.session && d.items.some(i => i.kind === "metcon"));
  assert.ok(metDays.length >= 1, "conditioning-first gets metcon work");
  assert.ok(metDays.every(d => d.items.some(i => i.kind === "metcon" && i.minutes >= 4)), "metcon blocks are real sessions");
  const musc = G.generateProgram({ ...base, priorities: ["muscle", "strength", "longevity", "mobility", "fatloss", "conditioning", "sport"] });
  assert.ok(musc.days.flatMap(d => d.items).some(i => i.protocol === "myo"), "hypertrophy-first gets myo-reps");
  assert.ok(!musc.days.flatMap(d => d.items).some(i => i.kind === "metcon"), "muscle-first keeps classic finishers");
  const giantGroups = new Map(), roomy = G.generateProgram({ ...base, sessionLength: 75, priorities: ["muscle", "strength", "longevity", "mobility", "fatloss", "conditioning", "sport"] });
  for (const d of roomy.days.filter(x => !x.session)) for (const it of d.items) {
    if (typeof it.superset === "string" && it.superset.startsWith("g")) giantGroups.set(it.superset, (giantGroups.get(it.superset) || 0) + 1);
  }
  assert.ok([...giantGroups.values()].some(n => n >= 3), "muscle-first groups a giant set");
  const str = G.generateProgram({ ...base, priorities: ["strength", "muscle", "longevity", "mobility", "fatloss", "conditioning", "sport"] });
  assert.ok(str.days.flatMap(d => d.items).some(i => i.protocol === "restpause"), "strength-first gets rest-pause");
  // Giant sets show as a group in the day plan.
  const gday = musc.days.findIndex(d => !d.session && d.items.some(i => typeof i.superset === "string" && i.superset.startsWith("g")));
  if (gday >= 0) {
    const plan = PM.dayPlan(musc, gday, 1);
    assert.ok(plan.some(p => p.giant >= 3), "day plan tags the giant set");
  }
  // Metcon mains keep their minutes and stay inside the daily cap.
  for (const d of cond.days.filter(x => !x.session)) assert.ok(PG_minutes(d) <= 90, `${d.label} fits the session`);
  function PG_minutes(dd) { return G.minutesOf(dd); }
});

test("chipper notation parses, emits, and round-trips", () => {
  const G_parse = G.parseTarget || (m => m);
  const p = G_parse("Chipper: Pushups 20, Bodyweight Squats 30, Mountain Climbers 20");
  assert.equal(p.protocol, "chipper");
  assert.equal(p.movements.length, 3);
  assert.equal(p.movements[0].name, "Pushups");
  assert.equal(p.movements[0].reps, 20);
  assert.ok(p.minutes >= 5 && p.minutes <= 30, `minutes estimate ${p.minutes} sane`);
  const it = G.metconItem("chipper", { minutes: 20, seed: 1 });
  assert.equal(it.kind, "metcon");
  assert.ok(it.movements.length >= 3);
  assert.ok(it.minutes >= 8 && it.minutes <= 30);
  const back = G_parse(it.name);
  assert.equal(back.protocol, "chipper");
  assert.equal(back.movements.length, it.movements.length);
});

test("chipper flavor follows fat-loss desire with room, and respects injuries", () => {
  const fatloss = { priorities: ["fatloss", "conditioning", "longevity", "strength", "muscle", "mobility", "sport"] };
  const cond = { priorities: ["conditioning", "fatloss", "longevity", "mobility", "sport", "strength", "muscle"] };
  assert.equal(G.metconFlavor(fatloss, 20), "chipper");
  assert.equal(G.metconFlavor(fatloss, 12), "amrap");
  assert.equal(G.metconFlavor(cond, 20), "emom");
  const it = G.metconItem("chipper", { minutes: 20, seed: 1, injuries: ["Knee"] });
  assert.ok(it.movements.every(m => G.injuryFlags(m.name).every(f => f !== "Knee")), "no knee-loading moves");
  assert.ok(it.movements.length >= 2);
  const empty = G.metconItem("chipper", { minutes: 20, injuries: ["Shoulder", "Knee", "Low back", "Wrist", "Hip", "Neck", "Elbow"] });
  assert.ok(empty === null || empty.movements.every(m => G.injuryFlags(m.name).filter(f => ["Shoulder", "Knee", "Low back", "Wrist", "Hip", "Neck", "Elbow"].includes(f)).length === 0));
});

test("fat-loss-first programs earn chippers; muscle-first programs stay classic", () => {
  const base = { age: 30, sex: "male", trainingYears: 3, daysPerWeek: 4, sessionLength: 60, equipment: "Full Gym", injuries: [] };
  const fat = G.generateProgram({ ...base, priorities: ["fatloss", "conditioning", "longevity", "mobility", "sport", "muscle", "strength"], sessionsPerDay: 2 });
  const chippers = fat.days.flatMap(d => d.items).filter(i => i.protocol === "chipper");
  assert.ok(chippers.length >= 1, "fat-loss-first gets at least one chipper");
  for (const c of chippers) {
    assert.ok(c.movements.length >= 2, "chipper has multiple movements");
    assert.ok((c.minutes || 0) >= 8, "chipper has a real time box");
    const back = G.parseTarget(G.itemLine(c));
    assert.equal(back.protocol, "chipper", "chipper round-trips through item text");
  }
  const musc = G.generateProgram({ ...base, priorities: ["muscle", "strength", "longevity", "mobility", "fatloss", "conditioning", "sport"], sessionsPerDay: 2 });
  assert.ok(!musc.days.flatMap(d => d.items).some(i => i.kind === "metcon"), "muscle-first has no metcon at all");
});

test("chipper flavor follows fat-loss desire with room; conditioning stays EMOM", () => {
  const fatloss = { priorities: ["fatloss", "conditioning", "longevity", "mobility", "sport", "muscle", "strength"] };
  const cond = { priorities: ["conditioning", "fatloss", "longevity", "mobility", "sport", "muscle", "strength"] };
  assert.equal(G.metconFlavor(fatloss, 20), "chipper");
  assert.equal(G.metconFlavor(fatloss, 12), "amrap");
  assert.equal(G.metconFlavor(cond, 20), "emom");
  assert.equal(G.metconFlavor(cond, 10), "emom");
  const w = G.priorityWeights(["fatloss", "conditioning", "longevity", "mobility", "sport", "muscle", "strength"]);
  assert.equal(G.pickFinisher({ priorities: ["fatloss", "conditioning", "longevity", "mobility", "sport", "muscle", "strength"] }, w, 20), "chipper");
  assert.equal(G.pickFinisher({ priorities: ["fatloss", "conditioning", "longevity", "mobility", "sport", "muscle", "strength"] }, w, 10), "amrap");
});

test("fat-loss-first programs earn chippers; conditioning-first keeps EMOM", () => {
  const base = { age: 30, sex: "male", trainingYears: 3, daysPerWeek: 4, sessionLength: 60, equipment: "Full Gym", injuries: [] };
  const fat = G.generateProgram({ ...base, priorities: ["fatloss", "conditioning", "longevity", "mobility", "sport", "muscle", "strength"], sessionsPerDay: 2 });
  const chips = fat.days.flatMap(d => d.items).filter(i => i.protocol === "chipper");
  assert.ok(chips.length >= 1, "fat-loss-first gets at least one chipper");
  assert.ok(chips.every(c => c.movements.length >= 3), "chippers are multi-movement circuits");
  const cond = G.generateProgram({ ...base, priorities: ["conditioning", "fatloss", "longevity", "mobility", "sport", "muscle", "strength"], sessionsPerDay: 2 });
  assert.ok(cond.days.flatMap(d => d.items).some(i => i.protocol === "emom"), "conditioning-first keeps EMOM");
  assert.ok(!cond.days.flatMap(d => d.items).some(i => i.protocol === "chipper"), "conditioning-first does not chip");
});

test("the whole ranking shapes the program, not just the top three", () => {
  // Conditioning ranked 4th still earns a finisher on lifting days.
  const p = G.generateProgram({ ...base, priorities: ["muscle", "strength", "longevity", "conditioning", "mobility", "fatloss", "sport"] });
  const strengthDays = p.days.filter(d => d.items.some(i => i.kind === "lift"));
  assert.ok(strengthDays.length > 0, "muscle-first weeks lift");
  assert.ok(strengthDays.some(d => d.items.some(i => ["cardio", "intervals", "metcon"].includes(i.kind))), "rank-4 conditioning puts a finisher on a lifting day");
  // Joint care stays a top-3 safety lever: longevity ranked 3rd switches it on, ranked 4th does not
  // (tighter repeat limits cost audit points on tight weeks). Rank 4+ longevity still shapes volume, mix and audit flags.
  const third = G.generateProgram({ ...base, priorities: ["muscle", "strength", "longevity", "mobility", "fatloss", "conditioning", "sport"] });
  assert.equal(third.config.jointCare, true);
  const fourth = G.generateProgram({ ...base, priorities: ["muscle", "strength", "mobility", "longevity", "fatloss", "conditioning", "sport"] });
  assert.equal(fourth.config.jointCare, false);
});

test("intensity apportionment stays top-weighted to protect rep-scheme stability", () => {
  const order = ["muscle", "strength", "longevity", "conditioning", "mobility", "fatloss", "sport"];
  const mix = G.intensityMix(G.priorityWeights(order), 5, order);
  assert.equal(mix.length, 5);
  assert.ok(!mix.includes("endurance"), "rank-4 goals do not take over the undulation; they shape it through volume, mix, blocks and audit");
});

test("days on, days off: up to eight days on, and no days off is a choice", () => {
  const n = a => G.normalizeAnswers({ ...a, scheduleMode: "rolling" });
  assert.equal(n({ daysOn: 7, daysOff: 0 }).daysOff, 0, "no days off is kept");
  assert.equal(n({ daysOn: 7, daysOff: "0" }).daysOff, 0, "also as the form sends it");
  assert.equal(n({ daysOn: 8, daysOff: 1 }).daysOn, 8);
  assert.equal(n({ daysOn: 30, daysOff: 9 }).daysOn, G.MAX_DAYS_ON);
  assert.equal(n({ daysOn: 30, daysOff: 9 }).daysOff, G.MAX_DAYS_OFF);
  assert.equal(n({ daysOn: 3 }).daysOff, 1, "unanswered is one day off");
  assert.equal(G.lapShare(n({ daysOn: 7, daysOff: 0 })), 1, "seven on with none off is a seven-day lap");
  assert.equal(G.lapShare(n({ daysOn: 3, daysOff: 0 })), 3 / 7);
  for (const [on, off] of [[3, 0], [6, 0], [7, 0], [7, 1], [8, 1]]) {
    const a = n({ ...G.defaultAnswers(), priorityMode: "custom", priorities: ["muscle", "strength"], daysOn: on, daysOff: off, trainingYears: 5 }), p = G.generateProgram(a);
    const mains = p.days.filter(d => !d.session || d.session === 1);
    assert.equal(mains.length, on, `${on} on / ${off} off builds ${on} days`);
    assert.ok(p.days.every(d => d.items.length > 0), "every day has work");
    if (off === 0 && on >= 5) assert.ok(mains.some(d => /Zone 2|Recovery|Mobility/.test(d.label)), `${on} on / 0 off has an easy day inside the cycle (${mains.map(d => d.label).join(", ")})`);
  }
});
