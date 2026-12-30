// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
// Verifies strategic day-of autoregulation replaces blind percentage weight reductions.
import test from "node:test";
import assert from "node:assert/strict";
import * as CK from "../checkins.mjs";
import * as CAL from "../calendar.mjs";
import * as PG from "../program-generator.mjs";
import { musclesOf } from "../smart-planner.mjs";
import { readFileSync } from "node:fs";
const src = f => readFileSync(new URL(f, import.meta.url), "utf8");

const NO_35 = [5, 10, 15, 20, 25, 30, 40, 45, 50];
const ownedFor = imp => (imp === "dumbbell" ? NO_35 : null);
const makeSet = (w, r = 8) => ({ reps: r, weight: w, rir: 2, completed: false });

test("tired / low sleep keeps 40 lb dumbbells crisp, cuts volume (sets), strips intensifiers, skips metcon, never creates 35 lb", () => {
  const exs = [
    { name: "Dumbbell Bench Press", baseName: "Dumbbell Bench Press", kind: "lift", mechanic: "compound", implement: "dumbbell", targetRir: 2, sets: [makeSet(40), makeSet(40), makeSet(40)] },
    { name: "Dumbbell Lateral Raise", baseName: "Dumbbell Lateral Raise", kind: "lift", mechanic: "isolation", implement: "dumbbell", protocol: "myo", targetRir: 1, sets: [makeSet(20, 12), makeSet(20, 12), makeSet(20, 12)] },
    { name: "Metcon: EMOM 10", kind: "metcon", sets: [makeSet(0, 10)] },
    { name: "Zone 2 Cardio", kind: "cardio", sets: [{ durationSecs: 1200, completed: false }] },
  ];
  const out = CK.strategicAdjust(exs, { energy: 2, sleep: "5-6" }, { ownedFor, unit: "lb", flagsOf: PG.injuryFlags });
  assert.ok(exs[0].sets.every(s => s.weight === 40), "40 lb kept instead of naive 10% drop into unowned 35 lb");
  assert.equal(exs[0].sets.length, 2, "compound dropped 1 fatiguing set (floor 2)");
  assert.equal(exs[0].targetRir, 3, "compound gained +1 RIR");
  assert.equal(exs[1].protocol, undefined, "failure intensifier stripped");
  assert.equal(exs[1].sets.length, 2);
  assert.equal(exs[2].skipped, true, "exhaustive metcon skipped when tired");
  assert.equal(exs[3].skipped, undefined, "Zone 2 recovery cardio stays");
  assert.match(out.summary, /dropped a set/i);
  assert.match(out.summary, /kept weights/i);
});

test("wiped (energy 1 + <5h sleep) drops final redundant isolation to protect main lifts", () => {
  const exs = [
    { name: "Back Squats", baseName: "Back Squats", kind: "lift", mechanic: "compound", implement: "barbell", targetRir: 2, restSec: 180, sets: [makeSet(225, 5), makeSet(225, 5), makeSet(225, 5)] },
    { name: "Dumbbell Bench Press", baseName: "Dumbbell Bench Press", kind: "lift", mechanic: "compound", implement: "dumbbell", targetRir: 2, sets: [makeSet(40), makeSet(40), makeSet(40)] },
    { name: "Cable Lateral Raise", baseName: "Cable Lateral Raise", kind: "lift", mechanic: "isolation", implement: "cable", targetRir: 1, sets: [makeSet(15, 12), makeSet(15, 12), makeSet(15, 12)] },
  ];
  CK.strategicAdjust(exs, { energy: 1, sleep: "lt5" }, { ownedFor, unit: "lb", flagsOf: PG.injuryFlags });
  assert.equal(exs[0].sets[0].weight, 220, "barbell axial compound steps down one 5 lb increment for bar speed");
  assert.equal(exs[0].restSec, 210, "extra rest for CNS recovery");
  assert.ok(exs[1].sets.every(s => s.weight === 40), "dumbbell lift never jumps to unowned 35 lb");
  assert.equal(exs[2].skipped, true, "final redundant isolation skipped when wiped");
});

