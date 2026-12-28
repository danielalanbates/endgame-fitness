// goals.test.mjs — pursuit goals: catalog, derivation, marathon math, assessment gaps,
// missing data, milestones, switch/clear, mesocycle week kept on goal pick.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as GL from "../goals.mjs";
import * as G from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import { e1RM } from "../smart-coach.mjs";

const NOW = 1_800_000_000_000; // fixed "now" (unix ms)
const DAY = 864e5;
const liftSet = (weight, reps) => ({ weight, reps, completed: true });
const liftEx = (name, sets) => ({ name, kind: "lift", sets });
const cardioEx = (name, minutes) => ({ name, kind: "cardio", minutes, sets: [] });
const metconEx = name => ({ name, kind: "metcon", minutes: 10, sets: [{ reps: 10, completed: true }] });
const session = (daysAgo, exercises) => ({ date: new Date(NOW - daysAgo * DAY).toISOString(), exercises });
const base = { age: 30, sex: "male", trainingYears: 3, daysPerWeek: 4, sessionLength: 60, equipment: "Full Gym", injuries: [] };
const profile = { bodyWeight: 180, benchPress5RM: 225, squat5RM: 275, deadlift5RM: 315 };

test("tree: categories → branches → goals, unique ids, every goal has four-level benchmarks and a direction", () => {
  const ids = new Set();
  const walk = list => { for (const n of list) { assert.ok(!ids.has(n.id), `duplicate ${n.id}`); ids.add(n.id); assert.ok(n.name && n.icon && n.blurb.length > 20, n.id); if (n.children) { assert.ok(n.children.length >= 2, n.id); walk(n.children); } } };
  walk(GL.GOAL_TREE);
  assert.ok(GL.PURSUIT_GOALS.length >= 60, "broad coverage");
  assert.deepEqual(GL.LEVELS.map(l => l.id), ["beginner", "intermediate", "advanced", "competitor"]);
  const top = Object.fromEntries(GL.GOAL_TREE.map(n => [n.id, n]));
  for (const c of ["running", "strength", "physique", "bodycomp", "functional", "endurance", "combat", "sports", "outdoors", "mobility", "health", "tactical"]) assert.ok(top[c], c);
  // Running splits into distance and short-track running, each with several goals.
  assert.deepEqual(top.running.children.map(n => n.id).slice(0, 2), ["distance", "short-track"]);
  assert.ok(GL.goalById("marathon") && GL.goalById("run-5k") && GL.goalById("sprints") && GL.goalById("hyrox"));
  assert.deepEqual(GL.pathTo("marathon").map(n => n.id), ["running", "distance", "marathon"]);
  assert.equal(GL.goalById("running"), null, "a branch is not a goal");
  assert.equal(GL.goalById("nope"), null);
  assert.ok(GL.goalCount("running") >= 10);
  for (const g of GL.PURSUIT_GOALS) {
    assert.ok(g.priorities.length >= 2 && g.priorities.every(p => G.PRIORITY_IDS.includes(p)), g.id);
    for (const level of GL.LEVEL_IDS) assert.ok(GL.benchmarksFor(g.id, level).filter(b => !b.informational).length >= 2, `${g.id} ${level}`);
  }
});

test("levels: every table has four values that never decrease, and higher levels demand at least as much", () => {
  for (const g of GL.PURSUIT_GOALS) for (const b of g.benchmarks) {
    const tables = b.rel ? b.rel : b.sexBy ? b.sexBy : [b.by];
    for (const t of tables) {
      assert.equal(t.length, 4, `${g.id}/${b.key}`);
      for (let i = 1; i < 4; i++) assert.ok(t[i] >= t[i - 1], `${g.id}/${b.key} drops at level ${i}`);
    }
    assert.ok(b.from === undefined || (b.from >= 0 && b.from <= 3), `${g.id}/${b.key} from`);
  }
  const ctx = { bw: 180, sex: "male" };
  const sq = level => GL.benchmarksFor("general-strength", level).find(b => b.key === "squat").target(ctx);
  assert.equal(sq("beginner"), 135); assert.equal(sq("intermediate"), 225); assert.equal(sq("advanced"), 315); assert.equal(sq("competitor"), 405);
  // Advanced skills only appear at the levels that can reach them.
  const keys = level => GL.benchmarksFor("calisthenics", level).map(b => b.key);
  assert.ok(!keys("beginner").includes("muscleup") && keys("advanced").includes("muscleup") && keys("competitor").includes("planche"));
  assert.ok(!GL.benchmarksFor("crossfit", "beginner").some(b => b.key === "cleanjerk"));
});

test("normalizePursuitGoal: bad ids, levels and times are dropped, good ones kept", () => {
  assert.equal(GL.normalizePursuitGoal(null), null);
  assert.equal(GL.normalizePursuitGoal({ id: "nope", level: "beginner" }), null);
  assert.equal(GL.normalizePursuitGoal({ id: "running", level: "beginner" }), null, "a branch can't be a goal");
  assert.equal(GL.normalizePursuitGoal({ id: "run-5k" }), null, "level is required");
  assert.equal(GL.normalizePursuitGoal({ id: "run-5k", level: "pro" }), null);
  // A valid level wins over the old-id mapping: `marathon` was a pre-tree id and is a goal now.
  assert.deepEqual(GL.normalizePursuitGoal({ id: "marathon", level: "competitor" }), { id: "marathon", level: "competitor" });
  assert.deepEqual(GL.normalizePursuitGoal({ id: "marathon", level: "beginner" }), { id: "marathon", level: "beginner" });
  assert.deepEqual(GL.normalizePursuitGoal({ id: "crossfit", level: "advanced", goalTimeSecs: 12600 }), { id: "crossfit", level: "advanced" }, "no race, no time");
  assert.deepEqual(GL.normalizePursuitGoal({ id: "marathon", level: "advanced", goalTimeSecs: 12600 }), { id: "marathon", level: "advanced", goalTimeSecs: 12600 });
  assert.deepEqual(GL.normalizePursuitGoal({ id: "marathon", level: "advanced", goalTimeSecs: 7199 }), { id: "marathon", level: "advanced" }, "out-of-range time dropped, goal kept");
  assert.deepEqual(GL.normalizePursuitGoal({ id: "run-5k", level: "advanced", goalTimeSecs: 1500 }), { id: "run-5k", level: "advanced", goalTimeSecs: 1500 });
  assert.deepEqual(GL.normalizePursuitGoal({ id: "run-5k", level: "advanced", goalTimeSecs: 12600 }), { id: "run-5k", level: "advanced" });
});

