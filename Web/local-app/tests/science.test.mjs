// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as S from "../science.mjs";
import * as E from "../engine.mjs";

const lib = E.exercises;
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test("e1RM blends Epley/Brzycki and counts RIR", () => {
  assert.equal(S.e1rm(100, 1), 100);
  near(S.e1rm(100, 5), (100 * (1 + 5 / 30) + 100 * 36 / 32) / 2, 0.01);
  assert.equal(S.e1rm(100, 8, 2), S.e1rm(100, 10, 0));
  assert.ok(S.e1rm(100, 20) > S.e1rm(100, 12));
  assert.equal(S.e1rm(0, 5), 0);
  near(S.loadFor(S.e1rm(80, 8, 2), 8, 2), 80, 0.001);
  assert.equal(S.rpeToRir(8), 2);
});

test("double progression: reps first, then load at top of range with reserve", () => {
  const sets = (w, r, rir) => [{ weight: w, reps: r, rir, done: true }, { weight: w, reps: r, rir, done: true }];
  const mid = S.prescribe({ sets: sets(60, 9, 2), low: 8, high: 12 });
  assert.equal(mid.action, "reps"); assert.equal(mid.weight, 60); assert.equal(mid.reps, 10);
  const top = S.prescribe({ sets: sets(60, 12, 2), low: 8, high: 12 });
  assert.equal(top.action, "load"); assert.ok(top.weight >= 62.5); assert.equal(top.reps, 8);
  assert.ok(top.weight <= 66.25, "capped at +10% (rounded to 1.25)");
  const lower = S.prescribe({ sets: sets(100, 12, 2), low: 8, high: 12, lower: true });
  assert.ok(lower.weight >= 105);
});

test("RIR autoregulation reduces grinding and recalibrates sandbagging", () => {
  const hard = S.prescribe({ sets: [{ weight: 80, reps: 6, rir: 0, done: true }], low: 8, high: 12, targetRir: 2 });
  assert.equal(hard.action, "reduce"); assert.ok(hard.weight < 80);
  const easy = S.prescribe({ sets: [{ weight: 40, reps: 10, rir: 5, done: true }], low: 8, high: 12, targetRir: 2 });
  assert.equal(easy.action, "recalibrate"); assert.ok(easy.weight > 40);
  const bw = S.prescribe({ sets: [{ weight: 0, reps: 15, rir: 2, done: true }], low: 8, high: 15 });
  assert.equal(bw.action, "harder-variation");
});

test("mesocycle ramps MEV→MAV under MRV, RIR 3→1, ends in deload", () => {
  const m = S.mesocycle({ weeks: 5 });
  assert.equal(m.length, 5); assert.ok(m[4].deload); assert.equal(m[0].rir, 3); assert.equal(m[3].rir, 1);
  for (const mu of S.REQUIRED_MUSCLES) {
    const L = S.landmarks(mu);
    const ws = m.map(w => S.weeklySetsFor(mu, w.volume));
    assert.equal(ws[0], L.mev);
    for (let i = 1; i < 4; i++) assert.ok(ws[i] >= ws[i - 1]);
    assert.ok(ws[3] < L.mrv); assert.ok(ws[4] < ws[0]);
  }
});

test("deloads trigger on schedule and on fatigue", () => {
  assert.deepEqual(S.shouldDeload({ week: 2, mesoWeeks: 5 }).deload, false);
  const s = S.shouldDeload({ week: 5, mesoWeeks: 5 }); assert.ok(s.deload && s.scheduled && !s.fatigue);
  for (const sig of [{ readiness: 2 }, { rirDrift: 2 }, { e1rmDropPct: 6 }, { missedRepSessions: 2 }]) {
    const r = S.shouldDeload({ week: 2, mesoWeeks: 5, ...sig }); assert.ok(r.deload && r.fatigue, JSON.stringify(sig));
  }
});

