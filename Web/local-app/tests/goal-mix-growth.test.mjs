// goal-mix-growth.test.mjs — a followed goal shapes the week by its own mix, and a muscle-building day picks lifts that build muscle.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Every check here builds real programs and reads what is in them: the days, the lifts and the sets a player would see.
import test from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";
import * as SP from "../smart-planner.mjs";
import * as GL from "../goals.mjs";
import * as GP from "../goal-plan.mjs";
import * as J from "../joints.mjs";

const follow = (id, over = {}, level = "intermediate") =>
  PG.generateProgram(GL.applyGoalToAnswers(PG.normalizeAnswers({ equipment: "Full Gym", daysPerWeek: 5, sessionLength: 60, age: 30, trainingYears: 3, ...over }), { id, level }));
const mainDays = p => p.days.filter(d => !(d.session > 1));
const lifts = p => p.days.flatMap(d => d.items.filter(it => it.kind === "lift"));
const HARD_CARDIO = /Tabata|EMOM|AMRAP|Finisher|VO2max|Intervals/;

test("a goal's own mix sums to one, and only goals that declare one have it", () => {
  for (const id of ["bodybuilding", "build-muscle", "glutes", "upper-body", "athletic-look"]) {
    const mix = GP.goalMix({ id, level: "beginner" });
    assert.ok(mix, `${id} declares a mix`);
    assert.ok(Math.abs(Object.values(mix).reduce((s, v) => s + v, 0) - 1) < 1e-9, `${id} sums to 1`);
    assert.ok(mix.muscle >= 0.6, `${id} is mostly muscle`);
  }
  assert.equal(GP.goalMix({ id: "marathon", level: "beginner" }), null);
  assert.equal(GP.goalMix(null), null);
});

test("the weights a program trains by: the followed goal's mix, else the player's own percentages or order", () => {
  const followed = GL.applyGoalToAnswers(PG.normalizeAnswers({}), { id: "bodybuilding", level: "beginner" });
  assert.ok(PG.weightsOf(followed).muscle >= 0.8, "bodybuilding trains mostly for muscle");
  assert.ok(PG.weightsOf(followed).conditioning < 0.05);
  const own = PG.normalizeAnswers({ priorityMode: "custom", priorities: ["longevity", "muscle"], priorityPercents: { longevity: 70, muscle: 30 } });
  assert.ok(Math.abs(PG.weightsOf(own).longevity - 0.7) < 0.02, "a custom mix is used as the player set it");
  // Tracking a goal measures it and never lends its mix.
  const tracking = GL.trackGoalInAnswers(own, { id: "bodybuilding", level: "beginner" });
  assert.ok(Math.abs(PG.weightsOf(tracking).longevity - 0.7) < 0.02, "a tracked goal does not change the mix");
});

test("following a physique goal builds a lifting week: no interval days, no conditioning finishers", () => {
  for (const id of ["bodybuilding", "build-muscle", "glutes", "upper-body"]) for (const level of ["beginner", "intermediate", "advanced"]) {
    const p = follow(id, {}, level), main = mainDays(p), lifting = main.filter(d => d.kind === "strength").length;
    assert.ok(lifting >= main.length - 1, `${id} ${level}: ${lifting} of ${main.length} days lift`);
    assert.ok(lifting >= 3, `${id} ${level}: at least three lifting days`);
    assert.deepEqual(p.days.filter(d => d.kind === "intervals").map(d => d.label), [], `${id} ${level}: no interval day`);
    assert.deepEqual(p.days.flatMap(d => d.items).filter(it => HARD_CARDIO.test(it.name)).map(it => it.name), [], `${id} ${level}: no hard conditioning`);
  }
});

test("a stage bodybuilder on six days on, one off, twice a day: a muscle split, with the goal's easy cardio as extra sessions", () => {
  const p = follow("bodybuilding", { scheduleMode: "rolling", daysOn: 6, daysOff: 1, sessionsPerDay: 4, intensity: "maxTraining", trainingYears: 10, yearsOwn: true, equipment: "Home Gym" }, "beginner");
  const main = mainDays(p);
  assert.equal(p.experience, "Veteran", "ten years of lifting outranks the goal's beginner level");
  assert.ok(main.filter(d => d.kind === "strength").length >= 5, "five of the six days lift");
  assert.ok(p.days.some(d => d.kind === "zone2"), "the goal's Zone 2 minutes are in the week");
  assert.deepEqual(p.days.flatMap(d => d.items).filter(it => HARD_CARDIO.test(it.name) || it.kind === "power").map(it => it.name), []);
  const week = PG.weeklySets(p);
  for (const g of ["Chest", "Back", "Quads", "Hamstrings", "Shoulders"]) assert.ok(week[g] >= p.targets[g].lo, `${g} reaches its weekly minimum (${week[g]} of ${p.targets[g].lo})`);
});