test("goals saved before the tree (7.10.0) are read as a tree goal at a level", () => {
  assert.deepEqual(GL.normalizePursuitGoal({ id: "crossfit-games" }), { id: "crossfit", level: "competitor" });
  assert.deepEqual(GL.normalizePursuitGoal({ id: "crossfit-regionals" }), { id: "crossfit", level: "advanced" });
  assert.deepEqual(GL.normalizePursuitGoal({ id: "hyrox-nationals" }), { id: "hyrox", level: "competitor" });
  assert.deepEqual(GL.normalizePursuitGoal({ id: "marathon" }), { id: "marathon", level: "intermediate" });
  assert.deepEqual(GL.normalizePursuitGoal({ id: "marathon-time", marathonTimeSecs: 12600 }), { id: "marathon", level: "advanced", goalTimeSecs: 12600 });
  assert.deepEqual(GL.normalizePursuitGoal({ id: "marathon-time" }), { id: "marathon", level: "advanced" });
  // The old numbers are preserved at the mapped level (CrossFit Games = Competitor, Regionals = Advanced).
  const t = (id, level, key, ctx) => GL.benchmarksFor(id, level).find(b => b.key === key).target(ctx);
  assert.equal(t("crossfit", "competitor", "squat", { bw: 180, sex: "male" }), 360);
  assert.equal(t("crossfit", "advanced", "squat", { bw: 180, sex: "male" }), 305);
  assert.equal(t("hyrox", "competitor", "deadlift", { bw: 180, sex: "male" }), 405);
});

test("marathon math is exact: pace, mileage table, weekly minutes", () => {
  assert.equal(GL.parseGoalTime("3:30:00"), 12600);
  assert.equal(GL.parseGoalTime("3:30"), 12600);
  assert.equal(GL.parseGoalTime("2:00:00"), 7200);
  assert.equal(GL.parseGoalTime("6:00:00"), 21600);
  assert.equal(GL.parseGoalTime("1:30:00"), null);
  assert.equal(GL.parseGoalTime("abc"), null);
  assert.equal(GL.parseGoalTime("3:60:00"), null);
  assert.equal(GL.parseGoalTime("25:00", GL.RACES["5k"]), 1500); // short races read two parts as minutes:seconds
  assert.equal(GL.parseGoalTime("1:45", GL.RACES.half), 6300);   // longer ones as hours:minutes
  assert.equal(GL.parseGoalTime("9:59", GL.RACES["5k"]), null);
  assert.equal(GL.formatGoalTime(1500), "25:00");
  assert.equal(GL.paceFor(1500, GL.RACES["5k"]).perKmText, "5:00/km");
  assert.equal(GL.formatGoalTime(12600), "3:30:00");
  const pace = GL.marathonPace(12600);
  assert.equal(pace.perMileText, "8:01/mi");
  assert.equal(pace.perKmText, "4:59/km");
  assert.ok(Math.abs(pace.perMileSecs - 12600 / 26.21875) < 1e-9);
  assert.ok(Math.abs(pace.perKmSecs - 12600 / 42.195) < 1e-9);
  assert.equal(GL.marathonMileageTarget(10800), 55);
  assert.equal(GL.marathonMileageTarget(12600), 45);
  assert.equal(GL.marathonMileageTarget(14400), 40);
  assert.equal(GL.marathonMileageTarget(16200), 35);
  assert.equal(GL.marathonMileageTarget(18000), 30);
  assert.equal(GL.marathonWeeklyMinutes(12600), 415); // 45 mi × (8:01 + 1:15)/mi, rounded to 5
  assert.equal(GL.marathonWeeklyMinutes(10800), 445); // 55 mi × (6:52 + 1:15)/mi, rounded to 5
});

test("picking a goal steers priorities (top first, the rest keep the player's order)", () => {
  const games = GL.applyGoalToAnswers(base, { id: "crossfit", level: "competitor" });
  assert.deepEqual(games.priorities, ["sport", "strength", "conditioning", "muscle", "longevity", "mobility", "fatloss"]);
  assert.deepEqual(games.pursuitGoal, { id: "crossfit", level: "competitor" });
  const regional = GL.applyGoalToAnswers(base, { id: "crossfit", level: "advanced" });
  assert.deepEqual(regional.priorities.slice(0, 3), ["sport", "strength", "conditioning"]);
  const hyrox = GL.applyGoalToAnswers(base, { id: "hyrox", level: "competitor" });
  assert.deepEqual(hyrox.priorities.slice(0, 3), ["conditioning", "strength", "sport"]);
  const marathon = GL.applyGoalToAnswers(base, { id: "marathon", level: "intermediate" });
  assert.deepEqual(marathon.priorities.slice(0, 3), ["conditioning", "longevity", "strength"]);
  // Nothing else in the answers moves.
  assert.equal(marathon.age, 30); assert.equal(marathon.daysPerWeek, 4); assert.equal(marathon.equipment, "Full Gym");
});

