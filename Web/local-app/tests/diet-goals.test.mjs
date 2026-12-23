// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// Several things can matter about food at once, none of them has to match the training goal, and a cut that is really
// being followed holds the sets a training block would have added.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as D from "../diet.mjs";
import * as N from "../nutrition.mjs";
import * as G from "../diet-goals.mjs";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import { dayCoach } from "../coach-notes.mjs";

const TODAY = "2026-12-19";
const day = n => new Date(Date.parse(TODAY) + n * 864e5).toISOString().slice(0, 10);
const body = (over = {}) => ({ sex: "male", age: 34, heightCm: 178, weightKg: 95, ...over });
const training = (over = {}) => ({ goalId: "build-muscle", priorities: ["muscle"], daysPerWeek: 4, hoursPerWeek: 4, trainingYears: 3, meso: { week: 2, total: 5, deload: false }, weekdays: [1, 2, 4, 5], ...over });
const answered = { answeredAt: "2026-12-01T00:00:00Z", conditions: [], scoff: [false, false, false, false, false] };
const doc = (settings = {}, over = {}) => ({ settings: { ...N.defaultNutritionSettings(), skipBaseline: true, ...settings }, log: {}, weights: [], health: { ...answered, conditions: [], scoff: [...answered.scoff] }, plan: {}, ...over });
const run = (d, b = body(), t = training(), on = TODAY) => D.runDiet(d, { body: b, training: t }, on);
const meal = kcal => [{ meal: 0, name: "Meal", kcal: kcal / 3 }, { meal: 1, name: "Meal", kcal: kcal / 3 }, { meal: 2, name: "Meal", kcal: kcal / 3 }];

test("a saved ranking keeps known aims once each, in the player's order", () => {
  assert.deepEqual(G.normalizeAims(["heart", "nonsense", "perform", "heart", 7, null]), ["heart", "perform"]);
  assert.deepEqual(G.normalizeAims("heart"), []);
  assert.equal(G.normalizeThen("gain", "lose"), "gain");
  assert.equal(G.normalizeThen("lose", "lose"), null, "the block after a cut is not another cut");
  assert.equal(G.normalizeThen("habits", "lose"), null);
});

test("nothing ranked and nothing pulling apart changes nothing", () => {
  const r = G.resolveAims({ pursue: "maintain" }, { direction: "maintain", trainingKind: "strength" });
  assert.deepEqual([r.rateCapPct, r.gainCapPct, r.proteinFloorPerKg, r.fibreFloorG], [null, null, null, null]);
  assert.deepEqual([r.notes, r.tensions], [[], []]);
});

test("training to build while eating to cut is named, and settled toward keeping the muscle", () => {
  const r = G.resolveAims({ pursue: "lose" }, { direction: "lose", trainingKind: "muscle" });
  assert.equal(r.rateCapPct, G.PACE.FULL);
  assert.equal(r.proteinFloorPerKg, G.PROTEIN.CUT_WHILE_BUILDING);
  assert.match(r.tensions[0].text, /train to build muscle and eat to lose fat/);
  const other = G.resolveAims({ pursue: "gain" }, { direction: "gain", trainingKind: "fatLoss" });
  assert.match(other.tensions[0].text, /Food decides which way your weight goes/);
  assert.equal(G.resolveAims({}, { direction: "gain", trainingKind: "endurance" }).gainCapPct, G.PACE.GAIN_SMALL);
  assert.equal(G.resolveAims({}, { direction: "lose", trainingKind: "fatLoss" }).tensions.length, 0, "food and training agree: nothing to say");
});

test("rank decides how far an aim reaches", () => {
  const ctx = { direction: "lose", trainingKind: "fatLoss" };
  assert.equal(G.resolveAims({ aims: ["perform", "heart"] }, ctx).rateCapPct, G.PACE.GENTLE, "ranked first, it outranks the pace of the cut");
  assert.equal(G.resolveAims({ aims: ["heart", "perform"] }, ctx).rateCapPct, G.PACE.FULL, "ranked lower, it keeps the usual pace");
  assert.equal(G.resolveAims({ aims: ["heart"] }, { ...ctx, kcal: 2400 }).fibreFloorG, G.FIBRE.FLOOR_G);
  assert.equal(G.resolveAims({ aims: ["heart"] }, { ...ctx, kcal: 1500 }).fibreFloorG, G.FIBRE.GENTLE_G, "a small day is not asked for the full fibre figure");
  assert.equal(G.resolveAims({ aims: ["ageing"] }, { ...ctx, age: 62 }).proteinFloorPerKg, G.PROTEIN.AGEING);
  assert.equal(G.resolveAims({ aims: ["ageing"] }, { ...ctx, age: 30 }).proteinFloorPerKg, null);
  for (const a of G.AIMS) assert.ok(G.resolveAims({ aims: [a.id] }, { direction: "maintain", trainingKind: "health", age: 60, weekShape: "training" }).notes.some(n => n.aim === a.id), `${a.id} says what it did`);
});

