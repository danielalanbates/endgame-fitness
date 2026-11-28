// Golden cases ported from EngineSelfTest.swift, plus Gym Party and program rules.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as R from "../game-rules.mjs";
import * as P from "../programs.mjs";
import * as X from "../tools.mjs";
import * as GP from "../gym-party.mjs";
import * as L from "../local-game.mjs";
import { encodeCard, decodeCard, ERRORS } from "../player-card.mjs";
const t = 1794830400; // 2026-11-16T12:00:00Z Monday

test("calendar keys (EngineSelfTest)", () => {
  assert.equal(R.dayKey(t), "2026-11-16");
  assert.equal(R.weekKey(t), "2026-W47");
  assert.equal(R.weekKey(1798761600), "2026-W53");
  assert.equal(R.dayEnd(t), 1794873600);
  assert.equal(R.weekEnd(t), 1795392000);
});
test("quest hash and deterministic board", () => {
  assert.equal(R.hash32("player-1|daily|2026-11-16"), 1147006096);
  assert.equal(R.board("player-1", t).map(b => b.def.key).join(","), "log_workout,reps_100,react_friend,workouts_5,workouts_3");
});
test("workout XP, level curve, raid boss, season", () => {
  assert.equal(R.xpForWorkout(5000, 50, 1800), 389);
  assert.equal(R.xpForWorkout(0, 0, 200), 0);
  assert.equal(R.xpForWorkout(12345.5, 120, 4000), 817);
  assert.equal(R.xpForLevel(2), 116); assert.equal(R.levelForXP(115), 1); assert.equal(R.levelForXP(116), 2);
  assert.equal(R.bossForWeek(t).id, "rest_day_hydra"); assert.equal(R.weekStart(t), 1794787200);
  assert.equal(R.SEASON_ONE_START, 1793577600); assert.equal(R.xpRequiredForTier(5), 1700); assert.equal(R.tierForXp(2000), 5);
  assert.equal(R.rewardFor(1, 12).value, "aura_dawn");
});
test("streak shield + freeze cover, past, break", () => {
  let st = R.applySessionDay({}, "2026-11-01", 0); st = R.applySessionDay(st, "2026-11-02", 0);
  assert.equal(st.current, 2);
  const covered = R.applySessionDay({ ...st, freezes: 1 }, "2026-11-05", 1);
  assert.equal(covered.current, 3); assert.equal(covered.freezes, 0);
  assert.equal(R.applySessionDay(covered, "2026-10-01", 0).transition, "past");
  assert.equal(R.applySessionDay(covered, "2026-11-09", 0).current, 1);
});
test("talents gate and multiplier", () => {
  assert.ok(R.validateSpend({}, 3, "heavy_hands"));
  assert.equal(R.applyTalentEffects(100, { momentum: 2, iron_foundation: 1 }, { volume: 6000, streak: 0, friends: 0, inGuild: false }), 112);
});
test("PR baseline then beaten", () => {
  const rec = {};
  assert.equal(R.detectPRs([{ key: "bench", sets: [{ reps: 5, weight: 185 }] }], rec), 0);
  assert.equal(R.detectPRs([{ key: "bench", sets: [{ reps: 5, weight: 195 }] }], rec), 1);
});
test("hero class thresholds", () => {
  assert.equal(R.heroClass({ strength: 1 }, 2), "recruit");
  assert.equal(R.heroClass({ strength: .7 }, 5), "juggernaut");
  assert.equal(R.heroClass({ strength: .3, endurance: .3, mobility: .2, athletic: .2 }, 5), "paladin");
});
test("program catalog: 16 programs, prescriptions", () => {
  assert.equal(P.CATALOG.length, 16);
  assert.deepEqual(P.CATALOG[0].days[0].plan[0], { name: "Bench Press", sets: 3, repMin: 8, repMax: 12 });
  assert.deepEqual(P.parseTarget("Mobility Flow 10 min"), { name: "Mobility Flow", sets: 1, seconds: 600 });
  assert.equal(P.planFor("Plank", "3x8-12").seconds, 30);
  assert.equal(P.planFor("Farmer's Carry", "3x8-12").sets, 3);
});
test("quick builder and Smart Advisor split", () => {
  assert.deepEqual(P.generateCustomWorkout(3, 60, "Strength").map(w => w.workoutType), ["Push Day", "Pull Day", "Leg Day"]);
  assert.equal(P.generateExercises("push", 60, "Strength")[0], "Barbell Bench Press 5x5");
  assert.equal(P.resolvedSplit({ ...P.defaultConfig(), experience: "Intermediate", goal: "Build Muscle" }), "Power & Hypertrophy (PHUL)");
  const { schedule } = P.generateProgram({ ...P.defaultConfig(), split: "Push / Pull / Legs" });
  assert.equal(schedule.length, 12); // lcm(4 days, 3 sessions)
  assert.equal(schedule[4].dayOfWeek, "Monday · Wk 2");
});
test("rolling 3 on / 1 off today index", () => {
  const sched = ["A", "B", "C"].map(w => ({ workoutType: w, dayOfWeek: "", exercises: [] }));
  const state = { schedule: sched, scheduleMode: "rolling", cycleDaysOn: 3, cycleDaysOff: 1, cycleStartDay: new Date(2026, 10, 16).getTime() };
  const got = [0, 1, 2, 3, 4].map(d => P.todaysWorkout(state, new Date(2026, 10, 16 + d))?.workoutType ?? null);
  assert.deepEqual(got, ["A", "B", "C", null, "A"]);
});
test("mesocycle template week split", () => {
  assert.deepEqual(P.mesoTemplate("Muscle", 12).map(p => p.weeks), [5, 5, 2]);
  assert.deepEqual(P.mesoTemplate("General", 12).map(p => p.weeks), [4, 4, 4]);
});
test("tools and double progression", () => {
  assert.equal(Math.round(X.oneRepMax(200, 5)), 233);
  assert.equal(X.bmi(140, 64).category, "Normal weight");
  assert.deepEqual(X.plateMath(225, 45, "lb").plates, [45, 45]);
  assert.equal(X.plateMath(226, 45, "lb").exact, false);
  const ses = [{ id: "a", date: "2026-11-01", exercises: [{ key: "squat", sets: [{ reps: 10, weight: 200, completed: true }, { reps: 10, weight: 200, completed: true }] }] }];
  const s = X.suggestion({ key: "squat", tracking: "weighted", mechanic: "compound", primaryMuscles: ["quadriceps"] }, ses);
  assert.equal(s.kind, "increaseLoad"); assert.equal(s.weightLb, 210); assert.equal(s.targetReps, 6);
});
test("Gym Party damage, dedupe, defeat once, leaderboard", () => {
  assert.equal(GP.hitDamage(135, 8), 1080);
  assert.equal(GP.hitDamage(0, 10), 250);
  assert.equal(GP.hitDamage(100, 0), 0);
  assert.equal(GP.partyHP(3), 24000);
  let party = { boss: { hp: 2000, damage: 0, defeatedAt: null }, hits: [] };
  const h = { id: "h1", player: "A", damage: 1500, at: 1 };
  party = GP.applyHits(party, [h, h], 10).party;
  assert.equal(party.boss.damage, 1500);
  const r = GP.applyHits(party, [{ id: "h2", player: "B", damage: 600, at: 2 }], 11);
  assert.ok(r.defeatedNow); assert.equal(r.party.boss.defeatedAt, 11);
  assert.equal(GP.applyHits(r.party, [{ id: "h3", player: "B", damage: 1, at: 3 }], 12).defeatedNow, false);
  assert.deepEqual(GP.leaderboard(r.party.hits)[0], { player: "A", damage: 1500 });
  assert.ok(GP.validCode(GP.newCode())); assert.equal(GP.normalizeCode(" ab-c2 3d "), "ABC23D");
});
test("player card round trip and tamper detection", async () => {
  const code = await encodeCard({ v: 1, id: "p", n: "Ada/B", l: 2, pr: [{ x: "bench", w: 200 }] });
  assert.equal((await decodeCard("see " + code)).n, "Ada/B");
  await assert.rejects(decodeCard(code.replace("EGF1.ey", "EGF1.ez")), { message: ERRORS.badSignature });
  await assert.rejects(decodeCard("hello"), { message: ERRORS.notACard });
});
test("local game: workout applies XP, quests, raid, achievements; export/import", () => {
  const store = L.freshStore();
  const real = crypto.randomUUID.bind(crypto);
  crypto.randomUUID = () => "player-1"; // board for player-1 at t is log_workout,reps_100,react_friend,workouts_5,workouts_3
  const p = L.addPlayer(store, { name: "Ada" });
  crypto.randomUUID = real;
  const date = new Date((t - 3600) * 1000).toISOString();
  const session = { id: "s1", date, programName: "Push", duration: 2400, exercises: [{ key: "bench", name: "Bench Press", category: "strength", sets: Array.from({ length: 5 }, () => ({ reps: 5, weight: 200, completed: true })) }] };
  const res = L.applySession(store, p.id, session, { now: t, tzOffsetMin: 0 });
  assert.equal(res.xpGained, R.xpForWorkout(5000, 25, 2400));
  assert.ok(store.games[p.id].achievements.first_workout);
  assert.equal(L.applySession(store, p.id, session, { now: t }).duplicate, true);
  const raid = L.currentRaid(store, p.id, t);
  assert.equal(raid.damage[p.id], 5000);
  const quests = L.activeQuests(store, p.id, t);
  const q = quests.find(x => x.questKey === "log_workout");
  assert.ok(q, "a workout completes at least one quest (workouts / volume / minutes)");
  const before = store.games[p.id].xp;
  assert.equal(L.claimQuest(store, p.id, q.id, t).xp, q.xpReward);
  assert.equal(L.claimQuest(store, p.id, q.id, t).xp, 0);
  assert.equal(store.games[p.id].xp, before + q.xpReward);
  const exp = L.exportWorkouts([session]);
  assert.equal(L.importWorkouts([session], exp).error, "No new workouts in that file.");
  assert.equal(L.importWorkouts([], exp).added, 1);
  assert.equal(L.importWorkouts([], "{}").error, "That file is not an Endgame Fitness workout export.");
  const id = L.importPlayer(store, L.exportPlayer(store, p.id));
  assert.notEqual(id, p.id); assert.equal(store.players.length, 2);
});
test("no Apple Health, Game Center or forbidden phrase in the web UI", async () => {
  const { readFileSync, readdirSync } = await import("node:fs");
  const dir = new URL("../", import.meta.url);
  for (const f of readdirSync(dir).filter(f => /\.(mjs|html|css)$/.test(f) && !["engine.mjs", "native-programs.mjs"].includes(f))) {
    const src = readFileSync(new URL(f, dir), "utf8");
    assert.doesNotMatch(src, /HealthKit|Apple Health|Game Center|GameCenter|Endgame Engine/i, f);
  }
});

