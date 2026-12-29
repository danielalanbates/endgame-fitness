// ladders.test.mjs — easier and harder rungs, stepping down after missed reps and back up, variants for power movements, and the
// build-up sets before heavy lifts (8.7.0).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as LD from "../ladders.mjs";
import * as VR from "../variants.mjs";
import * as RP from "../ramp.mjs";
import * as SP from "../smart-planner.mjs";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as LN from "../learning.mjs";
import * as GL from "../goals.mjs";
import * as EG from "../exercise-guides.mjs";

const sets = (...reps) => reps.map(r => ({ reps: r, weight: 0, completed: true }));
const ex = (name, lo, hi, reps, extra = {}) => ({ name, baseName: name, planned: true, targetRepMin: lo, targetRepMax: hi, sets: sets(...reps), ...extra });

test("every rung is a catalog lift with a how-to guide, and the handstand ladder runs wall push-up to freestanding", () => {
  for (const n of LD.LADDER_NAMES) {
    assert.ok(SP.CATALOG.some(m => m.name === n), `${n} is a catalog lift`);
    const g = EG.directionsFor(n); assert.ok(g?.cue && g.steps?.length && g.safety, `${n} has a guide`);
  }
  const hspu = LD.LADDERS.find(l => l.id === "hspu").rungs;
  assert.equal(hspu[0], "Wall Push-ups"); assert.equal(hspu.at(-1), "Freestanding Handstand Push-ups");
  assert.ok(hspu.indexOf("Pike Push-ups") < hspu.indexOf("Handstand Push-ups"));
});

test("ladder-only rungs are never built by the generator on its own", () => {
  const only = SP.CATALOG.filter(m => m.skill === "ladder").map(m => m.name);
  assert.equal(only.length, 7);
  for (const [id, level, eq] of [["calisthenics", "intermediate", "Bodyweight"], ["calisthenics", "beginner", "Bodyweight"], ["crossfit", "advanced", "Full Gym"], ["general-strength", "beginner", "Bodyweight"]]) {
    const p = PG.generateProgram(GL.applyGoalToAnswers({ daysPerWeek: 4, sessionsPerDay: 1, equipment: eq }, { id, level }));
    const lifts = p.days.flatMap(d => d.items.filter(i => i.kind === "lift").map(i => i.name));
    assert.ok(!lifts.some(n => only.includes(n)), `${id} ${level}: ${lifts.filter(n => only.includes(n))}`);
  }
});

test("judging a workout: most sets short is a miss, every set at the top is earned, loaded or timed work is not judged", () => {
  assert.equal(LD.judge(ex("Push-ups", 8, 15, [6, 5, 9])), "missed");
  assert.equal(LD.judge(ex("Push-ups", 8, 15, [10, 9, 6])), "ok", "one short last set is not a miss");
  assert.equal(LD.judge(ex("Push-ups", 8, 15, [15, 16, 15])), "earned");
  assert.equal(LD.judge({ ...ex("Push-ups", 8, 15, [5, 5]), sets: [{ reps: 5, weight: 25, completed: true }, { reps: 5, weight: 25, completed: true }] }), null);
  assert.equal(LD.judge(ex("Wall Sits", 1, 1, [1], { targetSeconds: 45 })), null);
  assert.equal(LD.judge(ex("Push-ups", null, null, [5])), null);
});

test("a miss steps one rung down; two earned workouts step back up toward the built move, never past it", () => {
  let r = LD.stepAfter("Handstand Push-ups", "missed", null);
  assert.equal(r.to, "Feet-Elevated Pike Push-ups"); assert.equal(r.state.root, "Handstand Push-ups");
  r = LD.stepAfter("Feet-Elevated Pike Push-ups", "missed", r.state);
  assert.equal(r.to, "Pike Push-ups");
  let s = r.state;
  r = LD.stepAfter("Pike Push-ups", "earned", s); assert.equal(r.to, null); assert.equal(r.state.streak, 1);
  r = LD.stepAfter("Pike Push-ups", "ok", r.state); assert.equal(r.state.streak, 0, "an ordinary workout resets the streak");
  r = LD.stepAfter("Pike Push-ups", "earned", r.state); r = LD.stepAfter("Pike Push-ups", "earned", r.state);
  assert.equal(r.to, "Feet-Elevated Pike Push-ups"); assert.equal(r.reason, "earned");
  r = LD.stepAfter("Feet-Elevated Pike Push-ups", "earned", r.state); r = LD.stepAfter("Feet-Elevated Pike Push-ups", "earned", r.state);
  assert.equal(r.to, "Handstand Push-ups"); assert.equal(r.state, null, "back at the built move: nothing left to track");
  assert.equal(LD.stepAfter("Handstand Push-ups", "earned", null).to, null, "the built move never climbs on its own");
  assert.equal(LD.stepAfter("Wall Push-ups", "missed", null).to, null, "the bottom rung has nowhere lower");
});

