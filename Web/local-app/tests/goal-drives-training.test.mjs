// goal-drives-training.test.mjs — the goal drives the workout; the player's limits drive the limitations.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as GL from "../goals.mjs";
import * as G from "../program-generator.mjs";
import { goalPlan, cardioMinutesOf } from "../goal-plan.mjs";
import { painKey } from "../pain-rules.mjs";

const make = (goal, answers = {}) => G.generateProgram(GL.applyGoalToAnswers({ daysPerWeek: 4, sessionsPerDay: 1, equipment: "Full Gym", ...answers }, goal));
const lifts = p => new Set(p.days.flatMap(d => d.items.filter(it => it.kind === "lift").map(it => it.name)));
const MARATHON = { id: "marathon", level: "intermediate", goalTimeSecs: 12600 };

test("goal plan: read from the goal's own benchmarks at the program's level", () => {
  assert.equal(goalPlan(null), null);
  const m = goalPlan(MARATHON);
  assert.ok(m.cardioMinutes > 300 && m.longestMinutes >= 120 && m.enduranceLed);
  assert.deepEqual(m.featured, ["Back Squats"]);
  const gs = goalPlan({ id: "general-strength", level: "intermediate" });
  assert.equal(gs.cardioShare, null, "no cardio benchmark leaves the usual session mix alone");
  for (const n of ["Back Squats", "Barbell Bench Press", "Overhead Press", "Barbell Rows"]) assert.ok(gs.featured.includes(n), n);
  // a level-up shows in the plan only once the program has stepped up
  const up = goalPlan({ id: "general-strength", level: "advanced", programLevel: "intermediate" });
  assert.deepEqual(up.featured, gs.featured);
});

test("a marathon goal drives more cardio than the same limits without it, with one long session", () => {
  const withGoal = make(MARATHON), noGoal = G.generateProgram({ daysPerWeek: 4, sessionsPerDay: 1, equipment: "Full Gym", priorities: ["conditioning", "longevity", "strength", "muscle", "fatloss", "mobility", "sport"] });
  assert.ok(cardioMinutesOf(withGoal.days) > cardioMinutesOf(noGoal.days), `${cardioMinutesOf(withGoal.days)} vs ${cardioMinutesOf(noGoal.days)}`);
  assert.ok(withGoal.days.some(d => d.longCardio >= 90), "a long cardio day");
  assert.ok(withGoal.audit.deficiencies.some(x => x.startsWith("Goal:")), "the gap to the goal is reported, not hidden");
  assert.ok(lifts(withGoal).has("Back Squats"), "its strength day lifts heavy and features the goal's squat");
});

test("a general-strength goal features its benchmark lifts", () => {
  const p = make({ id: "general-strength", level: "intermediate" });
  for (const n of ["Back Squats", "Barbell Bench Press", "Overhead Press", "Barbell Rows"]) assert.ok(lifts(p).has(n), `${n} in ${[...lifts(p)]}`);
});

test("a calisthenics goal features push-ups and pull-ups", () => {
  const p = make({ id: "calisthenics", level: "intermediate" });
  assert.ok(lifts(p).has("Push-ups") && lifts(p).has("Pull-ups"), [...lifts(p)].join(", "));
});

test("preferences give way to the goal and the program says so", () => {
  const p = make(MARATHON, { daysPerWeek: 3 });
  assert.equal(p.days.filter(d => !d.session).length, 4, "marathon needs 4 days");
  assert.deepEqual(p.overrides.map(o => [o.key, o.was, o.now]), [["daysPerWeek", 3, 4]]);
  assert.equal(p.answers.daysPerWeek, 4);
  // the player's own answers are never rewritten
  const mine = { daysPerWeek: 3, sessionsPerDay: 1, equipment: "Full Gym" }, before = JSON.stringify(mine);
  G.generateProgram(GL.applyGoalToAnswers(mine, MARATHON));
  assert.equal(JSON.stringify(mine), before);
  // a chosen weekday set keeps the player's days and adds the missing ones
  const wd = make(MARATHON, { daysPerWeek: 3, weekdays: ["Tuesday", "Thursday", "Saturday"] });
  for (const d of ["Tuesday", "Thursday", "Saturday"]) assert.ok(wd.answers.weekdays.includes(d), d);
  assert.equal(wd.answers.weekdays.length, 4);
  // a daily limit gives way on the one long cardio day only
  const capped = make(MARATHON, { dailyMinutes: 60 });
  assert.ok(capped.overrides.some(o => o.key === "dailyMinutes" && o.was === 60 && o.now === 120));
  assert.ok(capped.days.filter(d => !d.session && d.longCardio).length === 1);
  for (const d of capped.days.filter(d => !d.session && !d.longCardio)) assert.ok(Math.round(G.minutesOf(d)) <= 61, `${d.label} ${G.minutesOf(d)}`);
  // nothing to override when the player already trains enough
  assert.deepEqual(make(MARATHON, { daysPerWeek: 5 }).overrides, []);
});