// Adversarial verification 2026-11-28: outputs hand-computed from the Swift source.
test("detectPRs follows GameRules.swift (best per rep count, e1RM baseline fixed before the loop)", () => {
  // known {5:100} → e1RM 117. Session 10x100 (133) then 8x100 (127): Swift counts both against 117 → 2.
  const rec = { bench: { 5: 100 } };
  assert.equal(R.detectPRs([{ key: "bench", sets: [{ reps: 10, weight: 100 }, { reps: 8, weight: 100 }] }], rec), 2);
  // Two sets at the same rep count beating the record are one PR (best per rep count).
  const rec2 = { bench: { 5: 100 } };
  assert.equal(R.detectPRs([{ key: "bench", sets: [{ reps: 5, weight: 110 }, { reps: 5, weight: 120 }] }], rec2), 1);
  assert.equal(rec2.bench[5], 120);
});
test("Tools calculators truncate like the Mac's Int()", () => {
  assert.equal(Math.trunc(X.oneRepMax(225, 5)), 262); // 262.5 → 262
  assert.equal(X.oneRepMax(225, 0), 0);
  assert.deepEqual(X.macros(2000, "Maintenance"), { protein: 150, carbs: 200, fats: 66 }); // 600/9 = 66.7 → 66
  assert.equal(X.tdee(150, 64, 30, "Female", "Moderate"), 2147); // BMR 1385.39 × 1.55 = 2147.35
  const b = X.bmi(145.6, 64); // 24.988… → Normal weight, shown "25.0"
  assert.equal(b.category, "Normal weight");
  assert.equal(b.value, "25.0");
});
test("lastPerformance merges every entry of the exercise in a session", () => {
  const s = [{ id: "a", date: "2026-11-20", exercises: [{ key: "sq", sets: [{ reps: 5, weight: 225, completed: true }] }, { key: "sq", sets: [{ reps: 5, weight: 235, completed: true }] }] }];
  assert.equal(X.lastPerformance("sq", s).sets.length, 2);
});
test("hero class uses the last 28 days only (LocalGame.affinity)", () => {
  const now = t;
  const g = { totalWorkouts: 6, sessions: {
    old1: { counted: true, performedAt: now - 40 * 86400, votes: { endurance: 50 } },
    new1: { counted: true, performedAt: now - 86400, votes: { strength: 9, endurance: 1 } },
  } };
  assert.equal(L.heroClassFor(g, now), "juggernaut");
});
