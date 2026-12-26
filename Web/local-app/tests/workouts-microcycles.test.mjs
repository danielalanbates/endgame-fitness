// workouts-microcycles.test.mjs — the Workouts page can go on to the next microcycle (and back).
// Daniel (2026-12-16): "the workouts tab only shows 1 microcycle at a time. i can't go on to the next micro cycle". Until 7.47.0
// ◀ ▶ wrapped from the last day back to Day 1 of the same cycle, and every day was planned for today's mesocycle week.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as PM from "../program-model.mjs";
import * as PG from "../program-generator.mjs";
import * as RL from "../rolling.mjs";
import * as L from "../local-game.mjs";

const DAY = 864e5;
const at = (m, d, h = 12) => new Date(2026, m - 1, d, h).getTime();
const src = f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const player = (answers, built) => {
  const store = L.freshStore(), p = L.addPlayer(store, { name: "Daniel" }), t = L.training(store, p.id);
  PM.buildFromAnswers(t, { ...PG.defaultAnswers(), ...answers }, built);
  return t;
};
const ROLL = { scheduleMode: "rolling", daysOn: 4, daysOff: 1, sessionsPerDay: 2 };
const did = (t, k, ms) => { const w = RL.mainDays(t)[k - 1].w; t.sessions.push({ id: `d${k}-${ms}`, date: new Date(ms).toISOString(), programName: w.workoutType, dayIndex: w.dayIndex, rollDay: k, completed: true, exercises: [] }); };

test("a microcycle is the days on plus the days off, or a week", () => {
  assert.equal(RL.cycleDays(player(ROLL, at(12, 12))), 5);
  assert.equal(RL.cycleDays(player({ scheduleMode: "weekly", weekdays: ["Monday", "Wednesday", "Friday"] }, at(12, 12))), 7);
  assert.equal(RL.cycleDays({ schedule: [{ dayOfWeek: "Wk 1 · Monday" }, { dayOfWeek: "Wk 2 · Monday" }] }), 14);
  const t = player(ROLL, at(12, 12));
  assert.ok(RL.cyclesAhead(t) >= RL.CYCLES_AHEAD_MIN && RL.cyclesAhead(t) <= RL.CYCLES_AHEAD_MAX);
});

test("▶ past the last day goes on to the next microcycle's Day 1; ◀ before Day 1 comes back to the last day", () => {
  assert.deepEqual(RL.stepDay({ cycle: 0, idx: 3 }, 1, 4, 5), { cycle: 1, idx: 0 }, "it no longer wraps to Day 1 of the same cycle");
  assert.deepEqual(RL.stepDay({ cycle: 1, idx: 0 }, -1, 4, 5), { cycle: 0, idx: 3 });
  assert.deepEqual(RL.stepDay({ cycle: 0, idx: 0 }, -1, 4, 5), { cycle: 0, idx: 0 }, "nothing before this cycle");
  assert.deepEqual(RL.stepDay({ cycle: 5, idx: 3 }, 1, 4, 5), { cycle: 5, idx: 3 }, "stops at the last cycle it looks ahead to");
  assert.deepEqual(RL.stepDay({ cycle: 2, idx: 1 }, 1, 4, 5), { cycle: 2, idx: 2 });
  assert.equal(RL.cycleLabel(0), "This microcycle"); assert.equal(RL.cycleLabel(1), "Next microcycle"); assert.equal(RL.cycleLabel(3), "3 microcycles ahead");
});

test("Daniel's case: Day 4 done, so the page opens on the next microcycle, which starts after the rest day", () => {
  const t = player(ROLL, at(12, 12));
  did(t, 1, at(12, 13, 15)); did(t, 2, at(12, 14, 8)); did(t, 3, at(12, 15, 9)); did(t, 4, at(12, 16, 6));
  const now = at(12, 16, 19);
  assert.equal(RL.defaultCycle(t, now), 1, "Day 1 of the next cycle is the next workout");
  assert.equal(new Date(RL.cycleStartMs(t, 1, now)).getDate(), 18, "rest Thursday, the next cycle starts Friday Dec 18");
  assert.equal(new Date(RL.cycleStartMs(t, 2, now)).getDate(), 23, "and the one after five days later");
  assert.equal(new Date(RL.cycleDayMs(t, 1, 3, now)).getDate(), 21, "its Day 4 is Monday Dec 21");
  assert.equal(RL.cycleStartMs(t, 0, now), null, "the current cycle runs on today's dates");
  assert.equal(RL.cycleDayMs(t, 0, 2, now), now);
});