test("each goal derives the expected program direction (template + content)", () => {
  const games = G.generateProgram(GL.applyGoalToAnswers(base, { id: "crossfit", level: "competitor" }));
  assert.equal(games.primaryGoal, "General Fitness");
  assert.equal(games.meso.templateGoal, "Athletic");
  assert.ok(games.days.some(d => d.items.some(i => i.kind === "power")), "sport-first adds a power block");
  const marathon = G.generateProgram(GL.applyGoalToAnswers(base, { id: "marathon", level: "intermediate" }));
  assert.equal(marathon.primaryGoal, "Improve Endurance");
  assert.equal(marathon.meso.templateGoal, "Athletic");
  assert.ok(marathon.days.some(d => d.kind === "zone2" || d.kind === "intervals"), "conditioning-first has cardio days");
  const hyrox = G.generateProgram(GL.applyGoalToAnswers(base, { id: "hyrox", level: "competitor" }));
  assert.equal(hyrox.primaryGoal, "Improve Endurance");
});

test("switching goals re-derives; clearing keeps the ranking and drops the goal", () => {
  const games = GL.applyGoalToAnswers(base, { id: "crossfit", level: "competitor" });
  const marathon = GL.applyGoalToAnswers(games, { id: "marathon", level: "intermediate" });
  assert.deepEqual(marathon.priorities.slice(0, 3), ["conditioning", "longevity", "strength"]);
  assert.deepEqual(marathon.pursuitGoal, { id: "marathon", level: "intermediate" });
  const cleared = GL.applyGoalToAnswers(marathon, null);
  assert.equal(cleared.pursuitGoal, null);
  assert.deepEqual(cleared.priorities, marathon.priorities); // the player's order is never rewritten for them
  const timed = GL.applyGoalToAnswers(base, { id: "marathon", level: "advanced", goalTimeSecs: 12600 });
  assert.deepEqual(timed.pursuitGoal, { id: "marathon", level: "advanced", goalTimeSecs: 12600 });
});

test("assessment: gap math from 5RMs, logged sets, skills and cardio", () => {
  const sessions = [
    session(2, [liftEx("Barbell Back Squats", [liftSet(300, 5)]), liftEx("Pull-ups", [liftSet(0, 12)])]),
    session(5, [cardioEx("Zone 2 Cardio", 45), metconEx("EMOM 10: Pushups, Bodyweight Squats")]),
  ];
  const a = GL.assessGoal("crossfit", { level: "competitor", profile, sessions, answers: { ...base, skills: ["muscleUp"] }, now: NOW });
  const byKey = Object.fromEntries(a.benchmarks.map(b => [b.key, b]));
  assert.equal(byKey.squat.target, 360); // 180 lb × 2.0
  assert.equal(byKey.squat.current, 343.8); // logged 300×5 → e1RM 343.8, beats the 275 5RM seed (315.1)
  assert.equal(byKey.squat.status, "progress");
  assert.equal(byKey.deadlift.current, 360.9); // 315 5RM seed, nothing logged
  assert.equal(byKey.deadlift.target, 450);
  assert.equal(byKey.cleanjerk.status, "unmeasured");
  assert.equal(byKey.cleanjerk.current, null);
  assert.match(byKey.cleanjerk.note, /Not measured yet/);
  assert.equal(byKey.snatch.status, "unmeasured");
  assert.equal(byKey.pullups.current, 12);
  assert.equal(byKey.pullups.status, "progress");
  assert.equal(byKey.muscleup.status, "met");
  assert.equal(byKey.hspu.status, "progress");
  assert.equal(byKey.zone2.current, 45);
  assert.equal(byKey.longest.current, 45);
  assert.equal(byKey.metcon.current, 1);
  assert.equal(a.progress, 0.51); // mean over the 9 measured benchmarks
  assert.equal(a.milestones[0].done, false);
  assert.ok(a.milestones[0].more >= 1 && a.milestones[0].todo.length === a.milestones[0].more);
  assert.match(a.milestones[0].next, /Back squat 1RM/); // the squat is the closest unmet benchmark here, so it leads
});

test("assessment: sex scales strength targets; missing data is unmeasured, not invented", () => {
  const a = GL.assessGoal("crossfit", { level: "competitor", profile: { bodyWeight: 140 }, sessions: [], answers: { ...base, sex: "female" }, now: NOW });
  const byKey = Object.fromEntries(a.benchmarks.map(b => [b.key, b]));
  assert.equal(byKey.squat.target, 225); // 140 lb × 1.6, rounded to 5
  assert.equal(byKey.squat.status, "unmeasured"); // no 5RM, no logged sets: no number is invented
  assert.equal(byKey.deadlift.status, "unmeasured");
  assert.equal(byKey.zone2.current, 0); // no cardio logged this week is a real 0
  assert.equal(byKey.zone2.status, "progress");
  assert.equal(a.progress, 0);
  // A goal-time marathon with no time has no pace/volume targets yet.
  const m = GL.assessGoal("marathon", { level: "advanced", profile, sessions: [], answers: base, now: NOW });
  assert.equal(m.benchmarks.find(b => b.key === "pace").target, null);
  assert.match(m.benchmarks.find(b => b.key === "pace").note, /Enter a goal time/);
  assert.equal(m.benchmarks.find(b => b.key === "weekly").target, 300); // no time yet: the level's own target
  const timed = GL.assessGoal("marathon", { level: "advanced", profile, sessions: [], answers: base, now: NOW, goalTimeSecs: 12600 });
  assert.equal(timed.benchmarks.find(b => b.key === "pace").targetText, "8:01/mi (4:59/km)");
  assert.equal(timed.benchmarks.find(b => b.key === "weekly").target, 415);
});

