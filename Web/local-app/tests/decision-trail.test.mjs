// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// The decision trail: a lift carries what it was picked over and the rule that decided it (smart-planner.mjs passedOver), a day
// carries the lifts left out to fit its minutes (program-generator.mjs settleTrail), and In-depth coaching says both (why.mjs).
// Everything it says must be true of the program as it stands.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as SP from "../smart-planner.mjs";
import * as PG from "../program-generator.mjs";
import * as WHY from "../why.mjs";
import { randomAnswers, seed } from "../../../scripts/sweep-programs.mjs";

const build = (over = {}) => PG.generateProgram({ ...PG.defaultAnswers(), sessionsPerDay: 1, ...over });
const lifts = d => d.items.filter(it => it.kind === "lift");
const CODES = new Set(["pain", "level", "joints", "week", "goal", "heavy", "light", "used", "made", "gentler", "turn", "gear"]);
const byName = n => SP.CATALOG.find(m => m.name === n);

test("a sore knee: the leg lift says what it was picked over, and why", () => {
  const p = build({ injuries: ["Knee"], daysPerWeek: 3 });
  const found = p.days.flatMap(d => lifts(d).map(it => [d, it])).filter(([, it]) => (it.over || []).some(([, code]) => code === "Knee"));
  assert.ok(found.length >= 1, "at least one lift was picked over one that loads the knee");
  for (const [d, it] of found) {
    for (const [name] of it.over) assert.ok(PG.injuryFlags(name).includes("Knee") || byName(name).flags.includes("Knee"), `${name} does load the knee`);
    assert.ok(!PG.injuryFlags(it.name).includes("Knee"), `${it.name}, the lift chosen, does not`);
    const said = WHY.movementWhy(it, { program: p, day: d });
    assert.match(said, /(Picked over|Stands in for) .+ because of your knee\./, said);
  }
});

