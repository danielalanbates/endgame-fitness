// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// The Tabata clock: the parts of the workout, the beep that belongs to each change, and the reps rules
// (Daniel: "The Tabata workout needs a Tabata timer built into it that has different tone beeps for different sections, and the
// amount of reps should just be like total reps or lowest and highest reps ... the user cannot put in reps for every single exercise").
import test from "node:test";
import assert from "node:assert/strict";
import * as TT from "../tabata-timer.mjs";
import * as WT from "../work-timer.mjs";
import { readFileSync } from "node:fs";

const plan = TT.buildPlan();
const names = cues => cues.map(c => c.cue);
const count = (cues, k) => cues.filter(c => c.cue === k).length;

test("a Tabata is 10 seconds to get ready, then 8 rounds of 20 on and 10 off, with no rest after the last round", () => {
  assert.equal(plan.totalMs, 240000);
  assert.equal(plan.segs.length, 16);
  assert.deepEqual(plan.segs.map(s => s.phase).slice(0, 4), ["prep", "work", "rest", "work"]);
  assert.equal(plan.segs.at(-1).phase, "work", "ends on the last round's work");
  assert.equal(plan.segs.filter(s => s.phase === "work").length, 8);
  assert.equal(plan.segs.filter(s => s.phase === "rest").length, 7);
  for (let i = 1; i < plan.segs.length; i++) assert.equal(plan.segs[i].startMs, plan.segs[i - 1].endMs, "no gaps");
});

test("junk settings fall back to a sane Tabata", () => {
  assert.equal(TT.buildPlan({ rounds: "x", prep: NaN, work: undefined, rest: "soon" }).totalMs, 240000, "things that are not numbers fall back to the standard Tabata");
  const odd = TT.buildPlan({ rounds: 999, work: 1, rest: 9999, prep: 999 });
  assert.equal(odd.rounds, 30); assert.equal(odd.work, 5); assert.equal(odd.rest, 300); assert.equal(odd.prep, 60);
  const none = TT.buildPlan({ prep: 0, rest: 0, rounds: 2 });
  assert.deepEqual(none.segs.map(s => s.phase), ["work", "work"], "zero get-ready and zero rest leave only work");
});

test("stateAt says which part it is and how many seconds are left", () => {
  const at = s => TT.stateAt(plan, s * 1000);
  assert.deepEqual([at(0).phase, at(0).leftSecs], ["prep", 10]);
  assert.deepEqual([at(9.5).phase, at(9.5).leftSecs], ["prep", 1]);
  assert.deepEqual([at(10).phase, at(10).round, at(10).leftSecs], ["work", 1, 20]);
  assert.deepEqual([at(29.5).phase, at(29.5).leftSecs], ["work", 1]);
  assert.deepEqual([at(30).phase, at(30).round, at(30).leftSecs], ["rest", 1, 10]);
  assert.deepEqual([at(40).phase, at(40).round], ["work", 2]);
  assert.equal(at(220).round, 8);
  assert.equal(at(239.9).phase, "work");
  assert.equal(at(240).done, true); assert.equal(at(999).doneRounds, 8); assert.equal(at(240).pct, 100);
  assert.equal(at(30).doneRounds, 1); assert.equal(at(29.9).doneRounds, 0);
  assert.equal(TT.stateAt(plan, -5).phase, "prep");
});

test("every change of part has its own beep, and the count is right", () => {
  const all = TT.cuesBetween(plan, -1, plan.totalMs);
  assert.equal(count(all, "ready"), 1);
  assert.equal(count(all, "work"), 7, "rounds 1 to 7 start with the GO beep");
  assert.equal(count(all, "last"), 1, "round 8 starts with the last-round beeps instead");
  assert.equal(count(all, "rest"), 7);
  assert.equal(count(all, "tick"), 3 * 8, "3-2-1 before each of the 8 WORK parts");
  assert.equal(count(all, "warn"), 3 * 8, "3-2-1 before each REST and before the finish");
  assert.equal(count(all, "done"), 1);
  assert.equal(all.length, 65);
  assert.deepEqual(names(all).slice(0, 6), ["ready", "tick", "tick", "tick", "work", "warn"]);
  assert.equal(all.find(c => c.cue === "last").at, 10000 + 7 * 30000, "the last round starts at 3:40 of the clock");
  assert.equal(all.at(-1).cue, "done"); assert.equal(all.at(-1).at, 240000);
  assert.ok(all.every((c, i) => i === 0 || all[i - 1].at <= c.at), "in time order");
});

