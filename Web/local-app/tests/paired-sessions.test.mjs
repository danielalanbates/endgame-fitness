// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Sessions of 30 minutes or less are built as paired sets (smart-planner.mjs pairedItems): two lifts that do not compete are
// done back to back, every lift keeps two sets or more, and the warm-up is the first pair's own.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as SP from "../smart-planner.mjs";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as J from "../joints.mjs";
import * as RT from "../rest-timer.mjs";

const lift = (name, sets = 2) => { const m = SP.CATALOG.find(x => x.name === name); assert.ok(m, name); return SP.makeItem(m, sets, "hypertrophy", SP.makeCtx({ experience: "Intermediate" })); };
const build = (over = {}) => PG.generateProgram({ ...PG.defaultAnswers(), sessionsPerDay: 1, ...over });
const lifts = d => d.items.filter(it => it.kind === "lift");
const isPair = it => typeof it.superset === "string" && /^p\d+$/.test(it.superset);
const main = p => p.days.filter(d => !d.session && lifts(d).length);

test("which lifts may be done back to back", () => {
  const bench = lift("Barbell Bench Press"), row = lift("Barbell Rows"), squat = lift("Back Squats"), rdl = lift("Romanian Deadlifts");
  const calf = lift("Standing Calf Raises"), curl = lift("Dumbbell Curls"), pushdown = lift("Cable Pushdowns"), bug = lift("Dead Bug");
  assert.equal(SP.pairScore(bench, row), 3, "a push with a pull is the best pair");
  assert.equal(SP.pairScore(row, bench), 3);
  assert.equal(SP.pairScore(squat, calf), 2, "a big lift with a small move");
  assert.equal(SP.pairScore(rdl, bug), 2);
  assert.equal(SP.pairScore(curl, pushdown), 1, "two small moves");
  assert.equal(SP.pairScore(squat, rdl), -1, "two big leg lifts never share a pair");
  assert.equal(SP.pairScore(row, curl), -1, "a row and a curl both need the biceps");
  assert.equal(SP.pairScore(bench, pushdown), -1, "a press and a pushdown both need the triceps");
  const carry = SP.CATALOG.find(m => m.pattern === "carry");
  if (carry) assert.equal(SP.pairScore(SP.makeItem(carry, 2, "general", SP.makeCtx({})), bench), -1, "a carry takes the grip");
});

test("pairing makes the best matches first and keeps the plan's order", () => {
  const items = [lift("Back Squats"), lift("Barbell Bench Press"), lift("Barbell Rows"), lift("Dead Bug")];
  items.forEach(it => { it.essential = it.name !== "Dead Bug"; });
  SP.pairUp(items);
  assert.deepEqual(items.map(it => it.name), ["Back Squats", "Dead Bug", "Barbell Bench Press", "Barbell Rows"]);
  assert.deepEqual(items.map(it => it.superset), ["p1", "p1", "p2", "p2"]);
  assert.deepEqual(items.map(it => !!it.rides), [false, true, false, false], "only the small move rides in its big lift's rest");
  // three main lifts and nothing else: the pair, and the leg lift on its own; as a round of three when asked
  const three = [lift("Back Squats"), lift("Barbell Bench Press"), lift("Barbell Rows")]; three.forEach(it => { it.essential = true; });
  SP.pairUp(three);
  assert.deepEqual(three.map(it => it.superset), [false, "p1", "p1"]);
  SP.pairUp(three, true);
  assert.equal(new Set(three.map(it => it.superset)).size, 1); assert.ok(three.every(it => it.rides), "each station of a round of three costs half");
});

test("the time a set costs: full rest alone, about two thirds in a pair, half for a move that rides", () => {
  const squat = lift("Back Squats", 3), calf = lift("Standing Calf Raises", 3);
  const alone = SP.duration(squat) + SP.duration(calf);
  SP.pairUp([squat, calf]);
  assert.equal(SP.setCost(squat), squat.perSet * 0.65); assert.equal(SP.setCost(calf), calf.perSet * 0.5);
  assert.ok(SP.duration(squat) + SP.duration(calf) < alone * 0.7, "the pair takes well under the two lifts done apart");
  // the partner goes: the lift that is left rests in full again
  assert.equal(SP.settlePairs([squat]), true);
  assert.equal(squat.superset, false); assert.equal(SP.setCost(squat), squat.perSet);
  assert.equal(SP.settlePairs([squat]), false, "nothing left to settle");
  // a small move whose big lift went stops riding, and stays paired with what is left
  const press = lift("Barbell Bench Press"), row = lift("Barbell Rows"), sq = lift("Back Squats"); [press, row, sq].forEach(it => { it.essential = true; });
  SP.pairUp([press, row, sq], true);
  assert.equal(SP.settlePairs([press, row]), true); assert.ok(!press.rides && !row.rides); assert.equal(press.superset, row.superset);
});

