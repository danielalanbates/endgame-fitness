// coach-notes.test.mjs — the one-line coach note on each Workouts day and the notes on changed exercises (coach-notes.mjs, 7.59.0).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
//
// Daniel, 2026-12-17, asking why microcycle 2 had no chest work: the answer was his elbow pain holding presses out. The app now says
// that on the day itself ("Presses, rows and pulldowns are held out for your elbow until about Jan 7.").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as L from "../local-game.mjs";
import * as PM from "../program-model.mjs";
import * as PG from "../program-generator.mjs";
import * as CN from "../coach-notes.mjs";
import * as CK from "../checkins.mjs";

const NOW = 1_800_000_000_000, DAY = 864e5; // ms
const sec = ms => Math.floor(ms / 1000);
const lifts = d => d.items.filter(i => i.kind === "lift").map(i => i.name);
function player(extra = {}) {
  const store = L.freshStore(), id = "hero", t = L.training(store, id);
  PM.buildFromAnswers(t, { ...PG.defaultAnswers(), daysPerWeek: 4, ...extra }, NOW);
  return { store, id, t };
}
const allNotes = t => t.customProgram.days.map((d, i) => CN.dayCoach(t, { dayIndex: i }, { now: NOW, at: NOW }));
const liftDayIndex = t => t.customProgram.days.findIndex(d => lifts(d).length > 0);
const withElbowPain = () => {
  const P = player();
  L.logPain(P.store, P.id, { exercise: "Barbell Bench Press", area: "Elbow", severity: 8, timing: "during", at: sec(NOW) - 2 * 86400 }, sec(NOW));
  PM.accommodatePain(P.t, NOW);
  return P;
};

test("nothing hurts: no lift is called held out, and lifting days say where they sit in the mesocycle", () => {
  const { t } = player();
  for (let i = 0; i < t.customProgram.days.length; i++) assert.deepEqual(CN.heldOnDay(t, i, CN.holdCauses(t, NOW)).removed, [], `day ${i}`);
  const c = CN.dayCoach(t, { dayIndex: liftDayIndex(t) }, { now: NOW, at: NOW });
  assert.match(c.line, /^Week 1 of \d+, \w+: .*reps in reserve\.$/);
  assert.deepEqual(c.exercises, {});
});

test("elbow pain: the day says which lifts are held out, for what, until when, and what stands in for them", () => {
  const { t } = withElbowPain();
  const notes = allNotes(t), held = notes.filter(c => /held out for your elbow until about [A-Z][a-z]{2} \d{1,2}\./.test(c?.line || ""));
  assert.ok(held.length >= 1, "at least one day explains the elbow hold");
  const c = held[0];
  assert.ok(c.more.some(m => /^Held out today: /.test(m)), "the lifts are named under Why else");
  assert.ok(c.more.some(m => /microcycle/.test(m) && /check-ins/.test(m)), "and when they come back");
  assert.ok(notes.some(n => Object.values(n?.exercises || {}).some(x => /^Stands in for .+ while your elbow settles\.$/.test(x))), "a stand-in says what it replaces");
  // Only lifts that load the elbow are blamed.
  for (let i = 0; i < t.customProgram.days.length; i++) for (const r of CN.heldOnDay(t, i, CN.holdCauses(t, NOW)).removed) assert.ok(PG.injuryFlags(r.name).includes("Elbow"), r.name);
});

test("a ticked injury is explained as an injury, without a date", () => {
  const { t } = player({ injuries: ["Knee"] });
  const lines = allNotes(t).map(c => c?.line || "");
  assert.ok(lines.some(l => /held out while your knee is marked injured\.$/.test(l)), lines.join("\n"));
});

test("deload week leads the note", () => {
  const { t } = player();
  let at = NOW; for (let k = 0; k < 20 && !PM.mesoPosition(t, at)?.deload; k++) at += 7 * DAY;
  assert.ok(PM.mesoPosition(t, at)?.deload, "the program has a deload week");
  const c = CN.dayCoach(t, { dayIndex: liftDayIndex(t) }, { now: NOW, at });
  assert.match(c.line, /^Deload week: about half the sets at \d reps in reserve/);
});