test("an aim can slow a pace and lift a floor, and never the other way", () => {
  const cut = aims => run(doc({ pursue: "lose", aims }), body(), training({ goalId: "fat-loss", priorities: ["fatloss"] }));
  const plain = cut([]), gentle = cut(["perform"]), fibre = cut(["heart"]);
  assert.equal(plain.kind, "lose");
  assert.ok(gentle.targets.kcal > plain.targets.kcal, `a gentler cut eats more: ${gentle.targets.kcal} > ${plain.targets.kcal}`);
  assert.ok(gentle.targets.kcal < gentle.tdee.kcal, "and is still a cut");
  assert.ok(fibre.targets.fiberG >= G.FIBRE.GENTLE_G && fibre.targets.fiberG >= plain.targets.fiberG);
  assert.equal(fibre.targets.kcal, plain.targets.kcal, "fibre does not move calories");
  // A pace the player typed that is already slower than the cap is left alone.
  const slow = run(doc({ pursue: "lose", ratePct: 0.25, aims: ["perform"] }), body(), training({ goalId: "fat-loss", priorities: ["fatloss"] }));
  const slowPlain = run(doc({ pursue: "lose", ratePct: 0.25 }), body(), training({ goalId: "fat-loss", priorities: ["fatloss"] }));
  assert.equal(slow.targets.kcal, slowPlain.targets.kcal);
  // Protein: lifted for a lifter who is cutting, and a typed figure stands.
  const lifter = run(doc({ pursue: "lose" }));
  assert.ok(lifter.targets.proteinG >= plain.targets.proteinG);
  assert.match(lifter.aims.tensions[0].text, /eat to lose fat/);
  const typed = run(doc({ pursue: "lose", proteinPerKg: 1.4 }));
  assert.ok(typed.targets.proteinG < lifter.targets.proteinG, "the player's own protein figure is not overruled");
});

test("safety outranks every aim", () => {
  const under = run(doc({ pursue: "lose", aims: ["perform"] }), body({ weightKg: 54 }));
  assert.notEqual(under.kind, "lose", "no deficit is offered to an underweight player, whatever is ranked");
  const teen = run(doc({ pursue: "lose", aims: ["heart"] }), body({ age: 16 }));
  assert.notEqual(teen.kind, "lose");
});

test("a cut hands over to the block named next once the goal weight is reached", () => {
  const s = { pursue: "lose", then: "gain", goalWeightKg: 90 };
  const before = run(doc(s), body({ weightKg: 95 }));
  assert.equal(before.rec.kind, "lose");
  assert.ok(before.aims.notes.some(n => /comes next/.test(n.text)));
  const d = doc(s), at = run(d, body({ weightKg: 89.5 }));
  assert.equal(at.rec.kind, "gain");
  assert.match(at.rec.why[0], /reached your goal/);
  assert.equal(run(d, body({ weightKg: 91 })).rec.kind, "gain", "a little water does not restart the cut");
  assert.equal(run(doc({ ...s, then: "" }), body({ weightKg: 89.5 })).rec.kind, "maintain", "with nothing named, the weight is held as before");
});

test("training hears about a cut only from a diary that is in use", () => {
  const quiet = run(doc({ pursue: "lose" }));
  assert.equal(quiet.kind, "lose"); assert.equal(quiet.energy, null, "a block nobody is eating to changes nothing in the gym");
  const log = Object.fromEntries([1, 3, 5].map(n => [day(-n), meal(2100)]));
  assert.deepEqual(run(doc({ pursue: "lose" }, { log })).energy, { state: "deficit", ramp: 0 });
  const weights = [{ date: day(-9), kg: 95.4 }, { date: day(-2), kg: 95 }];
  assert.deepEqual(run(doc({ pursue: "lose" }, { weights })).energy, { state: "deficit", ramp: 0 });
  assert.equal(run(doc({ pursue: "maintain" }, { log })).energy, null);
  assert.equal(run(doc({ pursue: "gain" }, { log })).energy, null);
});

