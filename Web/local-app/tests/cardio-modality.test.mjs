// cardio-modality.test.mjs — every cardio block names ONE purposefully chosen activity with a reason, never a "pick any" list.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as CM from "../cardio-modality.mjs";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as GL from "../goals.mjs";
import * as SP from "../smart-planner.mjs";
import * as G from "../exercise-guides.mjs";

const base = { role: "zone2", gear: ["bike", "rower"], injuries: [], goalId: null, aim: null, beginner: false, k: 0 };
const pick = over => CM.chooseModality({ ...base, ...over });

test("the goal decides the activity: running goals run, rowing goals row, swimming goals swim", () => {
  assert.equal(pick({ goalId: "marathon", gear: ["treadmill"] }).id, "run");
  assert.equal(pick({ goalId: "row-2k" }).id, "row");
  assert.equal(pick({ goalId: "swim-pool", gear: [] }).id, "swim");
  assert.equal(pick({ goalId: "marathon" }).id, "run", "no treadmill needed: run is always possible");
});

test("a hurt joint rules an activity out, and the reason says so", () => {
  const knee = pick({ goalId: "marathon", injuries: ["Knee"] });
  assert.ok(!["run", "stairs"].includes(knee.id));
  assert.match(knee.why, /knee/i);
  assert.notEqual(pick({ goalId: "row-2k", injuries: ["Low back"] }).id, "row");
  assert.notEqual(pick({ goalId: "swim-pool", injuries: ["Shoulder"], gear: ["bike"] }).id, "swim");
});

test("heavy leg training the day before moves easy cardio off the legs, but the long session keeps the goal activity", () => {
  assert.equal(pick({ goalId: "marathon", legsBefore: true }).id, "bike");
  assert.equal(pick({ goalId: "marathon", role: "long" }).id, "run");
});

test("equipment is respected: no bike or rower means walking, and a named machine is only used if you own it", () => {
  const none = pick({ gear: [] });
  assert.equal(none.id, "walk");
  assert.match(none.name, /walk/i);
  assert.equal(pick({ gear: ["rower"], goalId: "row-2k" }).id, "row");
  for (let k = 0; k < 6; k++) assert.ok(!["bike", "airbike", "ski", "row"].includes(pick({ gear: [], k }).id), "no machine you do not own");
});

test("every choice carries a plain reason", () => {
  for (const goalId of [null, "marathon", "fat-loss", "crossfit", "hyrox", "road-bike", "general-strength"])
    for (const role of ["zone2", "long", "pulse", "finisher", "intervals"]) {
      const r = pick({ goalId, role });
      assert.ok(r.name && r.why && r.why.length > 20, `${goalId}/${role}`);
    }
});

test("rotating goals (triathlon, mixed) rotate the activity day to day, others stay put", () => {
  const seq = k => pick({ goalId: "tri-sprint", gear: ["bike", "rower"], k }).id;
  assert.ok(new Set([0, 1, 2, 3].map(seq)).size > 1, "a triathlon base uses more than one sport");
  const marathon = k => pick({ goalId: "marathon", k }).id;
  assert.equal(new Set([0, 1, 2, 3].map(marathon)).size, 1, "a marathon base is running");
});

test("deterministic: the same inputs always give the same activity", () => {
  assert.deepEqual(pick({ goalId: "hyrox", k: 2 }), pick({ goalId: "hyrox", k: 2 }));
});

test("legs-the-day-before is worked out from the week's sessions", () => {
  const specs = [{ kind: "strength", template: "lower" }, { kind: "zone2" }, { kind: "strength", template: "upper" }];
  const a = CM.daysAround(specs, [{ day: 0 }, { day: 1 }, { day: 3 }]);
  assert.equal(a[1].legsBefore, true, "the day after leg day");
  assert.equal(a[2].legsBefore, false, "two days later is fine");
  assert.equal(a[0].legsAfter, false);
  assert.equal(CM.daysAround([{ kind: "zone2" }, { kind: "strength", template: "lower" }], [{ day: 0 }, { day: 1 }])[0].legsAfter, true, "the day before leg day");
  assert.equal(CM.daysAround([{ kind: "zone2" }, { kind: "strength", template: "lower" }], [{ day: 0 }, { day: 6 }])[0].legsBefore, true, "Sunday leg day, Monday easy cardio");
  assert.equal(CM.trainsLegs(specs[0]), true);
  assert.equal(CM.trainsLegs(specs[2]), false);
});

