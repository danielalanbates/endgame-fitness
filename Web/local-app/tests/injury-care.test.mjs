// injury-care.test.mjs — pain exclusions lift on their own after four weeks, and a ticked injury is re-checked every four weeks.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
//
// Daniel, 2026-12-16: "How long are injuries going to stay out of the program?" Pain stops ended after 28 days in the rules, but the
// program only rebuilt when pain was saved, so moves stayed out; and a ticked injury never expired or asked. Both fixed in 7.35.0.
import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../local-game.mjs";
import * as PM from "../program-model.mjs";
import * as PG from "../program-generator.mjs";
import * as IC from "../injury-care.mjs";

const NOW = 1_800_000_000, DAY = 86400; // seconds
const ms = sec => sec * 1000;
const lifts = p => p.days.flatMap(d => d.items.filter(i => i.kind === "lift").map(i => i.name));
const elbowLifts = p => lifts(p).filter(n => PG.injuryFlags(n).includes("Elbow"));
const fresh = (extra = {}) => { const store = L.freshStore(), id = "hero", t = L.training(store, id); return { store, id, t, answers: { ...PG.defaultAnswers(), daysPerWeek: 4, ...extra } }; };
const build = (t, a, at = NOW) => PM.buildFromAnswers(t, a, ms(at));

test("a lift stopped by pain comes back on its own once four weeks pass, with no rebuild button", () => {
  const { store, id, t, answers } = fresh();
  const victim = lifts(build(t, answers))[0];
  L.logPain(store, id, { exercise: victim, severity: 8, timing: "during", at: NOW - DAY }, NOW);
  build(t, answers); // what accommodatePain does on a save
  assert.ok(!lifts(t.customProgram).includes(victim) && t.customProgram.avoid.length > 0, "stopped while the pain is recent");
  assert.equal(PM.refreshPainExpiry(t, ms(NOW + 20 * DAY)), false, "nothing changes inside the four weeks");
  assert.ok(!lifts(t.customProgram).includes(victim));
  assert.equal(PM.refreshPainExpiry(t, ms(NOW + 30 * DAY)), true, "after the window the program rebuilds itself");
  assert.ok(lifts(t.customProgram).includes(victim), "the lift is back");
  assert.deepEqual(t.customProgram.avoid, [], "the list it was built with is empty again");
  assert.equal(PM.refreshPainExpiry(t, ms(NOW + 30 * DAY)), false, "and it does not rebuild again and again");
  assert.match(t.prefs.log[0].text, /is back in your program/, "the learned log says so");
});

test("pain logged against the elbow takes every elbow move out, and every one returns after four weeks", () => {
  const { store, id, t, answers } = fresh();
  const press = elbowLifts(build(t, answers))[0];
  assert.ok(press, "the plain program has elbow-loading lifts");
  L.logPain(store, id, { exercise: press, severity: 8, timing: "during", area: "Elbow", at: NOW - DAY }, NOW);
  build(t, answers);
  assert.deepEqual(elbowLifts(t.customProgram), [], "no elbow-loading lift while the pain is recent");
  assert.equal(PM.refreshPainExpiry(t, ms(NOW + 30 * DAY)), true);
  assert.ok(elbowLifts(t.customProgram).length > 0, "presses, rows and pull-ups are allowed again");
});

test("new serious pain keeps the clock running: a fresh entry holds the moves out another four weeks", () => {
  const { store, id, t, answers } = fresh();
  const victim = lifts(build(t, answers))[0];
  L.logPain(store, id, { exercise: victim, severity: 8, timing: "during", at: NOW - DAY }, NOW);
  L.logPain(store, id, { exercise: victim, severity: 8, timing: "during", at: NOW + 25 * DAY }, NOW + 26 * DAY);
  build(t, answers, NOW + 26 * DAY);
  assert.equal(PM.refreshPainExpiry(t, ms(NOW + 35 * DAY)), false, "the second entry is only ten days old, so the lift stays out");
  assert.ok(!lifts(t.customProgram).includes(victim));
});

test("the refresh waits for a workout in progress, and does nothing without a generated program", () => {
  const { store, id, t, answers } = fresh();
  const victim = lifts(build(t, answers))[0];
  L.logPain(store, id, { exercise: victim, severity: 8, timing: "during", at: NOW - DAY }, NOW);
  build(t, answers);
  t.active = { name: "x" };
  assert.equal(PM.refreshPainExpiry(t, ms(NOW + 30 * DAY)), false, "deferred while a workout is open");
  delete t.active;
  assert.equal(PM.refreshPainExpiry({ sessions: [] }, ms(NOW + 30 * DAY)), false, "no program, nothing to do");
});

