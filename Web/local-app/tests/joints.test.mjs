import test from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as J from "../joints.mjs";
import * as SP from "../smart-planner.mjs";

const P = ["muscle", "strength", "longevity", "mobility", "fatloss", "conditioning", "sport"];
test("joint profiles: free-weight end-range work scores higher than cable/band; heavy overhead is a 1-day lift", () => {
  const by = n => SP.CATALOG.find(m => m.name === n);
  assert.ok(J.peakStress(by("Lateral Raises")) > J.peakStress(by("Cable Lateral Raises")));
  assert.ok(J.peakStress(by("Cable Lateral Raises")) > J.peakStress(by("Band Lateral Raises")));
  assert.equal(J.weeklyLimit(by("Lateral Raises"), { jointCare: true }), 1);
  assert.equal(J.weeklyLimit(by("Overhead Press"), {}), 1);
  for (const m of SP.CATALOG) { const p = J.jointProfile(m); for (const v of Object.values(p)) assert.ok(v >= 0 && v <= 3, m.name); }
});
test("no generated week breaks a joint repeat limit (where an alternative exists), across priorities, days, gear and ages", () => {
  let n = 0, breaches = 0, lateral3 = 0;
  for (const first of P) for (const second of P) if (second !== first) for (const days of [3, 5, 6]) for (const equipment of ["Full Gym", "Home Gym", "Minimal"]) for (const age of [25, 60]) {
    const priorities = [first, second, ...P.filter(x => x !== first && x !== second)];
    const p = PG.generateProgram({ ...PG.defaultAnswers(), priorities, daysPerWeek: days, equipment, age, trainingYears: 8 });
    n++;
    breaches += J.repeatBreaches(p.days, PG.jointOpts(p.config)).filter(b => b.pattern || !SP.isCompound(SP.CATALOG.find(m => m.name === b.name)?.pattern)).length;
    if (priorities.indexOf("longevity") <= 2) {
      const c = p.days.filter(d => d.items.some(it => it.kind === "lift" && it.pattern === "lateral")).length;
      if (c >= 3) lateral3++;
    }
  }
  assert.ok(n > 200);
  assert.equal(breaches, 0, "isolation repeat breaches");
  assert.equal(lateral3, 0, "longevity in the top 3: lateral raises never 3 days a week");
});
test("program swaps respect the weekly joint limits", () => {
  const p = PG.generateProgram({ ...PG.defaultAnswers(), priorities: ["longevity", "muscle"], daysPerWeek: 5, trainingYears: 4 });
  const opts = PG.jointOpts(p.config);
  p.days.forEach((d, di) => d.items.forEach((it, ii) => {
    for (const name of PM.swapOptions(p, di, ii)) {
      const q = PM.applySwap(p, di, ii, name);
      assert.ok(!J.repeatBreaches(q.days, opts).some(b => b.name === name), `${name} swap breaks its weekly limit`);
    }
  }));
});
test("saved v3 generated programs rebuild under the joint rules and keep their mesocycle week", () => {
  const DAY = 86400000, t0 = Date.UTC(2026, 10, 2, 12), later = t0 + 15 * DAY, t = {};
  PM.buildFromAnswers(t, { ...PG.defaultAnswers(), priorities: ["muscle", "strength", "longevity"], daysPerWeek: 6, equipment: "Home Gym", trainingYears: 8, age: 25 }, t0);
  t.programModel = 3;
  const week = PM.mesoPosition(t, later).week;
  assert.equal(PM.ensureProgram(t, { onboarded: true }, later), true);
  assert.equal(t.programModel, PM.MODEL_VERSION);
  assert.equal(PM.mesoPosition(t, later).week, week);
  assert.ok(t.customProgram.config.jointCare);
});