test("goals built on cardio and conditioning keep them", () => {
  const marathon = mainDays(follow("marathon")), crossfit = follow("crossfit");
  assert.ok(marathon.filter(d => d.kind !== "strength").length >= marathon.filter(d => d.kind === "strength").length, "a marathon week is mostly running");
  assert.ok(crossfit.days.some(d => d.items.some(it => it.kind === "metcon")), "a CrossFit week has metcons");
  assert.ok(GP.goalPlan({ id: "bodybuilding", level: "advanced" }).cardioShare <= 1 / 6 + 1e-9, "a lifting-led goal gives cardio one day in six at most");
  assert.ok(GP.goalPlan({ id: "marathon", level: "advanced" }).cardioShare > 0.5);
});

test("leaving a custom program for a goal drops the add-on styles and keeps the lifter's own training years", () => {
  const custom = PG.normalizeAnswers({ priorityMode: "custom", priorities: ["muscle"], priorityPercents: { muscle: 100 }, styles: ["metcon", "olympic"], trainingYears: 10, trackedGoal: { id: "crossfit", level: "beginner" } });
  assert.deepEqual([...custom.styles].sort(), ["metcon", "olympic"]);
  const a = PG.normalizeAnswers(GL.applyGoalToAnswers(custom, { id: "bodybuilding", level: "beginner" }));
  assert.equal(a.priorityMode, "goal");
  assert.equal(a.pursuitGoal.id, "bodybuilding");
  assert.deepEqual(a.styles, [], "Metcons and Olympic lifts belong to the custom program");
  assert.equal(a.trackedGoal, null);
  assert.equal(PG.experienceFor(PG.yearsOf(a)), "Veteran", "a beginner level in a new goal does not make a ten-year lifter a beginner");
  const p = PG.generateProgram(a);
  assert.deepEqual(p.days.flatMap(d => d.items).filter(it => /Clean|Snatch|Jerk|Tabata|EMOM|AMRAP/.test(it.name)).map(it => it.name), [], "none of the old styles' work is left");
});

test("training years: the lifter's own answer wins when it is higher than the goal level's", () => {
  const goal = { id: "build-muscle", level: "beginner" };
  assert.equal(PG.yearsOf({ pursuitGoal: goal, trainingYears: 10 }), PG.yearsOf({ pursuitGoal: goal, trainingYears: 0 }), "years the builder filled in from the level are not an answer");
  assert.equal(PG.yearsOf({ pursuitGoal: goal, trainingYears: 10, yearsOwn: true }), 10);
  assert.ok(PG.yearsOf({ pursuitGoal: { id: "build-muscle", level: "competitor" }, trainingYears: 1, yearsOwn: true }) >= 6, "a competitor level still reads as experienced");
  assert.equal(PG.yearsOf({ trainingYears: 4 }), 4);
});

test("how much muscle a lift builds: full range under load beats a short range, a swing or a hold", () => {
  assert.ok(SP.growthFit("Romanian Deadlifts") > SP.growthFit("Deadlifts"));
  assert.ok(SP.growthFit("Stair Calf Raises") > SP.growthFit("Dumbbell Calf Raises"));
  assert.ok(SP.growthFit("Back Squats") > SP.growthFit("Barbell Box Squats"));
  assert.ok(SP.growthFit("Kettlebell Swings") < 0 && SP.growthFit("Wall Sits") < 0 && SP.growthFit("Plank") < 0);
  assert.equal(SP.liftTraits("Not In The Catalog").stretch, 1, "an unknown lift reads as an ordinary full-range lift");
});

test("muscle-first programs in a full gym never fill a slot with a swing, a hold or a half-range lift", () => {
  const poor = new Set(["Kettlebell Swings", "Medicine Ball Slams", "Wall Sits", "Barbell Box Squats", "Box Squats", "Dumbbell Floor Press", "Dumbbell Calf Raises", "Single-Leg Calf Raises"]);
  for (const days of [3, 4, 5, 6]) for (const years of [0.5, 3, 8]) for (const age of [25, 58]) {
    const p = PG.generateProgram({ ...PG.defaultAnswers(), priorities: ["muscle"], equipment: "Full Gym", daysPerWeek: days, trainingYears: years, age });
    assert.deepEqual(lifts(p).filter(it => poor.has(it.name)).map(it => it.name), [], `${days} days, ${years} years, age ${age}`);
  }
});