test("opening the app runs the refresh (ensureProgram), so nobody has to press Rebuild", () => {
  const { store, id, t, answers } = fresh();
  const victim = lifts(build(t, answers))[0];
  L.logPain(store, id, { exercise: victim, severity: 8, timing: "during", at: NOW - DAY }, NOW);
  build(t, answers);
  assert.equal(PM.ensureProgram(t, { onboarded: true }, ms(NOW + 10 * DAY)), false);
  assert.equal(PM.ensureProgram(t, { onboarded: true }, ms(NOW + 30 * DAY)), true);
  assert.ok(lifts(t.customProgram).includes(victim));
});

test("a ticked injury is dated when it is first noted and loses its date when un-ticked", () => {
  const { t, answers } = fresh({ injuries: ["Elbow"] });
  build(t, answers);
  assert.equal(t.injurySince.Elbow, ms(NOW));
  assert.equal(PM.trackInjuries(t, ms(NOW + 5 * DAY)), false, "already noted: nothing to save");
  build(t, { ...answers, injuries: [] }, NOW + 6 * DAY);
  assert.deepEqual(t.injurySince, {}, "un-ticking forgets the date");
});

test("an injury recorded before this release is dated the first time the app opens", () => {
  const { t, answers } = fresh({ injuries: ["Wrist"] });
  build(t, answers);
  delete t.injurySince; delete t.injuryAsked; // a program saved by 7.34 or earlier
  assert.equal(PM.ensureProgram(t, { onboarded: true }, ms(NOW + 3 * DAY)), true);
  assert.equal(t.injurySince.Wrist, ms(NOW + 3 * DAY));
});

test("the question comes after four weeks, 'Still hurts' waits four more, and it is never asked during a workout", () => {
  const { t, answers } = fresh({ injuries: ["Elbow"] });
  build(t, answers);
  assert.deepEqual(IC.dueAreas(t, ms(NOW + 27 * DAY)), [], "not yet");
  assert.deepEqual(IC.dueAreas(t, ms(NOW + 28 * DAY)), ["Elbow"], "four weeks");
  assert.equal(IC.weeksSince(t, "Elbow", ms(NOW + 28 * DAY)), 4);
  t.active = { name: "x" };
  assert.deepEqual(IC.dueAreas(t, ms(NOW + 28 * DAY)), [], "not mid-workout");
  delete t.active;
  assert.equal(IC.stillHurts(t, "Elbow", ms(NOW + 28 * DAY)), true);
  assert.deepEqual(IC.dueAreas(t, ms(NOW + 40 * DAY)), [], "asked again only after four more weeks");
  assert.deepEqual(IC.dueAreas(t, ms(NOW + 56 * DAY)), ["Elbow"]);
  assert.equal(elbowLifts(t.customProgram).length, 0, "'Still hurts' changes nothing in the program");
});

test("'It's better' un-ticks the injury and the moves that load it come back, with a note in the log", () => {
  const { t, answers } = fresh({ injuries: ["Elbow"] });
  build(t, answers);
  assert.deepEqual(elbowLifts(t.customProgram), []);
  assert.equal(IC.itsBetter(t, "Elbow", ms(NOW + 29 * DAY)), true);
  assert.ok(!t.programming.injuries.includes("Elbow"));
  assert.ok(elbowLifts(t.customProgram).length > 0, "presses, rows and pull-ups are back");
  assert.deepEqual(IC.dueAreas(t, ms(NOW + 90 * DAY)), [], "nothing left to ask about");
  assert.match(t.prefs.log[0].text, /elbow is marked better/i);
  assert.ok(t.lastRebuild?.changes, "the 'What changed' card has something to show");
  assert.equal(IC.itsBetter(t, "Elbow", ms(NOW + 30 * DAY)), false, "an injury that is not ticked cannot be cleared");
});

test("one question per ticked injury, and only the ones that are due", () => {
  const { t, answers } = fresh({ injuries: ["Elbow"] });
  build(t, answers);
  PM.buildFromAnswers(t, { ...t.programming, injuries: ["Elbow", "Wrist"] }, ms(NOW + 14 * DAY), { continueMeso: true });
  assert.deepEqual(IC.dueAreas(t, ms(NOW + 28 * DAY)), ["Elbow"], "the wrist was only noted two weeks ago");
  assert.deepEqual(IC.dueAreas(t, ms(NOW + 42 * DAY)).sort(), ["Elbow", "Wrist"]);
});
