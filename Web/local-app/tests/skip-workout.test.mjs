// skip-workout.test.mjs — "Skip This Workout": a reason is required, each reason changes the program the way Docs/SKIP_WORKOUT.md
// says, and a skip never resets or misplaces progress (skip-reasons.mjs, skip-workout.mjs).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import * as PM from "../program-model.mjs";
import * as PG from "../program-generator.mjs";
import * as P from "../plan-text.mjs";
import * as RL from "../rolling.mjs";
import * as SR from "../skip-reasons.mjs";
import * as SW from "../skip-workout.mjs";
import * as SKV from "../views-skip.mjs";
import * as CAL from "../calendar.mjs";
import * as AS from "../account-sync.mjs";
import { iconName } from "../icons.mjs";
import { validatePainEvent } from "../pain-rules.mjs";
import * as L from "../local-game.mjs";
import { validateState } from "../engine.mjs";

const DAY = 864e5, at = (m, d, h = 12) => new Date(2026, m - 1, d, h).getTime();
function rollingPlayer(now = at(12, 12)) {
  const t = { sessions: [] };
  PM.buildFromAnswers(t, { ...PG.defaultAnswers(), scheduleMode: "rolling", daysOn: 4, daysOff: 1 }, now);
  return t;
}
const log = (t, k, when) => { const w = RL.mainDays(t)[k - 1].w; t.sessions.push({ id: `s${t.sessions.length}`, date: new Date(when).toISOString(), programName: w.workoutType, dayIndex: w.dayIndex }); };
/** A weekly player and a moment on a day that has a workout. */
function weeklyPlayer(start = at(12, 14, 8)) {
  const t = { sessions: [] };
  PM.buildFromAnswers(t, PG.defaultAnswers(), start);
  for (let d = 0; d < 7; d++) if (SW.skippable(t, start + d * DAY)) return { t, now: start + d * DAY };
  throw Error("no training day in the week");
}
const painLogger = t => ev => { t.pain ||= []; t.pain.push(validatePainEvent({ ...ev, id: `pain-${t.pain.length}-skip`, at: Math.floor(Date.now() / 1000) }, Math.floor(Date.now() / 1000))); };

test("there are 8 reasons (including Other), each with a Forge icon, a label and a hint, and an unknown reason is refused", () => {
  assert.equal(SR.SKIP_REASONS.length, 8);
  assert.equal(new Set(SR.REASON_IDS).size, 8);
  assert.ok(SR.REASON_IDS.includes("other"));
  for (const r of SR.SKIP_REASONS) {
    assert.ok(r.icon && r.label && r.hint, r.id);
    assert.ok(iconName(r.icon), `valid Forge icon for ${r.id}: ${r.icon}`);
    assert.equal(r.emoji, undefined, `${r.id} has no raw emoji`);
  }
  assert.throws(() => SR.planSkip("bored", [], { now: at(12, 1) }));
  const { t, now } = weeklyPlayer();
  assert.equal(SW.applySkip(t, { reason: "" }, {}, now).ok, false, "a reason is required");
  assert.equal(SW.applySkip(t, { reason: "pain" }, {}, now).ok, false, "pain needs where it hurts");
  assert.equal(t.workoutSkips, undefined, "nothing was saved");
});