test("a short-range or held lift is surplus once a full-range lift for the same muscle is in the day", () => {
  const ctx = SP.makeCtx({ goal: "Build Muscle", experience: "Intermediate", equipment: "Full Gym", sessionLength: 60 });
  const find = n => SP.CATALOG.find(m => m.name === n), day = [{ ...find("Back Squats"), kind: "lift" }];
  assert.equal(SP.surplus(find("Wall Sits"), day, ctx, "hypertrophy"), true);
  assert.equal(SP.surplus(find("Leg Extensions"), day, ctx, "hypertrophy"), false, "a full-range isolation lift is not surplus");
  assert.equal(SP.surplus(find("Wall Sits"), [], ctx, "hypertrophy"), false, "with nothing else for the muscle it is still better than nothing");
  assert.equal(SP.surplus(find("Dead Bug"), day, ctx, "hypertrophy"), false, "trunk work is judged on its own terms");
});

test("sets per lift stay under the level's ceiling in every program", () => {
  // Five sets a lift; six only for a lifter past the first year who asked for an all-out or maximum program.
  for (const years of [0.5, 3, 8]) for (const intensity of ["balanced", "maxTime", "allOut", "maxTraining"]) for (const days of [3, 5]) {
    const top = years >= 1 && (intensity === "allOut" || intensity === "maxTraining") ? 6 : 5;
    const p = PG.generateProgram({ ...PG.defaultAnswers(), priorities: ["muscle"], equipment: "Full Gym", daysPerWeek: days, trainingYears: years, intensity, age: 30 });
    const over = lifts(p).filter(it => it.sets > top).map(it => `${it.name} ${it.sets}`);
    assert.deepEqual(over, [], `${years} years, ${intensity}, ${days} days: nothing over ${top} sets`);
    assert.deepEqual(lifts(p).filter(it => it.sets < 2).map(it => it.name), [], `${years} years, ${intensity}, ${days} days: no one-set lifts`);
  }
});

test("a second session of the day is a session: two lifts or more, never one exercise on its own", () => {
  for (const days of [4, 5, 6]) for (const equipment of ["Full Gym", "Home Gym"]) {
    const p = PG.generateProgram({ ...PG.defaultAnswers(), priorities: ["muscle"], equipment, daysPerWeek: days, trainingYears: 8, sessionsPerDay: 3, intensity: "maxTraining" });
    for (const d of p.days.filter(x => x.kind === "accessory")) assert.ok(d.items.filter(it => it.kind === "lift").length >= 2, `${equipment} ${days} days: "${d.label}" has ${d.items.filter(it => it.kind === "lift").length} lift(s)`);
  }
});

test("back-to-back days clash only when they train the same muscles", () => {
  const day = (groups, fatigue) => ({ kind: "strength", groups, fatigue, items: [] }), UPPER = [3, 0, 2], LOWER = [0, 3, 3]; // [upper, lower, whole body]
  const pull = day(["Back", "Biceps"], UPPER), push = day(["Chest", "Shoulders", "Triceps"], UPPER), legs = day(["Quads", "Hamstrings", "Glutes"], LOWER), lower = day(["Quads", "Hamstrings", "Glutes", "Calves"], LOWER);
  assert.equal(PG.daysClash(pull, push), false, "pull then push share a region, not a muscle");
  assert.equal(PG.daysClash(legs, lower), true);
  assert.equal(PG.daysClash(push, legs), false);
  assert.equal(PG.daysClash(day([], UPPER), push), true, "a day saved without its muscles is judged by region");
  // In built programs no two neighbouring lifting days share a muscle.
  for (const days of [4, 5, 6]) for (const years of [3, 8]) {
    const p = PG.generateProgram({ ...PG.defaultAnswers(), priorities: ["muscle"], equipment: "Full Gym", daysPerWeek: days, trainingYears: years, sessionsPerDay: 1 });
    const main = p.days.filter(d => !(d.session > 1));
    for (const d of main) for (const n of main) if ((n.day - d.day + 7) % 7 === 1) assert.equal(PG.daysClash(d, n), false, `${days} days, ${years} years: ${d.label} then ${n.label}`);
  }
});