test("the 3-2-1 ticks fall one second apart, ending the second before the next part", () => {
  const ticks = TT.cuesBetween(plan, -1, 10000).filter(c => c.cue === "tick").map(c => c.at);
  assert.deepEqual(ticks, [7000, 8000, 9000]);
  const warns = TT.cuesBetween(plan, 10000, 30000).filter(c => c.cue === "warn").map(c => c.at);
  assert.deepEqual(warns, [27000, 28000, 29000]);
});

test("no beep is missed or doubled however the clock is read", () => {
  const all = TT.cuesBetween(plan, -1, plan.totalMs);
  for (const step of [37, 200, 999, 1000, 4321]) {
    const got = []; let last = -1;
    for (let t = step; ; t += step) { const to = Math.min(t, plan.totalMs); got.push(...TT.cuesBetween(plan, last, to)); last = to; if (to >= plan.totalMs) break; }
    assert.deepEqual(got.map(c => [c.at, c.cue]), all.map(c => [c.at, c.cue]), `step ${step} ms`);
  }
  assert.deepEqual(TT.cuesBetween(plan, 12000, 12000), [], "an empty window has no beeps");
});

test("the beeps all sound different, and each carries a buzz", () => {
  const seen = new Map();
  for (const k of TT.CUE_ORDER) {
    const c = TT.CUES[k], sig = JSON.stringify(c.tones.map(t => [t.hz, Math.round(t.at * 100), Math.round(t.len * 100)]));
    assert.ok(c.tones.length >= 1 && c.tones.every(t => t.hz > 100 && t.len > 0 && t.at >= 0), k);
    assert.ok(c.vibrate, `${k} has a buzz`);
    assert.ok(c.label && c.means, `${k} is explained to the player`);
    assert.ok(!seen.has(sig), `${k} sounds the same as ${seen.get(sig)}`); seen.set(sig, k);
  }
  assert.deepEqual(Object.keys(TT.CUES).sort(), [...TT.CUE_ORDER].sort(), "every beep is on the explain list");
  // Go rises, rest falls: the two you hear most often can be told apart with your eyes shut.
  const w = TT.CUES.work.tones, r = TT.CUES.rest.tones;
  assert.ok(w[1].hz > w[0].hz, "work rises"); assert.ok(r[1].hz < r[0].hz, "rest falls");
  assert.equal(TT.CUES.last.tones.length, 3, "the last round is three beeps");
  assert.equal(TT.cueFor("nope"), TT.CUES.work);
});

test("readout names the part, the round and, when there are several moves, the move that is up", () => {
  const moves = ["Burpees", "Air Squats"];
  assert.deepEqual([TT.readout(plan, 0, { started: false }).key, TT.readout(plan, 0, { started: false }).clock], ["idle", "4:00"]);
  const prep = TT.readout(plan, 2000, { started: true, movements: moves });
  assert.deepEqual([prep.key, prep.word, prep.clock], ["prep", "GET READY", "8"]);
  assert.match(prep.line, /Round 1 of 8 next · Burpees/);
  const w2 = TT.readout(plan, 55000, { started: true, movements: moves }); // round 2 runs 0:40 to 1:00
  assert.deepEqual([w2.key, w2.word, w2.clock], ["work", "WORK", "5"]);
  assert.match(w2.line, /Round 2 of 8 · Air Squats/, "two moves take turns, one per round");
  const rest = TT.readout(plan, 31000, { started: true, movements: moves });
  assert.deepEqual([rest.key, rest.word], ["rest", "REST"]); assert.match(rest.line, /Next: round 2 of 8 · Air Squats/);
  assert.match(TT.readout(plan, 225000, { started: true }).line, /last one!/);
  assert.equal(TT.readout(plan, 15000, { started: true, paused: true }).word, "PAUSED · WORK");
  assert.deepEqual([TT.readout(plan, 240000, { started: true }).key, TT.readout(plan, 240000, { started: true }).word], ["done", "DONE!"]);
  assert.equal(TT.readout(plan, 15000, { started: true }).line, "Round 1 of 8", "one unnamed move: no trailing dot");
});

