// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
// Regression suite ensuring unowned dumbbell sizes (e.g., missing 35 lb pair) are never prescribed
// across prescriptions, autoregulation, micro-cycle steps, estimates, ramp-up sets, trims, or active workouts.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as RP from "../ramp.mjs";
import * as MC from "../micro-cycle.mjs";

const NO_35 = [5, 10, 15, 20, 25, 30, 40, 45, 50];
const baseAnswers = () => PG.normalizeAnswers({
  ...PG.defaultAnswers(),
  equipment: "Home Gym",
  gear: ["dumbbell", "bench"],
  weights: { dumbbell: NO_35 },
  weightsUnit: "lb",
});
const day = n => new Date(Date.UTC(2026, 11, n)).toISOString();

test("ramp-up sets for a 50 lb dumbbell lift never prescribe a missing 35 lb pair", () => {
  const withoutOwned = RP.rampSets(50, { unit: "lb", implement: "dumbbell", reps: 8 });
  assert.ok(withoutOwned.some(s => s.weight === 35), "baseline without ownedWeights hits 70% = 35 lb");
  const withOwned = RP.rampSets(50, { unit: "lb", implement: "dumbbell", reps: 8, ownedWeights: NO_35, weightsUnit: "lb" });
  assert.ok(withOwned.length >= 2);
  assert.ok(withOwned.every(s => NO_35.includes(s.weight) && s.weight < 50), JSON.stringify(withOwned));
  assert.ok(!withOwned.some(s => s.weight === 35), "35 lb must never appear in ramp-up sets");
});

test("placeRamps respects ownedFor callback for dumbbells", () => {
  const exs = [
    { name: "Warm-up: Ramp-up Sets for Dumbbell Bench Press (2-3 lighter sets)", kind: "warmup", sets: [] },
    { name: "Dumbbell Bench Press", baseName: "Dumbbell Bench Press", kind: "lift", implement: "dumbbell", targetRepMin: 8, sets: [{ reps: 8, weight: 50, completed: false }] },
  ];
  RP.placeRamps(exs, { unit: "lb", ownedFor: imp => (imp === "dumbbell" ? NO_35 : null), weightsUnit: "lb" });
  assert.equal(exs[0].ramp, true);
  assert.ok(exs[0].sets.every(s => NO_35.includes(s.weight)), JSON.stringify(exs[0].sets));
  assert.ok(!exs[0].sets.some(s => s.weight === 35));
});

test("estimateLoad snaps dumbbell weights to owned list (never returns 35 lb)", () => {
  const a = baseAnswers();
  for (const bench5 of [140, 155, 165, 175, 185, 195, 205]) {
    const est = PM.estimateLoad("Dumbbell Bench Press", { benchPress5RM: bench5 }, a, 8, 2, "lb", "dumbbell");
    if (est != null) {
      assert.ok(NO_35.includes(est), `bench5=${bench5} produced unowned ${est} lb`);
      assert.notEqual(est, 35);
    }
  }
});

test("micro-cycle regulate honors snap callback so stepping up from 30 lb skips 35 lb", () => {
  const ex = { name: "Dumbbell Bench Press", key: "Dumbbell_Bench_Press", tracking: "weighted", targetRepMin: 8, targetRepMax: 12, targetSets: 3 };
  const last = { sets: [{ reps: 12, weight: 30 }, { reps: 12, weight: 30 }, { reps: 12, weight: 30 }], planned: 3, repMin: 8, repMax: 12 };
  const rx = { sets: [{ reps: 8, weight: 30 }, { reps: 8, weight: 30 }, { reps: 8, weight: 30 }], note: "" };
  const snap = w => PM.snapToOwned(w, "dumbbell", baseAnswers(), "lb");
  const out = MC.regulate(rx, ex, { last, unit: "lb", equipment: "dumbbell", snap });
  assert.ok(out.sets.every(s => NO_35.includes(s.weight)), JSON.stringify(out.sets));
  assert.ok(!out.sets.some(s => s.weight === 35));
});