test("sore joints ONLY adjust lifts loading that joint, leaving non-loading lifts at full strength", () => {
  const exs = [
    { name: "Back Squats", baseName: "Back Squats", kind: "lift", mechanic: "compound", implement: "barbell", targetRir: 2, sets: [makeSet(225, 5), makeSet(225, 5), makeSet(225, 5)] },
    { name: "Dumbbell Bench Press", baseName: "Dumbbell Bench Press", kind: "lift", mechanic: "compound", implement: "dumbbell", targetRir: 2, sets: [makeSet(40), makeSet(40), makeSet(40)] },
  ];
  CK.strategicAdjust(exs, { energy: 4, sleep: "7-8", sore: "joints", areas: ["Knee"] }, { ownedFor, unit: "lb", flagsOf: PG.injuryFlags });
  assert.equal(exs[0].sets.length, 2, "knee-loading squat trimmed 1 set");
  assert.equal(exs[0].sets[0].weight, 220, "knee-loading squat stepped down 1 increment");
  assert.equal(exs[0].targetRir, 4, "knee-loading squat gained +2 RIR");
  assert.equal(exs[1].sets.length, 3, "bench press stays at full volume");
  assert.equal(exs[1].sets[0].weight, 40, "bench press stays at full weight");
});

const DAY = 864e5, NOW = Date.UTC(2026, 11, 15, 12);
const hardSession = (daysAgo, rir, name = "Sliding Leg Curls") => ({
  id: `s${daysAgo}`, date: new Date(NOW - daysAgo * DAY).toISOString(), programName: "Leg Day",
  exercises: [{ baseName: name, sets: [{ completed: true, reps: 8, weight: 0, rir }, { completed: true, reps: 8, weight: 0, rir }] }],
});

const sorePre = { sore: "muscles", areas: ["Hamstrings"] };
const curlDay = () => [
  { name: "Sliding Leg Curls", baseName: "Sliding Leg Curls", kind: "lift", mechanic: "isolation", implement: "bodyweight", targetRir: 2, sets: [makeSet(0, 8), makeSet(0, 8), makeSet(0, 8)] },
  { name: "Dumbbell Bench Press", baseName: "Dumbbell Bench Press", kind: "lift", mechanic: "compound", implement: "dumbbell", targetRir: 2, sets: [makeSet(40), makeSet(40), makeSet(40)] },
];

test("hard work two days ago, with no soreness ever reported, leaves the day as planned", () => {
  const exs = curlDay();
  const out = CK.strategicAdjust(exs, { energy: 4, sleep: "7-8", sore: "none" }, { ownedFor, unit: "lb", flagsOf: PG.injuryFlags, sessions: [hardSession(2, 1)], now: NOW });
  assert.equal(exs[0].sets.length, 3); assert.equal(exs[0].targetRir, 2); assert.equal(exs[0].coachNote, undefined);
  assert.equal(exs[1].sets.length, 3); assert.equal(exs[1].targetRir, 2);
  assert.equal(out.skipped.length, 0);
});

test("a muscle reported sore at the same gap before eases without a check-in today; its lifts only, never skipped", () => {
  const log = [hardSession(9, 1), { ...hardSession(7, 1), checkin: { pre: sorePre } }, hardSession(2, 1)];
  assert.deepEqual(CK.recoveringMuscles(log, { now: NOW }), [{ muscle: "Hamstrings", days: 2, gap: 2 }]);
  const exs = curlDay();
  const out = CK.strategicAdjust(exs, null, { ownedFor, unit: "lb", flagsOf: PG.injuryFlags, sessions: log, now: NOW });
  assert.equal(exs[0].sets.length, 2, "hamstring curl trimmed a set");
  assert.match(exs[0].coachNote, /hamstrings still recovering: sore 2 days after hard work before/, "the note says why");
  assert.equal(exs[1].sets.length, 3, "bench press stays at full volume");
  assert.equal(exs[1].targetRir, 2, "and keeps its reps in reserve");
  assert.ok(out.skipped.length === 0, "recovery time eases, never skips");
  const fresh = curlDay();
  CK.strategicAdjust(fresh, { sore: "none" }, { ownedFor, unit: "lb", flagsOf: PG.injuryFlags, sessions: log, now: NOW });
  assert.equal(fresh[0].sets.length, 3, "'Feeling fresh' today is the newer answer");
});

test("musclesOf names a lift's prime movers from the catalog", () => {
  assert.deepEqual(musclesOf("Sliding Leg Curls"), ["Hamstrings"]);
  assert.ok(musclesOf("Back Squats").includes("Quads"), "squats use quads");
  assert.deepEqual(musclesOf("Made-up Lift"), [], "unknown lifts match nothing");
});