test("reps: a total, or the lowest and highest round, never one number per round", () => {
  assert.equal(TT.repsTotal({ total: 96 }, 8), 96);
  assert.equal(TT.repsTotal({ total: 96, low: 5, high: 20 }, 8), 96, "a typed total wins");
  assert.equal(TT.repsTotal({ low: 8, high: 14 }, 8), 88, "halfway between the two, times the rounds");
  assert.equal(TT.repsTotal({ low: 14, high: 8 }, 8), 88, "order does not matter");
  assert.equal(TT.repsTotal({ low: 8 }, 8), 0, "one of the two is not enough to guess from");
  assert.equal(TT.repsTotal({}, 8), 0); assert.equal(TT.repsTotal({ total: -3 }, 8), 0); assert.equal(TT.repsTotal({ total: 5000 }, 8), 999);
  assert.equal(TT.repsTotal({ low: 8, high: 14 }, 5), 55, "only the rounds actually done count");
  assert.equal(TT.repsEstimated({ low: 8, high: 14 }), true); assert.equal(TT.repsEstimated({ total: 90, low: 8, high: 14 }), false); assert.equal(TT.repsEstimated({}), false);
  assert.deepEqual(TT.splitReps(100, 8), [13, 13, 13, 13, 12, 12, 12, 12]);
  assert.equal(TT.splitReps(100, 8).reduce((a, b) => a + b, 0), 100);
  assert.deepEqual(TT.splitReps(0, 3), [0, 0, 0]); assert.deepEqual(TT.splitReps(5, 0), []);
  for (const [t, n] of [[1, 8], [7, 3], [250, 8], [96, 8]]) assert.equal(TT.splitReps(t, n).reduce((a, b) => a + b, 0), t, `${t} over ${n}`);
});

test("the Tabata card has no per-round reps boxes and never asks for 8 numbers", () => {
  const src = readFileSync(new URL("../views-tabata.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(src, /data-change="setReps"/, "no reps box per round");
  assert.match(src, /data-field="\$\{k\}"/);
  assert.deepEqual([...src.matchAll(/field\("(\w+)"/g)].map(m => m[1]), ["total", "low", "high"], "three boxes: total, lowest, highest");
});

test("the Tabata WORK part is coloured by time left: green, then red for the last 10 seconds", () => {
  const plan = TT.buildPlan(), at = s => TT.readout(plan, s * 1000, { started: true });
  assert.equal(at(11).left, "plenty", "19 s left of round 1");
  assert.equal(at(20).left, "final", "10 s left");
  assert.equal(at(20).clock, "10", "the number still shows");
  assert.equal(at(31).left, undefined, "REST keeps its blue");
  assert.equal(TT.timeLeftLevel(11, 60), "low"); assert.equal(TT.timeLeftLevel(31, 60), "plenty"); assert.equal(TT.timeLeftLevel(60, 600), "low");
  assert.equal(TT.timeLeftLevel(61, 600), "plenty"); assert.equal(TT.timeLeftLevel(0, 0), "final");
});

test("a Tabata that alternates moves beeps Switch when the move changes, GO otherwise", () => {
  const moves = ["Left Side Plank", "Right Side Plank"];
  const all = TT.cuesBetween(plan, -1, plan.totalMs, moves);
  const starts = all.filter(c => ["work", "last", "switch"].includes(c.cue));
  assert.equal(starts.length, 8);
  assert.equal(starts[0].cue, "work", "round 1 is a plain GO");
  assert.ok(starts.slice(1).every(c => c.cue === "switch"), "every later round changes sides, so every one beeps Switch");
  const single = TT.cuesBetween(plan, -1, plan.totalMs, ["Side Plank"]);
  assert.equal(single.filter(c => c.cue === "switch").length, 0, "one move: no Switch beeps");
  assert.equal(TT.cueFor("switch").label, "Switch");
});

test("an EMOM with two moves beeps halfway through each minute; one move stays quiet", () => {
  const spec = { kind: "emom", label: "EMOM 3", word: "GO", prep: 0, work: [60, 60, 60], easy: 0, sets: [], minutes: 3, moves: ["Push-ups", "Squats"] };
  const p = WT.buildPlan(spec);
  const two = WT.cuesBetween(p, -1, p.totalMs, spec.moves);
  const sw = two.filter(c => c.cue === "switch");
  assert.equal(sw.length, 3, "one switch beep per minute");
  assert.ok(sw.every(c => c.at % 60000 === 30000), "halfway through the minute");
  const one = WT.cuesBetween(p, -1, p.totalMs, ["Push-ups"]);
  assert.equal(one.filter(c => c.cue === "switch").length, 0, "one move: no Switch beeps");
});
