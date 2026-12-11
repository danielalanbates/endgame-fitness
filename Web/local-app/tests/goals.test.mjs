// goals.test.mjs — pursuit goals: catalog, derivation, marathon math, assessment gaps,
// missing data, milestones, switch/clear, mesocycle week kept on goal pick.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as GL from "../goals.mjs";
import * as G from "../program-generator.mjs";
import * as PM from "../program-model.mjs";

const NOW = 1_800_000_000_000; // fixed "now" (unix ms)
const DAY = 864e5;
const liftSet = (weight, reps) => ({ weight, reps, completed: true });
const liftEx = (name, sets) => ({ name, kind: "lift", sets });
const cardioEx = (name, minutes) => ({ name, kind: "cardio", minutes, sets: [] });
const metconEx = name => ({ name, kind: "metcon", minutes: 10, sets: [{ reps: 10, completed: true }] });
const session = (daysAgo, exercises) => ({ date: new Date(NOW - daysAgo * DAY).toISOString(), exercises });
const base = { age: 30, sex: "male", trainingYears: 3, daysPerWeek: 4, sessionLength: 60, equipment: "Full Gym", injuries: [] };
const profile = { bodyWeight: 180, benchPress5RM: 225, squat5RM: 275, deadlift5RM: 315 };

test("catalog: exactly the five launch goals, each with benchmarks and a direction", () => {
  assert.deepEqual(GL.PURSUIT_GOALS.map(g => g.id),
    ["crossfit-games", "crossfit-regionals", "hyrox-nationals", "marathon", "marathon-time"]);
  for (const g of GL.PURSUIT_GOALS) {
    assert.ok(g.benchmarks.length >= 3, g.id);
    assert.ok(g.priorities.length >= 3, g.id);
    assert.ok(g.blurb.length > 20, g.id);
  }
  assert.equal(GL.goalById("marathon-time").needsTime, true);
  assert.equal(GL.goalById("marathon").needsTime, undefined);
  assert.equal(GL.goalById("nope"), null);
});

test("normalizePursuitGoal: bad ids and bad times are dropped, good ones kept", () => {
  assert.equal(GL.normalizePursuitGoal(null), null);
  assert.equal(GL.normalizePursuitGoal({ id: "nope" }), null);
  assert.deepEqual(GL.normalizePursuitGoal({ id: "crossfit-games" }), { id: "crossfit-games" });
  assert.deepEqual(GL.normalizePursuitGoal({ id: "crossfit-games", marathonTimeSecs: 12600 }), { id: "crossfit-games" });
  assert.equal(GL.normalizePursuitGoal({ id: "marathon-time" }), null);
  assert.equal(GL.normalizePursuitGoal({ id: "marathon-time", marathonTimeSecs: 7199 }), null);
  assert.equal(GL.normalizePursuitGoal({ id: "marathon-time", marathonTimeSecs: 21601 }), null);
  assert.deepEqual(GL.normalizePursuitGoal({ id: "marathon-time", marathonTimeSecs: 12600 }), { id: "marathon-time", marathonTimeSecs: 12600 });
});

test("marathon math is exact: pace, mileage table, weekly minutes", () => {
  assert.equal(GL.parseGoalTime("3:30:00"), 12600);
  assert.equal(GL.parseGoalTime("3:30"), 12600);
  assert.equal(GL.parseGoalTime("2:00:00"), 7200);
  assert.equal(GL.parseGoalTime("6:00:00"), 21600);
  assert.equal(GL.parseGoalTime("1:30:00"), null);
  assert.equal(GL.parseGoalTime("abc"), null);
  assert.equal(GL.parseGoalTime("3:60:00"), null);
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
  const games = GL.applyGoalToAnswers(base, { id: "crossfit-games" });
  assert.deepEqual(games.priorities, ["sport", "conditioning", "strength", "muscle", "longevity", "mobility", "fatloss"]);
  assert.deepEqual(games.pursuitGoal, { id: "crossfit-games" });
  const regional = GL.applyGoalToAnswers(base, { id: "crossfit-regionals" });
  assert.deepEqual(regional.priorities.slice(0, 3), ["sport", "strength", "conditioning"]);
  const hyrox = GL.applyGoalToAnswers(base, { id: "hyrox-nationals" });
  assert.deepEqual(hyrox.priorities.slice(0, 3), ["conditioning", "strength", "sport"]);
  const marathon = GL.applyGoalToAnswers(base, { id: "marathon" });
  assert.deepEqual(marathon.priorities.slice(0, 3), ["conditioning", "longevity", "muscle"]);
  // Nothing else in the answers moves.
  assert.equal(marathon.age, 30); assert.equal(marathon.daysPerWeek, 4); assert.equal(marathon.equipment, "Full Gym");
});

test("each goal derives the expected program direction (template + content)", () => {
  const games = G.generateProgram(GL.applyGoalToAnswers(base, { id: "crossfit-games" }));
  assert.equal(games.primaryGoal, "General Fitness");
  assert.equal(games.meso.templateGoal, "Athletic");
  assert.ok(games.days.some(d => d.items.some(i => i.kind === "power")), "sport-first adds a power block");
  const marathon = G.generateProgram(GL.applyGoalToAnswers(base, { id: "marathon" }));
  assert.equal(marathon.primaryGoal, "Improve Endurance");
  assert.equal(marathon.meso.templateGoal, "Athletic");
  assert.ok(marathon.days.some(d => d.kind === "zone2" || d.kind === "intervals"), "conditioning-first has cardio days");
  const hyrox = G.generateProgram(GL.applyGoalToAnswers(base, { id: "hyrox-nationals" }));
  assert.equal(hyrox.primaryGoal, "Improve Endurance");
});

