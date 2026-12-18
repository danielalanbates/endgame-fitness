// Visible progress (7.57.0): estimated max series, records, weekly sets per muscle, weekly recap, and their charts.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as PG from "../progress.mjs";
import * as CH from "../charts.mjs";
import * as C from "../celebrate.mjs";

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const D = (y, m, d, h = 9) => new Date(y, m - 1, d, h).toISOString();
const lift = (name, sets, extra = {}) => ({ key: name.toLowerCase().replace(/\s+/g, "-"), name, primaryMuscles: ["quadriceps"], tracking: "weighted", sets: sets.map(([weight, reps, completed = true]) => ({ weight, reps, completed })), ...extra });
const ses = (id, date, exercises, duration = 3600) => ({ id, date, exercises, duration });

const squatLog = [
  ses("a", D(2026, 11, 2), [lift("Back Squat", [[185, 5], [185, 5]])]),
  ses("b", D(2026, 11, 5), [lift("Back Squat", [[195, 5]])]), // est. max up: record
  ses("c", D(2026, 11, 9), [lift("Back Squat", [[175, 8]])]), // est. max 221.7 < 227.5: no max record, 8 reps new: no rep record
  ses("d", D(2026, 11, 12), [lift("Back Squat", [[178, 8]])]), // more weight at 8 reps: rep record, est. max still below
];

test("estimated max: Epley from 1 to 12 reps, nothing above", () => {
  assert.equal(PG.estMax(200, 1), 200);
  assert.equal(Math.round(PG.estMax(200, 5) * 10) / 10, 233.3);
  assert.equal(PG.estMax(100, 13), 0);
  assert.equal(PG.estMax(0, 5), 0);
});

test("history: first log is the start, then max and rep records", () => {
  const { lifts, records } = PG.history(squatLog);
  const sq = lifts.get("back-squat");
  assert.equal(sq.points.length, 4);
  assert.deepEqual(sq.points.map(p => p.pr), [false, true, false, false]);
  assert.deepEqual(records.map(r => [r.kind, r.weight, r.reps]), [["max", 195, 5], ["reps", 178, 8]]);
  assert.equal(records[1].prev, 175);
});

test("warm-ups, ramp-up sets and unfinished sets never count", () => {
  const log = [
    ses("a", D(2026, 11, 2), [lift("Bench Press", [[135, 5]])]),
    ses("b", D(2026, 11, 4), [lift("Bench Press", [[300, 5]], { ramp: true }), lift("Bench Press", [[300, 5, false]]), lift("Warm-up: Bench Press", [[300, 5]], { kind: "warmup" })]),
  ];
  assert.equal(PG.history(log).records.length, 0);
});

test("session records name the lifts a finished workout beat, against earlier workouts only", () => {
  const prior = squatLog.slice(0, 3), last = squatLog[3];
  const recs = PG.sessionRecords(last, [...prior, last]); // the session may already be in the list
  assert.equal(recs.length, 1);
  assert.equal(recs[0].kind, "reps");
  assert.equal(PG.sessionRecords(squatLog[0], []).length, 0, "the first log of a lift is not a record");
});

test("lift choices and series for the chart", () => {
  const log = [...squatLog, ses("e", D(2026, 11, 13), [lift("Curl", [[30, 10]], { primaryMuscles: ["biceps"] })])];
  const ch = PG.liftChoices(log);
  assert.deepEqual(ch.map(c => c.key), ["back-squat"], "a lift needs two workouts to chart");
  assert.equal(PG.liftSeries(log, "back-squat", { limit: 2 }).length, 2);
});

test("weekly sets per muscle: Monday weeks, working sets only, this week last", () => {
  const now = new Date(2026, 11, 17, 12).getTime(); // a Thursday
  const log = [
    ses("a", D(2026, 12, 14), [lift("Back Squat", [[200, 5], [200, 5], [200, 5]]), lift("Thoracic Rotations", [[0, 10]], { primaryMuscles: ["middle back"], name: "Mobility: Thoracic Rotations" })]),
    ses("b", D(2026, 12, 8), [lift("Bench Press", [[150, 8], [150, 8]], { primaryMuscles: ["chest"] }), lift("Row", [[0, 0]], { primaryMuscles: ["lats"], kind: "cardio" })]),
  ];
  const wk = PG.weeklyMuscleSets(log, { weeks: 3, now });
  assert.equal(wk.weeks.length, 3);
  assert.equal(new Date(wk.weeks[2].start).getDay(), 1, "weeks start on Monday");
  assert.deepEqual(wk.weeks[2].sets, { Quads: 3 });
  assert.deepEqual(wk.weeks[1].sets, { Chest: 2 });
  assert.deepEqual(wk.groups, ["Quads", "Chest"]);
});

