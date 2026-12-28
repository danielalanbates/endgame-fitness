// bodyweight-warmup.test.mjs — estimated bodyweight memory, exercise-specific bodyweight warm-up ramps,
// and safety guardrails preventing cold max-effort chin-ups, pull-ups, dips, muscle-ups, HSPUs, and nordic curls.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as BW from "../bodyweight.mjs";
import * as RP from "../ramp.mjs";
import * as PM from "../program-model.mjs";
import * as PG from "../program-generator.mjs";
import * as SC from "../smart-coach.mjs";
import * as AS from "../account-sync.mjs";
import * as L from "../local-game.mjs";

test("estimateBodyweight follows priority order and never mutates profile.weight", () => {
  const blankProfile = { sex: "male", height: 70 };
  const fromHeight = BW.estimateBodyweight({ profile: blankProfile });
  assert.equal(fromHeight.source, "height");
  assert.equal(fromHeight.confidence, "estimated");
  assert.ok(fromHeight.lb > 150 && fromHeight.lb < 185, `height est: ${fromHeight.lb}`);
  assert.equal(blankProfile.weight, undefined, "profile.weight stays unset");

  const fromMem = BW.estimateBodyweight({ profile: { ...blankProfile, assumed: ["weight"], weight: 180 }, bwMemory: { lb: 192, source: "weighin", updatedAt: 1000 } });
  assert.equal(fromMem.lb, 192);
  assert.equal(fromMem.source, "remembered");

  const fromProf = BW.estimateBodyweight({ profile: { weight: 188 }, weighins: [] });
  assert.equal(fromProf.lb, 188);
  assert.equal(fromProf.source, "profile");
  assert.equal(fromProf.confidence, "exact");

  const fromWeighin = BW.estimateBodyweight({
    profile: { weight: 188 },
    weighins: [{ d: "2026-12-20", lb: 184.5, at: 100 }, { d: "2026-12-26", lb: 181.2, at: 200 }],
  });
  assert.equal(fromWeighin.lb, 181.2);
  assert.equal(fromWeighin.source, "weighin");
});

test("effectiveBodyweightLoad accounts for exercise biomechanics, added weight, and band assistance", () => {
  const chin = BW.effectiveBodyweightLoad("Chin-ups", 200);
  assert.equal(chin.lb, 190);
  const weightedChin = BW.effectiveBodyweightLoad("Weighted Chin-ups", 200, { addedLb: 25 });
  assert.equal(weightedChin.lb, 215);
  const assisted = BW.effectiveBodyweightLoad("Band-Assisted Pull-ups", 200, { assistLb: 50 });
  assert.equal(assisted.lb, 140);
  const push = BW.effectiveBodyweightLoad("Push-ups", 200);
  assert.equal(push.lb, 128);
  assert.equal(BW.bwMoveSpec("Lat Pulldowns"), null, "machine/cable pulldowns are not bodyweight");
});

test("chin-ups always require a multi-stage exercise-specific warm-up ramp and never prescribe unowned bands", () => {
  const chin = { name: "Chin-ups", baseName: "Chin-ups", kind: "lift", tracking: "bodyweight", targetRepMin: 5, targetRepMax: 10, targetRir: 2, sets: [{ reps: 6, weight: 0, completed: false }] };
  assert.equal(RP.needsRamp(chin), true);
  assert.equal(BW.requiresBodyweightRamp(chin), true);

  // Heavy / older / unconfirmed bodyweight -> 3 progressive stages, NO unowned band weight numbers
  const planNoBands = BW.bodyweightWarmupPlan(chin, { profile: { age: 42 }, answers: { equipment: "Bodyweight", gear: ["pullupBar", "bodyweight"] }, unit: "lb" });
  assert.ok(planNoBands.stages >= 3, `expected >=3 stages, got ${planNoBands.stages}`);
  assert.match(planNoBands.sets[0].label, /scapular/i);
  assert.ok(planNoBands.sets.every(s => !s.assistLb), "must not prescribe band tension without bands");
  assert.ok(planNoBands.sets.every(s => s.rir === 5), "warm-up sets stay easy");
  assert.match(planNoBands.coachNote, /est\. bodyweight/i);

  // With owned bands -> snaps assist help strictly to an owned band size
  const planBands = BW.bodyweightWarmupPlan(chin, { profile: { weight: 200, age: 42 }, answers: { gear: ["pullupBar", "band"], weights: { band: [25, 50, 80] }, weightsUnit: "lb" }, unit: "lb" });
  assert.ok(planBands.sets.some(s => [25, 50, 80].includes(s.assistLb)), `snaps to owned band: ${JSON.stringify(planBands.sets)}`);
  assert.match(planBands.coachNote, /200 lb bodyweight/i);

  // Other high-demand moves get tailored protocols
  const dip = BW.bodyweightWarmupPlan({ name: "Ring Dips", tracking: "bodyweight", sets: [{ reps: 8, weight: 0 }] }, { profile: { weight: 190 } });
  assert.ok(dip.stages >= 3);
  assert.match(dip.sets[0].cue, /ring support/i);
  const nordic = BW.bodyweightWarmupPlan({ name: "Nordic Curls", tracking: "bodyweight", sets: [{ reps: 5, weight: 0 }] }, { profile: { weight: 185 } });
  assert.ok(nordic.stages >= 3);
  assert.match(nordic.sets[0].cue, /glute bridge/i);
  const mu = BW.bodyweightWarmupPlan({ name: "Strict Muscle-ups", tracking: "bodyweight", sets: [{ reps: 3, weight: 0 }] }, { profile: { weight: 185, age: 40 } });
  assert.equal(mu.stages, 4);
});

