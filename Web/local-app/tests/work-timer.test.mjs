// work-timer.test.mjs — which exercises get a timer, the plan and beeps for each kind, and that the timer is wired into the workout.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as W from "../work-timer.mjs";

const sets = (n, d) => Array.from({ length: n }, () => ({ durationSecs: d, completed: false }));
const ex = o => ({ kind: null, tracking: "timed", closed: false, sets: sets(1, 60), ...o });
const cuesOf = (spec, from = -1, to = Infinity) => { const p = W.buildPlan(spec); return W.cuesBetween(p, from, Math.min(to, p.totalMs)); };
const count = (list, cue) => list.filter(c => c.cue === cue).length;

test("which exercises get a timer", () => {
  assert.equal(W.timerSpec(ex({ kind: "cardio", name: "Zone 2 Cardio (Bike)", sets: sets(1, 1500) })).kind, "steady");
  assert.equal(W.timerSpec(ex({ name: "Plank", sets: sets(3, 45) })).kind, "steady");
  assert.equal(W.timerSpec(ex({ kind: "mobility", name: "Hip Flexor Stretch", sets: sets(2, 45) })).kind, "steady");
  assert.equal(W.timerSpec(ex({ kind: "warmup", name: "Warm-up: Easy Cardio (Rower)", sets: sets(1, 300) })).kind, "steady", "an aerobic warm-up is timed");
  assert.equal(W.timerSpec(ex({ kind: "warmup", name: "Warm-up: Leg Swings (10 each leg)" })), null, "a rep drill is not");
  assert.equal(W.timerSpec(ex({ kind: "warmup", name: "Warm-up: Ramp-up Sets for Back Squats (2-3 lighter sets building to your working weight)", sets: sets(1, 180) })), null);
  assert.equal(W.timerSpec(ex({ kind: "mobility", name: "Cat-Cow", sets: sets(2, 0) })), null, "no target time and not a hold");
  assert.equal(W.timerSpec(ex({ name: "Dead Hang", sets: sets(3, 0) })).kind, "stopwatch", "a hold with no target is timed up");
  assert.equal(W.timerSpec(ex({ tracking: "weighted", name: "Back Squat" })), null);
  assert.equal(W.timerSpec(ex({ kind: "metcon", protocol: "tabata", minutes: 4, sets: sets(8, 20) })), null, "Tabata has its own timer");
  assert.equal(W.timerSpec(ex({ name: "Plank", closed: true })), null);
  assert.equal(W.timerSpec(ex({ name: "Plank", sets: [{ durationSecs: 45, completed: true }] })), null, "nothing left to time");
});

test("a steady block counts down the next unfinished set, and ticks that set", () => {
  const e = ex({ name: "Plank", sets: [{ durationSecs: 45, completed: true }, { durationSecs: 40, completed: false }, { durationSecs: 40, completed: false }] });
  const spec = W.timerSpec(e);
  assert.deepEqual(spec.sets, [1]);
  assert.equal(spec.work[0], 40);
  const plan = W.buildPlan(spec);
  assert.equal(plan.totalMs, 45000, "5 s get ready, then 40 s");
  assert.deepEqual(W.setsFinished(plan, 44999), []);
  assert.deepEqual(W.setsFinished(plan, 45000), [1]);
  assert.match(W.startLabel(spec, e), /set 2 · 40 s/);
  assert.match(W.startLabel(W.timerSpec(ex({ kind: "cardio", name: "Zone 2 Cardio (Bike)", sets: sets(1, 1500) })), ex({ sets: sets(1, 1500) })), /25 min timer/);
});

test("long cardio starts at once, and tells you the halfway point and the last minute", () => {
  const spec = W.timerSpec(ex({ kind: "cardio", name: "Zone 2 Cardio (Easy run)", sets: sets(1, 1800) }));
  assert.equal(spec.prep, 0);
  const c = cuesOf(spec);
  assert.equal(c[0].cue, "work");
  assert.equal(count(c, "half"), 1);
  assert.equal(c.find(x => x.cue === "half").at, 900000);
  assert.equal(count(c, "oneMin"), 1);
  assert.equal(c.find(x => x.cue === "oneMin").at, 1740000);
  assert.equal(count(c, "warn"), 3);
  assert.equal(c.at(-1).cue, "done");
});

test("intervals alternate hard and easy, tick each hard set, and the last one is marked", () => {
  const e = ex({ kind: "intervals", name: "VO2max Intervals: 4 min hard / 3 min easy (Bike)", sets: sets(5, 240) });
  const spec = W.timerSpec(e), plan = W.buildPlan(spec);
  assert.equal(spec.kind, "intervals");
  assert.equal(spec.easy, 180);
  assert.equal(spec.word, "HARD");
  assert.deepEqual(plan.segs.map(s => s.phase).join(","), "prep,work,easy,work,easy,work,easy,work,easy,work");
  assert.equal(plan.totalMs, (5 + 5 * 240 + 4 * 180) * 1000);
  assert.deepEqual(W.setsFinished(plan, (5 + 240) * 1000), [0]);
  assert.deepEqual(W.setsFinished(plan, plan.totalMs), [0, 1, 2, 3, 4]);
  const c = cuesOf(spec);
  assert.equal(count(c, "work"), 4);
  assert.equal(count(c, "last"), 1);
  assert.equal(count(c, "rest"), 4);
  assert.equal(count(c, "done"), 1);
  assert.match(W.startLabel(spec, e), /5 × 4 min/);
});