test("mid-cycle: the next microcycle starts after the days still to train and the rest days", () => {
  const t = player(ROLL, at(12, 12));
  did(t, 1, at(12, 13, 15)); did(t, 2, at(12, 14, 8));
  assert.equal(RL.defaultCycle(t, at(12, 15, 7)), 0);
  // Day 3 today, Day 4 tomorrow, rest, next Day 1 on Dec 18
  assert.equal(new Date(RL.cycleStartMs(t, 1, at(12, 15, 7))).getDate(), 18);
  // a missed day waits: two days late, the next cycle moves two days later
  assert.equal(new Date(RL.cycleStartMs(t, 1, at(12, 17, 7))).getDate(), 20);
});

test("a later microcycle is planned for its own mesocycle week", () => {
  const t = player(ROLL, at(12, 7)), now = at(12, 9, 9); // a Wednesday in mesocycle week 1
  const weeks = t.customProgram.meso.weeks.length;
  assert.equal(PM.mesoPosition(t, now).week, 1);
  const later = Array.from({ length: RL.cyclesAhead(t) }, (_, c) => PM.mesoPosition(t, RL.cycleDayMs(t, c + 1, 0, now)).week);
  assert.ok(later.some(w => w > 1), `looking ahead reaches later mesocycle weeks (${later.join(", ")} of ${weeks})`);
  const w = RL.mainDays(t)[0].w, deloadIdx = t.customProgram.meso.weeks.findIndex(x => x.deload);
  if (deloadIdx > 0) {
    const c = later.findIndex(x => x === deloadIdx + 1) + 1;
    if (c > 0) assert.notDeepEqual(PM.workoutPlan(t, w.dayIndex, RL.cycleDayMs(t, c, 0, now)), PM.workoutPlan(t, w.dayIndex, now), "the deload week's plan differs");
  }
  const weekly = player({ scheduleMode: "weekly", weekdays: ["Monday", "Wednesday", "Friday"] }, at(12, 7));
  assert.equal(PM.mesoPosition(weekly, RL.cycleDayMs(weekly, 1, 0, now)).week, 2, "next week is mesocycle week 2");
  assert.equal(new Date(RL.cycleStartMs(weekly, 1, now)).getDay(), 1, "weekly microcycles start on Monday");
});

test("the Workouts page is wired to microcycles", () => {
  const v = src("views-train.mjs");
  assert.match(v, /data-act="browseCycle" data-d="-1"/, "◀ Previous microcycle");
  assert.match(v, /data-act="browseCycle" data-d="1"/, "Next microcycle ▶");
  assert.match(v, /<div class="wk-week-head">\$\{cycleNav\}\$\{dayPills\}<\/div>/, "the bar and the day pills share one header (8.17.0)");
  assert.match(v, /plansFor\(t, e\.w, at[,)]/, "a future day shows that week's plan");
  assert.match(v, /RL\.stepDay\(/, "◀ ▶ cross into the next or previous microcycle");
  assert.match(v, /startable\(page\) \? `<button/, "a look ahead has no Start button (except the next workout)");
  assert.match(v, /ui\.browseCycle = null; \/\/ the next cycle's Day 1/, "after a workout the page opens on the cycle of the next one");
  const css = src("style.css");
  assert.match(css, /\.wk-cycle-nav \{ display: flex;/);
  const h = css.length && src("index.html").match(/style\.css\?v=(css-[0-9a-f]{8})/)[1];
  assert.equal(src("sw.js").includes(`style.css?v=${h}`), true, "index.html and sw.js name the same stylesheet");
});