test("selection respects equipment and injuries; plateau triggers a swap", () => {
  assert.equal(S.selectExercise(lib, "push", { equipment: "gym" }).id, "bench");
  assert.equal(S.selectExercise(lib, "push", { equipment: "gym", injuries: ["shoulder"] }).id, "pushup");
  assert.equal(S.selectExercise(lib, "squat", { equipment: "gym", injuries: ["knee"] }), null);
  assert.equal(S.selectExercise(lib, "hinge", { equipment: "gym", injuries: ["lowBack"] }).id, "bridge");
  assert.equal(S.detectPlateau([100, 102, 104, 106, 106, 105, 106, 105.5]).plateau, true);
  assert.equal(S.detectPlateau([100, 102, 104, 106, 108, 110, 112, 114]).plateau, false);
  assert.equal(S.swapExercise(lib, "bench", { equipment: "gym" }).pattern, "push");
});

test("generated programs: 2x frequency, DUP, within landmarks, audit >= 90", () => {
  const scores = [];
  for (const equipment of ["gym", "dumbbells", "bodyweight"])
    for (const goal of ["strength", "muscle", "balanced"])
      for (const days of [3, 4, 5, 6])
        for (const minutes of [45, 60, 90]) {
          const prog = S.generateProgram(lib, { goal, equipment, days, minutes });
          for (const s of prog.sessions) for (const e of s.exercises) {
            assert.ok(S.allowedEquipment(equipment).includes(E.byId(e.id).equipment));
            assert.ok(e.low < e.high && e.rir >= 0 && e.rir <= 4);
          }
          const a = S.auditProgram(prog, { library: lib });
          assert.ok(a.score >= 90, `${equipment}/${goal}/${days}d/${minutes}m scored ${a.score}: ${JSON.stringify(a.deficiencies)}`);
          assert.equal(a.scores.frequency, 100);
          scores.push(a.score);
        }
  assert.ok(Math.min(...scores) >= 90);
});

test("deload week of generated program halves sets", () => {
  const w1 = S.generateProgram(lib, { goal: "muscle", equipment: "gym", days: 4, minutes: 60 }, { week: 1 });
  const w5 = S.generateProgram(lib, { goal: "muscle", equipment: "gym", days: 4, minutes: 60 }, { week: 5 });
  const total = p => p.sessions.flatMap(s => s.exercises).reduce((a, e) => a + e.sets, 0);
  assert.ok(total(w5) < total(w1)); assert.equal(w5.sessions[0].exercises[0].rir, 4);
});

const bro = {
  sessions: [
    ["Chest", ["bench", "dbpress", "pushup"]], ["Back", ["row", "dbrow", "prone"]],
    ["Shoulders", ["ohp", "machinepress", "pike"]], ["Legs", ["bsquat", "split", "deadlift", "calf"]],
  ].map(([name, ids]) => ({ name, exercises: ids.map(id => ({ id, sets: 3, low: 10, high: 10, rest: 90 })) })),
};

test("naive bro split (3x10, same weight forever) scores far lower with concrete deficiencies", () => {
  const a = S.auditProgram(bro, { library: lib, progression: "none" });
  const g = S.auditProgram(S.generateProgram(lib, { goal: "muscle", equipment: "gym", days: 4, minutes: 60 }), { library: lib });
  assert.ok(a.score < 50, "bro split scored " + a.score);
  assert.ok(g.score - a.score >= 40);
  const dims = new Set(a.deficiencies.map(d => d.dimension));
  for (const d of ["frequency", "repRanges", "progression", "autoregulation", "periodization", "plateau", "volume"]) assert.ok(dims.has(d), d);
});

test("audit flags equipment, injury, short rest and over-MRV volume", () => {
  const p = { sessions: [{ name: "X", exercises: [{ id: "bench", sets: 30, low: 8, high: 12, rest: 30 }] }] };
  const a = S.auditProgram(p, { library: lib, equipment: "bodyweight", injuries: ["shoulder"] });
  const t = a.deficiencies.map(d => d.text).join("\n");
  assert.match(t, /equipment/); assert.match(t, /injured/); assert.match(t, /too short/); assert.match(t, /MRV/);
});

