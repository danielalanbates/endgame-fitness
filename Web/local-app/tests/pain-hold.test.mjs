// pain-hold.test.mjs — how long pain keeps moves out (by goal level), check-ins counting both ways, releases at a microcycle start,
// and no "It's better" button.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
//
// Daniel, 2026-12-16: "How long are injuries going to stay out of the program?" (7.35.0: holds lift on their own).
// Daniel, 2026-12-17: "take into consideration how the user feels (pain or no pain) from check ins before programming micro cycle 3.
// I don't think we need a it's better button ... For a CrossFit beginner 28 days is fine. For a CrossFit games athlete goal, it should
// be minimal" (7.51.0, pain-hold.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import * as L from "../local-game.mjs";
import * as PM from "../program-model.mjs";
import * as PG from "../program-generator.mjs";
import * as PH from "../pain-hold.mjs";
import * as PR from "../pain-rules.mjs";
import * as PP from "../pain-plan.mjs";

const NOW = 1_800_000_000, DAY = 86400; // seconds; NOW is a Friday
const ms = sec => sec * 1000;
const lifts = p => p.days.flatMap(d => d.items.filter(i => i.kind === "lift").map(i => i.name));
const elbowLifts = p => lifts(p).filter(n => PG.injuryFlags(n).includes("Elbow"));
const fresh = (extra = {}) => { const store = L.freshStore(), id = "hero", t = L.training(store, id); return { store, id, t, answers: { ...PG.defaultAnswers(), daysPerWeek: 4, ...extra } }; };
const build = (t, a, at = NOW) => PM.buildFromAnswers(t, a, ms(at));
const goal = level => ({ pursuitGoal: { id: "crossfit", level } });
const checkin = (t, at, c) => (t.sessions ||= []).push({ id: `s${at}`, date: new Date(ms(at)).toISOString(), exercises: [], checkin: c });
const elbowPain = (store, id, t, at, severity = 8) => { const press = elbowLifts(t.customProgram)[0] || "Dumbbell Bench Press"; L.logPain(store, id, { exercise: press, severity, timing: "during", area: "Elbow", at }, at); };

// ---------- 1. Hold length by goal level ----------
test("the hold follows the goal level: beginner 28, intermediate 21, advanced 14, CrossFit Games level 7 days", () => {
  assert.deepEqual(PH.HOLD_DAYS, { beginner: 28, intermediate: 21, advanced: 14, competitor: 7 });
  for (const [level, days] of Object.entries(PH.HOLD_DAYS)) assert.equal(PH.holdDaysFor(goal(level)), days, level);
  assert.equal(PH.holdDaysFor({ pursuitGoal: { id: "crossfit", level: "competitor", programLevel: "advanced" } }), 14, "the level the program is built at");
  assert.equal(PH.holdDaysFor({ trainingYears: 0 }), 28, "no goal: under a year is a beginner");
  assert.equal(PH.holdDaysFor({ trainingYears: 2 }), 21);
  assert.equal(PH.holdDaysFor({ trainingYears: 10 }), 14, "no goal never counts as a competitor");
  assert.equal(PH.holdDaysFor({}), 28);
});

test("the hold length drives both stop rules, and the watch window is half of it (never under a week)", () => {
  const sev = [{ key: "a", area: "Elbow", severity: 8, at: NOW }];
  assert.equal(PR.restrictionFor(sev, NOW + 20 * DAY).level, "stop", "the default is still 28 days");
  assert.equal(PR.restrictionFor(sev, NOW + 6 * DAY, { holdDays: 7 }).level, "stop");
  assert.equal(PR.restrictionFor(sev, NOW + 8 * DAY, { holdDays: 7 }).level, "clear", "a 7-day hold has ended after 8 days");
  assert.equal(PR.restrictionFor(sev, NOW + 10 * DAY, { holdDays: 14 }).level, "stop");
  assert.equal(PR.restrictionFor(sev, NOW + 15 * DAY, { holdDays: 21 }).level, "stop");
  assert.deepEqual(PR.stopAreas(sev, NOW + 6 * DAY, { holdDays: 7 }), ["Elbow"]);
  assert.deepEqual(PR.stopAreas(sev, NOW + 8 * DAY, { holdDays: 7 }), []);
  assert.equal(PR.watchDaysFor(28), 14); assert.equal(PR.watchDaysFor(14), 7); assert.equal(PR.watchDaysFor(7), 7);
  assert.deepEqual(PR.restrictionFor(sev, NOW).reasons, ["severe pain in the last 4 weeks"], "the server's wording is unchanged");
});