test("milestones re-measure: a strong athlete has every benchmark met", () => {
  const sessions = [
    session(1, [liftEx("Barbell Back Squats", [liftSet(365, 5)]), liftEx("Deadlifts", [liftSet(500, 1)]),
      liftEx("Clean and Jerk", [liftSet(300, 1)]), liftEx("Power Snatch", [liftSet(225, 1)]),
      liftEx("Pull-ups", [liftSet(0, 22)])]),
    session(3, [cardioEx("Zone 2 Cardio", 120), metconEx("AMRAP 12: Pushups, Bodyweight Squats")]),
    session(5, [cardioEx("Zone 2 Cardio", 80), metconEx("EMOM 10: Pushups, Bodyweight Squats")]),
  ];
  const a = GL.assessGoal("crossfit", { level: "competitor", profile, sessions, answers: { ...base, skills: ["muscleUp", "hspu", "pistol"] }, now: NOW });
  assert.ok(a.benchmarks.every(b => b.status === "met"), a.benchmarks.filter(b => b.status !== "met").map(b => b.key).join(","));
  assert.equal(a.progress, 1);
  assert.ok(a.milestones.every(m => m.done));
  assert.equal(a.milestones[2].name, "Ready to peak");
});

test("goal pick keeps the mesocycle week; a restart does not", () => {
  const t = { sessions: [], programming: { ...base }, prefs: {}, pain: [] };
  PM.buildFromAnswers(t, { ...base }, NOW);
  t.cycleStartDay = PM.weekStart(NOW - 14 * DAY); // two weeks into the cycle
  const before = PM.mesoPosition(t, NOW);
  assert.equal(before.week, 3);
  const goalAnswers = GL.applyGoalToAnswers(t.programming, { id: "crossfit", level: "competitor" });
  PM.buildFromAnswers(t, goalAnswers, NOW, { continueMeso: true });
  const kept = PM.mesoPosition(t, NOW);
  assert.equal(kept.week, 3);
  assert.equal(t.cycleStartDay, PM.weekStart(NOW - 14 * DAY));
  assert.equal(t.customProgram.answers.pursuitGoal.id, "crossfit");
  assert.equal(t.customProgram.answers.pursuitGoal.level, "competitor");
  assert.equal(t.customProgram.primaryGoal, "General Fitness");
  PM.buildFromAnswers(t, goalAnswers, NOW, { continueMeso: false });
  assert.equal(PM.mesoPosition(t, NOW).week, 1);
});

test("a custom program weighs all seven priorities and says so", () => {
  const t = { sessions: [], programming: { ...base }, prefs: {}, pain: [] };
  const prog = PM.buildFromAnswers(t, { ...base, priorityMode: "custom", priorities: [...G.PRIORITY_IDS] }, NOW);
  assert.equal(prog.answers.priorityMode, "custom");
  assert.deepEqual(prog.answers.priorities, G.PRIORITY_IDS);
  const weights = G.priorityWeights(prog.answers.priorities);
  assert.ok(G.PRIORITY_IDS.every(id => weights[id] > 0), "every rank gets weight, not only the top three");
  assert.ok(weights[G.PRIORITY_IDS[0]] > weights[G.PRIORITY_IDS[6]], "most important first");
  const line = PM.explainProgram(prog, profile).find(([k]) => k === "Focus");
  for (const id of G.PRIORITY_IDS) assert.ok(line[1].includes(G.PRIORITIES.find(p => p.id === id).label), `shows ${id}`);
});

test("explainProgram and explainChanges name the pursuit goal", () => {
  const t = { sessions: [], programming: { ...base }, prefs: {}, pain: [] };
  const before = PM.buildFromAnswers(t, { ...base }, NOW);
  const after = PM.buildFromAnswers(t, GL.applyGoalToAnswers(base, { id: "crossfit", level: "competitor" }), NOW, { continueMeso: true });
  const why = PM.explainProgram(after, profile);
  assert.ok(why.some(([k, v]) => k === "Goal" && /CrossFit, Competitor level/.test(v)));
  const changes = PM.explainChanges(before, after);
  assert.ok(changes.some(c => c === "Pursuit goal: none → CrossFit · Competitor."), changes.join(" | "));
  const cleared = PM.buildFromAnswers(t, GL.applyGoalToAnswers(after.answers, null), NOW, { continueMeso: true });
  assert.ok(PM.explainChanges(after, cleared).some(c => /Pursuit goal: CrossFit · Competitor → none/.test(c)));
});

test("level changes the targets and the program direction text", () => {
  const ctx = { profile: { bodyWeight: 180 }, sessions: [], answers: { ...base }, now: NOW };
  const sq = level => GL.assessGoal("general-strength", { level, ...ctx }).benchmarks.find(b => b.key === "squat").target;
  assert.ok(sq("beginner") < sq("intermediate") && sq("intermediate") < sq("advanced") && sq("advanced") < sq("competitor"));
  assert.match(GL.goalDirectionText({ id: "crossfit", level: "advanced" }), /CrossFit, Advanced level\. Regionals \/ Semifinal level numbers\./);
  assert.equal(GL.goalLabel({ id: "run-5k", level: "beginner", goalTimeSecs: 1740 }), "5K · Beginner (29:00)");
  assert.equal(GL.goalLabel(null), "none");
});