test("the zone 2 helper names exactly one activity and says how to do it", () => {
  const item = SP.zone2(30, SP.makeCtx({ gear: ["bike"], goalId: null }));
  assert.match(item.name, /^Zone 2 Cardio \([A-Za-z ]+\)/);
  assert.ok(item.why && item.how, "it carries a reason and a how-to");
  assert.ok(!/\bor\b|pick|any /i.test(item.name));
});

test("no generated program, for any goal, equipment or injury, tells the user to pick or lists options", () => {
  const found = [];
  let blocks = 0;
  for (const g of GL.PURSUIT_GOALS)
    for (const injuries of [[], ["Knee"], ["Shoulder"], ["Low back"]])
      for (const equipment of ["Full Gym", "Home Gym"]) {
        const p = PG.generateProgram(GL.applyGoalToAnswers({ daysPerWeek: 5, sessionsPerDay: 2, equipment, injuries, age: 30 }, { id: g.id, level: "intermediate", ...(g.id === "marathon" ? { goalTimeSecs: 12600 } : {}) }));
        for (const d of p.days) for (const it of d.items) {
          if (!/zone 2 cardio|easy cardio|conditioning finisher|vo2max|easy build to zone 2/i.test(it.name)) continue;
          blocks++;
          const line = PG.itemLine(it).replace(/start very easy, raise the pace gradually/, "").replace(/\(~[^)]*\)/, "").replace(/30 s hard \/ 30 s easy|4 min hard \/ 3 min easy/, "");
          if (/\bor\b|,|\bpick\b|\bany\b|\bchoose\b/i.test(line)) found.push(`${g.id}: ${it.name}`);
          if (/zone 2 cardio \(|conditioning finisher|vo2max/i.test(it.name) && !it.why) found.push(`${g.id}: no reason on ${it.name}`);
        }
      }
  assert.ok(blocks > 500, "the sweep really looked at cardio blocks");
  assert.deepEqual(found.slice(0, 5), []);
});

test("a cardio day names its activity, and the card shows how to do it, never why the program picked it", () => {
  const t = { sessions: [], pain: [] };
  PM.buildFromAnswers(t, GL.applyGoalToAnswers({ daysPerWeek: 4, sessionsPerDay: 1, equipment: "Full Gym" }, { id: "marathon", level: "intermediate", goalTimeSecs: 12600 }), 1_800_000_000_000);
  const p = t.customProgram;
  const di = p.days.findIndex(d => d.items.some(it => /^Zone 2 Cardio/.test(it.name)));
  assert.ok(di >= 0);
  const plan = PM.dayPlan(p, di, 1).find(x => /^Zone 2 Cardio/.test(x.name));
  const item = p.days[di].items.find(it => /^Zone 2 Cardio/.test(it.name));
  assert.match(plan.name, /\(.+\)/, "the activity is in the name");
  assert.equal(plan.why, item.how || undefined, "only how to do it travels with the plan");
});

test("the how-to guides send you to the activity on your card, and every chosen warm-up name still finds its guide", () => {
  for (const name of ["Zone 2 Cardio (Bike)", "Warm-up: Easy Cardio (Rower)", "Warm-up: Easy Build to Zone 2 (Easy run: start very easy, raise the pace gradually)"]) {
    const g = G.findGuide(name);
    assert.ok(g, name);
    assert.ok(!/\bpick\b|\bbike, rower\b|rower or swim/i.test(JSON.stringify(g)), `${name}: the guide must not tell you to pick`);
  }
  assert.ok(G.findGuide("Warm-up: Gentle Pulse Raise (slow walking, arms swinging)"));
});