test("a shared rung climbs the ladder it came down: a wall push-up from a handstand push-up goes back toward the handstand", () => {
  assert.equal(LD.nextRung("Wall Push-ups", 1, { root: "Handstand Push-ups" }), "Incline Pike Push-ups");
  assert.equal(LD.nextRung("Wall Push-ups", 1, { root: "Push-ups" }), "Incline Push-ups");
  assert.equal(LD.nextRung("Pull-ups", -1, { ok: n => n !== "Chin-ups" }), "Pull-up Negatives", "a rung that can't be done is stepped over");
});

const bodyProgram = () => PG.generateProgram(GL.applyGoalToAnswers({ daysPerWeek: 3, sessionsPerDay: 1, equipment: "Bodyweight" }, { id: "calisthenics", level: "intermediate" }));

test("setRung changes the move on every day, keeps sets and reps, and stepping back clears the mark", () => {
  const p = bodyProgram(), before = p.days.flatMap(d => d.items.filter(i => i.name === "Push-ups"));
  assert.ok(before.length >= 1, "the calisthenics program has push-ups");
  const q = PM.setRung(p, "Push-ups", "Knee Push-ups");
  const after = q.days.flatMap(d => d.items.filter(i => i.name === "Knee Push-ups"));
  assert.equal(after.length, before.length);
  assert.ok(after.every(i => i.ladderFrom === "Push-ups" && i.sets === before[0].sets && i.reps === before[0].reps));
  const back = PM.setRung(q, "Push-ups", "Push-ups");
  assert.ok(back.days.flatMap(d => d.items).filter(i => i.name === "Push-ups").every(i => !i.ladderFrom));
  assert.equal(PM.setRung(p, "Push-ups", "Pull-up Negatives"), p, "a rung that needs gear the player lacks is refused");
});

test("a missed workout steps the program down after the workout; the step survives a rebuild through applyLearned", () => {
  const p = bodyProgram(), di = p.days.findIndex(d => d.items.some(i => i.name === "Push-ups"));
  const active = { dayIndex: di, exercises: [ex("Push-ups", 8, 15, [5, 6, 4])] };
  const r = LN.learnFromWorkout(p, active, null);
  assert.ok(r.program.days.some(d => d.items.some(i => i.name === "Knee Push-ups")));
  assert.ok(!r.program.days.some(d => d.items.some(i => i.name === "Push-ups")));
  assert.match(r.notes.join(" "), /Knee Push-ups/);
  assert.deepEqual(r.prefs.ladder["Push-ups"], { at: "Knee Push-ups", root: "Push-ups", streak: 0 });
  const rebuilt = PM.applyLearned(bodyProgram(), r.prefs);
  assert.ok(rebuilt.days.some(d => d.items.some(i => i.name === "Knee Push-ups" && i.ladderFrom === "Push-ups")));
  // Two workouts at the top of the range on the easier rung step back up.
  let prog = r.program, prefs = r.prefs;
  for (let k = 0; k < 2; k++) ({ program: prog, prefs } = LN.learnFromWorkout(prog, { dayIndex: di, exercises: [ex("Knee Push-ups", 8, 15, [15, 15, 15])] }, prefs));
  assert.ok(prog.days.some(d => d.items.some(i => i.name === "Push-ups" && !i.ladderFrom)));
  assert.equal(prefs.ladder["Push-ups"], undefined);
});

