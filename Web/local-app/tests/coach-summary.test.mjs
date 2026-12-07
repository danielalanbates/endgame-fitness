// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { coachSummary, coachSignals, factCheckFlags, LANDMARKS } from "../coach-summary.mjs";
import { LANDMARKS as SC_LANDMARKS } from "../smart-coach.mjs";

const NOW = 1_800_000_000; // fixed "now" (unix seconds)
const DAY = 86400;
const set = (weightLb, reps, rir) => ({ weightLb, reps, rir });
const ex = (key, name, muscles, sets) => ({ key, name, muscles, sets });
const session = (daysAgo, exercises) => ({ date: NOW - daysAgo * DAY, exercises });

/** 4 weekly bench exposures at the same load with falling RIR (stalled + effort creep) and a rising squat. */
function stalledInput() {
  return {
    goals: ["Build Muscle"], priorities: ["muscle", "strength", "longevity"], age: 38, sex: "male",
    equipment: "Full Gym", daysPerWeek: 4, sessionLength: 60, dailyMinutes: 0, sessionsPerDay: 2,
    injuries: ["Knee"], fiveRMs: { bench: 225, squat: 275, deadlift: 0 },
    sessions: [
      session(21, [ex("bench", "Bench Press", ["Chest"], [set(185, 5, 2)]), ex("squat", "Back Squat", ["Quads"], [set(225, 5, 2)])]),
      session(14, [ex("bench", "Bench Press", ["Chest"], [set(185, 5, 2)]), ex("squat", "Back Squat", ["Quads"], [set(235, 5, 2)])]),
      session(7, [ex("bench", "Bench Press", ["Chest"], [set(185, 5, 1)]), ex("squat", "Back Squat", ["Quads"], [set(245, 5, 2)])]),
      session(1, [ex("bench", "Bench Press", ["Chest"], [set(185, 5, 0)]), ex("squat", "Back Squat", ["Quads"], [set(255, 5, 2)])]),
    ],
    now: NOW,
  };
}

test("landmarks agree with smart-coach.mjs (the source of truth)", () => {
  assert.deepEqual(LANDMARKS, SC_LANDMARKS);
});

test("stalled and creeping lift appears in the summary, with injuries and 5RMs", () => {
  const text = coachSummary(stalledInput());
  assert.match(text, /Bench Press: e1RM 215\.8 lb/);
  assert.match(text, /STALLED/);
  assert.match(text, /EFFORT CREEPING/);
  assert.match(text, /Back Squat: e1RM 291\.7 lb, \+12\.2 lb\/week/);
  assert.match(text, /Injuries \/ areas to avoid loading: Knee/);
  assert.match(text, /5-rep maxes \(lb\): bench 225, squat 275/);
  assert.match(text, /Last 4 weeks: 4 sessions, 8 sets/);
});

test("the summary carries no names, emails or friend data", () => {
  const text = coachSummary(stalledInput());
  assert.doesNotMatch(text, /@/);
  assert.doesNotMatch(text, /test@example|Daniel|Bates/);
});

test("last-week volume is levelled against the landmarks", () => {
  const input = stalledInput();
  input.sessions = [session(1, [ex("bench", "Bench Press", ["Chest"], Array.from({ length: 14 }, () => set(185, 8, 2)))])];
  assert.match(coachSummary(input), /Chest 14 \(MEV 8, MAV 12–20, MRV 22\): productive/);
  const under = { ...input, sessions: [session(1, [ex("bench", "Bench Press", ["Chest"], [set(185, 8, 2)])])] };
  assert.match(coachSummary(under), /Chest 1 \(MEV 8, MAV 12–20, MRV 22\): under/);
});

test("sessions older than 4 weeks are ignored", () => {
  const input = stalledInput();
  input.sessions = [...input.sessions, session(40, [ex("bench", "Bench Press", ["Chest"], [set(300, 1, 0)])])];
  assert.equal(coachSignals(input).sessions4w, 4);
  assert.match(coachSummary(input), /Last 4 weeks: 4 sessions/);
});

test("the summary stays under its ~1,200-token cap even with a full log", () => {
  const input = stalledInput();
  const many = [];
  for (let d = 1; d <= 28; d++) many.push(session(d, [ex("bench", "Bench Press", ["Chest"], Array.from({ length: 20 }, () => set(185, 8, 2)))]));
  input.sessions = many;
  assert.ok(coachSummary(input).length <= 4800, `summary is ${coachSummary(input).length} chars`);
});

test("fact-check flags a heavier-load reply for a creeping lift, and stays quiet otherwise", () => {
  const input = stalledInput();
  const flags = factCheckFlags("Add more weight to your Bench Press next session.", input);
  assert.equal(flags.length, 1);
  assert.match(flags[0], /Bench Press shows effort creep/);
  assert.match(flags[0], /deload is due/);
  assert.deepEqual(factCheckFlags("Keep your bench where it is and focus on sleep this week.", input), []);
  const over = { ...input, sessions: [session(1, [ex("bench", "Bench Press", ["Chest"], Array.from({ length: 24 }, () => set(185, 8, 2)))])] };
  assert.match(factCheckFlags("Add more chest sets this week.", over)[0], /Chest is already over/);
});
