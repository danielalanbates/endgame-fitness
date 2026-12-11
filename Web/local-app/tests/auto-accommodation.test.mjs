// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Automatic injury accommodation: logging pain adjusts the program itself — a stop-flagged lift is swapped
// out, pain naming an area routes around every lift loading that area, the mesocycle week is kept, and a
// watch-level flag eases the lift without touching the program. No rebuild button, no questions, no coach.
import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../local-game.mjs";
import * as PM from "../program-model.mjs";
import * as PG from "../program-generator.mjs";
import * as PR from "../pain-rules.mjs";
import { painKey } from "../pain-rules.mjs";

const NOW = 1_800_000_000; // seconds; buildFromAnswers / accommodatePain take milliseconds
const DAY = 86400;
const liftNames = p => p.days.flatMap(d => d.items.filter(i => i.kind === "lift").map(i => i.name));
const fresh = () => {
  const store = L.freshStore(), id = "hero";
  return { store, id, t: L.training(store, id), answers: PG.defaultAnswers() };
};
const build = (t, answers) => PM.buildFromAnswers(t, answers, NOW * 1000);
const accommodate = t => PM.accommodatePain(t, NOW * 1000);

test("a stop flag swaps the lift out as soon as the pain is logged — no rebuild button", () => {
  const { store, id, t, answers } = fresh();
  const program = build(t, answers);
  const victim = liftNames(program)[0];
  assert.ok(victim, "the generated program has at least one lift");
  const weekBefore = PM.mesoPosition(t, NOW * 1000)?.week;
  L.logPain(store, id, { exercise: victim, severity: 5, timing: "after", at: NOW - 2 * DAY }, NOW);
  L.logPain(store, id, { exercise: victim, severity: 4, timing: "after", at: NOW - 9 * DAY }, NOW);
  const acc = accommodate(t);
  assert.equal(acc.changed, true, "the program must adjust itself");
  assert.ok(!liftNames(t.customProgram).includes(victim), `${victim} must be out of the program`);
  assert.equal(PM.mesoPosition(t, NOW * 1000)?.week, weekBefore, "the mesocycle keeps its week");
  assert.ok((t.prefs?.log || []).length >= 1, "the change is logged");
  assert.match(t.prefs.log[0].text, new RegExp(victim.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), "the log names the lift");
  assert.ok(t.lastRebuild?.changes?.length, "the Program page shows what changed");
});

test("the mesocycle keeps a mid-cycle week when pain is accommodated", () => {
  const { store, id, t, answers } = fresh();
  build(t, answers);
  t.cycleStartDay = PM.weekStart(NOW * 1000) - 2 * 7 * 86400 * 1000; // week 3 of the cycle
  assert.equal(PM.mesoPosition(t, NOW * 1000)?.week, 3);
  const victim = liftNames(t.customProgram)[0];
  L.logPain(store, id, { exercise: victim, severity: 8, timing: "during", at: NOW - DAY }, NOW);
  assert.equal(accommodate(t).changed, true);
  assert.equal(PM.mesoPosition(t, NOW * 1000)?.week, 3, "still week 3, not restarted");
});

test("pain naming an area routes around every lift loading that area", () => {
  const { store, id, t, answers } = fresh();
  const program = build(t, answers);
  const names = liftNames(program);
  const shoulderLift = names.find(n => PG.injuryFlags(n).includes("Shoulder"));
  assert.ok(shoulderLift, "the program has a shoulder-loading lift to route around");
  const other = names.find(n => n !== shoulderLift && !PG.injuryFlags(n).includes("Shoulder"));
  assert.ok(other, "the program has a lift that does not load the shoulder");
  L.logPain(store, id, { exercise: other, severity: 8, timing: "during", area: "Shoulder", at: NOW - DAY }, NOW);
  assert.deepEqual(PR.stopAreas(t.pain, NOW), ["Shoulder"]);
  assert.ok(PM.painAvoidKeys(t.pain, NOW).includes(painKey("Barbell Bench Press")), "area stop covers the barbell bench");
  assert.equal(accommodate(t).changed, true);
  assert.ok(!liftNames(t.customProgram).includes(shoulderLift), `${shoulderLift} loads the shoulder and must be out`);
});

