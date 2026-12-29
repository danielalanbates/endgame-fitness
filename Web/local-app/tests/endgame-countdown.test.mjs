// endgame-countdown.test.mjs — Home screen countdown notice and historical athlete percentile standing.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { countdownModel, endgameCardHtml, pumpLine } from "../endgame-countdown.mjs";
import { HISTORICAL_DATASETS, percentileOf, topPercent, goalStanding } from "../athlete-percentiles.mjs";

const src = f => readFileSync(new URL(f, import.meta.url), "utf8");
const NOW = new Date(2026, 11, 26, 12, 0); // Dec 26, 2026

test("peakDate takes priority over diet and mesocycle, and past peakDates fall through", () => {
  const t = { programming: { peakDate: "2027-01-05", priorities: ["strength"], pursuitGoal: { id: "powerlifting", level: "intermediate" } } };
  const m = countdownModel(t, { now: NOW, goalName: "Powerlifting", dietGoal: { kind: "lose", end: "2027-03-01" }, mesoPos: { week: 1, total: 6, weekStartMs: new Date(2026, 11, 21).getTime() } });
  assert.equal(m.source, "peak");
  assert.equal(m.days, 10);
  assert.equal(m.goal, "Powerlifting");
  assert.equal(m.cta.tab, "goals");
  const html = endgameCardHtml(m, { topPct: 24, goalLabel: "Powerlifting", metricLabel: "396 DOTS", source: HISTORICAL_DATASETS.dots.source });
  assert.match(html, /10 days until your goal of Powerlifting/);
  assert.match(html, /Top 24% of Powerlifting athletes/);
  assert.match(html, /OpenPowerlifting/);
  assert.match(html, /endgame/i);

  const stale = { programming: { peakDate: "2026-12-01", priorities: ["muscle"] } };
  const fallback = countdownModel(stale, { now: NOW, dietGoal: { kind: "lose", end: "2027-01-25" } });
  assert.equal(fallback.source, "diet");
  assert.equal(fallback.days, 30);
});

test("diet block countdown reports 100% adherence and routes to Nutrition", () => {
  const m = countdownModel({ programming: { priorities: ["fatloss"] } }, { now: NOW, dietGoal: { kind: "lose", end: "2027-01-01" } });
  assert.equal(m.source, "diet");
  assert.equal(m.days, 6);
  assert.equal(m.note, "Based on 100% adherence.");
  assert.equal(m.cta.tab, "nutrition");
  assert.match(endgameCardHtml(m), /6 days until your goal of completing your fat-loss block/);

  const recomp = countdownModel({ programming: { priorities: ["muscle"] } }, { now: NOW, dietGoal: { kind: "recomp", end: "2026-12-27" } });
  assert.equal(recomp.days, 1);
  assert.match(endgameCardHtml(recomp), /1 day until your goal of completing your recomposition block/);
});

test("mesocycle fallback works for any scheduled player and handles endgame day", () => {
  const mon = new Date(2026, 11, 21, 0, 0).getTime();
  const m = countdownModel({ programming: { priorities: ["muscle"] } }, { now: NOW, mesoPos: { week: 1, total: 6, weekStartMs: mon, deload: false } });
  assert.equal(m.source, "meso");
  assert.equal(m.days, 36);
  assert.match(m.note, /week 1 of 6/);
  assert.ok(m.custom, "a custom mix without a pursuit goal counts down the block, not the goal");
  assert.match(endgameCardHtml(m), /36 days left in this training block for building muscle/);

  const concrete = countdownModel({ programming: { priorities: ["muscle"], pursuitGoal: { id: "bodybuilding" } } }, { now: NOW, goalName: "Bodybuilding", mesoPos: { week: 1, total: 6, weekStartMs: mon, deload: false } });
  assert.equal(concrete.custom, false);
  assert.match(endgameCardHtml(concrete), /36 days until your goal of Bodybuilding/);

  const todayEnd = countdownModel({ programming: { peakDate: "2026-12-26" } }, { now: NOW, goalName: "Marathon" });
  assert.equal(todayEnd.days, 0);
  assert.match(endgameCardHtml(todayEnd), /Endgame day: Marathon/);
});

