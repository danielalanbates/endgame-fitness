// cancel-protection.test.mjs — the player can drop injury protection from the injury guide.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as PH from "../pain-hold.mjs";
import * as PR from "../pain-rules.mjs";

const NOW = 1_800_000_000_000, SEC = NOW / 1000, DAY = 86400;
const answers = extra => ({ daysPerWeek: 4, sessionsPerDay: 1, equipment: "Full Gym", trainingYears: 2, ...extra });
const player = (extra = {}, pain = []) => {
  const t = { sessions: [], pain };
  PM.buildFromAnswers(t, answers(extra), NOW);
  return t;
};
const hurt = (area, exercise = "Barbell Back Squat", at = SEC - DAY, severity = 8) =>
  ({ id: `p-${area}-${at}-${severity}`, exercise, key: PR.painKey(exercise), area, severity, at });
const lifts = t => t.customProgram.days.flatMap(d => d.items.filter(i => i.kind === "lift").map(i => i.name));
const loads = (t, area) => lifts(t).filter(n => PG.injuryFlags(n).includes(area));
const ids = t => PM.protections(t, NOW).map(p => p.id);

test("nothing protected: no entries, and the answers carry no extra field", () => {
  const t = player();
  assert.deepEqual(PM.protections(t, NOW), []);
  assert.equal("painCleared" in t.programming, false);
  assert.deepEqual(PM.cancelProtection(t, ["Knee"], NOW), []);
});

test("a ticked injury with a rehab plan is cancelled: un-ticked, plan gone, moves back", () => {
  const t = player();
  PM.startRehab(t, "Knee", { sore: "moderate", since: "weeks", flags: [] }, NOW);
  assert.deepEqual(ids(t), ["Knee"]);
  assert.equal(loads(t, "Knee").length, 0);
  assert.deepEqual(PM.cancelProtection(t, ["Knee"], NOW), ["Knee"]);
  assert.deepEqual(t.programming.injuries, []);
  assert.deepEqual(t.programming.rehab, {});
  assert.deepEqual(ids(t), []);
  assert.ok(loads(t, "Knee").length > 0, "knee lifts are back");
  assert.match(t.prefs.log[0].text, /cancelled injury protection for Knee/);
});

test("a pain stop is cancelled, the log is kept, and new pain protects again", () => {
  const t = player({}, [hurt("Knee")]);
  assert.deepEqual(ids(t), ["Knee"]);
  assert.equal(loads(t, "Knee").length, 0);
  PM.cancelProtection(t, ["Knee"], NOW);
  assert.equal(t.pain.length, 1);
  assert.deepEqual(t.customProgram.avoid, []);
  assert.ok(loads(t, "Knee").length > 0);
  assert.equal(PM.refreshPainExpiry(t, NOW + 60_000), false, "the cancelled stop does not come back by itself");
  const later = NOW + 2 * DAY * 1000;
  t.pain.push(hurt("Knee", "Barbell Back Squat", later / 1000 - 60));
  PM.accommodatePain(t, later);
  assert.equal(loads(t, "Knee").length, 0, "a report made afterwards counts");
});

test("a lift held with no area named is cancelled by itself", () => {
  const t = player({}, [hurt(null, "Barbell Bench Press")]);
  assert.deepEqual(ids(t), ["lift:barbell bench press"]);
  PM.cancelProtection(t, ["lift:barbell bench press"], NOW);
  assert.deepEqual(ids(t), []);
  assert.deepEqual(t.customProgram.avoid, []);
});

test("cancelling one area leaves the others protected", () => {
  const t = player({ injuries: ["Shoulder", "Knee"] });
  PM.cancelProtection(t, ["Knee"], NOW);
  assert.deepEqual(t.programming.injuries, ["Shoulder"]);
  assert.deepEqual(ids(t), ["Shoulder"]);
  assert.equal(loads(t, "Shoulder").length, 0);
});

test("pain answered after a workout that was open at the time still counts", () => {
  const t = player({ injuries: ["Knee"] });
  t.active = { startedAt: NOW - 3600_000, exercises: [] };
  PM.cancelProtection(t, ["Knee"], NOW);
  t.active = null;
  t.sessions.push({ id: "s1", date: new Date(NOW - 3600_000).toISOString(), checkin: { post: { pain: "sharp", areas: ["Knee"] } }, exercises: [] });
  assert.equal(PH.holdInputs(t, NOW + 60_000).checkins.length, 1);
});

test("the choice survives the answer whitelist, so it reaches other devices", () => {
  const t = player({ injuries: ["Knee"] });
  PM.cancelProtection(t, ["Knee"], NOW);
  assert.deepEqual(PG.normalizeAnswers(t.programming).painCleared, { Knee: { at: SEC, checkins: SEC } });
  assert.equal(PH.cleanCleared({ Toe: { at: 1, checkins: 1 }, Knee: { at: "x" } }), null);
});
