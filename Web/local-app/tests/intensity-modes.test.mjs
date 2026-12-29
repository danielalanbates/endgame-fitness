// intensity-modes.test.mjs — the Build Your Program intensity choice: balanced, max time, all-out.
// From Daniel's report on 2026-12-19: "i would like an option in the program builder for the user to maximize
// their programming within their time restraints. and also to do an all-out mode that programs the maximum
// possible workload for the given individual and their goals".
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";
import * as SP from "../smart-planner.mjs";

const base = { ...PG.defaultAnswers(), daysPerWeek: 4, sessionLength: 90, equipment: "Full Gym", trainingYears: 3, priorities: ["muscle", "strength", "longevity", "mobility"] };
// Long single sessions bind the per-move set caps instead of the clock, so the modes separate cleanly here.
const longBase = { ...PG.defaultAnswers(), daysPerWeek: 3, sessionsPerDay: 1, sessionLength: 120, sessionLengthAuto: false, equipment: "Full Gym", trainingYears: 5, priorities: ["muscle", "strength", "longevity", "mobility"] };

test("intensity defaults to balanced and validates", () => {
  assert.equal(PG.defaultAnswers().intensity, "balanced");
  assert.equal(PG.normalizeAnswers({}).intensity, "balanced", "missing reads as balanced");
  assert.equal(PG.normalizeAnswers({ intensity: "silly" }).intensity, "balanced", "unknown reads as balanced");
  assert.equal(PG.normalizeAnswers({ intensity: "maxTime" }).intensity, "maxTime");
  assert.equal(PG.normalizeAnswers({ intensity: "allOut" }).intensity, "allOut");
});

test("all-out pushes weekly volume targets to the MRV caps", () => {
  const norm = PG.volumeTargets(PG.normalizeAnswers(base));
  const maxed = PG.volumeTargets(PG.normalizeAnswers({ ...base, intensity: "allOut" }));
  for (const g of Object.keys(maxed)) assert.ok(maxed[g].hi >= norm[g].hi, `${g}: all-out targets at least as much volume`);
  assert.ok(Object.values(maxed).some(g => g.hi === g.mrv && g.mrv > 0), "at least one group sits exactly at its MRV cap");
});

test("all-out runs the mesocycle a rep harder; max time keeps balanced effort", () => {
  const rir = mode => PG.generateProgram({ ...base, intensity: mode }).meso.weeks.filter(w => !w.deload && !w.peak).map(w => w.rir);
  const bal = rir("balanced"), all = rir("allOut"), mt = rir("maxTime");
  assert.deepEqual(mt, bal, "max time changes volume, not effort");
  assert.ok(all.length && all.every((r, i) => r <= bal[i] - (i === 0 ? 1 : 0)) && all[0] === bal[0] - 1, `all-out runs harder (floor 1 RIR): ${all} vs ${bal}`);
});

test("all-out programs at least as much work as balanced on the same answers", () => {
  const sets = mode => PG.generateProgram({ ...base, intensity: mode }).days.flatMap(d => d.items).filter(i => i.kind === "lift").reduce((a, it) => a + (it.sets || 0), 0);
  assert.ok(sets("allOut") >= sets("balanced"), "all-out does not program less");
});

test("the set caps rise per mode and unknown reads as balanced", () => {
  const caps = mode => { const c = SP.makeCtx({ experience: "Intermediate", intensity: mode }); return [c.maxSets, c.isoSets, c.maxExercises]; };
  assert.deepEqual(caps(undefined), [5, 3, 7], "no key reads as balanced");
  assert.deepEqual(caps("silly"), [5, 3, 7], "unknown reads as balanced");
  assert.deepEqual(caps("balanced"), [5, 3, 7]);
  assert.deepEqual(caps("maxTime"), [5, 3, 8], "max time: one more move, never more than five sets of a lift");
  assert.deepEqual(caps("allOut"), [6, 4, 9], "all-out: a set per move and two more moves");
  const starts = mode => SP.makeCtx({ experience: "Intermediate", intensity: mode }).compoundSets;
  assert.deepEqual([starts("balanced"), starts("maxTime"), starts("allOut")], [3, 4, 4], "the big lifts start a set higher when the player asks for more");
  for (const exp of ["Beginner", "Intermediate", "Advanced", "Veteran"]) for (const mode of ["minimum", "balanced", "maxTime", "allOut", "maxTraining"]) for (const age of [16, 30, 60]) {
    const c = SP.makeCtx({ experience: exp, intensity: mode, age });
    assert.ok(c.maxSets <= 6 && c.isoSets + 1 <= c.maxSets, `${exp} ${mode} ${age}: no lift over six sets, an isolation move never over a compound`);
    assert.ok(c.isoSets >= 1 && c.maxSets >= 3, `${exp} ${mode} ${age}: caps leave room to train`);
  }
});

test("the modes form a work ladder on long sessions: balanced <= max time <= all-out", () => {
  const work = mode => { const p = PG.generateProgram({ ...longBase, intensity: mode }); return p.days.flatMap(d => d.items).filter(i => i.kind === "lift").reduce((a, it) => a + (it.sets || 0), 0); };
  const bal = work("balanced"), mt = work("maxTime"), all = work("allOut");
  assert.ok(mt >= bal, `max time fills at least as much as balanced: ${mt} vs ${bal}`);
  assert.ok(all > mt, `all-out programs strictly more than max time: ${all} vs ${mt}`);
});

