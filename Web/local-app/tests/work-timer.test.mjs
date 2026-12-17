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
  assert.equal(count(ec, "minute"), 9, "a beep at the start of every minute after the first");
  assert.equal(count(ec, "last"), 1);
  assert.equal(count(ec, "tick"), 30, "3-2-1 before the first minute and before each of the 9 new minutes");
  assert.equal(count(ec, "warn"), 3, "low ticks only before the very end");
  for (let m = 1; m <= 9; m++) { // every minute boundary: three ticks, then the minute beep, right on the minute
    const at = (10 + m * 60) * 1000;
    assert.deepEqual(ec.filter(c => c.at > at - 4000 && c.at <= at).map(c => c.cue), ["tick", "tick", "tick", m < 9 ? "minute" : "last"], `minute ${m + 1}`);
  }
  assert.ok(W.CUES.minute.tones.length >= 2, "the minute beep is two notes, easy to hear over music");
  assert.ok(W.CUES.minute.tones.every(t => (t.gain ?? 0.6) <= 0.6), "at the same modest volume as the other beeps");
  assert.deepEqual(em.sets, [], "EMOM never ticks the minutes: the reps are yours to log");
  const plan = W.buildPlan(em);
  assert.match(W.readout(em, plan, (10 + 65) * 1000).line, /Minute 2 of 10 · Squats/);
});

test("timed work is coloured by the time left: green, amber, red for the last 10 seconds", () => {
  const em = W.timerSpec(ex({ kind: "metcon", protocol: "emom", minutes: 3, movements: [{ name: "Squats", reps: 10 }], sets: sets(3, 0) })), ep = W.buildPlan(em);
  const band = (spec, plan, ms) => W.readout(spec, plan, ms).left ?? null;
  assert.equal(band(em, ep, 5000), null, "no band during the get-ready (it keeps its yellow)");
  assert.equal(band(em, ep, (10 + 1) * 1000), "plenty", "59 s left in minute 1");
  assert.equal(band(em, ep, (10 + 31) * 1000), "low", "29 s left");
  assert.equal(band(em, ep, (10 + 49.5) * 1000), "low", "the clock still reads 0:11");
  assert.equal(band(em, ep, (10 + 50) * 1000), "final", "the clock reads 0:10: red");
  assert.equal(W.readout(em, ep, (10 + 50) * 1000).clock, "0:10", "the number still shows");
  assert.equal(band(em, ep, (10 + 61) * 1000), "plenty", "a new minute starts green again");
  assert.equal(band(em, ep, (10 + 175) * 1000), "final", "the last minute ends red");
  const am = W.timerSpec(ex({ kind: "metcon", protocol: "amrap", minutes: 12, sets: [] })), ap = W.buildPlan(am);
  assert.equal(band(am, ap, (10 + 600) * 1000), "plenty", "2 minutes left of a 12 minute AMRAP");
  assert.equal(band(am, ap, (10 + 670) * 1000), "low", "50 s left: amber covers at most the last minute");
  assert.equal(band(am, ap, (10 + 715) * 1000), "final");
  const plank = W.timerSpec(ex({ name: "Plank", sets: sets(1, 45) })), pp = W.buildPlan(plank);
  assert.deepEqual([12, 30, 38, 49].map(s => band(plank, pp, s * 1000)), ["plenty", "low", "low", "final"]);
  const iv = W.timerSpec(ex({ kind: "intervals", name: "Finisher: 30 s hard / 30 s easy", sets: sets(4, 30) })), ip = W.buildPlan(iv);
  assert.equal(band(iv, ip, (5 + 25) * 1000), "final", "the hard part's last 10 seconds");
  assert.equal(band(iv, ip, (5 + 35) * 1000), null, "the easy part keeps its blue");
  const cap = W.timerSpec(ex({ kind: "metcon", protocol: "chipper", minutes: 10, sets: sets(3, 0) })), cp = W.buildPlan(cap);
  assert.equal(band(cap, cp, (5 + 595) * 1000), "final", "a time cap counts up but still turns red near the cap");
  const sw = W.timerSpec(ex({ name: "Dead Hang", sets: sets(1, 0) }));
  assert.equal(band(sw, W.buildPlan(sw), 20000), "open", "a plain stopwatch has nothing running out");
});

test("the time-left colours are wired in, and win over the phase colours", () => {
  const read = f => fs.readFileSync(new URL(f, import.meta.url), "utf8");
  const css = read("../style.css"), work = read("../views-work.mjs"), tabata = read("../views-tabata.mjs");
  for (const band of ["plenty", "low", "final"]) {
    for (const box of ["workbar", "tabata"]) {
      const at = css.indexOf(`.${box}[data-left="${band}"]`);
      assert.ok(at > 0, `${box} has a ${band} colour`);
      assert.ok(at > css.indexOf(`.${box}[data-phase="work"]`), `${box} ${band} comes after the phase colour, so it wins`);
    }
  }
  assert.match(css, /\.workbar\[data-left="final"\][^{]*\{[^}]*box-shadow/, "the last 10 seconds also get a ring, not colour alone");
  assert.match(work, /data-left="\$\{ro\.left/); assert.match(work, /dataset\.left = band/);
  assert.match(tabata, /data-left="\$\{ro\.left/); assert.match(tabata, /dataset\.left = band/);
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
