// goal-drives-training.test.mjs — the goal drives the workout; the player's limits drive the limitations.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as GL from "../goals.mjs";
import * as G from "../program-generator.mjs";
import { goalPlan, cardioMinutesOf } from "../goal-plan.mjs";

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

test("the player's limits stay hard walls", () => {
  // days
  assert.equal(make(MARATHON, { daysPerWeek: 3 }).days.filter(d => !d.session).length, 3);
  // daily minutes: nothing, the long session included, runs past the daily limit
  const capped = make(MARATHON, { dailyMinutes: 60 });
  for (const d of capped.days) assert.ok(Math.round(G.minutesOf(d)) <= 61, `${d.label} ${G.minutesOf(d)}`);
  // injuries: the featured lift is dropped when it loads an injured area
  const knee = make({ id: "general-strength", level: "intermediate" }, { injuries: ["Knee"] });
  assert.ok(!lifts(knee).has("Back Squats"));
  for (const n of lifts(knee)) assert.ok(!G.injuryFlags(n).includes("Knee"), n);
  // equipment: no barbell without one
  const bw = make({ id: "general-strength", level: "intermediate" }, { equipment: "Bodyweight" });
  for (const n of lifts(bw)) assert.ok(!/Barbell|Back Squats|Deadlifts/.test(n), n);
});

test("no goal: the program is built exactly as before", () => {
  const a = { daysPerWeek: 4, sessionsPerDay: 1, equipment: "Full Gym", priorities: ["strength", "muscle", "longevity", "mobility", "fatloss", "conditioning", "sport"] };
  const p = G.generateProgram(a);
  assert.ok(!p.days.some(d => d.longCardio));
  assert.ok(!p.audit.deficiencies.some(x => x.startsWith("Goal:")));
  assert.equal(p.config.featured, undefined);
});
