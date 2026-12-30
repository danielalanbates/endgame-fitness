// fatigue-limiters.test.mjs — opt-in "In-depth training" fatigue tracking and backend programming adjustments.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as FL from "../fatigue-limiters.mjs";
import * as SP from "../smart-planner.mjs";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as CAL from "../calendar.mjs";
import * as AS from "../account-sync.mjs";
import * as L from "../local-game.mjs";

const src = f => readFileSync(new URL(f, import.meta.url), "utf8");
const NOW = 1_800_000_000_000;
const daysAgo = n => new Date(NOW - n * 864e5).toISOString();

const benchEx = {
  name: "Barbell Bench Press", baseName: "Barbell Bench Press", key: "barbell bench press",
  implement: "barbell", tracking: "weighted", targetSets: 3, targetRepMin: 8, targetRepMax: 12,
  primaryMuscles: ["Chest"], sets: [{ reps: 10, weight: 155, rir: 0, completed: true }],
};

test("canTrackFatigue allows strength lifts and skips warm-ups, rehab and stretches", () => {
  assert.equal(FL.canTrackFatigue(benchEx), true);
  assert.equal(FL.canTrackFatigue({ name: "Bodyweight Squats", tracking: "bodyweight" }), true);
  assert.equal(FL.canTrackFatigue({ name: "Warm-up: Cat-Cow", tracking: "bodyweight", kind: "warmup" }), false);
  assert.equal(FL.canTrackFatigue({ name: "Rehab: Banded External Rotation", tracking: "bodyweight" }), false);
  assert.equal(FL.canTrackFatigue({ name: "Hip Flexor Stretch", tracking: "bodyweight", kind: "mobility" }), false);
  assert.equal(FL.canTrackFatigue({ name: "Plank", tracking: "timed", kind: "stability" }), false);
  assert.equal(FL.canTrackFatigue({ name: "Ramp-up", tracking: "weighted", ramp: true }), false);
});

test("classifyLimiter and limiterOptions separate target, secondary and systemic limiters", () => {
  assert.equal(FL.classifyLimiter("Chest", benchEx).role, "target");
  assert.equal(FL.classifyLimiter("Triceps", benchEx).role, "secondary");
  assert.equal(FL.classifyLimiter("forearms", benchEx).role, "systemic");
  assert.equal(FL.classifyLimiter("lower back", benchEx).role, "systemic");
  const opts = FL.limiterOptions(benchEx);
  assert.equal(opts[0].id, "Chest");
  assert.equal(opts[0].role, "target");
  assert.ok(opts.some(o => o.id === "Triceps" && o.role === "secondary"));
  assert.ok(opts.some(o => o.id === "forearms" && o.role === "systemic"));
  assert.ok(opts.some(o => o.id === "breathing" && o.role === "systemic"));
});

test("exerciseRating and formatFatigue capture RIR or RPE cleanly", () => {
  assert.deepEqual(FL.exerciseRating(benchEx), { mode: "rir", value: 0, rir: 0 });
  assert.deepEqual(FL.exerciseRating({ sets: [{ rpe: 9, completed: true }], tracking: "weighted" }), { mode: "rpe", value: 9, rir: 1 });
  assert.equal(FL.formatFatigue({ muscle: "Triceps", mode: "rir", value: 0, rir: 0 }), "Triceps (0 RIR)");
  assert.equal(FL.formatFatigue({ muscle: "forearms", mode: "rpe", value: 9, rir: 1 }), "Forearms (RPE 9)");
  assert.equal(FL.formatFatigueChip({ muscle: "Triceps", mode: "rir", value: 1, rir: 1 }), "Fatigued: Triceps (1 RIR)");
});

test("analyzeFatigue tracks streaks, volume factors and clears when a newer session logs none", () => {
  const s1 = { id: "s1", date: daysAgo(10), exercises: [{ ...benchEx, limiter: "Triceps", fatigue: { muscle: "Triceps", mode: "rir", value: 0, rir: 0, role: "secondary" } }] };
  const s2 = { id: "s2", date: daysAgo(3), exercises: [{ ...benchEx, name: "Incline Dumbbell Press", baseName: "Incline Dumbbell Press", key: "incline dumbbell press", limiter: "Triceps", fatigue: { muscle: "Triceps", mode: "rir", value: 1, rir: 1, role: "secondary" } }] };
  const prof = FL.analyzeFatigue([s1, s2], { now: NOW });
  assert.equal(prof.empty, false);
  assert.equal(prof.byGroup.Triceps.limitedHits, 2);
  assert.equal(prof.byGroup.Triceps.volumeFactor, 1.1, "synergist limiting multiple lifts gets a modest volume bump");

  const cleared = FL.analyzeFatigue([s1, { id: "s3", date: daysAgo(1), exercises: [{ ...benchEx }] }], { now: NOW });
  assert.equal(cleared.empty, true, "a newer session with no limiter clears the active flag");

  const over = FL.analyzeFatigue([
    { id: "t1", date: daysAgo(8), exercises: [{ name: "Cable Pushdowns", key: "cable pushdowns", primaryMuscles: ["Triceps"], fatigue: { muscle: "Triceps", mode: "rir", value: 0, rir: 0, role: "target" } }] },
    { id: "t2", date: daysAgo(2), exercises: [{ name: "Skull Crushers", key: "skull crushers", primaryMuscles: ["Triceps"], fatigue: { muscle: "Triceps", mode: "rir", value: 1, rir: 1, role: "target" } }] },
  ], { now: NOW });
  assert.equal(over.byGroup.Triceps.volumeFactor, 0.9, "over-fatigued target group eases volume slightly");
});