test("a watch flag eases the lift but leaves the program alone", () => {
  const { store, id, t, answers } = fresh();
  const program = build(t, answers);
  const victim = liftNames(program).find(n => !/box squats?/i.test(n));
  // A recent session, so the week-to-week regulation has something to ease from.
  t.sessions = [{ id: "s1", date: new Date((NOW - DAY) * 1000).toISOString(), programName: "My Program",
    exercises: [{ key: victim, name: victim, baseName: victim, plannedSets: 3, targetRepMin: 8, targetRepMax: 12,
      sets: [1, 2, 3].map(() => ({ weight: 100, reps: 8, completed: true })) }] }];
  const before = liftNames(t.customProgram).join("|");
  const logLen = (t.prefs?.log || []).length;
  L.logPain(store, id, { exercise: victim, severity: 2, timing: "next-day", at: NOW - DAY }, NOW);
  assert.equal(L.painRestrictions(store, id, NOW)[painKey(victim)].level, "watch");
  const acc = accommodate(t);
  assert.equal(acc.changed, false, "watch-level pain needs no program change");
  assert.equal(liftNames(t.customProgram).join("|"), before);
  assert.equal((t.prefs?.log || []).length, logLen, "nothing is logged when nothing changed");
  // The easing happens at prescription time: one set fewer, load held.
  const pos = PM.mesoPosition(t, NOW * 1000);
  const ex = { key: victim, kind: "lift", name: victim, baseName: victim, targetSets: 3, targetRepMin: 8, targetRepMax: 12, reps: "8-12", tracking: "weighted" };
  const opts = { sessions: t.sessions, profile: {}, unit: "lb", now: NOW * 1000 };
  const plain = PM.prescribeSets(ex, program, pos, { ...opts, pain: {} });
  const eased = PM.prescribeSets(ex, program, pos, { ...opts, pain: L.painRestrictions(store, id, NOW) });
  assert.ok(plain.sets.length >= 2);
  assert.equal(eased.sets.length, plain.sets.length - 1, "one set fewer while the lift is watched");
  assert.match(eased.note || "", /pain/i, "the prescription says why");
});

test("a mild entry that only watches a lift changes nothing in the program", () => {
  const { store, id, t, answers } = fresh();
  build(t, answers);
  const before = liftNames(t.customProgram).join("|");
  L.logPain(store, id, { exercise: liftNames(t.customProgram)[0], severity: 1, timing: "after", at: NOW - DAY }, NOW);
  assert.equal(accommodate(t).changed, false);
  assert.equal(liftNames(t.customProgram).join("|"), before);
  assert.equal(t.lastRebuild, undefined, "no change card when nothing changed");
});

test("deleting the entries lets the lift back in, automatically", () => {
  const { store, id, t, answers } = fresh();
  build(t, answers);
  const victim = liftNames(t.customProgram)[0];
  const ev = L.logPain(store, id, { exercise: victim, severity: 8, timing: "during", at: NOW - DAY }, NOW);
  assert.equal(accommodate(t).changed, true);
  assert.ok(!liftNames(t.customProgram).includes(victim));
  L.removePain(store, id, ev.id, NOW);
  const acc = accommodate(t);
  assert.equal(acc.changed, true, "removing the pain rebuilds the lift back in");
  assert.ok(liftNames(t.customProgram).includes(victim), `${victim} is back`);
  assert.match(t.prefs.log[0].text, /back in your program/, "the log says it came back");
});

test("accommodation is a no-op without a generated program", () => {
  const { t } = fresh();
  assert.deepEqual(PM.accommodatePain(t, NOW * 1000), { changed: false, notes: [] });
});

test("stopAreas uses the same thresholds as the per-lift rules", () => {
  const severe = [{ area: "Knee", severity: 7, at: NOW - DAY }];
  assert.deepEqual(PR.stopAreas(severe, NOW), ["Knee"], "one severe entry stops the area");
  const twoModerate = [
    { area: "Elbow", severity: 4, at: NOW - DAY },
    { area: "Elbow", severity: 5, at: NOW - 9 * DAY },
  ];
  assert.deepEqual(PR.stopAreas(twoModerate, NOW), ["Elbow"], "two moderate entries stop the area");
  assert.deepEqual(PR.stopAreas([{ area: "Hip", severity: 4, at: NOW - DAY }], NOW), [], "one moderate entry does not");
  assert.deepEqual(PR.stopAreas([{ area: "Wrist", severity: 9, at: NOW - 40 * DAY }], NOW), [], "a severe entry older than four weeks does not");
  assert.deepEqual(PR.stopAreas([{ area: null, severity: 9, at: NOW - DAY }], NOW), [], "an entry with no area stops no area");
});