// ---------- the training side ----------
const answers = { age: 30, sex: "male", trainingYears: 3, priorities: ["muscle", "strength", "fatloss", "conditioning", "mobility", "longevity", "sport"], daysPerWeek: 4, sessionLength: 60, equipment: ["Barbell", "Dumbbells", "Bench", "Pull-up bar", "Cable machine", "Rack"] };
const program = PG.generateProgram(answers);
const setsIn = days => days.reduce((n, d) => n + d.items.filter(i => i.kind === "lift").reduce((m, i) => m + i.sets, 0), 0);

test("a deficit holds the sets a block would have added, and nothing else", () => {
  const m = program.meso, last = m.loadingWeeks;
  assert.ok(m.weeks[last - 1].volumeFactor > 1, "this program ramps past its base week");
  const planned = setsIn(PG.weekForMeso(program, last)), held = setsIn(PG.weekForMeso(program, last, { hold: 0 })), half = setsIn(PG.weekForMeso(program, last, { hold: 0.5 }));
  assert.ok(held < planned, `${held} < ${planned}`);
  assert.ok(held <= setsIn(program.days) + 1, "held at the base week's sets");
  assert.ok(half > held && half < planned, "a recomposition lets half the extra through");
  assert.deepEqual(PG.weekForMeso(program, 1, { hold: 0 }), PG.weekForMeso(program, 1), "the opening week is not raised");
  assert.deepEqual(PG.weekForMeso(program, last + 1, { hold: 0 }), PG.weekForMeso(program, last + 1), "the deload is left alone");
  assert.deepEqual(PG.weekForMeso(program, last, { hold: null }), PG.weekForMeso(program, last));
  const lifts = w => w.flatMap(d => d.items.filter(i => i.kind === "lift"));
  assert.deepEqual(lifts(PG.weekForMeso(program, last, { hold: 0 })).map(i => [i.name, i.rir]), lifts(PG.weekForMeso(program, last)).map(i => [i.name, i.rir]), "same lifts, same effort: only set counts differ");
  const rows = PM.mesoTable(program, { hold: 0 });
  assert.equal(rows[last - 1].held, true); assert.equal(rows[last - 1].volumeFactor, 1);
  assert.equal(PM.mesoTable(program).some(r => r.held), false);
});

test("the note from the diary lapses on its own", () => {
  const now = Date.parse("2026-12-19T12:00:00");
  const t = { energy: { state: "deficit", ramp: 0, day: "2026-12-19" } };
  assert.equal(PM.energyHold(t, now), 0);
  assert.equal(PM.energyHold(t, now + PM.ENERGY_DAYS * 864e5), 0);
  assert.equal(PM.energyHold(t, now + (PM.ENERGY_DAYS + 1) * 864e5), null, "a diary gone quiet stops steering the training");
  assert.equal(PM.energyHold({}, now), null);
  assert.equal(PM.energyHold({ energy: { ramp: "0", day: 5 } }, now), null);
  assert.equal(PM.energyHold({ energy: { state: "x", ramp: 1, day: "2026-12-19" } }, now), null, "a full ramp is no hold");
});

test("the workout shows the held sets and the coach says why in one line", () => {
  const m = program.meso, last = m.loadingWeeks, di = program.days.findIndex(d => d.items.some(i => i.kind === "lift"));
  const now = Date.parse("2026-12-16T12:00:00"), today = "2026-12-16";
  const t = { customProgram: { ...program, source: "generated" }, cycleStartDay: now - (last - 1) * 7 * 864e5, programming: answers, sessions: [], settings: {}, workoutSkips: [], prefs: {} };
  assert.equal(PM.mesoPosition(t, now).week, last, "today falls in the last loading week");
  const week = () => program.days.reduce((n, _, i) => n + setsIn([{ items: PM.workoutPlan(t, i, now).filter(p => p.kind === "lift") }]), 0);
  const free = week();
  assert.equal(dayCoach(t, { dayIndex: di }, { at: now, now }).more.concat(dayCoach(t, { dayIndex: di }, { at: now, now }).line).some(x => /eat to lose fat/.test(x)), false);
  t.energy = { state: "deficit", ramp: 0, day: today };
  assert.ok(week() < free, `${week()} < ${free}`);
  const note = dayCoach(t, { dayIndex: di }, { at: now, now });
  assert.ok([note.line, ...note.more].some(x => /Sets hold steady this week while you eat to lose fat/.test(x)), JSON.stringify(note));
  assert.equal(dayCoach(t, { dayIndex: di }, { at: now + 20 * 864e5, now: now + 20 * 864e5 })?.more.concat("").some(x => /eat to lose fat/.test(x)) || false, false, "and stops saying it once the note has lapsed");
});