test("placeRamps inserts chin-up ramp even mid-workout and upgrades a lone Practice Set for high-demand bodyweight moves", () => {
  const list = [
    { name: "Back Squats", kind: "lift", tracking: "weighted", targetRepMin: 8, targetRepMax: 10, sets: [{ reps: 8, weight: 185 }] },
    { name: "Chin-ups", baseName: "Chin-ups", kind: "lift", tracking: "bodyweight", targetRepMin: 5, targetRepMax: 10, sets: [{ reps: 6, weight: 0 }] },
  ];
  assert.deepEqual(RP.missingRamps(list), ["Chin-ups"]);
  const auto = { name: "Warm-up: Ramp-up Sets for Chin-ups", kind: "warmup", sets: [] };
  list.splice(1, 0, auto);
  RP.placeRamps(list, { unit: "lb", profile: { weight: 195, age: 38 } });
  assert.equal(list[1].bodyweightRamp, true);
  assert.equal(list[1].rampFor, "Chin-ups");
  assert.ok(list[1].sets.length >= 3);
  assert.equal(list[2].name, "Chin-ups");

  // Upgrade existing Practice Set of Chin-ups into real ramp-up sets
  const withPractice = [
    { name: "Warm-up: Practice Set of Chin-ups (1 easy set of 3 reps)", kind: "warmup", sets: [{ reps: 3, weight: 0 }] },
    { name: "Chin-ups", baseName: "Chin-ups", kind: "lift", tracking: "bodyweight", targetRepMin: 5, targetRepMax: 10, sets: [{ reps: 6, weight: 0 }] },
  ];
  assert.deepEqual(RP.missingRamps(withPractice), [], "practice set will be upgraded in place, not doubled");
  RP.placeRamps(withPractice, { unit: "lb", profile: { weight: 190 } });
  assert.equal(withPractice[0].bodyweightRamp, true);
  assert.ok(withPractice[0].sets.length >= 2);
});