test("what the trail says is true, across 150 programs from random answers", () => {
  seed(5);
  let withOver = 0, withCut = 0;
  for (let n = 0; n < 150; n++) {
    const p = PG.generateProgram(randomAnswers()), a = p.answers, ctx = SP.makeCtx({ ...p.config, flagsFor: PG.injuryFlags });
    for (const group of PG.dayGroups(p.days)) {
      const held = new Set(group.flatMap(d => d.items.map(it => it.name)));
      for (const d of group) {
        if (d.cut) {
          withCut++;
          assert.ok(d.cut.length >= 1 && d.cut.length <= 4);
          for (const name of d.cut) { assert.ok(byName(name), `${name} is a lift`); assert.ok(!held.has(name), `${name} was left out, yet the day holds it`); }
          assert.match(WHY.dayWhy(p, p.days.indexOf(d)), /Left out to fit the time: /);
        }
        for (const it of lifts(d)) {
          if (!it.over) { assert.equal(it.standIn, undefined); continue; }
          withOver++;
          assert.ok(it.over.length >= 1 && it.over.length <= 2);
          assert.equal(new Set(it.over.map(([, c]) => c)).size, 1, "one reason for the lifts named together");
          for (const [name, code] of it.over) {
            if (code === "gear") { assert.equal(name, ""); assert.equal(it.standIn, true); continue; }
            const m = byName(name);
            assert.ok(m, `${name} is a lift`); assert.ok(!held.has(name), `${it.name} was picked over ${name}, yet the day holds ${name}`);
            assert.ok(SP.usableGear(m, ctx.gear).length, `${name} can be done with the player's equipment`);
            if (!CODES.has(code)) { assert.ok(a.injuries.includes(code), `${code} is an area the player marked`); assert.ok([...m.flags, ...(ctx.extraFlags[name] || []), ...PG.injuryFlags(name)].includes(code), `${name} loads the ${code}`); }
            if (code === "level") { assert.equal(p.experience, "Beginner"); assert.ok(!m.beginner); }
            if (code === "light") assert.ok(m.heavyOnly || m.heavy);
            if (code === "heavy") assert.ok(!m.heavy);
            if (code === "pain") assert.ok((a.avoid || []).length > 0);
          }
          const said = WHY.movementWhy(it, { program: p, day: d });
          assert.ok(said.split(/(?<=\.)\s+(?=[A-Z0-9])/).length <= 3, `three sentences at most: ${said}`);
          assert.doesNotMatch(said, /undefined|null|NaN|\[object/);
        }
      }
    }
  }
  assert.ok(withOver > 300, `only ${withOver} lifts carried a trail`); assert.ok(withCut > 100, `only ${withCut} days carried a cut list`);
});

test("each reason in plain words", () => {
  const day = { weekday: "Monday", items: [] }, other = { weekday: "Friday", items: [{ kind: "lift", name: "Barbell Bench Press" }] };
  const program = { answers: { injuries: ["Shoulder"] }, days: [day, other] };
  const say = (over, extra = {}) => WHY.overLine({ name: "Dumbbell Bench Press", over, ...extra }, program, day);
  assert.equal(say([["Barbell Bench Press", "Shoulder"]]), "Picked over Barbell Bench Press because of your shoulder.");
  assert.equal(say([["Back Squats", "Low back"], ["Front Squats", "Low back"]]), "Picked over Back Squats and Front Squats because of your low back.");
  assert.equal(say([["Barbell Bench Press", "pain"]]), "Picked over Barbell Bench Press, which you stopped after pain.");
  assert.equal(say([["Barbell Bench Press", "level"]]), "Picked over Barbell Bench Press until you have trained longer.");
  assert.equal(say([["Barbell Bench Press", "gentler"]]), "Picked over Barbell Bench Press because this is easier on the joints.");
  assert.equal(say([["Barbell Bench Press", "joints"]]), "Picked over Barbell Bench Press because this is easier on the joints.");
  assert.equal(say([["Barbell Bench Press", "week"]]), "Picked over Barbell Bench Press to spread the load on your joints across the week.");
  assert.equal(say([["Push-ups", "heavy"]]), "Picked over Push-ups because today's sets are heavy.");
  assert.equal(say([["Weighted Pull-ups", "light"]]), "Picked over Weighted Pull-ups, kept for heavy days.");
  assert.equal(say([["Barbell Bench Press", "turn"]]), "Friday's workout has Barbell Bench Press, so the week holds both.");
  assert.equal(say([["Machine Chest Press", "turn"]]), "", "nothing is said about a lift that is nowhere in the week");
  assert.equal(say([["Machine Chest Press", "used"]]), "");
  assert.equal(say([["Barbell Bench Press", "goal"]]), "", "the goal's own lifts already say so");
  assert.equal(say([["Back Squats", "Knee"]], { standIn: true }), "Stands in for Back Squats because of your knee.");
  assert.equal(say([["", "gear"]], { standIn: true }), "It stands in for a kind of lift your equipment does not allow.");
  assert.equal(say([]), ""); assert.equal(WHY.overLine({ name: "x" }, program, day), "");
});

test("the day's own line: pairs, and what was left out", () => {
  const p = build({ dailyMinutes: 30, daysPerWeek: 4 }), i = p.days.findIndex(d => d.cut);
  assert.ok(i >= 0);
  const said = WHY.dayWhy(p, i);
  assert.match(said, /^A short session, so the lifts are done back to back: a set of each, then rest\. Left out to fit the time: .+\.$/);
  for (const name of p.days[i].cut) assert.ok(said.includes(name));
  const long = build({ sessionLengthAuto: false, sessionLength: 90, dailyMinutes: 0, daysPerWeek: 3 });
  for (let k = 0; k < long.days.length; k++) assert.doesNotMatch(WHY.dayWhy(long, k), /short session/);
  assert.equal(WHY.dayWhy(p, 99), ""); assert.equal(WHY.dayWhy(null, 0), "");
});

test("a paired lift says who it is paired with, and a small move that it adds almost no time", () => {
  const p = build({ dailyMinutes: 30, daysPerWeek: 4 });
  let pairs = 0, riders = 0;
  for (const d of p.days) for (const it of lifts(d)) {
    const mates = lifts(d).filter(x => x !== it && typeof it.superset === "string" && x.superset === it.superset), said = WHY.movementWhy(it, { program: p, day: d });
    if (mates.length !== 1) continue;
    if (it.rides) { riders++; assert.ok(said.includes(`Done in the rest after ${mates[0].name}, so it adds almost no time.`), said); }
    else { pairs++; assert.ok(said.includes(`Paired with ${mates[0].name}: one set of each, then rest.`), said); }
  }
  assert.ok(pairs >= 4 && riders >= 1, `${pairs} paired lifts and ${riders} riders`);
});

test("a rebuilt program with the same answers carries the same trail", () => {
  const a = { dailyMinutes: 30, daysPerWeek: 4, injuries: ["Shoulder"] };
  const strip = p => JSON.stringify(p.days.map(d => [d.cut || [], d.items.map(it => [it.name, it.over || [], !!it.standIn])]));
  assert.equal(strip(build(a)), strip(build(a)));
});