test("a lighter start after a skip only shows on the workout that starts next", () => {
  const { t } = player(); const d = liftDayIndex(t);
  t.skipTrim = { factor: 0.9, rirAdd: 1, left: 1, until: NOW + DAY, text: "" };
  t.workoutSkips = [{ at: NOW - DAY, reason: "tired", effects: [] }];
  assert.doesNotMatch(CN.dayCoach(t, { dayIndex: d }, { now: NOW, at: NOW }).line, /lighter/);
  const next = CN.dayCoach(t, { dayIndex: d }, { now: NOW, at: NOW, next: true });
  assert.match(next.line, /^Loads start 10% lighter with one more rep in reserve after you skipped your last workout/);
});

test("a low check-in today explains a lighter next workout", () => {
  const { t } = player(); const d = liftDayIndex(t);
  t.dayCheckin = { day: CK.localDay(NOW), pre: { energy: 1, sleep: "lt5", sore: "joints", stress: "high" } };
  const c = CN.dayCoach(t, { dayIndex: d }, { now: NOW, at: NOW, next: true });
  assert.equal(c.line, "Today's check-in put your readiness at 12/100, so loads are 10% lighter with one more rep in reserve.");
  assert.doesNotMatch(CN.dayCoach(t, { dayIndex: d }, { now: NOW, at: NOW }).line, /check-in/, "not on a day that isn't next");
});

test("the player's own swap is named on the day and on the exercise", () => {
  const { t } = player(); const d = liftDayIndex(t), day = t.customProgram.days[d];
  const li = day.items.findIndex(i => i.kind === "lift"), from = day.items[li].name, to = PM.swapOptions(t.customProgram, d, li)[0];
  assert.ok(to, "the lift has a swap");
  t.customProgram = PM.applySwap(t.customProgram, d, li, to);
  t.prefs = { ...(t.prefs || {}), learnedSwaps: [{ from, to, day: day.label }] };
  const c = CN.dayCoach(t, { dayIndex: d }, { now: NOW, at: NOW });
  assert.equal(c.exercises[to], `Your swap for ${from}.`);
  assert.ok([c.line, ...c.more].some(l => l.includes(`${to} is in because you swapped it for ${from}`)));
});

test("cardio days say why their activity was picked", () => {
  const { t } = player();
  const i = t.customProgram.days.findIndex(d => !lifts(d).length && d.items.some(x => x.why));
  if (i < 0) return;
  assert.match(CN.dayCoach(t, { dayIndex: i }, { now: NOW, at: NOW }).line, /^Today is .+: [a-z]/);
});

test("a day of several sessions leads with its strongest reason", () => {
  const m = CN.mergeCoach([{ line: "Week 1.", rank: 2, more: [], exercises: {} }, { line: "Curls are held out.", rank: 10, more: ["Held out today: Curls."], exercises: { "Band Curls": "x" } }, null]);
  assert.equal(m.line, "Curls are held out.");
  assert.deepEqual(m.more, ["Week 1.", "Held out today: Curls."]);
  assert.deepEqual(m.exercises, { "Band Curls": "x" });
  assert.equal(CN.mergeCoach([null]), null);
});

test("no note without a generated program, and the words carry no emoji", () => {
  assert.equal(CN.dayCoach({}, { dayIndex: 0 }), null);
  assert.equal(CN.dayCoach(player().t, { dayIndex: null }), null);
  const { t } = withElbowPain();
  const text = JSON.stringify(allNotes(t));
  assert.doesNotMatch(text, /\p{Extended_Pictographic}/u);
  assert.doesNotMatch(text, /undefined|null|NaN/);
});

test("Workouts shows the note under the day header and a line under changed exercises, and the module ships", () => {
  const view = readFileSync(new URL("../views-train.mjs", import.meta.url), "utf8");
  assert.match(view, /import \* as CN from "\.\/coach-notes\.mjs"/);
  assert.match(view, /class="coach-note" role="note"/);
  assert.match(view, /CN\.exerciseNote\(coach, p\)/);
  assert.match(view, /<summary>Why else<\/summary>/);
  const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");
  assert.match(css, /\.coach-note \{/);
  for (const f of ["../sw.js", "../../../scripts/build-web.mjs"]) assert.match(readFileSync(new URL(f, import.meta.url), "utf8"), /coach-notes\.mjs/, f);
});