test("the pattern in the name is read: seconds, minutes, brisk or hard", () => {
  assert.deepEqual(W.parsePattern("Conditioning Finisher: 30 s hard / 30 s easy (Bike)"), { workSecs: 30, hard: "hard", easySecs: 30, easy: "easy" });
  assert.equal(W.parsePattern("Uphill Walk Intervals: 1 min brisk / 2 min easy").easySecs, 120);
  assert.equal(W.parsePattern("Uphill Walk Intervals: 1 min brisk / 2 min easy").hard, "brisk");
  assert.equal(W.parsePattern("Zone 2 Cardio (Bike)"), null);
  const spec = W.timerSpec(ex({ kind: "intervals", name: "Intervals", sets: sets(4, 30) }));
  assert.equal(spec.easy, 15, "no pattern: half the hard part");
});

test("AMRAP counts down its minutes and leaves the score to you; EMOM beeps every minute", () => {
  const am = W.timerSpec(ex({ kind: "metcon", protocol: "amrap", minutes: 12, movements: [{ name: "Burpees", reps: 10 }], sets: [] }));
  assert.equal(am.kind, "amrap"); assert.deepEqual(am.sets, []);
  const ac = cuesOf(am);
  assert.equal(count(ac, "half"), 1); assert.equal(count(ac, "oneMin"), 1); assert.equal(ac.at(-1).cue, "done");
  const em = W.timerSpec(ex({ kind: "metcon", protocol: "emom", minutes: 10, movements: [{ name: "Squats", reps: 10 }], sets: sets(10, 0) }));
  const ec = cuesOf(em);
  assert.equal(count(ec, "minute"), 9);
  assert.equal(count(ec, "last"), 1);
  assert.equal(count(ec, "tick"), 3, "ticks only before the first minute");
  assert.equal(count(ec, "warn"), 3, "and before the very end");
  assert.deepEqual(em.sets, [], "EMOM never ticks the minutes: the reps are yours to log");
  const plan = W.buildPlan(em);
  assert.match(W.readout(em, plan, (10 + 65) * 1000).line, /Minute 2 of 10 · Squats/);
});

test("a stopwatch counts up and has no countdown to the end", () => {
  const spec = W.timerSpec(ex({ name: "Dead Hang", sets: sets(2, 0) })), plan = W.buildPlan(spec);
  assert.equal(spec.countUp, true);
  assert.equal(W.readout(spec, plan, (5 + 42) * 1000).clock, "0:42");
  const c = cuesOf(spec);
  assert.equal(count(c, "warn"), 0);
  assert.equal(count(c, "work"), 1);
  assert.equal(W.stateAt(plan, (5 + 30) * 1000).elapsedSecs, 30);
});

test("no beep is missed or doubled when the clock is read in small steps", () => {
  for (const spec of [W.timerSpec(ex({ kind: "intervals", name: "Finisher: 30 s hard / 30 s easy", sets: sets(4, 30) })), W.timerSpec(ex({ name: "Plank", sets: sets(1, 45) })),
    W.timerSpec(ex({ kind: "metcon", protocol: "amrap", minutes: 9, sets: [] }))]) {
    const plan = W.buildPlan(spec), whole = W.cuesBetween(plan, -1, plan.totalMs), heard = [];
    let last = -1;
    for (let ms = 0; ms <= plan.totalMs + 200; ms += 200) { const m = Math.min(ms, plan.totalMs); heard.push(...W.cuesBetween(plan, last, m)); last = m; }
    assert.deepEqual(heard, whole, spec.kind);
  }
});

test("the readout says what is happening", () => {
  const spec = W.timerSpec(ex({ kind: "intervals", name: "Finisher: 30 s hard / 30 s easy (Bike)", sets: sets(8, 30) })), plan = W.buildPlan(spec);
  assert.equal(W.readout(spec, plan, 1000).word, "GET READY");
  const hard = W.readout(spec, plan, 8000);
  assert.equal(hard.word, "HARD"); assert.equal(hard.clock, "0:27"); assert.equal(hard.key, "work");
  assert.equal(W.readout(spec, plan, 8000, { paused: true }).word, "PAUSED · HARD");
  const easy = W.readout(spec, plan, 40000);
  assert.equal(easy.word, "EASY"); assert.equal(easy.key, "rest"); assert.match(easy.line, /Next: hard 2 of 8/);
  assert.equal(W.readout(spec, plan, plan.totalMs).word, "DONE!");
});

test("the timer is wired in: ship lists, screens, settings label, CSS and the Tabata hand-over", () => {
  const read = f => fs.readFileSync(new URL(f, import.meta.url), "utf8");
  const train = read("../views-train.mjs"), css = read("../style.css"), work = read("../views-work.mjs"), tabata = read("../views-tabata.mjs");
  assert.match(train, /WV\.startButton\(e, ei\)/, "the card shows a Start button");
  assert.match(train, /WV\.workBar\(\)/, "and the bar");
  assert.match(train, /ui\.stopRest = stopRest/, "starting a timer clears a running rest");
  assert.match(tabata, /ui\.stopWork\?\.\(\)/, "starting a Tabata stops an exercise timer");
  assert.match(work, /a\.workTimer = \{/, "the timer is saved with the workout");
  assert.match(css, /\.workbar\b/);
  assert.match(css, /\.timer-bars\b/);
  assert.match(read("../app.mjs"), /Timer sounds \(rest, Tabata and exercise timers\)/);
});
