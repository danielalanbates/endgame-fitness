// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// 7.61.0: cardio sets log distance and average heart rate; pace is worked out and shown on the workout, on Home and in history.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as CL from "../cardio-log.mjs";
import { sessionHeadline } from "../tools.mjs";

const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const run = (sets, name = "Zone 2 Cardio (Easy run)") => ({ name, kind: "cardio", tracking: "timed", sets });

test("typed distance becomes metres in the player's unit; blank clears; nonsense is refused", () => {
  assert.equal(CL.toMeters("3.1", "lbs"), 4989);
  assert.equal(CL.toMeters("5", "kg"), 5000);
  assert.equal(CL.toMeters("5k", "lbs"), 5000);
  assert.equal(CL.toMeters("2 mi", "kg"), 3218.7);
  assert.equal(CL.toMeters("800 m", "lbs"), 800);
  assert.equal(CL.toMeters("3,5", "kg"), 3500);
  assert.equal(CL.toMeters("", "lbs"), null);
  assert.equal(CL.toMeters("0", "lbs"), null);
  assert.equal(CL.toMeters("abc", "lbs"), undefined);
  assert.equal(CL.toMeters("99999", "kg"), 99999, "a bare number that big is metres");
  assert.equal(CL.toMeters("5,000", "kg"), 5000, "a thousands comma");
  assert.equal(CL.toMeters("900 km", "kg"), undefined, "nobody logs 900 km in a session");
  assert.equal(CL.distanceValue(CL.toMeters("3.1", "lbs"), "lbs"), "3.1");
  assert.equal(CL.distanceValue(5000, "kg"), "5");
  assert.equal(CL.distanceValue(undefined, "kg"), "");
});

test("heart rate is whole bpm between 30 and 240", () => {
  assert.equal(CL.cleanHr("142"), 142);
  assert.equal(CL.cleanHr("141.6"), 142);
  assert.equal(CL.cleanHr(""), null);
  assert.equal(CL.cleanHr("12"), null);
  assert.equal(CL.cleanHr("300"), null);
});

test("pace reads the way each activity is measured", () => {
  assert.equal(CL.paceText(CL.M_PER_MI * 3, 30 * 60, "lbs", "pace"), "10:00 /mi");
  assert.equal(CL.paceText(5000, 25 * 60, "kg", "pace"), "5:00 /km");
  assert.equal(CL.paceText(CL.M_PER_MI * 10, 3600, "lbs", "speed"), "10 mph");
  assert.equal(CL.paceText(2000, 8 * 60, "lbs", "split500"), "2:00 /500 m");
  assert.equal(CL.paceText(1000, 20 * 60, "kg", "per100"), "2:00 /100 m");
  assert.equal(CL.paceText(0, 600, "lbs"), "");
  assert.equal(CL.paceText(1000, 0, "lbs"), "");
  assert.equal(CL.paceKind({ name: "Zone 2 Cardio (Bike)" }), "speed");
  assert.equal(CL.paceKind({ name: "Zone 2 Cardio (Rower)" }), "split500");
  assert.equal(CL.paceKind({ name: "Easy Swim" }), "per100");
  assert.equal(CL.paceKind({ name: "Zone 2 Cardio (Easy run)" }), "pace");
});

test("only real cardio blocks get distance and heart rate boxes", () => {
  assert.equal(CL.logsDistance(run([])), true);
  assert.equal(CL.logsDistance({ name: "Rest-day walk", kind: "walk", tracking: "timed", sets: [] }), true);
  assert.equal(CL.logsDistance({ name: "Warm-up: Easy Cardio (Rower)", kind: "warmup", tracking: "timed", sets: [] }), false);
  assert.equal(CL.logsDistance({ name: "Tabata Burpees", kind: "intervals", protocol: "tabata", tracking: "timed", sets: [] }), false);
  assert.equal(CL.logsDistance({ name: "Plank", kind: "core", tracking: "timed", sets: [] }), false);
  assert.equal(CL.logsDistance({ name: "Back Squats", kind: "lift", tracking: "weighted", sets: [] }), false);
});