test("smart-planner deprioritizes lifts with recurring non-target limiters", () => {
  const fatigue = FL.analyzeFatigue([
    { id: "r1", date: daysAgo(9), exercises: [{ name: "Back Squats", baseName: "Back Squats", key: "back squats", primaryMuscles: ["Quads"], fatigue: { muscle: "lower back", mode: "rir", value: 0, rir: 0, role: "systemic" } }] },
    { id: "r2", date: daysAgo(2), exercises: [{ name: "Barbell Rows", baseName: "Barbell Rows", key: "barbell rows", primaryMuscles: ["Back"], fatigue: { muscle: "lower back", mode: "rir", value: 0, rir: 0, role: "systemic" } }] },
  ], { now: NOW });
  assert.equal(fatigue.systemic["lower back"], 2);
  const ctx = SP.makeCtx({ equipment: "Full Gym", goal: "Build Muscle", experience: "Intermediate", fatigue });
  const rankedRows = SP.ranked("hPull", ctx, "hypertrophy", new Set());
  assert.notEqual(rankedRows[0].name, "Barbell Rows", "supported row ranks ahead of lower-back-limited barbell row");
  const rankedSquat = SP.ranked("squat", ctx, "hypertrophy", new Set());
  assert.ok(["Leg Press", "Belt Squats", "Goblet Squats"].includes(rankedSquat[0].name), `got ${rankedSquat[0].name}`);
});

test("volumeTargets scales from fatigue while keeping MRV caps and unchanged defaults", () => {
  const a = PG.normalizeAnswers({ priorities: ["muscle", ...PG.PRIORITY_IDS.filter(x => x !== "muscle")], daysPerWeek: 4, equipment: "Full Gym" });
  const base = PG.volumeTargets(a);
  const bump = PG.volumeTargets(a, undefined, null, { empty: false, byGroup: { Triceps: { volumeFactor: 1.1 } } });
  const ease = PG.volumeTargets(a, undefined, null, { empty: false, byGroup: { Triceps: { volumeFactor: 0.9 } } });
  assert.ok(bump.Triceps.hi >= base.Triceps.hi && bump.Triceps.hi <= base.Triceps.mrv);
  assert.ok(ease.Triceps.hi <= base.Triceps.hi);
});

test("prescribeSets adapts rest, RIR, reps and sets from logged fatigue limiters", () => {
  const program = { answers: { sex: "male" }, primaryGoal: "Build Muscle", experience: "Intermediate", meso: { loadingWeeks: 6 } };
  const profile = { benchPress5RM: 185, squat5RM: 225, deadlift5RM: 275 };
  const lbSes = [{ id: "lb1", date: daysAgo(2), exercises: [{ ...benchEx, fatigue: { muscle: "lower back", mode: "rir", value: 1, rir: 1, role: "systemic" } }] }];
  const lbRx = PM.prescribeSets({ ...benchEx, targetRir: 2 }, program, null, { sessions: lbSes, profile, unit: "lb", now: NOW });
  assert.equal(lbRx.restDelta, 30);
  assert.equal(lbRx.rirDelta, 1);
  assert.equal(lbRx.sets[0].rir, 3);
  assert.match(lbRx.note, /wear a belt and brace hard/);

  const sec0 = [{ id: "t1", date: daysAgo(2), exercises: [{ ...benchEx, fatigue: { muscle: "Triceps", mode: "rir", value: 0, rir: 0, role: "secondary" } }] }];
  const sec0Rx = PM.prescribeSets({ ...benchEx, targetSets: 3 }, program, null, { sessions: sec0, profile, unit: "lb", now: NOW });
  assert.equal(sec0Rx.sets.length, 2, "0 RIR secondary limiter trims a set");
  assert.match(sec0Rx.note, /triceps fatigued first \(0 RIR\)/i);

  const sec2 = [{ id: "t2", date: daysAgo(2), exercises: [{ ...benchEx, fatigue: { muscle: "Triceps", mode: "rir", value: 2, rir: 2, role: "secondary" } }] }];
  const sec2Rx = PM.prescribeSets({ ...benchEx, targetSets: 3, targetRepMin: 8 }, program, null, { sessions: sec2, profile, unit: "lb", now: NOW });
  assert.ok(sec2Rx.sets[0].reps >= 10, "non-failure secondary limiter nudges reps up");
});