test("power movements have a straight list of variants across implements, filtered by gear and injuries", () => {
  const cj = VR.variantOptions("Clean and Jerk");
  for (const n of ["Dumbbell Clean and Jerk", "Single-Arm Dumbbell Push Press", "Double Dumbbell Push Press", "Double Kettlebell Clean and Jerk"]) assert.ok(cj.includes(n), n);
  assert.ok(!cj.includes("Clean and Jerk"));
  const dbOnly = VR.variantOptions("Clean and Jerk", { gear: ["dumbbell", "bodyweight"] });
  assert.ok(dbOnly.length && dbOnly.every(n => /dumbbell/i.test(n) || n.startsWith("Sandbag") === false), dbOnly.join());
  assert.ok(!dbOnly.some(n => /kettlebell|^Power Clean|^Hang Power/i.test(n)));
  assert.deepEqual(VR.variantOptions("Clean and Jerk", { injuries: ["Shoulder"] }).filter(n => /press|jerk/i.test(n)), [], "a sore shoulder keeps every overhead variant out");
  assert.ok(VR.variantOptions("Power Snatch").includes("Dumbbell Snatch"));
  assert.ok(VR.variantOptions("Log Lift", { gear: ["dumbbell"] }).includes("Double Dumbbell Push Press"));
  assert.ok(VR.variantOptions("Dumbbell Push Press").includes("Single-Arm Dumbbell Push Press"), "the strongman name is read as two dumbbells");
  assert.deepEqual(VR.variantOptions("Barbell Curl"), [], "not a power movement: no list");
});

test("every variant has a how-to guide and carries its injury areas into injuryFlags", () => {
  for (const n of VR.VARIANT_NAMES) { const g = EG.directionsFor(n); assert.ok(g?.cue && g.steps?.length && g.safety, `${n} has a guide`); }
  assert.ok(PG.injuryFlags("Single-Arm Dumbbell Push Press").includes("Shoulder"));
  assert.ok(PG.injuryFlags("Double Kettlebell Clean and Jerk").includes("Wrist"));
});

test("Find Substitute and the circuit swap are straight lists: no search of every exercise, and Easier/Harder lives inside Swap", () => {
  const src = readFileSync(new URL("../views-train.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(src, /type="search" placeholder="Search exercises"/);
  assert.match(src, /VR\.variantOptions\(e\.baseName \|\| e\.name/);
  assert.match(src, /data-act="stepRung"/);
  const swap = src.slice(src.indexOf('if (s.name === "swapActive")'), src.indexOf('if (s.name === "swapMove")'));
  assert.match(swap, /<h4>Easier or harder<\/h4>/);
  assert.match(swap, /data-act="stepRung"/);
});

test("heavy lifts never start cold: power movements and loaded lifts of 5 reps or fewer get build-up sets", () => {
  const cj = { name: "Clean and Jerk", kind: "power", tracking: "weighted", targetRepMin: 2, targetRepMax: 2, sets: [{ reps: 2, weight: 0 }] };
  assert.equal(RP.needsRamp(cj), true);
  assert.equal(RP.needsRamp({ name: "Back Squats", kind: "lift", tracking: "weighted", targetRepMin: 3, targetRepMax: 5, sets: [{ reps: 5, weight: 225 }] }), true);
  assert.equal(RP.needsRamp({ name: "Dumbbell Curls", kind: "lift", tracking: "weighted", targetRepMin: 8, targetRepMax: 12, sets: [{ reps: 10, weight: 30 }] }), false);
  assert.equal(RP.needsRamp({ name: "Skill: Box Pistol Squats (each leg)", kind: "power", tracking: "bodyweight", targetRepMin: 5, targetRepMax: 5, sets: [] }), false);
  assert.equal(RP.needsRamp({ name: "Farmer's Walk", kind: "power", tracking: "weighted", targetSeconds: 30, sets: [] }), false);
  const list = [{ name: "Warm-up: Ramp-up Sets for Back Squats", kind: "warmup", sets: [] }, { name: "Back Squats", kind: "lift", tracking: "weighted", targetRepMin: 5, targetRepMax: 5, sets: [{ reps: 5, weight: 225 }] }, cj];
  assert.deepEqual(RP.missingRamps(list), ["Clean and Jerk"], "a lift with its own ramp line is not doubled");
  const heavy = RP.rampSets(185, { implement: "barbell", reps: 2 });
  assert.ok(heavy.length >= 4 && heavy.every(s => s.weight < 185) && heavy.at(-1).weight >= 160, JSON.stringify(heavy));
  assert.equal(RP.rampSets(0, { reps: 2 }).length, 5, "no working weight yet: five blanks building up");
  assert.equal(RP.implementOf({ name: "Atlas Stones" }), "dumbbell", "odd objects never start from a 45 lb bar");
  const src = readFileSync(new URL("../views-train.mjs", import.meta.url), "utf8");
  assert.match(src, /RP\.missingRamps\(exercises\)[\s\S]{0,400}RP\.placeRamps\(exercises/);
});