test("the server copy of the pain rules stays byte-identical", () => {
  const web = readFileSync(new URL("../pain-rules.mjs", import.meta.url), "utf8");
  const server = readFileSync(new URL("../../../Server/functions/_lib/pain-rules.mjs", import.meta.url), "utf8");
  assert.equal(web, server);
});

test("a CrossFit Games athlete gets the elbow moves back after about a week, a CrossFit beginner waits four", () => {
  const run = level => { const { store, id, t, answers } = fresh(goal(level)); build(t, answers); elbowPain(store, id, t, NOW - DAY); build(t, answers); return t; };
  const games = run("competitor");
  assert.deepEqual(elbowLifts(games.customProgram), [], "out while the pain is fresh");
  PM.refreshPainExpiry(games, ms(NOW + 11 * DAY)); // Tuesday; the week began on day 10, after the 7-day hold
  assert.ok(elbowLifts(games.customProgram).length > 0, "Games level: back the next week");
  const beginner = run("beginner");
  assert.equal(PM.refreshPainExpiry(beginner, ms(NOW + 11 * DAY)), false, "a beginner is still held");
  assert.deepEqual(elbowLifts(beginner.customProgram), []);
  PM.refreshPainExpiry(beginner, ms(NOW + 32 * DAY));
  assert.ok(elbowLifts(beginner.customProgram).length > 0, "beginner: back after four weeks");
});

// ---------- 2. Check-ins count ----------
test("check-ins become readings: sharp is severe, mild is moderate, sore joints before training is mild; a day's copied 'before' answers count once", () => {
  const sessions = [
    { date: new Date(ms(NOW)).toISOString(), checkin: { pre: { sore: "joints", areas: ["Knee"] }, post: { pain: "sharp", areas: ["Elbow"] } } },
    { date: new Date(ms(NOW + 3600)).toISOString(), checkin: { pre: { sore: "joints", areas: ["Knee"] }, post: { pain: "mild", areas: ["Elbow"] } } },
    { date: new Date(ms(NOW + DAY)).toISOString(), checkin: { pre: { sore: "muscles" }, post: { pain: "none" } } },
  ];
  const r = PH.checkinReadings(sessions, NOW + 2 * DAY);
  assert.equal(r.filter(x => x.hurt.Knee === 3).length, 1, "the second session's copy of the morning answers is not counted again");
  assert.deepEqual(r.map(x => x.hurt.Elbow).filter(Boolean), [7, 4]);
  assert.equal(r.filter(x => !Object.keys(x.hurt).length).length, 2, "muscles sore and no pain are clean");
  assert.deepEqual(PH.checkinEvents(r).map(e => [e.area, e.severity]), [["Knee", 3], ["Elbow", 7], ["Elbow", 4]]);
});

test("sharp pain named in an after-workout check-in takes every move that loads that area out at once", () => {
  const { t, answers } = fresh();
  build(t, answers);
  assert.ok(elbowLifts(t.customProgram).length > 0);
  checkin(t, NOW + DAY, { post: { pain: "sharp", areas: ["Elbow"] } });
  assert.equal(PM.refreshPainExpiry(t, ms(NOW + DAY + 60)), true, "a new hold is not kept waiting for the next microcycle");
  assert.deepEqual(elbowLifts(t.customProgram), []);
});

