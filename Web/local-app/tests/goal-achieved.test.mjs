// goal-achieved.test.mjs — reaching the top of a goal celebrates once and suggests what is next.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import * as GL from "../goals.mjs";

const NOW = 1_800_000_000_000; // fixed "now" (unix ms)
const DAY = 864e5;
const liftSet = (weight, reps) => ({ weight, reps, completed: true });
const liftEx = (name, sets) => ({ name, kind: "lift", sets });
const cardioEx = (name, minutes) => ({ name, kind: "cardio", minutes, sets: [] });
const metconEx = name => ({ name, kind: "metcon", minutes: 10, sets: [{ reps: 10, completed: true }] });
const session = (daysAgo, exercises) => ({ date: new Date(NOW - daysAgo * DAY).toISOString(), exercises });
const base = { age: 30, sex: "male", trainingYears: 3, daysPerWeek: 4, sessionLength: 60, equipment: "Full Gym", injuries: [] };
const profile = { bodyWeight: 180, benchPress5RM: 225, squat5RM: 275, deadlift5RM: 315 };
const strong = [
  session(1, [liftEx("Barbell Back Squats", [liftSet(365, 5)]), liftEx("Deadlifts", [liftSet(500, 1)]),
    liftEx("Clean and Jerk", [liftSet(300, 1)]), liftEx("Power Snatch", [liftSet(225, 1)]),
    liftEx("Pull-ups", [liftSet(0, 22)])]),
  session(3, [cardioEx("Zone 2 Cardio", 120), metconEx("AMRAP 12: Pushups, Bodyweight Squats")]),
  session(5, [cardioEx("Zone 2 Cardio", 80), metconEx("EMOM 10: Pushups, Bodyweight Squats")]),
];
const answers = { ...base, skills: ["muscleUp", "hspu", "pistol"] };

test("goalAchieved: top level with every benchmark met is done; anything less is not", () => {
  assert.equal(GL.goalAchieved({ id: "crossfit", level: "competitor" }, { profile, sessions: strong, answers, now: NOW }), true);
  assert.equal(GL.goalAchieved({ id: "crossfit", level: "advanced" }, { profile, sessions: strong, answers, now: NOW }), false, "below the top level is never done");
  assert.equal(GL.goalAchieved({ id: "crossfit", level: "competitor" }, { profile, sessions: [], answers: base, now: NOW }), false, "unmet benchmarks are not done");
  assert.equal(GL.goalAchieved({ id: "nope", level: "competitor" }, { profile, sessions: strong, answers, now: NOW }), false);
  assert.equal(GL.goalAchieved(null, { profile, sessions: strong, answers, now: NOW }), false);
});

test("nextGoals: three suggestions, siblings first, never the goal itself", () => {
  const next = GL.nextGoals("crossfit");
  assert.equal(next.length, 3);
  assert.ok(next.every(g => g.id !== "crossfit"), "never suggests the goal just finished");
  assert.ok(next.every(g => GL.goalById(g.id)), "every suggestion is a real goal");
  const parent = GL.pathTo("crossfit").at(-2);
  const sibIds = new Set((parent?.children || []).flatMap(x => (x.children ? x.children : [x])).map(x => x.id));
  assert.ok(next.some(g => sibIds.has(g.id)), "a branch sibling leads the suggestions");
});