test("short races: a 5K goal time gives a pace; no time still gives the level's targets", () => {
  const ctx = { profile: { bodyWeight: 180 }, sessions: [], answers: { ...base }, now: NOW };
  const timed = GL.assessGoal("run-5k", { level: "intermediate", ...ctx, goalTimeSecs: 1500 });
  assert.equal(timed.benchmarks.find(b => b.key === "pace").targetText, "8:03/mi (5:00/km)");
  const open = GL.assessGoal("run-5k", { level: "intermediate", ...ctx });
  assert.equal(open.benchmarks.find(b => b.key === "weekly").target, 100);
  assert.equal(open.benchmarks.find(b => b.key === "pace").target, null);
});

test("pace is shown but never counts: a runner who meets every measurable benchmark is Ready to peak", () => {
  const sessions = [
    session(1, [cardioEx("Zone 2 Run", 150)]), session(2, [cardioEx("Zone 2 Run", 50)]),
    session(3, [liftEx("Barbell Back Squats", [liftSet(250, 5)]), liftEx("Deadlifts", [liftSet(300, 5)])]),
    session(4, [cardioEx("Zone 2 Run", 30)]), session(5, [cardioEx("Zone 2 Run", 30)]), session(6, [cardioEx("Zone 2 Run", 30)]),
  ];
  const a = GL.assessGoal("marathon", { level: "beginner", profile, sessions, answers: { ...base }, now: NOW });
  assert.ok(a.benchmarks.some(b => b.key === "pace" && b.informational));
  assert.ok(!a.scored.some(b => b.key === "pace"));
  assert.ok(a.scored.every(b => b.status === "met"), a.scored.filter(b => b.status !== "met").map(b => b.key).join(","));
  assert.ok(a.milestones.every(m => m.done));
});

test("training days and mobility sessions are measured from logged sessions", () => {
  const mobEx = name => ({ name, kind: "mobility", sets: [], minutes: 15 });
  const sessions = [session(0, [liftEx("Deadlifts", [liftSet(200, 5)])]), session(0, [cardioEx("Zone 2 Cardio", 30)]), session(2, [mobEx("Hip mobility flow")]), session(3, [mobEx("Yoga flow")]), session(20, [mobEx("Old yoga")])];
  const a = GL.assessGoal("general-mobility", { level: "beginner", profile, sessions, answers: { ...base }, now: NOW });
  const by = Object.fromEntries(a.benchmarks.map(b => [b.key, b]));
  assert.equal(by.mobility.current, 2); // last 7 days only
  assert.equal(by.mobility.target, 2); assert.equal(by.mobility.status, "met");
  assert.equal(by.days.current, 3); // today (two sessions), 2 and 3 days ago
  const f = GL.assessGoal("fat-loss", { level: "beginner", profile, sessions, answers: { ...base }, now: NOW });
  assert.equal(f.benchmarks.find(b => b.key === "days").current, 3);
});

test("a goal's program direction works for every goal and level", () => {
  for (const g of GL.PURSUIT_GOALS) {
    const a = GL.applyGoalToAnswers(base, { id: g.id, level: "advanced" });
    assert.deepEqual(a.pursuitGoal, { id: g.id, level: "advanced" }, g.id);
    assert.deepEqual(a.priorities.slice(0, g.priorities.length), g.priorities, g.id);
    assert.equal(new Set(a.priorities).size, G.PRIORITY_IDS.length, g.id);
  }
  const prog = G.generateProgram(GL.applyGoalToAnswers(base, { id: "powerlifting", level: "competitor" }));
  assert.ok(prog.days.length > 0);
});

// ---------- Goal first: what a goal needs, and what's still missing ----------
test("goalNeeds: only the lifts with a profile 5RM field and the skills a goal's benchmarks use", () => {
  const n = GL.goalNeeds("marathon", "intermediate");
  assert.deepEqual(n.lifts.map(l => l.field), ["squat5RM"]);
  assert.deepEqual(n.skills, []);
  assert.equal(n.race, "marathon");
  assert.deepEqual(GL.goalNeeds("general-strength", "advanced").lifts.map(l => l.field).sort(), ["benchPress5RM", "deadlift5RM", "squat5RM"]);
  // A levels-only benchmark is asked about only from its level up: no clean & jerk lift is a profile field anyway.
  const cal = GL.goalNeeds("calisthenics", "competitor");
  assert.deepEqual(cal.lifts, []);
  assert.ok(cal.skills.some(s => s.id === "planche") && cal.skills.every(s => G.normalizeAnswers({ skills: [s.id] }).skills.includes(s.id)), "skill ids are ones the generator knows");
  assert.ok(!GL.goalNeeds("calisthenics", "beginner").skills.some(s => s.id === "planche"), "planche is a competitor-level ask only");
  assert.deepEqual(GL.goalNeeds("nope", "beginner"), { lifts: [], skills: [], race: null });
  for (const g of GL.PURSUIT_GOALS) for (const level of GL.LEVEL_IDS) {
    const need = GL.goalNeeds(g.id, level);
    for (const l of need.lifts) assert.ok(["squat5RM", "deadlift5RM", "benchPress5RM"].includes(l.field), `${g.id} ${level} ${l.field}`);
  }
});

test("missingForGoal: asks only for what's absent, and stops asking once it's given or logged", () => {
  const goal = { id: "general-strength", level: "intermediate" };
  const none = GL.missingForGoal(goal, { profile: {}, answers: {}, sessions: [] });
  assert.deepEqual(none.lifts.map(l => l.field), ["squat5RM", "deadlift5RM", "benchPress5RM"]);
  assert.equal(none.any, true);
  // A given 5RM counts; a logged set counts too.
  const some = GL.missingForGoal(goal, { profile: { squat5RM: 225 }, answers: {}, sessions: [session(3, [liftEx("Deadlifts", [liftSet(300, 3)])])] });
  assert.deepEqual(some.lifts.map(l => l.field), ["benchPress5RM"]);
  assert.equal(GL.missingForGoal(goal, { profile: { squat5RM: 225, deadlift5RM: 300, benchPress5RM: 185 }, answers: {}, sessions: [] }).any, false);
  // Skills: unanswered until the player has told us (an empty answer is an answer).
  const cal = { id: "calisthenics", level: "advanced" };
  assert.ok(GL.missingForGoal(cal, { profile: {}, answers: { skillsAnswered: false }, sessions: [] }).skills.length > 0);
  assert.equal(GL.missingForGoal(cal, { profile: {}, answers: { skillsAnswered: true, skills: [] }, sessions: [] }).any, false);
  // No goal (or an unknown one): nothing to ask.
  assert.deepEqual(GL.missingForGoal(null, {}), { lifts: [], skills: [], any: false });
  assert.equal(GL.missingForGoal({ id: "nope", level: "beginner" }, {}).any, false);
});