test("safety limits are never overridden, and the program names what they keep out", () => {
  const knee = make({ id: "general-strength", level: "intermediate" }, { injuries: ["Knee"] });
  assert.ok(!lifts(knee).has("Back Squats"));
  for (const n of lifts(knee)) assert.ok(!G.injuryFlags(n).includes("Knee"), n);
  assert.ok(knee.limits.some(l => l.cause === "injury" && l.area === "Knee" && l.items.includes("Back squat")), JSON.stringify(knee.limits));
  const bw = make({ id: "general-strength", level: "intermediate" }, { equipment: "Bodyweight" });
  for (const n of lifts(bw)) assert.ok(!/Barbell|Back Squats|Deadlifts/.test(n), n);
  assert.ok(bw.limits.some(l => l.cause === "equipment"));
  // pain stops count too
  const pain = G.generateProgram(GL.applyGoalToAnswers({ daysPerWeek: 4, sessionsPerDay: 1, equipment: "Full Gym" }, { id: "general-strength", level: "intermediate" }), { avoid: [painKey("Back Squats")] });
  assert.ok(pain.limits.some(l => l.cause === "pain" && l.items.includes("Back squat")), JSON.stringify(pain.limits));
  // injuries that block the Olympic lifts or a skill are reported, not worked around
  const wrist = make({ id: "crossfit", level: "advanced" }, { injuries: ["Wrist"] });
  assert.ok(!wrist.days.some(d => d.items.some(it => it.olympic)));
  assert.ok(wrist.limits.some(l => l.area === "Wrist" && l.items.some(i => /Clean and Jerk/.test(i))));
  // no goal, no banners
  assert.equal(G.generateProgram({ daysPerWeek: 4, sessionsPerDay: 1, equipment: "Full Gym" }).limits, undefined);
});

test("CrossFit is built out: Olympic lifts, metcons, goal skills, more days with level", () => {
  const adv = make({ id: "crossfit", level: "advanced" }, { daysPerWeek: 5 });
  const names = adv.days.flatMap(d => d.items.map(it => it.name));
  assert.ok(names.includes("Clean and Jerk") && names.includes("Power Snatch"), "Olympic lifts");
  assert.ok(adv.days.filter(d => d.items.some(it => it.olympic)).length <= 2, "no more than two Olympic days");
  assert.ok(adv.days.some(d => d.items.some(it => it.kind === "metcon")), "a metcon session");
  assert.ok(names.some(n => /^Skill: /.test(n)), "gymnastics practice");
  assert.equal(make({ id: "crossfit", level: "competitor" }, { daysPerWeek: 3 }).answers.daysPerWeek, 6);
  assert.equal(make({ id: "crossfit", level: "beginner" }, { daysPerWeek: 2 }).answers.daysPerWeek, 3);
  // a barbell-free player gets no Olympic lifts
  assert.ok(!make({ id: "crossfit", level: "advanced" }, { equipment: "Bodyweight" }).days.some(d => d.items.some(it => it.olympic)));
});

test("no goal: the program is built exactly as before", () => {
  const a = { daysPerWeek: 4, sessionsPerDay: 1, equipment: "Full Gym", priorities: ["strength", "muscle", "longevity", "mobility", "fatloss", "conditioning", "sport"] };
  const p = G.generateProgram(a);
  assert.ok(!p.days.some(d => d.longCardio));
  assert.ok(!p.audit.deficiencies.some(x => x.startsWith("Goal:")));
  assert.equal(p.config.featured, undefined);
});

test("an override is never saved as the player's own answer", async () => {
  const PM = await import("../program-model.mjs");
  const t = { sessions: [], pain: [] };
  PM.buildFromAnswers(t, GL.applyGoalToAnswers({ daysPerWeek: 3, sessionsPerDay: 1, equipment: "Full Gym", weekdays: ["Monday", "Wednesday", "Friday"] }, MARATHON), 1_800_000_000_000);
  assert.equal(t.customProgram.answers.daysPerWeek, 4, "the program is built for 4 days");
  assert.equal(t.programming.daysPerWeek, 3, "the player's answer stays 3");
  assert.deepEqual(t.programming.weekdays, ["Monday", "Wednesday", "Friday"]);
  assert.ok(t.customProgram.overrides.length === 1, "and the banner data travels with the program");
  // stepping down to a goal that needs 3 days brings the player's days back unchanged
  PM.buildFromAnswers(t, GL.applyGoalToAnswers(t.programming, { id: "marathon", level: "beginner", goalTimeSecs: 12600 }), 1_800_000_000_000);
  assert.equal(t.customProgram.answers.daysPerWeek, 3);
  assert.deepEqual(t.customProgram.overrides, []);
});