test("two mild aches in check-ins hold the area; one mild ache plus sore joints does not", () => {
  const { t, answers } = fresh();
  build(t, answers);
  checkin(t, NOW + DAY, { pre: { sore: "joints", areas: ["Elbow"] }, post: { pain: "mild", areas: ["Elbow"] } });
  assert.equal(PM.refreshPainExpiry(t, ms(NOW + DAY + 60)), false);
  checkin(t, NOW + 3 * DAY, { post: { pain: "mild", areas: ["Elbow"] } });
  assert.equal(PM.refreshPainExpiry(t, ms(NOW + 3 * DAY + 60)), true);
  assert.deepEqual(elbowLifts(t.customProgram), []);
});

test("clean check-ins bring a held area back early, at the start of the next microcycle, not halfway through one", () => {
  const { store, id, t, answers } = fresh(goal("beginner")); // 28-day hold, earliest release 14 days
  build(t, answers);
  elbowPain(store, id, t, NOW - DAY);
  build(t, answers);
  for (const d of [3, 6, 9, 12, 15]) checkin(t, NOW + d * DAY, { post: { pain: "none" } });
  assert.equal(PM.refreshPainExpiry(t, ms(NOW + 16 * DAY)), false, "this week began on day 10, too soon after the pain");
  assert.deepEqual(elbowLifts(t.customProgram), []);
  assert.equal(PM.refreshPainExpiry(t, ms(NOW + 18 * DAY)), true, "the week that starts on day 17 begins with the elbow back");
  assert.ok(elbowLifts(t.customProgram).length > 0);
  assert.match(t.prefs.log.map(x => x.text).join("\n"), /check-ins say your elbow feels fine/);
});

test("a check-in that names the pain again keeps the hold", () => {
  const { store, id, t, answers } = fresh(goal("beginner"));
  build(t, answers);
  elbowPain(store, id, t, NOW - DAY);
  build(t, answers);
  for (const d of [3, 6, 9]) checkin(t, NOW + d * DAY, { post: { pain: "none" } });
  checkin(t, NOW + 12 * DAY, { post: { pain: "mild", areas: ["Elbow"] } });
  checkin(t, NOW + 14 * DAY, { post: { pain: "none" } });
  assert.equal(PM.refreshPainExpiry(t, ms(NOW + 18 * DAY)), false, "the ache on day 12 restarts the count of clean check-ins");
  assert.deepEqual(elbowLifts(t.customProgram), []);
});

test("check-ins naming other areas are clean for the elbow; pain logged with no area just waits out its hold", () => {
  const { store, id, t, answers } = fresh(goal("advanced")); // 14-day hold, earliest release 7 days
  build(t, answers);
  elbowPain(store, id, t, NOW - DAY);
  const victim = lifts(t.customProgram).find(n => !PG.injuryFlags(n).includes("Elbow"));
  L.logPain(store, id, { exercise: victim, severity: 8, timing: "during", at: NOW - DAY }, NOW);
  build(t, answers);
  checkin(t, NOW + 2 * DAY, { pre: { sore: "joints", areas: ["Knee"] } });
  checkin(t, NOW + 4 * DAY, { post: { pain: "mild", areas: ["Knee"] } });
  PM.refreshPainExpiry(t, ms(NOW + 11 * DAY)); // Tuesday after the Monday on day 10
  assert.ok(elbowLifts(t.customProgram).length > 0, "the elbow is back early");
  assert.ok(!lifts(t.customProgram).includes(victim), "the lift logged without an area is still out (its 14 days are not up)");
  PM.refreshPainExpiry(t, ms(NOW + 18 * DAY));
  assert.ok(lifts(t.customProgram).includes(victim), "and back once they are");
});