test("a bench 5RM seeds the bench benchmark the same way squat and deadlift do", () => {
  const a = GL.assessGoal("general-strength", { level: "beginner", profile: { bodyWeight: 180, benchPress5RM: 225 }, sessions: [], answers: { ...base }, now: NOW });
  const bench = a.benchmarks.find(b => b.key === "bench");
  assert.equal(bench.current, Math.round(e1RM(225, 5) * 10) / 10);
  assert.notEqual(bench.status, "unmeasured");
  assert.equal(a.benchmarks.find(b => b.key === "squat").status, "unmeasured", "no squat number given: still not measured");
});

test("a goal's level implies the experience level, and its priorities give the profile's goal labels", () => {
  const years = Object.fromEntries(PM.EXPERIENCE_OPTIONS.map(o => [o[0], o[1]]));
  for (const level of GL.LEVEL_IDS) assert.ok(GL.EXPERIENCE_FOR_LEVEL[level] in years, level);
  assert.deepEqual(GL.LEVEL_IDS.map(l => years[GL.EXPERIENCE_FOR_LEVEL[l]]), [0, 1, 3, 10], "beginner → 0 years … competitor → 10+");
  assert.deepEqual(GL.primaryGoalsFor({ id: "marathon", level: "beginner" }), ["Improve Endurance", "Longevity"]);
  assert.deepEqual(GL.primaryGoalsFor({ id: "general-strength", level: "advanced" }), ["Get Stronger", "Build Muscle"]);
  assert.deepEqual(GL.primaryGoalsFor(null), ["General Fitness"]);
  for (const g of GL.PURSUIT_GOALS) assert.ok(GL.primaryGoalsFor({ id: g.id, level: "beginner" }).length >= 1, g.id);
});

test("goal-first answers (what onboarding builds): the goal leads the ranking, the rest keeps its order, and a program generates", () => {
  const onboarding = { ...base, priorities: [...G.PRIORITY_IDS], skills: ["pistol"], skillsAnswered: true, step: 6, pursuit: { id: "marathon", level: "intermediate" } };
  const a = GL.applyGoalToAnswers({ ...onboarding, trainingYears: PM.yearsFor("Intermediate") }, { id: "marathon", level: "intermediate", goalTimeSecs: 12600 });
  assert.deepEqual(a.pursuitGoal, { id: "marathon", level: "intermediate", goalTimeSecs: 12600 });
  assert.deepEqual(a.priorities.slice(0, 3), GL.goalById("marathon").priorities);
  assert.deepEqual(a.skills, ["pistol"]);
  assert.ok(G.generateProgram(a).days.length > 0);
  // Skipped goal: the answers keep the default balanced order and carry no goal.
  const skipped = GL.applyGoalToAnswers({ ...base, priorities: [...G.PRIORITY_IDS] }, null);
  assert.equal(skipped.pursuitGoal, null);
  assert.deepEqual(skipped.priorities, G.PRIORITY_IDS);
});

test("milestones don't repeat: each stage says how many more it needs and the closest ones first", () => {
  const b = (label, status, pct) => ({ key: label, label, status, pct });
  const m = GL.milestonesFor([b("A", "met", 1), b("B", "progress", 0.9), b("C", "progress", 0.4), b("D", "unmeasured", 0), b("E", "progress", 0.7), b("F", "met", 1)]);
  assert.deepEqual(m.map(x => x.more), [1, 3, 4]); // 6 benchmarks, 2 met: 3, 5 and 6 are needed
  assert.deepEqual(m.map(x => x.next), ["B", "B, E, C", "B, E, C, D"]);
  assert.equal(new Set(m.map(x => x.next)).size, 3, "three different lines");
  const done = GL.milestonesFor([b("A", "met", 1), b("B", "met", 1)]);
  assert.ok(done.every(x => x.done && x.more === 0 && x.next === null));
  assert.deepEqual(GL.milestonesFor([]).map(x => x.done), [true, true, true]);
});