test("prescribeSets across progression models never returns missing 35 lb dumbbells", () => {
  const a = baseAnswers();
  const p = PG.generateProgram(a);
  const ex = { name: "Dumbbell Bench Press", baseName: "Dumbbell Bench Press", key: "Dumbbell_Bench_Press", tracking: "weighted", kind: "lift", implement: "dumbbell", targetRepMin: 8, targetRepMax: 12, targetSets: 3, targetRir: 2 };
  for (const w of [30, 35, 40, 45, 50]) {
    const sessions = [{ id: `s-${w}`, date: day(18), exercises: [{ name: "Dumbbell Bench Press", key: "Dumbbell_Bench_Press", targetRepMin: 8, targetRepMax: 12, sets: [1, 2, 3].map(() => ({ reps: 12, weight: w, rir: 2, completed: true })) }] }];
    const rx = PM.prescribeSets(ex, p, { week: 2, total: 5, deload: false, rir: 2 }, { sessions, unit: "lb" });
    assert.ok(rx.sets.every(s => NO_35.includes(s.weight)), `history w=${w} produced ${JSON.stringify(rx.sets)}`);
    assert.ok(!rx.sets.some(s => s.weight === 35));
  }
});

test("markWeightMissing removes 35 lb from Full Gym or Home Gym and immediately re-snaps active sets", () => {
  const t = {
    programming: PG.normalizeAnswers({ ...PG.defaultAnswers(), equipment: "Full Gym" }),
    customProgram: PG.generateProgram({ ...PG.defaultAnswers(), equipment: "Full Gym" }),
    active: {
      exercises: [
        { name: "Warm-up: Ramp-up Sets for Dumbbell Bench Press", ramp: true, implement: "dumbbell", sets: [{ reps: 8, weight: 25, completed: false }, { reps: 5, weight: 35, completed: false }] },
        { name: "Dumbbell Bench Press", baseName: "Dumbbell Bench Press", implement: "dumbbell", sets: [{ reps: 8, weight: 35, completed: false }, { reps: 8, weight: 35, completed: false }] },
      ],
    },
  };
  const res = PM.markWeightMissing(t, "dumbbell", 35, "lb");
  assert.equal(res.removed, true);
  assert.equal(res.weight, 35);
  assert.ok(!t.programming.weights.dumbbell.includes(35), "35 removed from owned list");
  assert.ok(!t.customProgram.answers.weights.dumbbell.includes(35), "35 removed from active program answers");
  assert.ok(t.active.exercises[0].sets.every(s => s.weight !== 35), "ramp-up sets snapped away from 35");
  assert.ok(t.active.exercises[1].sets.every(s => s.weight === 30), "working sets snapped to 30 lb");
});

test("views-train and views-checkin use strategic autoregulation and pass ownedFor into placeRamps", () => {
  const train = readFileSync(new URL("../views-train.mjs", import.meta.url), "utf8");
  const checkin = readFileSync(new URL("../views-checkin.mjs", import.meta.url), "utf8");
  assert.match(train, /CK\.strategicTrim\(exercises/);
  assert.match(train, /ownedFor:\s*imp\s*=>\s*PM\.ownedList\(imp,\s*oa\)/);
  assert.match(train, /RP\.placeRamps\(exercises,\s*rampCtx\(/);
  assert.match(train, /data-act="missingWeight"/);
  assert.match(checkin, /CK\.strategicAdjust\(a\.exercises/);
  assert.match(checkin, /RP\.rampSets\(first\.weight/);
});

test("landmine press is never programmed unless landmine equipment is explicitly ticked", () => {
  const fullGym = PG.normalizeAnswers({ ...PG.defaultAnswers(), equipment: "Full Gym" });
  const barbellOnly = PG.normalizeAnswers({ ...PG.defaultAnswers(), equipment: "Home Gym", gear: ["barbell"], gearExact: false });
  const withLandmine = PG.normalizeAnswers({ ...PG.defaultAnswers(), equipment: "Home Gym", gear: ["barbell", "landmine"], gearExact: true });
  assert.ok(!PG.gearList(barbellOnly).includes("landmine"), "barbell alone must never imply a landmine");
  assert.ok(PG.gearList(withLandmine).includes("landmine"), "explicitly ticked landmine is honored");
  for (const ans of [fullGym, barbellOnly]) {
    const p = PG.generateProgram({ ...ans, injuries: ["Shoulder"], daysPerWeek: 4, sessionLength: 60 });
    const names = p.days.flatMap(d => d.items.map(it => it.name));
    assert.ok(!names.some(n => /landmine/i.test(n)), `unexpected landmine in ${names.join(", ")}`);
  }
});

test("resumeBar is wired into the main app shell so it appears on every page when a workout is open", async () => {
  const appSrc = readFileSync(new URL("../app.mjs", import.meta.url), "utf8");
  assert.match(appSrc, /export function resumeBar\(/);
  assert.match(appSrc, /\$\{offlineBar\(\)\}\$\{resumeBar\(\)\}\$\{content\(\)\}/);
  assert.match(appSrc, /data-act="resumeWorkout"/);
});