test("an exercise's line sums its sets, takes pace from sets with both, weights heart rate by time", () => {
  const e = run([
    { durationSecs: 1200, distanceM: CL.M_PER_MI * 2, avgHr: 140, completed: true },
    { durationSecs: 600, distanceM: CL.M_PER_MI, avgHr: 150, completed: true },
    { durationSecs: 600, avgHr: 999, completed: false }]);
  assert.equal(CL.exerciseSummary(e, "lbs"), "3 mi in 30:00 · 10:00 /mi · avg 143 bpm");
  assert.equal(CL.exerciseSummary(run([{ durationSecs: 2100, completed: true }]), "lbs"), "", "old sets with only time add no line");
  assert.equal(CL.exerciseSummary(run([{ durationSecs: 2100, avgHr: 128, completed: true }]), "lbs"), "avg 128 bpm");
});

test("history and the PREVIOUS column show distance and pace beside the time", () => {
  const e = run([]);
  assert.equal(CL.setLine({ durationSecs: 1800, distanceM: 5000, avgHr: 150 }, e, "kg"), "30:00 · 5 km · 6:00 /km · 150 bpm");
  assert.equal(CL.setLine({ durationSecs: 1800 }, e, "kg"), "30:00");
  assert.equal(CL.setLine({ durationSecs: 4000, distanceM: 20000 }, e, "kg"), "1:06:40 · 20 km · 3:20 /km");
  assert.equal(CL.prevLine({ durationSecs: 2100, distanceM: CL.M_PER_MI * 3.1 }, "lbs"), "35:00 · 3.1");
  assert.equal(CL.prevLine({ durationSecs: 2100 }, "lbs"), "35:00");
  assert.equal(CL.prevLine(undefined, "lbs"), "—");
});

test("Home: a cardio session's headline is its distance and the line under it gives time, pace and heart rate", () => {
  const s = { duration: 2400, exercises: [
    { name: "Warm-up: Easy Cardio (Bike)", kind: "warmup", tracking: "timed", sets: [{ durationSecs: 300, completed: true }] },
    run([{ durationSecs: 2100, distanceM: CL.M_PER_MI * 3.5, avgHr: 142, completed: true }])] };
  assert.deepEqual(sessionHeadline(s, "lbs"), { label: "Distance", value: "3.5 mi" });
  assert.equal(CL.sessionDetail(s, "lbs"), "35 min · 10:00 /mi · 142 bpm");
  const mixed = { duration: 3600, exercises: [run([{ durationSecs: 1200, distanceM: 3000, completed: true }]), run([{ durationSecs: 1200, distanceM: 10000, completed: true }], "Zone 2 Cardio (Bike)")] };
  assert.equal(CL.sessionDetail(mixed, "kg"), "40 min", "no single pace when a run and a ride are mixed");
});

test("Home: strength sessions and old cardio sessions keep their old second line", () => {
  const strength = { duration: 3600, exercises: [
    { name: "Back Squats", kind: "lift", sets: [{ reps: 5, weight: 225, completed: true }] },
    { name: "Easy Cool-down", kind: "cardio", tracking: "timed", sets: [{ durationSecs: 300, distanceM: 800, avgHr: 120, completed: true }] }] };
  assert.equal(CL.sessionDetail(strength, "lbs"), "");
  assert.equal(CL.sessionDetail({ duration: 2100, exercises: [run([{ durationSecs: 2100, completed: true }])] }, "lbs"), "");
  const app = read("app.mjs");
  assert.match(app, /cardioDetail\(s, unit\(\)\) \|\| `\$\{plural\(setsOf\(s\), "set"\)\}/);
});

test("the workout screen has distance and heart-rate boxes for cardio, saves them, and they survive sync", () => {
  const v = read("views-train.mjs");
  for (const s of ['data-change="setDistance"', 'data-change="setHr"', "setDistance(el)", "setHr(el)", 'id="cardio-pace-${ei}"', "CL.setLine(x, e, unit())", "ed-d-${ei}-${si}", "ed-h-${ei}-${si}"]) assert.ok(v.includes(s), s);
  // timed exercises go to the cloud save whole (sessionsMeta.timed), so distanceM and avgHr travel with them
  assert.ok(read("account-sync.mjs").includes("...(timed.length ? { timed } : {})"));
  assert.ok(read("sw.js").includes("'cardio-log.mjs'"));
  assert.ok(read("../../scripts/build-web.mjs").includes('"cardio-log.mjs"'));
});
