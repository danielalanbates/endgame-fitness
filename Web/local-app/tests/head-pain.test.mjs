// head-pain.test.mjs — head pain (migraines) can be logged and ticked; the "when" question is gone; head pain never blames a single lift.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
//
// Daniel, 2026-12-16: "I should be able to log head pain as a constant migraine sufferer", and "Adding a pain note for next day doesn't
// make any sense ... pain after the set and during the set should have the same programming outcome."
import test from "node:test";
import assert from "node:assert/strict";
import * as PR from "../pain-rules.mjs";
import * as PP from "../pain-plan.mjs";
import * as PS from "../pain-skip.mjs";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as L from "../local-game.mjs";

const NOW = 1_800_000_000, DAY = 86400;
const lifts = p => p.days.flatMap(d => d.items.filter(i => i.kind === "lift").map(i => i.name));
const headMoves = p => [...new Set(p.days.flatMap(d => d.items.map(i => i.name)).filter(n => PG.injuryFlags(n).includes("Head")))];
const build = (t, a, at = NOW) => PM.buildFromAnswers(t, a, at * 1000);
const fresh = () => { const store = L.freshStore(), id = "hero"; return { store, id, t: L.training(store, id), answers: { ...PG.defaultAnswers(), daysPerWeek: 4 } }; };

test("Head is a pain area and an injury area", () => {
  assert.ok(PR.PAIN_AREAS.includes("Head"));
  assert.ok(PP.AREAS.includes("Head"));
  assert.ok(PG.INJURY_AREAS.includes("Head"));
});

test("the 'when' answer is optional and defaults to during; old values still load; bad values are still refused", () => {
  const base = { id: "pain-test-0001", exercise: "Back Squats", severity: 5, area: "Head", at: NOW - DAY };
  assert.equal(PR.validatePainEvent(base, NOW).timing, "during");
  assert.equal(PR.validatePainEvent({ ...base, timing: "" }, NOW).timing, "during");
  for (const old of ["during", "after", "next-day"]) assert.equal(PR.validatePainEvent({ ...base, timing: old }, NOW).timing, old, "entries from before still validate");
  assert.throws(() => PR.validatePainEvent({ ...base, timing: "sometime" }, NOW), /timing/);
});

test("the server's copy of the rules is the same file (it validates the same events)", async () => {
  const fs = await import("node:fs");
  assert.equal(fs.readFileSync(new URL("../pain-rules.mjs", import.meta.url), "utf8"), fs.readFileSync(new URL("../../../Server/functions/_lib/pain-rules.mjs", import.meta.url), "utf8"));
});

test("head pain never stops one exercise: it is not caused by the lift it was logged on", () => {
  const ev = (severity, daysAgo, area) => ({ id: `e${severity}${daysAgo}${area}`, exercise: "Leg Curls", key: "leg curls", area, severity, timing: "during", at: NOW - daysAgo * DAY });
  assert.deepEqual(PR.restrictionsByKey([ev(9, 1, "Head"), ev(6, 3, "Head")], NOW), {}, "severe head pain on a lift leaves the lift alone");
  assert.equal(PR.restrictionsByKey([ev(9, 1, "Knee")], NOW)["leg curls"].level, "stop", "knee pain on the same lift still stops it");
});

test("head pain never becomes a stop-level area: it is a same-day headache, not a programming change", () => {
  const ev = (severity, daysAgo) => ({ id: `h${severity}${daysAgo}`, exercise: "Back Squats", key: "back squats", area: "Head", severity, timing: "during", at: NOW - daysAgo * DAY });
  assert.deepEqual(PR.stopAreas([ev(8, 2)], NOW), [], "even severe head pain stays out of future routing");
  assert.deepEqual(PR.stopAreas([ev(5, 2), ev(4, 9)], NOW), [], "repeated head pain stays out of future routing");
  assert.deepEqual(PR.stopAreas([ev(5, 2)], NOW), [], "one moderate entry is only a note");
});