test("refreshFatigue rebuilds with continueMeso when inDepthTraining is enabled", () => {
  const store = L.freshStore();
  const t = L.training(store, "p1");
  t.settings.inDepthTraining = true;
  PM.buildFromAnswers(t, PG.defaultAnswers(), NOW);
  t.cycleStartDay = PM.weekStart(NOW - 14 * 864e5);
  t.sessions = [
    { id: "f1", date: daysAgo(9), exercises: [{ name: "Back Squats", baseName: "Back Squats", key: "back squats", primaryMuscles: ["Quads"], sets: [{ reps: 8, weight: 185, rir: 0, completed: true }], fatigue: { muscle: "lower back", mode: "rir", value: 0, rir: 0, role: "systemic" } }] },
    { id: "f2", date: daysAgo(2), exercises: [{ name: "Barbell Rows", baseName: "Barbell Rows", key: "barbell rows", primaryMuscles: ["Back"], sets: [{ reps: 8, weight: 135, rir: 0, completed: true }], fatigue: { muscle: "lower back", mode: "rir", value: 0, rir: 0, role: "systemic" } }] },
  ];
  const notes = PM.refreshFatigue(t, NOW);
  assert.ok(t.customProgram.fatigueSig, "fatigue signature recorded on rebuilt program");
  assert.equal(PM.mesoPosition(t, NOW).week, 3, "mesocycle week preserved");
  assert.ok(Array.isArray(notes));
  assert.deepEqual(PM.refreshFatigue(t, NOW), [], "idempotent when signature unchanged");
});

test("calendar partialDraft and account-sync round-trip limiter, fatigue and inDepthTraining", () => {
  const draft = CAL.snapshotPartialDraft([{
    ...benchEx,
    limiter: "Triceps",
    fatigue: { muscle: "Triceps", mode: "rir", value: 1, rir: 1, role: "secondary" },
    sets: [{ reps: 10, weight: 155, rir: 1, completed: false }],
  }]);
  assert.equal(draft.exercises[0].fatigue.muscle, "Triceps");
  const target = [{ ...benchEx, sets: [{ reps: 8, weight: 145, rir: 2, completed: false }] }];
  assert.equal(CAL.applyPartialDraft(target, draft), 1);
  assert.deepEqual(target[0].fatigue, { muscle: "Triceps", mode: "rir", value: 1, rir: 1, role: "secondary" });

  const store = L.freshStore(), p = L.addPlayer(store, { name: "Ada" });
  const t = L.training(store, p.id), g = L.game(store, p.id);
  t.profile = { name: "Ada", age: 30, weight: 140, height: 65, experienceLevel: "Intermediate", primaryGoals: ["Build Muscle"], availableEquipment: "Full Gym", unitPreference: "lb" };
  t.programming = PG.defaultAnswers();
  t.settings.inDepthTraining = true;
  g.onboarded = true;
  t.sessions = [{
    id: "ses-12345678", date: daysAgo(1), programName: "Upper A", duration: 1800, completed: true,
    exercises: [{ ...benchEx, limiter: "Triceps", fatigue: { muscle: "Triceps", mode: "rir", value: 1, rir: 1, role: "secondary" } }],
  }];
  const payload = AS.cloudPayload(null, { id: "u1", display_name: "Ada" }, store, p.id);
  assert.equal(payload.players[0].port.settings.inDepthTraining, true);
  assert.equal(payload.players[0].port.sessionsMeta["ses-12345678"].lifts[0].lim, "Triceps");
  assert.deepEqual(payload.players[0].port.sessionsMeta["ses-12345678"].lifts[0].lf, { m: "rir", v: 1, r: 1, ro: "secondary" });

  const mapped = AS.mapLegacyPlayer(payload.players[0]);
  assert.equal(mapped.sessions[0].exercises[0].limiter, "Triceps");
  assert.deepEqual(mapped.sessions[0].exercises[0].fatigue, { muscle: "Triceps", mode: "rir", value: 1, rir: 1, role: "secondary" });
  const store2 = L.freshStore(), p2 = L.addPlayer(store2, { name: "Ada" });
  AS.applyMapped(store2, p2.id, mapped);
  assert.equal(L.training(store2, p2.id).settings.inDepthTraining, true);
});

test("Settings UI and live workout card expose opt-in in-depth training and pause position without seconds", () => {
  const app = src("../app.mjs");
  const train = src("../views-train.mjs");
  assert.match(app, /name="inDepthTraining"/);
  assert.match(app, /In-depth training/);
  assert.match(train, /What fatigued…/);
  assert.match(train, /data-act="quickLimiter"/);
  assert.match(train, /name="limiterEffort"/);
  assert.match(train, /chip-pause">Pause \$\{TP\.pausePosition/, "the card names the pause spot (bottom/top), not a bare Pause that reads as the top");
  assert.match(train, /PM\.refreshFatigue\(t, Date\.now\(\)\)/);
});