test("sore muscles protect only the lifts using them, like sore joints do", () => {
  const exs = [
    { name: "Sliding Leg Curls", baseName: "Sliding Leg Curls", kind: "lift", mechanic: "isolation", implement: "bodyweight", targetRir: 2, sets: [makeSet(0, 8), makeSet(0, 8), makeSet(0, 8)] },
    { name: "Dumbbell Bench Press", baseName: "Dumbbell Bench Press", kind: "lift", mechanic: "compound", implement: "dumbbell", targetRir: 2, sets: [makeSet(40), makeSet(40), makeSet(40)] },
  ];
  const out = CK.strategicAdjust(exs, { energy: 4, sleep: "7-8", sore: "muscles", areas: ["Hamstrings"] }, { ownedFor, unit: "lb", flagsOf: PG.injuryFlags, });
  assert.equal(exs[0].sets.length, 2, "hamstring curl trimmed 1 set");
  assert.equal(exs[0].targetRir, 4, "hamstring curl gained +2 RIR");
  assert.match(exs[0].coachNote, /protects sore hamstrings/, "the note names the muscle");
  assert.equal(exs[1].sets.length, 3, "bench press stays at full volume");
  assert.ok(out.skipped.length === 0, "nothing skipped at good energy");
});

test("wiped with sore muscles skips the sore muscle's lifts", () => {
  const exs = [
    { name: "Sliding Leg Curls", baseName: "Sliding Leg Curls", kind: "lift", mechanic: "isolation", implement: "bodyweight", targetRir: 2, sets: [makeSet(0, 8), makeSet(0, 8)] },
  ];
  CK.strategicAdjust(exs, { energy: 1, sleep: "lt5", sore: "muscles", areas: ["Hamstrings"] }, { ownedFor, unit: "lb", flagsOf: PG.injuryFlags, });
  assert.equal(exs[0].skipped, true, "tender hamstrings are not repeated into when wiped");
});

test("a logged stretch folds itself away; the exit check-in asks once per workout", () => {
  const v = src("../views-train.mjs"), c = src("../views-checkin.mjs");
  assert.match(v, /A logged stretch is done/, "stretch auto-fold");
  assert.match(v, /!a\.post && !a\.postSkipped/, "no second exit sheet for one workout");
  assert.match(c, /a\.postSkipped = true/, "skipping still counts as asked");
});

test("stepOwnedWeight skips missing 35 lb dumbbell cleanly", () => {
  assert.equal(CK.stepOwnedWeight(40, -1, { implement: "dumbbell", ownedWeights: NO_35, unit: "lb" }), 30);
  assert.equal(CK.stepOwnedWeight(30, 1, { implement: "dumbbell", ownedWeights: NO_35, unit: "lb" }), 40);
});

test("strategicTrim never turns a 40 lb dumbbell into 35 lb on a mild ease trim", () => {
  const exs = [{ name: "Dumbbell Bench Press", kind: "lift", mechanic: "compound", implement: "dumbbell", targetRir: 2, sets: [makeSet(40), makeSet(40), makeSet(40), makeSet(40)] }];
  const r = CK.strategicTrim(exs, { factor: 0.95, rirAdd: 1 }, { ownedFor, unit: "lb" });
  assert.ok(exs[0].sets.every(s => s.weight === 40), "40 lb kept on mild ease trim");
  assert.equal(exs[0].sets.length, 3, "volume trimmed by 1 set on 4-set compound");
  assert.equal(exs[0].targetRir, 3);
  assert.equal(r.trimmedSets, 1);
  assert.equal(r.held, 1);
});

test("moderate illness skips compounds/power/metcon and keeps light isolation eased by discrete owned step", () => {
  const exs = [
    { name: "Back Squats", kind: "lift", mechanic: "compound", implement: "barbell", targetRir: 2, sets: [makeSet(225, 5), makeSet(225, 5)] },
    { name: "Dumbbell Curl", kind: "lift", mechanic: "isolation", implement: "dumbbell", targetRir: 2, sets: [makeSet(40), makeSet(40), makeSet(40)] },
    { name: "Zone 2 Cardio", kind: "cardio", sets: [{ durationSecs: 1200, completed: false }] },
  ];
  CK.strategicAdjust(exs, { conditions: ["sick"] }, { ownedFor, unit: "lb", flagsOf: PG.injuryFlags });
  assert.equal(exs[0].skipped, true);
  assert.equal(exs[1].skipped, undefined);
  assert.equal(exs[1].sets.length, 2);
  assert.equal(exs[1].sets[0].weight, 30, "40 lb dumbbell steps down to 30 lb (never 35 lb or 24 lb)");
  assert.equal(exs[2].skipped, undefined);
});