test("other reason and custom written note are saved, synced, merged, and rendered in skip history", () => {
  const { t, now } = weeklyPlayer();
  const r = SW.applySkip(t, { reason: "other", note: "  Family   dinner tonight  " }, {}, now);
  assert.equal(r.ok, true);
  assert.equal(r.note, "Family dinner tonight");
  assert.equal(t.workoutSkips[0].reason, "other");
  assert.equal(t.workoutSkips[0].note, "Family dinner tonight");
  assert.match(t.prefs.log[0].text, /Family dinner tonight/);
  const cleaned = SR.cleanSkips(t.workoutSkips);
  assert.equal(cleaned[0].note, "Family dinner tonight");
  const hist = SKV.skipHistoryHtml(t);
  assert.match(hist, /Skipped workouts \(1\)/);
  assert.match(hist, /Family dinner tonight/);
  assert.match(hist, /Other/);
  assert.match(hist, /<svg class="ico ico-pen/);
});

test("days on / days off: a skip moves the cycle on, keeps the days already done, and survives a rebuild", () => {
  const t = rollingPlayer();
  log(t, 1, at(12, 13)); log(t, 2, at(12, 14, 17));
  const now = at(12, 15, 9);
  assert.equal(SW.skippable(t, now).k, 3);
  const r = SW.applySkip(t, { reason: "away" }, {}, now);
  assert.equal(r.ok, true); assert.equal(r.k, 3);
  assert.match(r.lines[0], /cycle moves on/);
  assert.deepEqual(t.rollSkips.map(x => x.k), [3]);
  const after = RL.rollingState(t, at(12, 16, 9));
  assert.equal(after.k, 4, "the next day is Day 4");
  assert.deepEqual([...after.lapDone], [1, 2], "Days 1 and 2 stay done, and the skipped Day 3 is not ticked");
  const start = t.rollingStartDay;
  t.programModel = 0; // a release that rebuilds the program
  PM.ensureProgram(t, { onboarded: true }, at(12, 16, 9));
  assert.equal(t.rollingStartDay, start);
  assert.equal(RL.rollingState(t, at(12, 16, 9)).k, 4, "still Day 4 after the rebuild");
  const day = CAL.dayStatuses(t, at(12, 15, 0), at(12, 15, 23), at(12, 16, 9));
  assert.equal([...day.values()][0]?.skipped, true, "the calendar shows the day as skipped");
});

test("weekly: the day is marked skipped, the next workout keeps its day, and you cannot skip twice", () => {
  const { t, now } = weeklyPlayer();
  const label = SW.skippable(t, now).label, cycle = t.cycleStartDay;
  const r = SW.applySkip(t, { reason: "away" }, {}, now);
  assert.equal(r.ok, true); assert.equal(r.label, label);
  assert.match(r.lines[0], /usual day/);
  assert.equal(t.cycleStartDay, cycle, "the mesocycle does not move");
  assert.equal(SW.skippable(t, now), null);
  assert.equal(SW.skippedTodayWorkout(t, now)?.workoutType, label);
  assert.equal(P.todaysWorkout(t, new Date(now)).workoutType, label, "the schedule itself is unchanged");
  const day = CAL.dayStatuses(t, now - 3600e3, now, now);
  assert.equal([...day.values()][0]?.skipped, true);
  assert.equal(t.prefs.log[0].kind, "skip");
});

test("too tired: the next workout starts 10% lighter with one more rep in reserve, once", () => {
  const { t, now } = weeklyPlayer();
  SW.applySkip(t, { reason: "tired" }, {}, now);
  assert.deepEqual([t.skipTrim.factor, t.skipTrim.rirAdd, t.skipTrim.left], [0.9, 1, 1]);
  const trim = SR.takeSkipTrim(t, now + DAY);
  assert.equal(trim.factor, 0.9); assert.match(trim.text, /10% lighter/);
  assert.equal(SR.takeSkipTrim(t, now + 2 * DAY), null, "used once");
});

test("sick: two lighter workouts, and the trim runs out after two weeks even if unused", () => {
  const { t, now } = weeklyPlayer();
  SW.applySkip(t, { reason: "sick" }, {}, now);
  assert.deepEqual([t.skipTrim.factor, t.skipTrim.left], [0.85, 2]);
  assert.ok(SR.takeSkipTrim(t, now + DAY));
  assert.ok(SR.takeSkipTrim(t, now + 2 * DAY));
  assert.equal(SR.takeSkipTrim(t, now + 3 * DAY), null);
  const u = weeklyPlayer();
  SW.applySkip(u.t, { reason: "sick" }, {}, u.now);
  assert.equal(SR.takeSkipTrim(u.t, u.now + 15 * DAY), null, "expired");
});

test("two tired or sick skips in two weeks bring the deload forward (week 3 and later)", () => {
  const s0 = [{ at: at(12, 10), reason: "tired", effects: [{ type: "trim" }] }];
  const plan = SR.planSkip("sick", s0, { now: at(12, 12), pos: { week: 3, total: 5, deload: false }, deloadWeek: 5 });
  assert.ok(plan.effects.some(e => e.type === "deload"));
  const wk2 = SR.planSkip("tired", s0, { now: at(12, 12), pos: { week: 2, total: 5, deload: false }, deloadWeek: 5 });
  assert.ok(wk2.effects.some(e => e.type === "repeatWeek") && !wk2.effects.some(e => e.type === "deload"));
  const wk1 = SR.planSkip("tired", s0, { now: at(12, 12), pos: { week: 1, total: 5, deload: false }, deloadWeek: 5 });
  assert.ok(!wk1.effects.some(e => e.type === "deload" || e.type === "repeatWeek"));
  const old = SR.planSkip("tired", [{ ...s0[0], at: at(11, 1) }], { now: at(12, 12), pos: { week: 3, total: 5, deload: false }, deloadWeek: 5 });
  assert.ok(!old.effects.some(e => e.type === "deload"), "a skip from six weeks ago does not count");
  const inDeload = SR.planSkip("tired", s0, { now: at(12, 12), pos: { week: 5, total: 5, deload: true }, deloadWeek: 5 });
  assert.ok(!inDeload.effects.some(e => e.type === "deload"), "already deloading");
});

test("workouts too long: the daily time limit drops 15 minutes and the program is rebuilt shorter", () => {
  const { t, now } = weeklyPlayer();
  const di = SW.skippable(t, now).dayIndex, was = SW.dayMinutes(t, di);
  const r = SW.applySkip(t, { reason: "long" }, {}, now);
  assert.equal(r.rebuilt, true);
  assert.ok(t.programming.dailyMinutes > 0 && t.programming.dailyMinutes <= was - 15, `${t.programming.dailyMinutes} vs ${was}`);
  assert.ok(t.programming.dailyMinutes >= SR.RULES.minutesFloor);
  const longest = Math.max(...t.customProgram.days.filter(d => !d.session).map(d => SW.dayMinutes(t, t.customProgram.days.indexOf(d))));
  assert.ok(longest <= t.programming.dailyMinutes + 5, `the longest day (${longest} min) fits the new limit`);
});

test("no time once is a one-off; twice in two weeks shortens the days", () => {
  const { t, now } = weeklyPlayer();
  const was = t.programming.dailyMinutes;
  SW.applySkip(t, { reason: "busy" }, {}, now);
  assert.equal(t.programming.dailyMinutes, was, "one busy day changes nothing");
  t.workoutSkips[0].at -= 3 * DAY; // the first skip was earlier in the week
  const plan = SR.planSkip("busy", t.workoutSkips, { now, dayMinutes: 60, dailyMinutes: 0 });
  assert.ok(plan.effects.some(e => e.type === "dailyMinutes" && e.to === 45));
});

test("too hard: weekly sets drop 10% per skip (to 70% at most) and come back after four weeks", () => {
  const { t, now } = weeklyPlayer();
  const sets = p => Object.values(PG.weeklySets(p)).reduce((a, b) => a + b, 0);
  const before = sets(t.customProgram);
  SW.applySkip(t, { reason: "hard" }, {}, now);
  assert.equal(t.customProgram.skipVolume, 0.9);
  assert.ok(sets(t.customProgram) < before, `${sets(t.customProgram)} < ${before}`);
  assert.equal(SR.volumeFactor([1, 2, 3, 4, 5].map(i => ({ at: now - i * DAY, reason: "hard" })), now), 0.7, "floor");
  t.programModel = PM.MODEL_VERSION;
  PM.ensureProgram(t, { onboarded: true }, now + 29 * DAY);
  assert.equal(t.customProgram.skipVolume, undefined, "volume is back after four weeks");
});

test("pain that hurts a lot logs a 7/10 entry for that joint and rebuilds around it; 'Other' is only logged", () => {
  const { t, now } = weeklyPlayer();
  const r = SW.applySkip(t, { reason: "pain", area: "Knee", hurt: "bad" }, { logPain: painLogger(t) }, now);
  assert.equal(r.ok, true);
  assert.equal(t.pain.length, 1);
  assert.deepEqual([t.pain[0].area, t.pain[0].severity], ["Knee", 7]);
  assert.match(t.pain[0].exercise, /^Skipped workout: /);
  assert.ok(r.lines.some(l => /clinician/.test(l)), "says when to see a clinician");
  const u = weeklyPlayer();
  const o = SW.applySkip(u.t, { reason: "pain", area: "Other", hurt: "achy" }, { logPain: painLogger(u.t) }, u.now);
  assert.equal(o.rebuilt, false);
});

test("the skip log is saved with the account, restored on a new phone, and merged between devices; days-on/off skips too", () => {
  const legacy = { id: "acc1", name: "Player", goal: "strength", equipment: "gym", days: 4, minutes: 60, unit: "lb", created: 1, sessions: [], active: null, plan: null, claimed: [], recovery: 3,
    assessment: { experience: "intermediate", age: 40, weight: 180, height: 70, accepted: true } };
  const mac = L.freshStore(), p = L.addPlayer(mac, { name: "Player" });
  AS.applyMapped(mac, p.id, AS.mapLegacyPlayer(legacy));
  const t = L.training(mac, p.id);
  t.programming = { ...t.programming, scheduleMode: "rolling", daysOn: 4, daysOff: 1 };
  PM.buildFromAnswers(t, t.programming, at(12, 12));
  log(t, 1, at(12, 13));
  assert.equal(SW.applySkip(t, { reason: "tired" }, {}, at(12, 14, 9)).ok, true);
  const user = { id: "acc1", display_name: "Player" };
  const cloud = validateState(JSON.parse(JSON.stringify(AS.cloudPayload({ version: 1, selected: "acc1", players: [legacy], rivals: [] }, user, mac, p.id)))).players[0];
  assert.equal(cloud.port.workoutSkips.length, 1);
  assert.deepEqual(cloud.port.rollSkips.map(x => x.k), [2]);
  const phone = L.freshStore(), q = L.addPlayer(phone, { name: "Player" });
  assert.ok(AS.applyMapped(phone, q.id, AS.mapLegacyPlayer(cloud)));
  assert.equal(L.training(phone, q.id).workoutSkips[0].reason, "tired");
  assert.deepEqual(L.training(phone, q.id).rollSkips.map(x => x.k), [2]);
  // a phone that already had data merges instead
  const other = L.freshStore(), o = L.addPlayer(other, { name: "Player" });
  L.training(other, o.id).workoutSkips = [{ at: at(12, 1), label: "Legs", reason: "busy", effects: [] }];
  AS.mergeCloudSessions(other, o.id, cloud);
  assert.deepEqual(L.training(other, o.id).workoutSkips.map(x => x.reason), ["busy", "tired"]);
  assert.deepEqual(AS.cleanRollSkips([{ k: 2, at: 5 }, { k: "x", at: 1 }, null, { k: 3, at: 2 }]), [{ k: 3, at: 2 }, { k: 2, at: 5 }]);
  assert.equal(SR.cleanSkips([{ at: 1, label: "Push", reason: "tired", effects: [{ type: "trim", factor: 0.9 }] }, { at: 2, reason: "nope" }]).length, 1);
});