test("a lift left out of a day gives its joints their day of the week back", () => {
  const use = J.newWeekUse({}), press = SP.CATALOG.find(m => m.name === "Overhead Press"), raise = SP.CATALOG.find(m => m.name === "Lateral Raises");
  J.startDay(use); J.record(press, use); J.record(raise, use);
  assert.equal(use.names.get("Overhead Press"), 1);
  J.forget(press, use, [raise]);
  assert.equal(use.names.has("Overhead Press"), false); assert.equal(use.patterns.has("vPush"), false);
  assert.equal(use.names.get("Lateral Raises"), 1, "what stayed is still counted");
  J.forget(raise, use, [raise]); assert.equal(use.names.get("Lateral Raises"), 1, "a lift the day still holds is never forgotten");
});

for (const [what, over] of [["20 minutes a day, three days", { dailyMinutes: 20, daysPerWeek: 3 }], ["20 minutes a day, four days", { dailyMinutes: 20, daysPerWeek: 4 }],
  ["30 minutes a day, four days", { dailyMinutes: 30, daysPerWeek: 4 }], ["a fixed 25-minute session, five days", { sessionLengthAuto: false, sessionLength: 25, dailyMinutes: 0, daysPerWeek: 5 }],
  ["30 minutes, strength first", { dailyMinutes: 30, daysPerWeek: 3, priorities: ["strength", "muscle", "longevity", "mobility", "fatloss", "conditioning", "sport"] }],
  ["20 minutes, a beginner at home with dumbbells", { dailyMinutes: 20, daysPerWeek: 3, trainingYears: 0, equipment: "Home Gym", gear: ["dumbbell", "bench"], gearExact: true }]]) {
  test(`${what}: every lift has two sets or more, in pairs, inside the time`, () => {
    const p = build(over), a = p.answers;
    assert.equal(p.config.paired, true);
    assert.ok(main(p).length >= 2);
    for (const d of main(p)) {
      for (const it of lifts(d)) assert.ok(it.sets >= 2, `${d.label}: ${it.name} has ${it.sets} set`);
      assert.ok(lifts(d).some(isPair), `${d.label} has a pair`);
      assert.match(d.label, /\(Paired Sets\)$/);
      const groups = SP.pairGroups(lifts(d).filter(isPair));
      for (const g of groups) {
        assert.ok(g.length === 2 || g.length === 3, `${d.label}: a pair or a round of three, not ${g.length}`);
        for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) assert.ok(SP.pairScore(g[i], g[j]) >= 0, `${g[i].name} and ${g[j].name} must not compete`);
        if (g.length === 2) for (const it of g.filter(x => x.rides)) assert.ok(SP.RIDERS.has(it.pattern) && g.some(x => SP.isCompound(x.pattern)), `${it.name} rides only beside a big lift`);
      }
      const limit = a.dailyMinutes || a.sessionLength + PG.SLACK;
      assert.ok(PG.minutesOf(d) <= limit + 0.5, `${d.label} runs ${PG.minutesOf(d)} of ${limit}`);
      assert.ok(lifts(d).length <= 7, `${d.label} holds ${lifts(d).length} lifts`);
    }
    // every week of the block keeps the floor too
    for (const w of p.meso.weeks.filter(x => !/deload/i.test(x.phase || ""))) for (const d of PG.weekForMeso(p, w.week)) for (const it of lifts(d)) assert.ok(it.sets >= 1);
  });
}

test("30 minutes four days a week reaches every muscle group's weekly minimum", () => {
  const p = build({ dailyMinutes: 30, daysPerWeek: 4 }), v = PG.weeklySets(p), served = { ...v, Core: v.Core + PG.coreDrillSets(p) };
  for (const g of SP.MUSCLE_GROUPS) assert.ok(served[g] >= p.targets[g].lo - 0.01, `${g}: ${served[g]} of ${p.targets[g].lo}`);
  assert.ok(main(p).every(d => lifts(d).length >= 5), "five or six lifts a day, not three");
});