test("extra work for a big muscle goes on a day that trains it; arms, calves and trunk fit anywhere", () => {
  const push = { groups: ["Chest", "Shoulders", "Triceps"] }, legs = { groups: ["Quads", "Hamstrings", "Glutes"] }, full = { groups: [] };
  assert.equal(PG.takesGroup(push, "Hamstrings"), false);
  assert.equal(PG.takesGroup(legs, "Hamstrings"), true);
  assert.equal(PG.takesGroup(push, "Biceps"), true);
  assert.equal(PG.takesGroup(push, "Calves"), true);
  assert.equal(PG.takesGroup(full, "Hamstrings"), true, "a day with no named muscles takes everything");
  assert.equal(PG.ownDay(legs, "Calves"), true, "calves belong with legs");
  // In a built split, hamstring and quad lifts sit on leg days only.
  const p = follow("bodybuilding", { scheduleMode: "rolling", daysOn: 6, daysOff: 1, trainingYears: 10, yearsOwn: true, intensity: "maxTraining" }, "advanced");
  for (const d of p.days.filter(x => x.kind === "strength" && x.groups?.length && !x.groups.includes("Hamstrings")))
    assert.deepEqual(d.items.filter(it => it.kind === "lift" && (it.muscles.Hamstrings || 0) >= 1).map(it => it.name), [], `${d.label} has no hamstring lift`);
});

test("the weekly limit on a lift gives one spare day only when asked, and never more than three", () => {
  const m = SP.CATALOG.find(x => x.name === "Back Squats"), base = J.weeklyLimit(m, {});
  assert.equal(J.weeklyLimit(m, { spare: 1 }), Math.min(3, base + 1));
  assert.ok(J.weeklyLimit(m, { spare: 5 }) <= 3);
  assert.equal(J.withSpare(null), null);
  assert.equal(J.withSpare({ opts: { jointCare: true } }).opts.spare, 1);
});

test("a sore area held after logged pain is trained around, not left as a hole in the day", () => {
  const p = PG.generateProgram({ ...PG.defaultAnswers(), priorities: ["conditioning"], equipment: "Full Gym", daysPerWeek: 4, trainingYears: 3 }, { painAreas: ["Ribs"] });
  const week = PG.weeklySets(p);
  assert.deepEqual(p.days.flatMap(d => d.items).filter(it => PG.injuryFlags(it.name.replace(/^Warm-up:\s*/, "")).includes("Ribs")).map(it => it.name), [], "nothing loads the rib");
  for (const g of ["Quads", "Hamstrings", "Back"]) assert.ok(week[g] >= 4, `${g} is still trained with lifts that spare the rib (${week[g]} sets)`);
  for (const d of p.days.filter(x => x.kind === "strength")) assert.ok(d.items.filter(it => it.kind === "lift").length >= 4, `${d.label} is a full session`);
});

test("the custom mix reads as one line: the shares, then the add-on styles", async () => {
  const { mixText } = await import("../views-goals.mjs");
  const a = PG.normalizeAnswers({ priorityMode: "custom", priorities: ["muscle"], priorityPercents: { muscle: 100 }, styles: ["metcon", "olympic"] });
  assert.equal(mixText(a), "Build muscle 100%, Metcons, Olympic lifts");
  assert.equal(mixText(PG.normalizeAnswers({ priorityMode: "custom", priorities: ["muscle", "longevity"], priorityPercents: { muscle: 60, longevity: 40 } })), "Build muscle 60%, Longevity & healthspan 40%");
});

test("focus muscles train before other muscles' compounds; mini-sets match the rows", () => {
  const a = { ...PG.defaultAnswers(), priorities: ["muscle"], equipment: "Full Gym", daysPerWeek: 4, trainingYears: 3, focusAreas: ["Biceps", "Triceps", "Calves"] };
  const p = PG.generateProgram(a);
  let saw = false;
  for (const d of p.days) {
    const lifts = SP.pairGroups(d.items.filter(i => i.kind === "lift")).flat();
    const curl = lifts.findIndex(i => /curl/i.test(i.name) && (i.muscles?.Biceps || 0) >= 1);
    const back = lifts.findIndex(i => (i.muscles?.Back || 0) >= 1 && SP.isCompound(i.pattern));
    if (curl >= 0 && back >= 0) { saw = true; assert.ok(curl < back, `${d.label}: curls before back compounds`); }
    for (const it of d.items) if (it.protocol && it.kind === "lift") {
      assert.equal(it.miniSets, Math.max(1, Math.min(it.protocol === "restpause" ? 2 : 3, it.sets - 1)), `${d.label} ${it.name}: ${it.sets} rows means ${it.miniSets} minis`);
    }
  }
  assert.ok(saw, "a day with both curls and back compounds exists");
});