test("engine wrappers stay compatible", () => {
  const p = E.newPlayer("A", "muscle", "gym", 4, 60);
  const plan = E.makeSciencePlan(p);
  assert.ok(plan.id && plan.sessions.length === 4);
  assert.ok(E.auditPlan(p, plan).score >= 90);
  assert.ok(E.auditPlan(p).score < E.auditPlan(p, plan).score);
  p.plan = plan;
  const active = E.startWorkout(p);
  assert.ok(active.exercises.length > 0);
  const nl = E.nextLoadScience(p, "bench", 8, 12);
  assert.equal(nl.action, "start");
});

test("outcome telemetry: strength rate per lift and weekly adherence", () => {
  const ago = d => new Date(Date.now() - d * 864e5).toISOString();
  const ses = (d, w, r) => ({ date: ago(d), programName: "Upper", exercises: [{ key: "bench", name: "Bench Press", sets: [{ weight: w, reps: r, completed: true }] }] });
  // 200x5 two months ago, 210x5 last week: e1RM rose, rate is positive.
  const sessions = [ses(70, 200, 5), ses(56, 200, 5), ses(42, 205, 5), ses(6, 210, 5)];
  const rates = S.strengthRates(sessions);
  assert.equal(rates.length, 1);
  assert.equal(rates[0].key, "bench");
  assert.ok(rates[0].pct30 > 0, `gaining: ${rates[0].pct30}%/30d`);
  assert.ok(rates[0].spanDays >= 60);
  // One exposure only: no rate. Bodyweight-only sets: skipped.
  assert.deepEqual(S.strengthRates([ses(6, 210, 5)]), []);
  assert.deepEqual(S.strengthRates([{ date: ago(6), exercises: [{ key: "pushup", sets: [{ weight: 0, reps: 20, completed: true }] }] }]), []);
  // Adherence: sessions in 3 of the last 12 rolling weeks; recovery sessions don't count.
  const withRest = [...sessions, { date: ago(20), programName: "Recovery Session", exercises: [] }];
  const adh = S.adherenceWeeks(withRest);
  assert.equal(adh.total, 12); assert.ok(adh.active >= 3, `active weeks: ${adh.active}`);
  assert.equal(S.adherenceWeeks(withRest, { isTraining: () => false }).active, 0);
  assert.equal(S.adherenceWeeks([]).active, 0);
});

test("outcome nutrition: weigh-in trend and adaptive calorie targets", () => {
  const ago = d => { const t = new Date(Date.now() - d * 864e5); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
  // Steady loss of ~0.7%/wk over 8 weeks from 200 lb.
  const loss = Array.from({ length: 15 }, (_, i) => ({ d: ago(56 - i * 4), lb: +(200 * (1 - 0.007 * (i * 4) / 7)).toFixed(1) }));
  const trend = S.weighinTrend(loss);
  assert.ok(trend && trend.entries === 15 && trend.spanDays >= 49);
  assert.ok(trend.pctPerWeek < -0.4 && trend.pctPerWeek > -1.1, `trend ${trend.pctPerWeek}%/wk`);
  assert.equal(S.recommendCalories({ calories: 2200, goal: "loss", trend }).action, "hold");
  // Stalled cut over 7 weeks: diet break, not a deeper cut.
  const stall = Array.from({ length: 14 }, (_, i) => ({ d: ago(49 - i * 4), lb: 190 + (i % 2) * 0.2 }));
  const stalled = S.weighinTrend(stall);
  assert.ok(stalled && Math.abs(stalled.pctPerWeek) < 0.2);
  const brk = S.recommendCalories({ calories: 2000, goal: "loss", trend: stalled });
  assert.equal(brk.action, "diet-break"); assert.ok(brk.calories > 2000);
  // Crashing: add back. No data: hold.
  assert.equal(S.recommendCalories({ calories: 2000, goal: "loss", trend: { pctPerWeek: -1.8, spanDays: 30 } }).action, "add");
  assert.equal(S.recommendCalories({ calories: 2000, goal: "loss", trend: null }).action, "hold");
  assert.equal(S.weighinTrend([{ d: ago(3), lb: 200 }]), null);
  assert.equal(S.recommendCalories({ calories: 1600, goal: "loss", trend: { pctPerWeek: 0.5, spanDays: 30 } }).calories >= 1500, true);
});