test("weekly recap: last week against the week before, this week against the same days", () => {
  const now = new Date(2026, 11, 17, 12).getTime(); // Thu Dec 17
  const log = [
    ses("a", D(2026, 12, 1), [lift("Back Squat", [[200, 5]])]), // week of Nov 30
    ses("b", D(2026, 12, 8), [lift("Back Squat", [[210, 5], [210, 5]])], 1800), // week of Dec 7: record
    ses("c", D(2026, 12, 10), [lift("Back Squat", [[200, 5]])], 1800),
    ses("d", D(2026, 12, 14), [lift("Back Squat", [[205, 5]])]), // this week, Monday
    ses("e", D(2026, 12, 18), [lift("Back Squat", [[300, 5]])]), // after now: not counted
  ];
  const last = PG.weeklyRecap(log, { which: "last", now });
  assert.equal(last.workouts.now, 2); assert.equal(last.workouts.before, 1);
  assert.equal(last.sets.now, 3); assert.equal(last.minutes.now, 60);
  assert.equal(last.volume.now, 210 * 5 * 2 + 200 * 5); assert.equal(last.volume.pct, 210);
  assert.equal(last.records.length, 1);
  assert.ok(last.lines.some(l => /1 new record: Back Squat 210 lb × 5/.test(l)), last.lines.join(" | "));
  const cur = PG.weeklyRecap(log, { which: "this", now });
  assert.equal(cur.workouts.now, 1, "only up to now");
  assert.equal(cur.workouts.before, 2, "Monday to Thursday noon of last week holds Dec 8 and Dec 10");
  const empty = PG.weeklyRecap([], { which: "last", now });
  assert.equal(empty.workouts.now, 0); assert.match(empty.lines[0], /No workouts/);
});

test("old saves without dates, sets or exercises don't break anything", () => {
  const junk = [null, {}, { date: "nope", exercises: [] }, { date: D(2026, 12, 1) }, { date: D(2026, 12, 1), exercises: [{ name: "X", sets: null }] }];
  assert.doesNotThrow(() => { PG.history(junk); PG.weeklyMuscleSets(junk); PG.weeklyRecap(junk); PG.recentRecords(junk); PG.sessionRecords(junk[4], junk); });
});

test("charts: estimated max axis doesn't start at zero, records are ringed, week bars draw a band and a hollow current week", () => {
  const svg = CH.lineChart([{ value: 220, label: "Nov 2" }, { value: 230, label: "Nov 5", mark: true }, { value: 228, label: "Nov 9" }], { unit: "lb", fromZero: false, yTitle: "Est. 1-rep max (lb)" });
  assert.ok(!/>0<\/text>/.test(svg), "no zero tick on a range axis");
  assert.equal((svg.match(/class="ch-pr"/g) || []).length, 1);
  const r = CH.niceRange(220, 230); assert.ok(r.bottom <= 220 && r.top >= 230 && r.bottom > 0);
  const bars = CH.weekBars([{ value: 10, label: "Dec 7" }, { value: 4, label: "Dec 14", partial: true }], { band: [8, 20], bandLabel: "Usual 8 to 20" });
  assert.match(bars, /class="ch-band"/); assert.match(bars, /ch-bar partial/);
  assert.equal(CH.weekBars([]), "");
  assert.ok(!/#[0-9a-f]{3,6}\b/i.test(svg + bars), "colours come from tokens");
});

test("record celebration stays quick and on key", () => {
  const n = C.toneFor("record");
  assert.ok(Math.max(...n.map(t => t.at + t.len)) * 1000 <= C.MAX_FINISH_MS);
  for (const p of C.confettiPlan(40, { palette: "gold" })) assert.ok(p.delay + p.ms <= C.MAX_FINISH_MS);
});

test("Progress page and Session Complete use the new cards; modules ship", () => {
  const vt = read("views-train.mjs");
  for (const call of ["VP.recapCard(", "VP.maxCard(", "VP.muscleWeeksCard(", "VP.recentRecordsCard(", "VP.summaryRecords(", "PGX.sessionRecords("]) assert.ok(vt.includes(call), call);
  const sw = read("sw.js"), build = readFileSync(new URL("../../../scripts/build-web.mjs", import.meta.url), "utf8");
  for (const f of ["progress.mjs", "views-progress.mjs"]) { assert.ok(sw.includes(`'${f}'`), `sw.js lists ${f}`); assert.ok(build.includes(`"${f}"`), `build lists ${f}`); }
});
