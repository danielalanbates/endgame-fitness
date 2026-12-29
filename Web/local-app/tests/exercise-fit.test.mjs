// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// In-depth coaching: every movement says why it was picked for the player's goal and ranked priorities, and how to move,
// including whether reps are paused and what to do when the pause or the pace breaks.
import test from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";
import * as WHY from "../why.mjs";
import { tempoLine, speedGuess } from "../tempo.mjs";

const clean = s => !/undefined|NaN|null|\[object|\.\.|  | \.|, \./.test(s) && /[.]$/.test(s);
const build = more => PG.generateProgram({ ...PG.defaultAnswers(), equipment: "Full Gym", daysPerWeek: 4, trainingYears: 3, age: 30, ...more });

test("every movement of every kind of program says which ranked priority it serves", () => {
  let n = 0;
  for (const equipment of ["Full Gym", "Home Gym", "Bodyweight"]) for (const top of PG.PRIORITY_IDS) {
    const order = [top, ...PG.PRIORITY_IDS.filter(x => x !== top)];
    const p = build({ priorities: order, priorityMode: "custom", equipment });
    p.days.forEach((d, di) => d.items.forEach((it, i) => {
      const c = WHY.coachingFor(it, { program: p, dayIndex: di, index: i });
      n++;
      assert.ok(c.fit, `${equipment}/${top}: ${it.name} has no reason for being picked`);
      assert.ok(clean(c.fit), `${it.name} → "${c.fit}"`);
      assert.match(c.fit, /#[1-7]/, `${it.name} names the rank: "${c.fit}"`);
      if (it.kind !== "cardio" && it.kind !== "intervals" && !/Easy Cardio|Pulse Raise|Easy Build|Easy Walk|Build-up Efforts|Jump Rope/i.test(it.name)) assert.ok(c.tempo && clean(c.tempo), `${it.name} has a how-to-move line: "${c.tempo}"`);
    }));
  }
  assert.ok(n > 300, `${n} movements read`);
});

test("a goal-led program names the goal and that goal's own ranking", () => {
  const p = build({ pursuitGoal: { id: "strongman", level: "intermediate" } });
  const fits = p.days.flatMap((d, di) => d.items.map((it, i) => WHY.coachingFor(it, { program: p, dayIndex: di, index: i }).fit));
  assert.ok(fits.every(Boolean));
  assert.ok(fits.some(f => /^Picked for your goal, Strongman[^,]*, which ranks getting stronger first/.test(f)), fits.join("\n"));
  assert.ok(fits.some(f => /^It readies you for /.test(f)), "a warm-up names the work it readies you for");
});

test("lower-ranked work says it stays short; a focus area is named", () => {
  const p = build({ priorities: ["strength", "muscle", "sport", "conditioning", "longevity", "mobility", "fatloss"], priorityMode: "custom", focusAreas: ["Chest"] });
  const fits = p.days.flatMap((d, di) => d.items.map((it, i) => WHY.coachingFor(it, { program: p, dayIndex: di, index: i }).fit));
  assert.ok(fits.some(f => /your #1 priority, getting stronger/.test(f)));
  assert.ok(fits.some(f => /It also trains your chest, one of your focus areas\./.test(f)), "the chest focus is named");
  assert.ok(fits.every(f => !/#[4-7] priority/.test(f) || /stays short/.test(f) || /^It (readies|looks after)/.test(f)), "a movement whose best match is ranked 4th or lower says why it is short");
});

test("a swapped-in or added movement gets a reason too", () => {
  const p = build({ priorities: ["muscle", "strength", "mobility", "longevity", "conditioning", "fatloss", "sport"], priorityMode: "custom" });
  const main = p.days[0].items.find(it => it.kind === "lift" && it.essential);
  const swap = WHY.coachingFor({ name: "Goblet Squats", kind: "lift", swappedFrom: main.name, targetRepMin: 8 }, { program: p, dayIndex: 0 });
  assert.match(swap.fit, /^Picked for your #1 priority, building muscle/);
  assert.equal(swap.why, `Your substitute for ${main.name} today, doing the same job.`);
  const added = WHY.coachingFor({ name: "Dumbbell Clean and Jerk", kind: "lift", primaryMuscles: ["Shoulders"], targetRepMin: 5 }, { program: p, dayIndex: 0 });
  assert.match(added.fit, /Fast lifts/);
  assert.match(added.tempo, /^No pause\. Move as fast as you can/);
  const carry = WHY.coachingFor({ name: "Farmer's Walk", kind: "lift", targetRepMin: 1 }, { program: p, dayIndex: 0 });
  assert.ok(clean(carry.fit), carry.fit);
});

test("how to move: pause or not, and whether to stop or keep going when it breaks", () => {
  const paused = tempoLine({ name: "Barbell Bench Press", kind: "lift", reps: "8-12" }, { pause: true });
  assert.match(paused, /^Pause at the bottom of every rep/);
  assert.doesNotMatch(paused, /\b(one|two|1|2)[-\s]*second/i);
  assert.match(paused, /finish the set/); assert.match(paused, /stop and take about 10% off/);
  assert.match(tempoLine({ name: "Seated Cable Rows", kind: "lift", reps: "10" }, { pause: true }), /^Pause with your arms long on every rep, in the stretch/);
  assert.match(tempoLine({ name: "Lat Pulldowns", kind: "lift", reps: "10" }, { pause: true }), /^Pause at the top of every rep, in the stretch/);
  assert.match(tempoLine({ name: "Barbell Curls", kind: "lift", reps: "10" }, { pause: true }), /^Pause at the bottom of every rep, in the stretch/);
  assert.match(tempoLine({ name: "Lateral Raises", kind: "lift", reps: "12" }, { pause: true }), /^Pause at the top of every rep and squeeze/);
  for (const n of ["Romanian Deadlifts", "Barbell Stiff-Legged Deadlifts", "Dumbbell Romanian Deadlifts"]) {
    const line = tempoLine({ name: n, kind: "lift", reps: "8" }, { pause: true });
    assert.match(line, /^Pause at the bottom of every rep, in the stretch/, n);
    assert.doesNotMatch(line, /settle on the floor|Lift fast/, `${n} never rests on the floor`);
  }
  assert.match(tempoLine({ name: "Deadlifts", kind: "lift", reps: "5" }, { pause: true }), /^Pause at the bottom: let the weight settle on the floor/);
  assert.match(tempoLine({ name: "Barbell Box Squats", kind: "lift", reps: "5" }, { pause: true }), /^Pause at the bottom: sit fully on the box/);
  const plain = tempoLine({ name: "Back Squats", kind: "lift", reps: "8-10" }, { pause: false });
  assert.match(plain, /^No pause\./); assert.match(plain, /stop/);
  assert.match(tempoLine({ name: "Power Clean", kind: "power", reps: "3" }, { pause: false }), /stop the set there/);
  assert.match(tempoLine({ name: "Plank", kind: "lift", seconds: 40 }, { pause: false }), /Hold/);
  assert.equal(tempoLine({ name: "Zone 2 Bike", kind: "cardio" }, {}), "");
  assert.equal(speedGuess({ name: "Hang Snatch" }), "explosive");
  assert.equal(speedGuess({ name: "Leg Curls", kind: "lift" }), "medium");
  assert.equal(speedGuess({ name: "Leg Curls", kind: "lift", speed: "slow" }), "slow", "a stored speed wins");
});

test("the paused/no-pause wording agrees with the app's pause rule", () => {
  const p = build({ priorities: ["muscle", "strength", "mobility", "longevity", "conditioning", "fatloss", "sport"], priorityMode: "custom" });
  for (const ex of [{ name: "Barbell Bench Press", kind: "lift", pause: true }, { name: "Barbell Bench Press", kind: "lift", pause: false }]) {
    const t = WHY.coachingFor(ex, { program: p, dayIndex: 0 }).tempo;
    assert.equal(/^Pause/.test(t), ex.pause, t);
  }
});