test("the goal's level sets the experience the program is built for, automatically", () => {
  // Same player, same answers: only the level changes. The explicit trainingYears answer is ignored once a goal is set.
  const at = level => ({ ...base, trainingYears: 3, pursuitGoal: { id: "general-strength", level } });
  assert.deepEqual(GL.LEVEL_IDS.map(l => G.yearsOf(at(l))), [0, 1, 3, 10]);
  assert.equal(G.yearsOf({ ...base, trainingYears: 4 }), 4, "no goal: the player's own answer");
  assert.equal(G.yearsOf({ ...base, trainingYears: 4, pursuitGoal: { id: "nope", level: "bogus" } }), 4);
  for (const l of GL.LEVEL_IDS) {
    assert.equal(G.LEVEL_YEARS[l], PM.yearsFor(GL.EXPERIENCE_FOR_LEVEL[l]), l);
    assert.equal(G.generateProgram(at(l)).experience, GL.EXPERIENCE_FOR_LEVEL[l], l);
  }
  // Where the session is long enough that time is not the limit, more experience means more weekly sets. (In a short session both fill the time.)
  const sets = p => p.days.filter(d => !d.session).flatMap(d => d.items).filter(it => it.kind === "lift").reduce((n, it) => n + it.sets, 0);
  const roomy = level => G.generateProgram({ ...at(level), sessionLength: 90 });
  assert.ok(sets(roomy("competitor")) > sets(roomy("beginner")) + 6, `competitor ${sets(roomy("competitor"))} sets a week vs beginner ${sets(roomy("beginner"))}`);
  const beginner = G.generateProgram(at("beginner")), competitor = G.generateProgram(at("competitor"));
  assert.ok(competitor.answers.sessionLength >= beginner.answers.sessionLength);
  // The "why this program" text says where the experience came from.
  const exp = prog => Object.fromEntries(PM.explainProgram(prog)).Experience;
  assert.match(exp(competitor), /^Competitor \(from your goal\)/);
  assert.match(exp(beginner), /^Beginner \(from your goal\)/);
  assert.doesNotMatch(exp(G.generateProgram({ ...base, trainingYears: 2 })), /from your goal/);
});

test("goal follow-up: applyGoalSetup writes only what was given, in pounds and inches", () => {
  const out = GL.applyGoalSetup({ profile: { name: "Dana", age: 30, weight: 170, squat5RM: 200, benchPress5RM: 150 }, answers: { ...base, skills: [], skillsAnswered: false, rom: {}, romAnswered: false } },
    { age: 31, weightLb: 175.46, heightIn: 70, lifts: { squat5RM: 225.4, deadlift5RM: 0, bogus5RM: 99 }, skills: ["pistol", "nope"], rom: { hip: "fail" } });
  assert.deepEqual([out.profile.age, out.profile.weight, out.profile.height, out.profile.squat5RM, out.profile.benchPress5RM], [31, 175.5, 70, 225, 150]);
  assert.equal(out.profile.deadlift5RM, undefined, "an empty lift leaves the profile alone");
  assert.equal(out.profile.bogus5RM, undefined, "only the three lifts the profile keeps");
  assert.equal(out.profile.name, "Dana");
  assert.equal(out.answers.age, 31);
  assert.deepEqual(out.answers.skills, ["pistol"]);
  assert.equal(out.answers.skillsAnswered, true);
  assert.equal(out.answers.rom.hip, "fail");
  assert.equal(out.answers.romAnswered, true);
  // Nothing given: nothing changes (and bad numbers are ignored).
  const same = GL.applyGoalSetup({ profile: { age: 30, weight: 170 }, answers: base }, { age: 5, weightLb: -1, heightIn: 0 });
  assert.deepEqual([same.profile.age, same.profile.weight], [30, 170]);
  assert.equal(same.answers.skillsAnswered, false);
});

test("a player's logged-in weight sets the targets (weight, not only the first weight ever entered)", () => {
  const sq = prof => GL.assessGoal("general-strength", { level: "beginner", profile: prof, sessions: [], answers: { ...base }, now: NOW }).benchmarks.find(b => b.key === "squat").target;
  assert.equal(sq({ weight: 200, initialWeight: 150 }), sq({ bodyWeight: 200 }));
  assert.notEqual(sq({ weight: 200, initialWeight: 150 }), sq({ initialWeight: 150 }));
});

// ---------- Earn your level: start at level 1, level up by meeting every benchmark ----------
const strongSessions = () => [
  session(1, [liftEx("Barbell Back Squats", [liftSet(365, 5)]), liftEx("Deadlifts", [liftSet(500, 1)]),
    liftEx("Clean and Jerk", [liftSet(300, 1)]), liftEx("Power Snatch", [liftSet(225, 1)]), liftEx("Pull-ups", [liftSet(0, 22)])]),
  session(3, [cardioEx("Zone 2 Cardio", 120), metconEx("AMRAP 12: Pushups, Bodyweight Squats")]),
  session(5, [cardioEx("Zone 2 Cardio", 80), metconEx("EMOM 10: Pushups, Bodyweight Squats")]),
];
test("earnedLevel: nothing is earned on a guess; every level whose benchmarks are all met moves you up", () => {
  const ctx = { profile, sessions: strongSessions(), answers: { ...base, skills: ["muscleUp", "hspu", "pistol"] }, now: NOW };
  assert.equal(GL.earnedLevel({ id: "crossfit", level: "beginner" }, ctx), "competitor", "a strong athlete climbs every level at once");
  assert.equal(GL.earnedLevel({ id: "crossfit", level: "competitor" }, ctx), null, "nowhere higher to go");
  assert.equal(GL.earnedLevel({ id: "crossfit", level: "beginner" }, { profile: { bodyWeight: 180 }, sessions: [], answers: { ...base }, now: NOW }), null, "no data: not measured, never met");
  // Without the pistol squat the Intermediate benchmarks aren't all met, so the climb stops there.
  assert.equal(GL.earnedLevel({ id: "crossfit", level: "beginner" }, { ...ctx, answers: { ...base, skills: [] } }), "intermediate");
  assert.equal(GL.earnedLevel(null, ctx), null);
  assert.equal(GL.earnedLevel({ id: "nope", level: "beginner" }, ctx), null);
});