test("switching goals re-derives; clearing keeps the ranking and drops the goal", () => {
  const games = GL.applyGoalToAnswers(base, { id: "crossfit-games" });
  const marathon = GL.applyGoalToAnswers(games, { id: "marathon" });
  assert.deepEqual(marathon.priorities.slice(0, 3), ["conditioning", "longevity", "muscle"]);
  assert.deepEqual(marathon.pursuitGoal, { id: "marathon" });
  const cleared = GL.applyGoalToAnswers(marathon, null);
  assert.equal(cleared.pursuitGoal, null);
  assert.deepEqual(cleared.priorities, marathon.priorities); // the player's order is never rewritten for them
  const timed = GL.applyGoalToAnswers(base, { id: "marathon-time", marathonTimeSecs: 12600 });
  assert.deepEqual(timed.pursuitGoal, { id: "marathon-time", marathonTimeSecs: 12600 });
});

test("assessment: gap math from 5RMs, logged sets, skills and cardio", () => {
  const sessions = [
    session(2, [liftEx("Barbell Back Squats", [liftSet(300, 5)]), liftEx("Pull-ups", [liftSet(0, 12)])]),
    session(5, [cardioEx("Zone 2 Cardio", 45), metconEx("EMOM 10: Pushups, Bodyweight Squats")]),
  ];
  const a = GL.assessGoal("crossfit-games", { profile, sessions, answers: { ...base, skills: ["muscleUp"] }, now: NOW });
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
  assert.equal(a.milestones[0].next, "Back squat 1RM");
});

test("assessment: sex scales strength targets; missing data is unmeasured, not invented", () => {
  const a = GL.assessGoal("crossfit-games", { profile: { bodyWeight: 140 }, sessions: [], answers: { ...base, sex: "female" }, now: NOW });
  const byKey = Object.fromEntries(a.benchmarks.map(b => [b.key, b]));
  assert.equal(byKey.squat.target, 225); // 140 lb × 1.6, rounded to 5
  assert.equal(byKey.squat.status, "unmeasured"); // no 5RM, no logged sets: no number is invented
  assert.equal(byKey.deadlift.status, "unmeasured");
  assert.equal(byKey.zone2.current, 0); // no cardio logged this week is a real 0
  assert.equal(byKey.zone2.status, "progress");
  assert.equal(a.progress, 0);
  // A goal-time marathon with no time has no pace/volume targets yet.
  const m = GL.assessGoal("marathon-time", { profile, sessions: [], answers: base, now: NOW });
  assert.equal(m.benchmarks.find(b => b.key === "pace").target, null);
  assert.match(m.benchmarks.find(b => b.key === "pace").note, /Enter a goal time/);
  assert.equal(m.benchmarks.find(b => b.key === "weekly").target, null);
  const timed = GL.assessGoal("marathon-time", { profile, sessions: [], answers: base, now: NOW, goalTimeSecs: 12600 });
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
  const a = GL.assessGoal("crossfit-games", { profile, sessions, answers: { ...base, skills: ["muscleUp", "hspu", "pistol"] }, now: NOW });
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
  const goalAnswers = GL.applyGoalToAnswers(t.programming, { id: "crossfit-games" });
  PM.buildFromAnswers(t, goalAnswers, NOW, { continueMeso: true });
  const kept = PM.mesoPosition(t, NOW);
  assert.equal(kept.week, 3);
  assert.equal(t.cycleStartDay, PM.weekStart(NOW - 14 * DAY));
  assert.equal(t.customProgram.answers.pursuitGoal.id, "crossfit-games");
  assert.equal(t.customProgram.primaryGoal, "General Fitness");
  PM.buildFromAnswers(t, goalAnswers, NOW, { continueMeso: false });
  assert.equal(PM.mesoPosition(t, NOW).week, 1);
});

test("explainProgram and explainChanges name the pursuit goal", () => {
  const t = { sessions: [], programming: { ...base }, prefs: {}, pain: [] };
  const before = PM.buildFromAnswers(t, { ...base }, NOW);
  const after = PM.buildFromAnswers(t, GL.applyGoalToAnswers(base, { id: "crossfit-games" }), NOW, { continueMeso: true });
  const why = PM.explainProgram(after, profile);
  assert.ok(why.some(([k, v]) => k === "Pursuit goal" && /CrossFit Games athlete/.test(v)));
  const changes = PM.explainChanges(before, after);
  assert.ok(changes.some(c => c === "Pursuit goal: none → CrossFit Games athlete."), changes.join(" | "));
  const cleared = PM.buildFromAnswers(t, GL.applyGoalToAnswers(after.answers, null), NOW, { continueMeso: true });
  assert.ok(PM.explainChanges(after, cleared).some(c => /Pursuit goal: CrossFit Games athlete → none/.test(c)));
});