test("a Head injury keeps out heavy barbell lifts, upside-down moves and jolting jumps, and leaves no day empty", () => {
  for (const equipment of ["Full Gym", "Dumbbells Only", "Bodyweight Only"]) for (const daysPerWeek of [3, 4, 5]) for (const first of ["strength", "muscle", "fatLoss", "athleticism"]) {
    const { t, answers } = fresh();
    const p = build(t, { ...answers, equipment, daysPerWeek, priorities: [first, ...answers.priorities.filter(x => x !== first)], injuries: ["Head"] });
    assert.deepEqual(headMoves(p), [], `${equipment}, ${daysPerWeek} days, ${first}`);
    assert.equal(p.days.filter(d => !d.items.length).length, 0);
  }
  for (const n of ["Back Squats", "Deadlifts", "Barbell Bench Press", "Overhead Press", "Handstand Push-ups", "Pike Push-ups", "Medicine Ball Slams", "Warm-up: Ramp-up Sets for Back Squats (2-3 lighter sets building to your working weight)"]) assert.ok(PG.injuryFlags(n).includes("Head"), n);
  for (const n of ["Goblet Squats", "Dumbbell Bench Press", "Leg Curls", "Lateral Raises", "Sliding Leg Curls", "Dead Bug", "Zone 2 Cardio (Rower)", "Dumbbell Romanian Deadlifts"]) assert.ok(!PG.injuryFlags(n).includes("Head"), n);
});

test("logging serious head pain, with no injury ticked, leaves future programming alone", () => {
  const { store, id, t, answers } = fresh();
  const before = build(t, answers);
  assert.ok(headMoves(before).length > 0, "the plain program has heavy barbell work");
  L.logPain(store, id, { exercise: "Back Squats", severity: 8, area: "Head", at: NOW - DAY }, NOW);
  const after = build(t, answers);
  assert.deepEqual(headMoves(after).sort(), headMoves(before).sort(), "heavy moves stay: a headache is circumstantial to the day");
  assert.ok(lifts(after).length >= 6, "the program still has plenty of lifts");
});

test("head pain logged in a workout touches only the moves that can set one off, never an innocent lift", () => {
  const ex = names => names.map(n => ({ name: n, baseName: n, kind: "lift", sets: [{ completed: false }] }));
  const exercises = ex(["Leg Curls", "Lateral Raises", "Back Squats", "Pike Push-ups"]);
  const plan = PS.planPainChanges(exercises, 0, "Head", { flagsOf: PG.injuryFlags });
  assert.deepEqual(plan.map(p => p.ei), [2, 3], "squats and pike push-ups go; the leg curls it was logged on and the raises stay");
  assert.match(PS.painNote(plan, exercises, "Head"), /headache/);
  const onSquat = PS.planPainChanges(ex(["Back Squats", "Leg Curls"]), 0, "Head", { flagsOf: PG.injuryFlags });
  assert.deepEqual(onSquat.map(p => p.ei), [0], "logged on a squat: the squat itself goes");
  assert.ok(PS.planPainChanges(exercises, 0, "Knee", { flagsOf: PG.injuryFlags }).some(p => p.ei === 0), "other areas still stop the exercise it was logged on");
});

test("the pain plan for the head: its own tips, its own red flags, and no future routing", () => {
  const plan = PP.painPlan({ area: "Head", events: [{ id: "x1", exercise: "Back Squats", key: "back squats", area: "Head", severity: 8, timing: "during", at: NOW - DAY }], injuries: [], now: NOW });
  assert.equal(plan.level, "watch", "head pain stays day-level: no stop, no future routing");
  assert.match(plan.avoid, /hold your breath/);
  assert.ok(plan.redFlags.some(f => /worst of your life/.test(f)), "the emergency signs are listed");
  assert.ok(plan.redFlags.some(f => /fever/.test(f)));
  assert.ok(plan.appDid.some(l => /future programming stays as written/.test(l)));
  assert.ok(!plan.appDid.some(l => /loads your head|routed around/.test(l)));
  assert.match(plan.comeBack.join(" "), /aura|headache/);
  assert.ok(PP.painPlan({ area: "Knee", events: [], injuries: [], now: NOW }).comeBack.join(" ").includes("half your usual weight"), "other areas keep the general steps");
});