test("safeBodyweightRir and smart-coach prevent cold max-effort chin-ups", () => {
  assert.equal(BW.safeBodyweightRir("Chin-ups", 0, { hasRecentHistory: false, bwConfidence: "estimated" }), 2);
  assert.equal(BW.safeBodyweightRir("Chin-ups", 0, { hasRecentHistory: true, bwConfidence: "exact" }), 1);
  assert.equal(BW.safeBodyweightRir("Push-ups", 0, { hasRecentHistory: true, bwConfidence: "exact" }), 0);

  const hist = [{
    date: Math.floor(Date.now() / 1000) - 86400 * 3,
    exercises: [{ key: "chin-ups", name: "Chin-ups", tracking: "bodyweight", targetRepMin: 5, targetRepMax: 8, sets: [{ reps: 8, weight: 0, rir: 1, completed: true }] }],
  }];
  const ex = { key: "chin-ups", name: "Chin-ups", tracking: "bodyweight", targetRepMin: 5, targetRepMax: 8, targetSets: 3, targetRir: 1 };
  const lin = SC.prescribe(ex, hist, SC.coachContext({ model: "linear", experience: "Advanced" }));
  assert.ok(lin.sets.every(s => s.reps <= 8), `linear must cap high-risk BW reps at range max: ${JSON.stringify(lin)}`);
  assert.match(lin.reason, /warm up/i);

  const wv = SC.prescribe({ ...ex, heavy: true }, hist, SC.coachContext({ model: "waves", experience: "Advanced" }));
  assert.ok(wv.sets.every(s => s.reps <= 8), `waves must cap high-risk BW reps at range max: ${JSON.stringify(wv)}`);
  assert.ok(wv.targetRPE <= 8.5, `waves must keep RIR buffer on chin-ups: ${wv.targetRPE}`);

  const t = L.training(L.freshStore(), "hero");
  const ans = { ...PG.defaultAnswers(), equipment: "Bodyweight", gear: ["pullupBar", "bodyweight"] };
  PM.buildFromAnswers(t, ans);
  const rx = PM.prescribeSets({ key: "chin-ups", name: "Chin-ups", baseName: "Chin-ups", tracking: "bodyweight", targetRepMin: 5, targetRepMax: 8, targetSets: 3, targetRir: 0 }, t.customProgram, { week: 1, rir: 0, deload: false }, { sessions: [], profile: { weight: 190 }, unit: "lb" });
  assert.ok(rx.sets.every(s => s.rir >= 2), `first-time chin-ups keep >=2 RIR: ${JSON.stringify(rx)}`);
  assert.match(rx.note, /190 lb bodyweight/i);
});

test("rememberBodyweight persists per-movement warm-up counts and syncs across devices", () => {
  const s1 = L.freshStore(), t1 = L.training(s1, "u1");
  L.game(s1, "u1").onboarded = true;
  t1.profile = { name: "Alex", weight: 196, age: 40, unitPreference: "lb" };
  t1.programming = PG.defaultAnswers();
  const workout = [
    { name: "Warm-up: Ramp-up Sets for Chin-ups", ramp: true, rampFor: "Chin-ups", sets: [{ completed: true }, { completed: true }, { completed: true }, { completed: true }] },
    { name: "Chin-ups", baseName: "Chin-ups", tracking: "bodyweight", sets: [{ reps: 7, weight: 0, completed: true }] },
  ];
  const mem = BW.rememberBodyweight(t1, { exercises: workout, now: 1766800000000 });
  assert.equal(mem.lb, 196);
  assert.equal(mem.movements["chin ups"].minWarmupSets, 4);
  assert.equal(mem.movements["chin ups"].workingTopReps, 7);

  // Next plan remembers the 4-stage warm-up the player needed
  const nextPlan = BW.bodyweightWarmupPlan({ name: "Chin-ups", tracking: "bodyweight", sets: [{ reps: 7, weight: 0 }] }, { profile: { weight: 196, age: 30 }, bwMemory: t1.bodyweightMemory });
  assert.equal(nextPlan.stages, 4);

  // Account export + cloud merge preserves max(minWarmupSets)
  const exported = AS.exportAnswers(s1, "u1");
  assert.equal(exported.bodyweightMemory.movements["chin ups"].minWarmupSets, 4);
  const s2 = L.freshStore(), t2 = L.training(s2, "u1");
  t2.bodyweightMemory = { lb: 190, source: "profile", updatedAt: 1766700000000, movements: { "chin ups": { minWarmupSets: 2, workingTopReps: 8, lastDoneAt: 1766700000000 } } };
  AS.mergeCloudSessions(s2, "u1", { port: exported, sessions: [] });
  assert.equal(t2.bodyweightMemory.lb, 196);
  assert.equal(t2.bodyweightMemory.movements["chin ups"].minWarmupSets, 4);
  assert.equal(t2.bodyweightMemory.movements["chin ups"].workingTopReps, 8);
});

test("views-train.mjs wires bodyweight ramp context, swap/add auto-ramps, and stage display", () => {
  const src = readFileSync(new URL("../views-train.mjs", import.meta.url), "utf8");
  assert.match(src, /function rampCtx\(/);
  assert.match(src, /ensureLiftRamps\(/);
  assert.match(src, /BW\.rememberBodyweight\(/);
  assert.match(src, /class="ramp-stages"/);
});