test("the chosen intensity is stored on the program config", () => {
  assert.equal(PG.generateProgram({ ...base, intensity: "maxTime" }).config.intensity, "maxTime");
  assert.equal(PG.generateProgram({ ...base }).config.intensity, "balanced", "missing reads as balanced");
});

test("maximum mode maxes the dials but keeps the player's constraints (7.80.0)", () => {
  const norm = PG.normalizeAnswers({ ...base, intensity: "maxTraining", sessionsPerDay: 1, dailyMinutes: 45 });
  assert.equal(norm.intensity, "maxTraining");
  assert.equal(norm.sessionsPerDay, 4, "up to 4 sessions a day");
  assert.equal(norm.dailyMinutes, 0, "no daily time cap");
  assert.equal(norm.daysPerWeek, base.daysPerWeek, "availability untouched");
  assert.equal(norm.equipment, base.equipment, "equipment untouched");
  const maxed = PG.generateProgram({ ...base, intensity: "maxTraining" });
  assert.equal(maxed.config.intensity, "maxTraining");
  const vols = PG.volumeTargets(PG.normalizeAnswers({ ...base, intensity: "maxTraining" }));
  assert.ok(Object.values(vols).some(g => g.hi === g.mrv && g.mrv > 0), "volume sits at the MRV caps, like all-out");
  const rir = m => PG.generateProgram({ ...base, intensity: m }).meso.weeks.filter(w => !w.deload && !w.peak).map(w => w.rir);
  assert.deepEqual(rir("maxTraining"), rir("allOut"), "maximum runs as hard as all-out");
  const sets = m => PG.generateProgram({ ...base, intensity: m }).days.flatMap(d => d.items).filter(i => i.kind === "lift").reduce((a, it) => a + (it.sets || 0), 0);
  assert.ok(sets("maxTraining") >= sets("allOut"), "maximum programs at least as much as all-out on the same answers");
  const caps = SP.makeCtx({ experience: "Intermediate", intensity: "maxTraining" });
  const allOut = SP.makeCtx({ experience: "Intermediate", intensity: "allOut" });
  assert.deepEqual([caps.maxSets, caps.isoSets, caps.maxExercises], [allOut.maxSets, allOut.isoSets, allOut.maxExercises], "maximum gets all-out set caps");
  assert.deepEqual([caps.maxSets, caps.isoSets, caps.maxExercises], [6, 4, 9]);
});

test("minimum and light validate; the low rungs form a ladder with balanced", () => {
  assert.equal(PG.normalizeAnswers({ intensity: "minimum" }).intensity, "minimum");
  assert.equal(PG.normalizeAnswers({ intensity: "light" }).intensity, "light");
  const hi = mode => PG.volumeTargets(PG.normalizeAnswers({ ...base, intensity: mode }));
  const n = hi("minimum"), l = hi("light"), b = hi("balanced");
  for (const g of Object.keys(b)) {
    assert.ok(n[g].hi <= l[g].hi + 1e-9, `${g}: minimum at or under light`);
    assert.ok(l[g].hi <= b[g].hi + 1e-9, `${g}: light at or under balanced`);
    assert.ok(n[g].lo <= n[g].hi, `${g}: minimum floor stays ordered`);
  }
  assert.ok(Object.keys(b).some(k => n[k].hi < b[k].hi), "minimum trims volume somewhere");
});

test("minimum runs the mesocycle a rep easier; light keeps balanced effort", () => {
  const rir = mode => PG.generateProgram({ ...base, intensity: mode }).meso.weeks.filter(w => !w.deload && !w.peak).map(w => w.rir);
  const bal = rir("balanced"), min = rir("minimum"), light = rir("light");
  assert.deepEqual(light, bal, "light changes volume, not effort");
  assert.ok(min.length && min.every((r, i) => r >= bal[i]) && min[0] === bal[0] + 1, `minimum runs easier: ${min} vs ${bal}`);
});

test("the set caps step down for minimum and read light as balanced", () => {
  const caps = mode => { const c = SP.makeCtx({ experience: "Intermediate", intensity: mode }); return [c.maxSets, c.isoSets, c.maxExercises]; };
  assert.deepEqual(caps("minimum"), [4, 2, 7], "minimum: one set off per move, no extra move");
  assert.deepEqual(caps("light"), [5, 3, 7], "light: balanced caps, less volume");
});

test("maximum is all-out work at maximum frequency; all-out keeps your schedule", () => {
  const norm = PG.normalizeAnswers({ ...base, intensity: "maxTraining", sessionsPerDay: 1, dailyMinutes: 45 });
  assert.equal(norm.sessionsPerDay, 4, "maximum takes the sessions dial to 4");
  assert.equal(norm.dailyMinutes, 0, "maximum lifts the daily time cap");
  const rest = PG.normalizeAnswers({ ...base, intensity: "allOut", sessionsPerDay: 1, dailyMinutes: 45 });
  assert.equal(rest.sessionsPerDay, 1, "all-out leaves your schedule alone");
  assert.equal(rest.dailyMinutes, 45, "all-out leaves your time cap alone");
});