test("headache blocks inverted and flat/horizontal moves; very light headache allows flat only while keeping inverted blocked", () => {
  const headache = { conditions: ["headache"] };
  const light = { conditions: ["headache"], headacheLight: true };
  const migraine = { conditions: ["migraine"] };
  for (const blocked of ["Handstand Push-ups", "Pike Push-ups", "Barbell Bench Press", "Push-ups", "Plank", "Glute Bridges", "Skull Crushers"]) {
    assert.equal(CK.headSafeMove(blocked, headache), false, `headache blocks ${blocked}`);
    assert.equal(CK.headSafeMove(blocked, migraine), false, `migraine blocks ${blocked}`);
  }
  assert.equal(CK.headSafeMove("Handstand Push-ups", light), false, "inverted stays blocked even for very light headache");
  assert.equal(CK.headSafeMove("Pike Push-ups", light), false, "pike stays blocked even for very light headache");
  assert.equal(CK.headSafeMove("Barbell Bench Press", light), true, "very light headache allows horizontal press");
  assert.equal(CK.headSafeMove("Dumbbell Shoulder Press", headache), true, "upright overhead dumbbell press allowed");
  assert.equal(CK.headSafeMove("Cable Lateral Raises", headache), true, "standing upright raise allowed");
  assert.match(CK.headacheBlockedReason(headache), /Inverted and flat\/horizontal/i);

  const exs = [
    { name: "Handstand Push-ups", kind: "lift", mechanic: "compound", sets: [makeSet(0, 8)] },
    { name: "Barbell Bench Press", kind: "lift", mechanic: "compound", implement: "barbell", sets: [makeSet(185, 8)] },
    { name: "Dumbbell Shoulder Press", kind: "lift", mechanic: "compound", implement: "dumbbell", targetRir: 2, sets: [makeSet(40, 8), makeSet(40, 8), makeSet(40, 8)] },
  ];
  CK.strategicAdjust(exs, headache, { ownedFor, unit: "lb", flagsOf: PG.injuryFlags });
  assert.equal(exs[0].skipped, true);
  assert.equal(exs[1].skipped, true);
  assert.equal(exs[2].skipped, undefined);
});

test("tired and very tired check-ins strategically shorten and ease steady cardio", () => {
  const mkCardio = (name, mins, effort = 6) => ({
    name,
    kind: "cardio",
    tracking: "timed",
    minutes: mins,
    targetSeconds: mins * 60,
    effort,
    sets: [{ durationSecs: mins * 60, rpe: effort, completed: false }],
  });

  // Very tired / wiped -> halve duration (floor 10 min) and cap RPE at 4
  const wipedList = [mkCardio("Zone 2 Cycling", 40, 6)];
  const wipedRes = CK.strategicAdjust(wipedList, { energy: 1, sleep: "lt5", sore: "none", stress: "low" });
  assert.equal(wipedList[0].targetSeconds, 20 * 60);
  assert.equal(wipedList[0].sets[0].durationSecs, 20 * 60);
  assert.equal(wipedList[0].effort, 4);
  assert.match(wipedList[0].coachNote, /shortened cardio from 40 to 20 min/i);
  assert.deepEqual(wipedRes.trimmedCardio, ["Zone 2 Cycling"]);

  // Tired -> ~25-30% shorter (30 min -> 20 min), cap RPE at 5
  const tiredList = [mkCardio("Zone 2 Rowing", 30, 6)];
  CK.strategicAdjust(tiredList, { energy: 2, sleep: "5-6", sore: "none", stress: "med" });
  assert.equal(tiredList[0].targetSeconds, 20 * 60);
  assert.equal(tiredList[0].effort, 5);
  assert.match(tiredList[0].coachNote, /shortened cardio from 30 to 20 min/i);

  // Heavy start trim also trims long cardio cleanly
  const trimList = [mkCardio("Zone 2 Running", 40, 6)];
  const trimRes = CK.strategicTrim(trimList, { factor: 0.85, rirAdd: 1 });
  assert.equal(trimList[0].targetSeconds, 30 * 60);
  assert.equal(trimList[0].effort, 5);
  assert.equal(trimRes.trimmedCardio, 1);
});

test("sets trimmed for low energy stop counting as owed: finishing the rest reads done", () => {
  const sets = [makeSet(225, 5), makeSet(225, 5), makeSet(225, 5), makeSet(225, 5)];
  const exs = [{ name: "Back Squats", baseName: "Back Squats", kind: "lift", mechanic: "compound", implement: "barbell", targetRir: 2, planned: true, sets0: 4, sets }];
  CK.strategicAdjust(exs, { energy: 2, sleep: "5-6" }, { ownedFor, unit: "lb", flagsOf: PG.injuryFlags });
  assert.equal(exs[0].sets.length, 3, "one set trimmed for low energy");
  assert.equal(exs[0].sets0, 3, "the plan shrinks with the trim, so the set is not owed");
  for (const s of exs[0].sets) s.completed = true;
  const plan = CAL.planCounts(exs);
  assert.equal(plan.done, plan.sets, "completing the remaining sets finishes the plan");
  assert.equal(CAL.sessionStatus({ plan }), CAL.STATUS.done, "Home reads done, not finish-the-rest");
});