test("returns null when no date or program exists, escalates tone, and escapes HTML", () => {
  assert.equal(countdownModel({}, { now: NOW }), null);
  assert.equal(endgameCardHtml(null), "");
  assert.match(pumpLine(0), /Today is the day/);
  assert.match(pumpLine(1), /One day left/);
  assert.match(pumpLine(5), /Final stretch/);
  assert.match(pumpLine(14), /closing in/);
  assert.match(pumpLine(40), /Momentum/);
  assert.match(pumpLine(120), /long road/);
  const xss = endgameCardHtml(countdownModel({ programming: { peakDate: "2027-01-02" } }, { now: NOW, goalName: "<b>Lift</b>" }), { topPct: 12, goalLabel: "<b>PL</b>", metricLabel: "300 DOTS", source: "DB" });
  assert.doesNotMatch(xss, /<b>Lift<\/b>/);
  assert.doesNotMatch(xss, /<b>PL<\/b>/);
});

test("percentileOf and goalStanding compute real rankings from OpenPowerlifting, RunRepeat, Strength Level and CDC data", () => {
  assert.equal(percentileOf(353.8, HISTORICAL_DATASETS.dots, { sex: "male" }), 50);
  assert.equal(topPercent(percentileOf(431.3, HISTORICAL_DATASETS.dots, { sex: "male" })), 10);
  assert.equal(percentileOf(400.7, HISTORICAL_DATASETS.dots, { sex: "female" }), 90);
  assert.equal(percentileOf(15269, HISTORICAL_DATASETS.races.marathon, { sex: "male", lowerBetter: true }), 50);
  assert.equal(percentileOf(12160, HISTORICAL_DATASETS.races.marathon, { sex: "male", lowerBetter: true }), 90);

  const pl = goalStanding({
    profile: { weight: 185, squat5RM: 315, benchPress5RM: 225, deadlift5RM: 405 },
    programming: { sex: "male", pursuitGoal: { id: "powerlifting", level: "advanced" } },
    sessions: [],
  }, { now: NOW });
  assert.ok(pl && pl.topPct >= 1 && pl.topPct <= 99);
  assert.match(pl.metricLabel, /DOTS/);
  assert.match(pl.source, /OpenPowerlifting/);

  const runner = goalStanding({
    profile: { weight: 155 },
    programming: { sex: "female", pursuitGoal: { id: "run-5k", level: "intermediate" } },
    sessions: [{ id: "r1", date: NOW.toISOString(), exercises: [{ name: "Running, Outdoor", tracking: "timed", sets: [{ durationSecs: 1704, distanceM: 5000, completed: true }] }] }],
  }, { now: NOW });
  assert.equal(runner.topPct, 10, "female 28:24 5K matches top 10% RunRepeat benchmark");
  assert.match(runner.metricLabel, /5K 28:24/);

  const cali = goalStanding({
    profile: { weight: 165 },
    programming: { sex: "male", pursuitGoal: { id: "calisthenics", level: "intermediate" } },
    sessions: [{ id: "c1", date: NOW.toISOString(), exercises: [{ name: "Pull-ups", tracking: "bodyweight", sets: [{ reps: 20, completed: true }] }] }],
  }, { now: NOW });
  assert.equal(cali.topPct, 10);

  const cardioOnly = goalStanding({
    profile: {},
    programming: { sex: "unspecified", priorities: ["conditioning"] },
    sessions: [{ id: "w1", date: NOW.toISOString(), exercises: [{ name: "Zone 2 Cardio", kind: "cardio", tracking: "timed", sets: [{ durationSecs: 300 * 60 * 4, completed: true }] }] }],
  }, { now: NOW });
  assert.ok(cardioOnly && cardioOnly.topPct <= 25);

  assert.equal(goalStanding({ profile: {}, programming: { pursuitGoal: { id: "powerlifting", level: "beginner" } }, sessions: [] }, { now: NOW }), null, "no fake percentile when data is missing");
});

test("Home wires endgameCardHtml and goalStanding after Today card and modules ship in build/sw", () => {
  const app = src("../app.mjs");
  const nut = src("../views-nutrition.mjs");
  assert.ok(app.indexOf("todayCardHtml(todayModel(") < app.indexOf("endgameCardHtml(countdownModel("));
  assert.ok(app.indexOf("endgameCardHtml(countdownModel(") < app.indexOf("streakCard(t, streakState)"));
  assert.match(app, /goalStanding\(t,/);
  assert.match(nut, /export function dietCountdown\(/);
  assert.match(src("../../../scripts/build-web.mjs"), /"endgame-countdown\.mjs"/);
  assert.match(src("../../../scripts/build-web.mjs"), /"athlete-percentiles\.mjs"/);
  assert.match(src("../sw.js"), /'endgame-countdown\.mjs'/);
  assert.match(src("../sw.js"), /'athlete-percentiles\.mjs'/);
});