test("programLevel: the program keeps its old level until the next mesocycle; the stored goal stays valid", () => {
  assert.deepEqual(GL.normalizePursuitGoal({ id: "crossfit", level: "advanced", programLevel: "beginner" }), { id: "crossfit", level: "advanced", programLevel: "beginner" });
  assert.deepEqual(GL.normalizePursuitGoal({ id: "crossfit", level: "advanced", programLevel: "competitor" }), { id: "crossfit", level: "advanced" }, "never above the earned level");
  assert.deepEqual(GL.normalizePursuitGoal({ id: "crossfit", level: "advanced", programLevel: "advanced" }), { id: "crossfit", level: "advanced" });
  const a = G.normalizeAnswers({ ...base, pursuitGoal: { id: "crossfit", level: "advanced", programLevel: "beginner" } });
  assert.equal(G.yearsOf(a), 0, "the program is still built for Beginner");
  assert.equal(G.generateProgram(a).experience, "Beginner");
  assert.equal(G.yearsOf({ pursuitGoal: { id: "crossfit", level: "advanced" } }), 3, "once it catches up, Advanced");
});

test("earnedLevel with maxSteps: one level per check, so a strong newcomer climbs one block at a time", () => {
  const ctx = { profile, sessions: strongSessions(), answers: { ...base, skills: ["muscleUp", "hspu", "pistol"] }, now: NOW };
  assert.equal(GL.earnedLevel({ id: "crossfit", level: "beginner" }, { ...ctx, maxSteps: 1 }), "intermediate");
  assert.equal(GL.earnedLevel({ id: "crossfit", level: "intermediate" }, { ...ctx, maxSteps: 1 }), "advanced");
  assert.equal(GL.earnedLevel({ id: "crossfit", level: "beginner" }, { ...ctx, maxSteps: 2 }), "advanced");
});

// ---------- Level status for every goal (profile + public card) ----------
test("goalLevels remembers the best level in every goal, even after switching goals", () => {
  let a = GL.applyGoalToAnswers({}, { id: "marathon", level: "intermediate", goalTimeSecs: 12600 });
  a = GL.applyGoalToAnswers(a, { id: "general-strength", level: "beginner" });
  a = GL.applyGoalToAnswers(a, { id: "marathon", level: "beginner", goalTimeSecs: 12600 }); // lower level never lowers the record
  assert.deepEqual(a.goalLevels, { marathon: "intermediate", "general-strength": "beginner" });
  const list = GL.goalLevelList(a);
  assert.equal(list[0].id, "marathon"); assert.equal(list[0].current, true);
  assert.equal(list.find(g => g.id === "general-strength").levelNumber, 1);
  assert.equal(list.find(g => g.id === "marathon").levelNumber, 2);
});
test("goalLevels drops unknown goals and levels", () => {
  const a = G.normalizeAnswers({ goalLevels: { nope: "beginner", marathon: "legend", "general-strength": "advanced" } });
  assert.deepEqual(a.goalLevels, { "general-strength": "advanced" });
});
test("player card carries goal levels only when the profile is public", async () => {
  const { cardGoalLevels, cardGoalChips } = await import("../views-goals.mjs").catch(() => ({}));
  if (!cardGoalLevels) return; // views need a browser; covered by the browser test
  const a = GL.applyGoalToAnswers({}, { id: "general-strength", level: "advanced" });
  assert.deepEqual(cardGoalLevels(a, true), [["general-strength", 3]]);
  assert.equal(cardGoalLevels(a, false), undefined);
  assert.equal(cardGoalChips([["nope", 2], "junk", ["general-strength", 9]]).length, 0);
});

// ---------- Confirm your details after picking a goal ----------
test("a newly picked goal is unconfirmed until the player confirms; a level-up keeps it confirmed", () => {
  let a = GL.applyGoalToAnswers({ equipment: "Home Gym", daysPerWeek: 3, injuries: ["Knee"] }, { id: "general-strength", level: "beginner" });
  assert.equal(a.goalConfirmed, null);
  assert.equal(a.equipment, "Home Gym", "stored answers survive picking a goal (they pre-fill the confirm sheet)");
  const out = GL.applyGoalSetup({ profile: {}, answers: a }, { age: 40, equipment: "Full Gym", daysPerWeek: 5, injuries: ["Shoulder"] });
  assert.equal(out.answers.goalConfirmed, "general-strength");
  assert.deepEqual([out.answers.equipment, out.answers.daysPerWeek, out.answers.injuries], ["Full Gym", 5, ["Shoulder"]]);
  assert.equal(GL.applyGoalToAnswers(out.answers, { id: "general-strength", level: "intermediate" }).goalConfirmed, "general-strength");
  assert.equal(GL.applyGoalToAnswers(out.answers, { id: "marathon", level: "beginner" }).goalConfirmed, null, "a different goal is confirmed afresh");
});

// ---------- The goal, not the priorities list, decides the programming ----------
test("with a goal, the priorities are the goal's own; the player's old ranking is ignored", () => {
  const old = ["fatloss", "mobility", "sport", "conditioning", "longevity", "muscle", "strength"];
  const none = G.normalizeAnswers({ priorities: old });
  assert.deepEqual(none.priorities.slice(0, 3), old.slice(0, 3), "no goal: the player's ranking stands");
  const a = G.normalizeAnswers({ priorities: old, pursuitGoal: { id: "general-strength", level: "beginner" } });
  const top = GL.goalById("general-strength").priorities;
  assert.deepEqual(a.priorities.slice(0, top.length), top);
  assert.deepEqual(a.priorities.slice(top.length), G.PRIORITY_IDS.filter(id => !top.includes(id)), "the rest follow in the default order, not the old ranking");
  // Rebuilding programs from the old ranking with the same goal gives the same program.
  const x = PM.buildFromAnswers({ profile: {}, sessions: [] }, { ...a, priorities: old }, Date.now());
  const y = PM.buildFromAnswers({ profile: {}, sessions: [] }, { ...a, priorities: [...G.PRIORITY_IDS].reverse() }, Date.now());
  assert.deepEqual(x.answers.priorities, y.answers.priorities);
});