test("rolling days-on / days-off programs release at the start of their own cycle", () => {
  const { store, id, t, answers } = fresh({ ...goal("competitor"), scheduleMode: "rolling", daysOn: 4, daysOff: 1 });
  build(t, answers);
  elbowPain(store, id, t, NOW - DAY);
  build(t, answers);
  const start = PH.cycleStartSec(t, ms(NOW + 9 * DAY));
  assert.ok(start <= NOW + 9 * DAY && NOW + 9 * DAY - start <= 5 * DAY, "never more than one cycle back");
  PM.refreshPainExpiry(t, ms(NOW + 14 * DAY));
  assert.ok(elbowLifts(t.customProgram).length > 0, "a 7-day hold has ended by the next cycle");
});

// ---------- Natural expiry still happens (7.35.0), now at a microcycle start ----------
test("a lift stopped by pain comes back on its own once its hold has passed and a new microcycle starts", () => {
  const { store, id, t, answers } = fresh(goal("beginner"));
  const victim = lifts(build(t, answers))[0];
  L.logPain(store, id, { exercise: victim, severity: 8, timing: "during", at: NOW - DAY }, NOW);
  build(t, answers);
  assert.ok(!lifts(t.customProgram).includes(victim) && t.customProgram.avoid.length > 0, "stopped while the pain is recent");
  assert.equal(PM.refreshPainExpiry(t, ms(NOW + 20 * DAY)), false, "nothing changes inside the hold");
  assert.equal(PM.refreshPainExpiry(t, ms(NOW + 29 * DAY)), false, "hold over, but this week started inside it: wait for Monday");
  assert.equal(PM.refreshPainExpiry(t, ms(NOW + 32 * DAY)), true, "the next week starts with it back");
  assert.ok(lifts(t.customProgram).includes(victim));
  assert.deepEqual(t.customProgram.avoid, []);
  assert.equal(PM.refreshPainExpiry(t, ms(NOW + 32 * DAY)), false, "and it does not rebuild again and again");
  assert.match(t.prefs.log[0].text, /is back in your program/);
});

test("new serious pain keeps the clock running, the refresh waits for a workout in progress, and opening the app runs it", () => {
  const { store, id, t, answers } = fresh();
  const victim = lifts(build(t, answers))[0];
  L.logPain(store, id, { exercise: victim, severity: 8, timing: "during", at: NOW - DAY }, NOW);
  L.logPain(store, id, { exercise: victim, severity: 8, timing: "during", at: NOW + 25 * DAY }, NOW + 26 * DAY);
  build(t, answers, NOW + 26 * DAY);
  assert.equal(PM.refreshPainExpiry(t, ms(NOW + 35 * DAY)), false, "the second entry is only ten days old");
  t.active = { name: "x" };
  assert.equal(PM.refreshPainExpiry(t, ms(NOW + 60 * DAY)), false, "deferred while a workout is open");
  delete t.active;
  assert.equal(PM.refreshPainExpiry({ sessions: [] }, ms(NOW + 60 * DAY)), false, "no program, nothing to do");
  assert.equal(PM.ensureProgram(t, { onboarded: true }, ms(NOW + 60 * DAY)), true, "opening the app brings it back");
  assert.ok(lifts(t.customProgram).includes(victim));
});

