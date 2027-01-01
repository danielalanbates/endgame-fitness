// rir-every-rep.test.mjs — every planned exercise with reps rates RIR: myo-rep and rest-pause accessories, warm-up
// drills that count their reps, and stretches done for reps. Reopening an emptied exercise gives it a set to log.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const mem = new Map();
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i], get length() { return mem.size; } };
globalThis.document = {
  querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, documentElement: { dataset: {}, style: {} }, activeElement: null, hidden: false,
  createElement: () => ({ style: {}, remove() {}, setAttribute() {}, click() {}, classList: { add() {}, remove() {} }, append() {} }), body: { append() {} },
};
const core = await import("../core.mjs");
await import("../views-train.mjs");
const EF = await import("../effort.mjs");
const PT = await import("../plan-text.mjs");
const PG = await import("../program-generator.mjs");
const lib = JSON.parse(readFileSync(new URL("../exercise_library.json", import.meta.url), "utf8"));
core.setLibrary(Array.isArray(lib) ? lib : lib.exercises || Object.values(lib));
const appSrc = readFileSync(new URL("../app.mjs", import.meta.url), "utf8");

test("myo-reps and rest-pause are sets of reps: RIR, not RPE; club-style blocks keep their own flow", () => {
  for (const protocol of ["myo", "restpause"]) {
    const e = { name: "Cable Pushdowns", kind: "lift", tracking: "weighted", protocol };
    assert.equal(EF.isRirExercise(e), true, protocol);
    assert.equal(EF.isRated(e), true, protocol);
    assert.equal(EF.isClubBlock(e), false, protocol);
  }
  for (const protocol of ["emom", "amrap", "tabata", "chipper"]) {
    const e = { name: "Block", kind: "metcon", protocol };
    assert.equal(EF.isRirExercise(e), false, protocol);
    assert.equal(EF.isRated(e), false, protocol);
  }
});

test("a warm-up drill that counts its reps is one set of those reps", () => {
  assert.equal(PT.namedReps("Warm-up: Leg Swings (10 each leg)"), 10);
  assert.equal(PT.namedReps("Warm-up: Wall Slides (10)"), 10);
  assert.equal(PT.namedReps("Warm-up: Build-up Efforts (3 x 20 s, getting faster)"), null, "a timed build-up stays timed");
  assert.equal(PT.namedReps("Warm-up: Easy Cardio (Bike)"), null);
  const p = PT.repCounted(PT.parseTarget("Warm-up: Leg Swings (10 each leg) 1 min"));
  assert.equal(p.seconds, undefined); assert.equal(p.sets, 1); assert.equal(p.repMin, 10); assert.equal(p.repDrill, true);
  const ex = core.makeExercise("Warm-up: Leg Swings (10 each leg) 1 min");
  assert.notEqual(ex.tracking, "timed"); assert.equal(ex.targetRepMin, 10); assert.equal(ex.repDrill, true);
  assert.equal(EF.isRirExercise({ ...ex, kind: "warmup" }), true);
  const cardio = core.makeExercise("Warm-up: Easy Cardio (Bike) 5 min");
  assert.equal(cardio.tracking, "timed", "a warm-up by the clock stays timed (RPE)");
});

test("anything planned in reps is logged in reps, whatever its name suggests", () => {
  const ex = core.makeExercise("World's Greatest Stretch 1x5");
  assert.notEqual(ex.tracking, "timed"); assert.equal(ex.repDrill, true);
  assert.equal(core.makeExercise("Plank 3x30s").tracking, "timed");
  const ramp = core.makeExercise({ name: "Warm-up: Ramp-up Sets for Back Squats", sets: 3, repMin: 5, repMax: 5 });
  assert.notEqual(ramp.tracking, "timed");
});

test("every generated exercise with reps rates RIR, across goals, gear and session lengths", () => {
  const misses = new Set();
  let checked = 0;
  for (const goal of ["Longevity", "Muscle", "Strength", "Fat Loss", "CrossFit", "Powerlifting", "General Fitness"])
    for (const equipment of ["Full Gym", "Home Gym", "Minimal", "Bodyweight"])
      for (const sessionLength of [45, 90]) {
        let prog; try { prog = PG.generateProgram({ ...PG.defaultAnswers(), goal, equipment, sessionLength }); } catch { continue; }
        for (const d of prog.days || []) for (const it of d.items || []) {
          if (["cardio", "intervals", "walk", "metcon"].includes(it.kind)) continue;
          const ex = core.makeExercise(PT.parseTarget(PG.itemLine(it)));
          ex.kind = it.kind;
          if ((ex.targetRepMin == null && !["myo", "restpause"].includes(ex.protocol)) || ex.tracking === "timed") continue;
          checked++;
          if (!EF.isRirExercise(ex)) misses.add(`${goal}/${equipment}: ${ex.name}`);
        }
      }
  assert.ok(checked > 200, `checked ${checked}`);
  assert.deepEqual([...misses], []);
});

test("reopening an exercise whose every set was deleted gives it one set to log", () => {
  core.store.players = [{ id: "p1", name: "Probe" }]; core.store.currentPlayerId = "p1";
  const t = core.T();
  t.active = { id: "w1", dayIndex: 0, exercises: [{ id: "e1", name: "Dumbbell Curls", kind: "lift", tracking: "weighted", targetRepMin: 10, targetRepMax: 12, targetRir: 2, sets0: 1, closed: false, sets: [{ reps: 10, weight: 20, completed: false }] }] };
  core.actions.deleteSet({ dataset: { ei: "0", si: "0" } });
  const e = t.active.exercises[0];
  assert.equal(e.closed, true);
  core.actions.reopenEx({ dataset: { ei: "0" } });
  assert.equal(e.closed, false);
  assert.equal(e.sets.length, 1, "no bare column headers");
  assert.equal(e.sets[0].reps, 10, "starts at the planned reps");
  assert.equal(e.sets[0].rir, 2);
});

test("the PIN box only offers to keep a PIN that is set", () => {
  assert.match(appSrc, /p\?\.pinHash \? "New PIN \(leave empty to keep\)" : "4-digit PIN"/);
  assert.match(appSrc, /usePin && \(pin \|\| !existing\?\.pinHash\)/, "turning the lock on needs a PIN");
});
