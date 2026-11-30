// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as GY from "../gymnastics.mjs";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";

const lifts = p => p.days.flatMap(d => d.items.filter(i => i.kind === "lift").map(i => i.name));
const skillItems = p => p.days.flatMap(d => d.items.filter(i => i.skill).map(i => i.name));

test("skill targets respect prerequisites, gear and injuries", () => {
  assert.ok(GY.skillTargets([], ["pullupBar"], []).includes("pullUp"));
  assert.ok(!GY.skillTargets([], ["pullupBar"], []).includes("muscleUp"), "muscle-up needs pull-ups first");
  assert.ok(GY.skillTargets(["pullUp"], ["pullupBar"], []).includes("muscleUp"));
  assert.ok(!GY.skillTargets([], [], []).includes("pullUp"), "no bar, no pull-up work");
  assert.ok(!GY.skillTargets(["pushUp"], [], ["Wrist"]).includes("handstand"));
});
test("not answered: no skill block and no gymnastics-only lifts; answered: skill block on lifting days", () => {
  const base = { ...PG.defaultAnswers(), equipment: "Home Gym", trainingYears: 4 };
  const p0 = PG.generateProgram(base);
  assert.deepEqual(skillItems(p0), []);
  assert.ok(!lifts(p0).some(n => ["Handstand Push-ups", "Strict Muscle-ups", "Toes-to-Bar", "L-Sit Hold"].includes(n)));
  const p1 = PG.generateProgram({ ...base, skillsAnswered: true, skills: ["pushUp", "pullUp"] });
  assert.ok(skillItems(p1).length >= 1, "skill practice added");
  assert.ok(skillItems(p1).every(n => n.startsWith("Skill: ")));
  const p2 = PG.generateProgram({ ...base, skillsAnswered: true, skills: [] });
  assert.ok(!lifts(p2).includes("Pull-ups") && !lifts(p2).includes("Chin-ups"), "no strict pull-ups when you can't do one");
});
test("option sets: box heights, rope types, slam ball, bands", () => {
  assert.deepEqual(PG.defaultWeights("jumpRope", "lb", "Home Gym"), ["Basic"]);
  assert.ok(PG.defaultWeights("jumpRope", "lb", "Full Gym").includes("Speed"));
  assert.equal(Math.max(...PG.defaultWeights("plyoBox", "lb", "Full Gym")), 36);
  const a = PG.normalizeAnswers({ weights: { jumpRope: ["Speed", "Nope"], band: ["25", 999] } });
  assert.deepEqual(a.weights.jumpRope, ["Speed"]); assert.deepEqual(a.weights.band, [25]);
  assert.equal(PM.snapToOwned(40, "slamBall", { weights: { slamBall: [20, 30] }, weightsUnit: "lb" }), 30);
});