test("the warm-up of a short session is the first pair's own", () => {
  const warm = d => d.items.filter(it => it.kind === "warmup").map(it => it.name);
  const young = build({ dailyMinutes: 20, daysPerWeek: 3 });
  for (const d of main(young)) {
    const w = warm(d), first = lifts(d).find(it => SP.isCompound(it.pattern));
    assert.ok(!w.some(n => /Easy Cardio/.test(n)), `${d.label}: no easy cardio for a healthy player under 55`);
    assert.ok(w.some(n => n.includes(`Ramp-up Sets for ${first.name}`) || n.includes(`Practice Set of ${first.name}`)), `${d.label}: the first big lift is ramped`);
    assert.ok(w.length >= 3 && w.length <= 4, `${d.label}: ${w.length} warm-up lines`);
    const mate = lifts(d).find(it => it !== first && it.superset === first.superset && isPair(it) && SP.isCompound(it.pattern));
    if (mate && SP.isLoadable(mate, SP.makeCtx(young.config))) assert.ok(w.some(n => n.includes(`Ramp-up Sets for ${mate.name} (1-2 lighter sets`)), `${d.label}: its partner gets a shorter ramp`);
  }
  const older = build({ dailyMinutes: 20, daysPerWeek: 3, age: 60 });
  assert.ok(main(older).every(d => warm(d).some(n => /Easy Cardio/.test(n))), "from 55 the easy cardio stays");
  assert.deepEqual(SP.strengthWarmup(20, SP.makeCtx({ paired: true, age: 30 })), { raise: 0, drills: 2, ramp: 2, partner: 1 });
  assert.deepEqual(SP.strengthWarmup(20, SP.makeCtx({ paired: true, age: 30, injuries: ["Knee"] })), { raise: 2, drills: 3, ramp: 2, partner: 1 }, "something sore: the gentle start stays");
  assert.deepEqual(SP.strengthWarmup(20, SP.makeCtx({ paired: true, age: 60, injuries: ["Knee"], rehabOpens: true })), { raise: 0, drills: 2, ramp: 2, partner: 1 }, "rehab moves that open the day are the gentle start");
  assert.deepEqual(SP.strengthWarmup(60, SP.makeCtx({ age: 30, goal: "Build Muscle" })), { raise: 5, drills: 3, ramp: 3 }, "longer sessions are as they were");
});

test("sessions over 30 minutes are not paired", () => {
  for (const over of [{ dailyMinutes: 45, daysPerWeek: 4 }, { sessionLengthAuto: false, sessionLength: 60, dailyMinutes: 0 }, {}]) {
    const p = build(over);
    assert.ok(!p.config.paired);
    assert.ok(p.days.every(d => !lifts(d).some(isPair) && !/Paired Sets/.test(d.label)));
  }
  assert.equal(PG.PAIRED_UP_TO, 30);
});

test("the plan names a lift's partner, and the rest timer sends the player to it", () => {
  const p = build({ dailyMinutes: 30, daysPerWeek: 4 }), di = p.days.findIndex(d => lifts(d).some(isPair)), d = p.days[di];
  const plan = PM.dayPlan(p, di, 1), a = d.items.findIndex(isPair), mate = d.items.findIndex((it, i) => i !== a && it.superset === d.items[a].superset);
  assert.deepEqual(plan[a].pairWith, [d.items[mate].name]); assert.deepEqual(plan[mate].pairWith, [d.items[a].name]);
  assert.equal(plan[a].giant, undefined, "a pair is not shown as a giant set");
  const ex = d.items.map(it => ({ name: it.name, kind: it.kind, superset: it.superset, sets: Array.from({ length: it.sets || 1 }, () => ({ completed: false })) }));
  assert.deepEqual(RT.supersetGroup(ex, a).sort(), [a, mate].sort());
  assert.equal(RT.supersetPartner(ex, Math.min(a, mate)), null, "nothing done yet: start with the first lift");
  ex[Math.min(a, mate)].sets[0].completed = true;
  assert.equal(RT.supersetPartner(ex, Math.min(a, mate)), Math.max(a, mate), "after the first lift's set, straight to its partner");
});
