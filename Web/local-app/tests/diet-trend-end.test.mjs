// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// 8.18.0: when the weigh-in trend reaches the goal weight at its current pace (rule A10).
import { test } from "node:test";
import assert from "node:assert/strict";
import { trendEnd, TREND_END } from "../diet-adherence.mjs";
import { addDays } from "../diet-dates.mjs";

const block = { kind: "lose", start: "2026-12-01", weeks: 12 };
/** Weigh-ins every `every` days from the block start to `today`, falling `perWeek` kg a week from `start` kg. */
function weighIns(today, { start = 100, perWeek = 0.7, every = 2, from = block.start } = {}) {
  const out = [];
  for (let d = from, i = 0; d <= today; d = addDays(d, every), i += every) out.push({ date: d, kg: Math.round((start - (perWeek * i) / 7) * 10) / 10 });
  return out;
}

test("a steady loss gives the day the trend reaches the goal", () => {
  const today = "2027-01-05", r = trendEnd({ weights: weighIns(today), block, today, goalKg: 95 });
  assert.equal(r.state, "date");
  assert.ok(r.kgPerWeek < -0.3 && r.kgPerWeek > -0.9, `pace ${r.kgPerWeek}: the smoothed trend lags a real 0.7 kg a week, so the date errs late`);
  const expected = Math.round(((r.trendKg - 95) / -r.kgPerWeek) * 7);
  assert.equal(r.days, expected);
  assert.equal(r.date, addDays(today, expected));
});

test("no date before week 4 of the block", () => {
  const today = "2026-12-20", r = trendEnd({ weights: weighIns(today), block, today, goalKg: 90 });
  assert.deepEqual(r, { state: "early", from: addDays(block.start, TREND_END.MIN_DAYS) });
});

test("too few weigh-ins gives no date", () => {
  const today = "2027-01-05";
  assert.equal(trendEnd({ weights: weighIns(today, { every: 5 }), block, today, goalKg: 90 }).state, "few", "one weigh-in some weeks");
  const stale = weighIns("2026-12-25");
  assert.equal(trendEnd({ weights: stale, block, today, goalKg: 90 }).state, "few", "no weigh-in for 11 days");
});

test("a flat or rising trend gives no date, and a goal already reached says so", () => {
  const today = "2027-01-05";
  assert.equal(trendEnd({ weights: weighIns(today, { perWeek: 0 }), block, today, goalKg: 90 }).state, "flat");
  assert.equal(trendEnd({ weights: weighIns(today, { perWeek: -0.3 }), block, today, goalKg: 90 }).state, "flat");
  assert.equal(trendEnd({ weights: weighIns(today, { start: 89 }), block, today, goalKg: 90 }).state, "reached");
});

test("no forecast more than 8 weeks ahead (rule A8)", () => {
  const today = "2027-01-05";
  assert.equal(TREND_END.MAX_DAYS, 56);
  assert.equal(trendEnd({ weights: weighIns(today), block, today, goalKg: 80 }).state, "far", "about 20 kg at under 1 kg a week");
  const near = trendEnd({ weights: weighIns(today), block, today, goalKg: 95 });
  assert.equal(near.state, "date");
  assert.ok(near.days <= 56);
});

test("only fat-loss and recomposition blocks with a goal weight get a trend date", () => {
  const today = "2027-01-05", weights = weighIns(today);
  assert.equal(trendEnd({ weights, block: { ...block, kind: "gain" }, today, goalKg: 90 }), null);
  assert.equal(trendEnd({ weights, block: { ...block, kind: "maintain" }, today, goalKg: 90 }), null);
  assert.equal(trendEnd({ weights, block, today, goalKg: 0 }), null);
  assert.equal(trendEnd({ weights, block: { ...block, kind: "recomp" }, today, goalKg: 95 }).state, "date");
});

test("the first two weeks of water are left out of the pace", () => {
  // a 3 kg water drop in week 1, then 0.5 kg a week
  const today = "2027-01-12", water = weighIns("2026-12-07", { perWeek: 3 }), after = weighIns(today, { start: 97, perWeek: 0.5, from: "2026-12-09" });
  const r = trendEnd({ weights: [...water, ...after], block, today, goalKg: 94 });
  assert.equal(r.state, "date");
  assert.ok(r.kgPerWeek > -0.8, `the water week does not set the pace (${r.kgPerWeek})`);
});