// ---------- 3. Ticked injuries: no "It's better" button; the check-ins clear them ----------
test("there is no 'It's better' button or 'Is your elbow better?' card any more", () => {
  const src = ["views-pain.mjs", "views-train.mjs", "views-programming.mjs"].map(f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8")).join("\n");
  assert.doesNotMatch(src, /It's better|injuryBetter|injuryStill|injuryCheckCards/);
  assert.equal(existsSync(new URL("../injury-care.mjs", import.meta.url)), false);
});

test("a ticked injury is dated when first noted, loses its date when un-ticked, and old saves get dated on open", () => {
  const { t, answers } = fresh({ injuries: ["Elbow"] });
  build(t, answers);
  assert.equal(t.injurySince.Elbow, ms(NOW));
  assert.equal(PM.trackInjuries(t, ms(NOW + 5 * DAY)), false);
  build(t, { ...answers, injuries: [] }, NOW + 6 * DAY);
  assert.deepEqual(t.injurySince, {});
  const b = fresh({ injuries: ["Wrist"] });
  build(b.t, b.answers);
  delete b.t.injurySince; delete b.t.injuryAsked;
  assert.equal(PM.ensureProgram(b.t, { onboarded: true }, ms(NOW + 3 * DAY)), true);
  assert.equal(b.t.injurySince.Wrist, ms(NOW + 3 * DAY));
});

test("a ticked injury comes off on its own after a full hold of clean check-ins, with a note; pain in the check-ins keeps it", () => {
  const { t, answers } = fresh({ ...goal("beginner"), injuries: ["Elbow"] });
  build(t, answers);
  assert.deepEqual(elbowLifts(t.customProgram), []);
  for (const d of [5, 10, 15, 20, 25]) checkin(t, NOW + d * DAY, { post: { pain: "none" } });
  assert.equal(PM.ensureProgram(t, { onboarded: true }, ms(NOW + 25 * DAY)), false, "not before the 28-day hold is up");
  assert.equal(PM.ensureProgram(t, { onboarded: true }, ms(NOW + 32 * DAY)), true, "the week after the hold, it comes off");
  assert.ok(!t.programming.injuries.includes("Elbow"));
  assert.ok(elbowLifts(t.customProgram).length > 0, "presses are back");
  assert.match(t.prefs.log[0].text, /check-ins have said your elbow feels fine/);

  const b = fresh({ ...goal("beginner"), injuries: ["Elbow"] });
  build(b.t, b.answers);
  for (const d of [5, 10, 15, 25]) checkin(b.t, NOW + d * DAY, { post: { pain: "none" } });
  checkin(b.t, NOW + 20 * DAY, { post: { pain: "mild", areas: ["Elbow"] } });
  PM.ensureProgram(b.t, { onboarded: true }, ms(NOW + 32 * DAY));
  assert.ok(b.t.programming.injuries.includes("Elbow"), "an ache in the last hold keeps it ticked");
});

test("a Games-level athlete's ticked injury can come off after a week; with no check-ins it stays until un-ticked", () => {
  const { t, answers } = fresh({ ...goal("competitor"), injuries: ["Elbow"] });
  build(t, answers);
  checkin(t, NOW + 5 * DAY, { post: { pain: "none" } });
  checkin(t, NOW + 8 * DAY, { pre: { sore: "muscles" } });
  PM.ensureProgram(t, { onboarded: true }, ms(NOW + 11 * DAY));
  assert.ok(!t.programming.injuries.includes("Elbow"));
  const b = fresh({ ...goal("competitor"), injuries: ["Elbow"] });
  build(b.t, b.answers);
  PM.ensureProgram(b.t, { onboarded: true }, ms(NOW + 60 * DAY));
  assert.ok(b.t.programming.injuries.includes("Elbow"), "no check-ins, no evidence: it stays");
});

test("the pain plan uses the player's hold and says check-ins count", () => {
  const events = [{ key: "bench", exercise: "Bench", area: "Elbow", severity: 8, at: NOW }];
  const beginner = PP.painPlan({ area: "Elbow", events, now: NOW + DAY, holdDays: 28 });
  const games = PP.painPlan({ area: "Elbow", events, now: NOW + DAY, holdDays: 7 });
  assert.equal(games.clearsOn - NOW, 8 * DAY, "a 7-day hold clears on day 8");
  assert.ok(beginner.clearsOn > games.clearsOn);
  assert.match(beginner.appDid.join(" "), /full hold of 28 days/);
  assert.match(beginner.appDid.join(" "), /check-ins count/);
  const viaCheckin = PP.painPlan({ area: "Knee", events: [], checkins: [{ area: "Knee", severity: 7, at: NOW, key: "" }], now: NOW + DAY, holdDays: 28 });
  assert.equal(viaCheckin.level, "stop", "pain named only in a check-in shows in the plan too");
});
