// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Pain flags reach the program: a "stop" movement stays out of rebuilds and substitute suggestions; removing the
// entries lets it back in. Watch-level flags hold load but keep the lift.
import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../local-game.mjs";
import * as PM from "../program-model.mjs";
import * as PG from "../program-generator.mjs";
import * as SP from "../smart-planner.mjs";
import { painKey } from "../pain-rules.mjs";

const NOW = 1_800_000_000; // seconds; buildFromAnswers takes milliseconds
const DAY = 86400;
const liftNames = p => p.days.flatMap(d => d.items.filter(i => i.kind === "lift").map(i => i.name));
const fresh = () => {
  const store = L.freshStore(), id = "hero";
  return { store, id, t: L.training(store, id), answers: PG.defaultAnswers() };
};
const build = (t, answers) => PM.buildFromAnswers(t, answers, NOW * 1000);

test("two moderate entries in four weeks take a lift out of the next rebuild", () => {
  const { store, id, t, answers } = fresh();
  const victim = liftNames(build(t, answers))[0];
  assert.ok(victim, "the generated program has at least one lift");
  L.logPain(store, id, { exercise: victim, severity: 5, timing: "after", at: NOW - 2 * DAY }, NOW);
  L.logPain(store, id, { exercise: victim, severity: 4, timing: "after", at: NOW - 9 * DAY }, NOW);
  assert.equal(L.painRestrictions(store, id, NOW)[painKey(victim)].level, "stop");
  const rebuilt = build(t, answers);
  assert.ok(!liftNames(rebuilt).includes(victim), `${victim} must not come back`);
  assert.ok(rebuilt.avoid.includes(painKey(victim)));
});

test("removing the entries lets the lift back in on the next rebuild", () => {
  const { store, id, t, answers } = fresh();
  const victim = liftNames(build(t, answers))[0];
  const a = L.logPain(store, id, { exercise: victim, severity: 8, timing: "during", at: NOW - DAY }, NOW);
  assert.ok(!liftNames(build(t, answers)).includes(victim));
  L.removePain(store, id, a.id, NOW);
  assert.equal(L.painRestrictions(store, id, NOW)[painKey(victim)], undefined);
  assert.ok(liftNames(build(t, answers)).includes(victim));
});

test("a single mild entry holds load but keeps the lift in the program", () => {
  const { store, id, t, answers } = fresh();
  const victim = liftNames(build(t, answers))[0];
  L.logPain(store, id, { exercise: victim, severity: 2, timing: "next-day", at: NOW - DAY }, NOW);
  assert.equal(L.painRestrictions(store, id, NOW)[painKey(victim)].level, "watch");
  assert.ok(liftNames(build(t, answers)).includes(victim));
});

test("substitute suggestions never offer a movement flagged stop", () => {
  const { t, answers } = fresh();
  const program = build(t, answers);
  const found = SP.CATALOG
    .map(a => ({ a, opts: PM.substituteOptions({ ...program, avoid: [] }, a.name) }))
    .find(x => x.opts.length >= 1);
  assert.ok(found, "some lift has at least one unflagged substitute");
  const B = found.opts[0];
  assert.ok(PM.substituteOptions({ ...program, avoid: [] }, found.a.name).includes(B), "control: offered when unflagged");
  assert.ok(!PM.substituteOptions({ ...program, avoid: [painKey(B)] }, found.a.name).includes(B), `${B} is withheld when flagged`);
});

test("invalid pain entries are refused before they reach the log", () => {
  const { store, id } = fresh();
  assert.throws(() => L.logPain(store, id, { exercise: "", severity: 3, timing: "after" }, NOW), /Invalid pain event/);
  assert.throws(() => L.logPain(store, id, { exercise: "Squat", severity: 0, timing: "after" }, NOW), /Invalid pain event/);
  assert.equal((L.training(store, id).pain || []).length, 0);
});
