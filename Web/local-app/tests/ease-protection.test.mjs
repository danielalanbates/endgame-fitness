// ease-protection.test.mjs — the player can ease an injured area back in from the injury guide instead of cancelling protection.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as PR from "../pain-rules.mjs";
import * as RH from "../rehab.mjs";

const NOW = 1_800_000_000_000, SEC = NOW / 1000, DAY = 86400, WEEK = 7 * DAY * 1000;
const answers = extra => ({ daysPerWeek: 4, sessionsPerDay: 1, equipment: "Full Gym", trainingYears: 2, ...extra });
const player = (extra = {}, pain = []) => {
  const t = { sessions: [], pain };
  PM.buildFromAnswers(t, answers(extra), NOW);
  return t;
};
const hurt = (area, exercise = "Barbell Back Squat", at = SEC - DAY, severity = 8) =>
  ({ id: `p-${area}-${at}-${severity}`, exercise, key: PR.painKey(exercise), area, severity, at });
const lifts = t => t.customProgram.days.flatMap(d => d.items.filter(i => i.kind === "lift" && !i.rehab).map(i => i.name));
const loads = (t, area) => lifts(t).filter(n => PG.injuryFlags(n).includes(area));
const entry = (t, id) => PM.protections(t, NOW).find(p => p.id === id);

test("the ramp follows the goal level and lasts about as long as that level's pain hold", () => {
  assert.deepEqual(Object.fromEntries(Object.entries(RH.EASE_RAMPS).map(([k, r]) => [k, RH.returnDays(r)])),
    { beginner: 28, intermediate: 21, advanced: 14, competitor: 7 });
  assert.equal(RH.returnDays({}), 28, "the usual rehab return is unchanged");
  assert.equal(RH.returnShare({ stageAt: NOW }, NOW + 2 * WEEK), 0.8, "the usual 60% and 10% a week is unchanged");
});

test("a ticked injury is eased in: kept marked, its rehab plan at the last stage, its lifts back but lighter", () => {
  const t = player({ injuries: ["Knee"] });
  assert.equal(loads(t, "Knee").length, 0);
  assert.equal(entry(t, "Knee").ease, true);
  assert.deepEqual(PM.easeProtection(t, ["Knee"], NOW), ["Knee"]);
  const plan = t.programming.rehab.Knee, ramp = PM.easeRamp(t);
  assert.equal(plan.stage, 4);
  assert.equal(plan.start, ramp.start);
  assert.deepEqual(t.programming.injuries, ["Knee"]);
  assert.ok(loads(t, "Knee").length > 0, "knee lifts are back");
  assert.match(entry(t, "Knee").why, /Easing back in: \d+% of your usual weights this week/);
  assert.equal(entry(t, "Knee").ease, false, "already easing: only Cancel is offered");
  assert.match(t.prefs.log[0].text, /ease Knee back in/);
});

test("eased lifts are prescribed at the ramp's share of the old weight, rising each week", () => {
  const t = player({ injuries: ["Knee"] });
  PM.easeProtection(t, ["Knee"], NOW);
  const r = PM.easeRamp(t), rehab = t.customProgram.rehab;
  assert.equal(RH.easing(rehab, ["Knee"], NOW).share, r.start);
  assert.equal(RH.easing(rehab, ["Knee"], NOW + WEEK).share, Math.round((r.start + r.step) * 100) / 100);
  assert.equal(RH.easing(rehab, ["Knee"], NOW + r.weeks * WEEK), null, "full weight by the end of the ramp");
});

test("a pain stop is eased in: the old report stops holding the lifts out, the log is kept", () => {
  const t = player({}, [hurt("Knee")]);
  assert.equal(loads(t, "Knee").length, 0);
  PM.easeProtection(t, ["Knee"], NOW);
  assert.equal(t.pain.length, 1);
  assert.deepEqual(t.customProgram.avoid, []);
  assert.ok(loads(t, "Knee").length > 0);
  assert.equal(t.programming.rehab.Knee.stage, 4);
});

test("pain of 5 or more after easing in steps the plan back to lighter work", () => {
  const t = player({ injuries: ["Knee"] });
  PM.easeProtection(t, ["Knee"], NOW);
  const later = NOW + 3 * DAY * 1000;
  t.pain.push(hurt("Knee", "Barbell Back Squat", later / 1000 - 60, 6));
  const moved = PM.refreshRehab(t, later);
  assert.deepEqual(moved.map(e => [e.area, e.change, e.stage]), [["Knee", "back", 3]]);
});

test("areas without a rehab plan, lifts with no area and plans with a danger sign offer Cancel only", () => {
  const t = player({}, [hurt("Chest", "Barbell Bench Press"), hurt(null, "Barbell Row")]);
  for (const p of PM.protections(t, NOW)) assert.equal(p.ease, false, p.id);
  assert.deepEqual(PM.easeProtection(t, PM.protections(t, NOW).map(p => p.id), NOW), []);
  const u = player();
  PM.startRehab(u, "Knee", { sore: "moderate", since: "weeks", flags: ["told"] }, NOW);
  assert.equal(entry(u, "Knee").ease, false);
});

test("the ramp survives the answer whitelist, and bad values are dropped", () => {
  const t = player({ injuries: ["Shoulder"], trainingYears: 8 });
  PM.easeProtection(t, ["Shoulder"], NOW);
  const saved = PG.normalizeAnswers(t.programming).rehab.Shoulder;
  assert.equal(saved.stage, 4);
  assert.deepEqual([saved.start, saved.step], [t.programming.rehab.Shoulder.start, t.programming.rehab.Shoulder.step]);
  assert.deepEqual(RH.rampOf({ start: 2, step: 0.1 }), {});
});
