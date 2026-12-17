// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// 7.50.0: Home's Recent Workouts (and the Session Complete sheet) show distance or time for cardio, not pounds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sessionHeadline, isCardioSession, cardioSeconds, fmtMinutes, fmtDistance } from "../tools.mjs";

const zone2 = { duration: 2700, exercises: [
  { name: "Easy Cardio", kind: "warmup", tracking: "timed", sets: [{ durationSecs: 300, completed: true }] },
  { name: "Zone 2 Cardio (Bike)", kind: "cardio", tracking: "timed", minutes: 35, sets: [{ durationSecs: 2100, completed: true }] },
  { name: "Thoracic Rotations", kind: "mobility", sets: [{ reps: 10, weight: 0, completed: true }] }] };
const strength = { duration: 3600, exercises: [
  { name: "Back Squats", kind: "lift", sets: [{ reps: 5, weight: 225, completed: true }, { reps: 5, weight: 225, completed: true }] },
  { name: "Easy Cool-down", kind: "cardio", tracking: "timed", minutes: 5, sets: [{ durationSecs: 300, completed: true }] }] };

test("a cardio session shows its cardio time, never pounds", () => {
  assert.equal(isCardioSession(zone2), true);
  assert.deepEqual(sessionHeadline(zone2, "lbs"), { label: "Cardio", value: "35 min" });
  assert.doesNotMatch(sessionHeadline(zone2, "lbs").value, /lb|kg/);
});
test("planned minutes count when the time wasn't logged", () => {
  const s = { duration: 1800, exercises: [{ name: "VO2max Intervals", kind: "intervals", minutes: 24, sets: [{ completed: true }] }] };
  assert.equal(cardioSeconds(s), 1440);
  assert.equal(sessionHeadline(s, "lbs").value, "24 min");
});
test("distance shows when sets carry one, in miles or km to match the weight unit", () => {
  const s = { duration: 1800, exercises: [{ name: "Easy Run", kind: "cardio", sets: [{ durationSecs: 1500, distanceM: 5000, completed: true }] }] };
  assert.deepEqual(sessionHeadline(s, "lbs"), { label: "Distance", value: "3.1 mi" });
  assert.deepEqual(sessionHeadline(s, "kg"), { label: "Distance", value: "5 km" });
  assert.equal(fmtDistance(1609.344, "lbs"), "1 mi");
});
test("a strength day with a short cool-down still shows pounds lifted", () => {
  assert.equal(isCardioSession(strength), false);
  assert.deepEqual(sessionHeadline(strength, "lbs"), { label: "Volume", value: "2,250 lbs" });
});
test("a cardio-led day with a little lifting is still a cardio session", () => {
  const s = { duration: 3000, exercises: [{ name: "Zone 2 Cardio (Rower)", kind: "cardio", sets: [{ durationSecs: 2400, completed: true }] },
    { name: "Farmer Carry", kind: "lift", sets: [{ reps: 1, weight: 50, completed: true }] }] };
  assert.equal(sessionHeadline(s, "lbs").label, "Cardio");
});
test("a mobility or recovery session shows its length instead of 0 lbs", () => {
  const s = { duration: 1500, exercises: [{ name: "Mobility Flow", kind: "mobility", sets: [{ durationSecs: 600, completed: true }] }] };
  assert.deepEqual(sessionHeadline(s, "lbs"), { label: "Time", value: "25 min" });
});
test("minutes read naturally", () => {
  assert.equal(fmtMinutes(20), "under 1 min");
  assert.equal(fmtMinutes(3900), "1 h 5 min");
  assert.equal(fmtMinutes(3600), "1 h");
});
test("Home's Recent Workouts and the Session Complete sheet use the headline", () => {
  const app = readFileSync(new URL("../app.mjs", import.meta.url), "utf8");
  const train = readFileSync(new URL("../views-train.mjs", import.meta.url), "utf8");
  assert.match(app, /sessionHeadline\(s, unit\(\)\)\.value/);
  assert.doesNotMatch(app, /<b>\$\{fmtWeight\(volumeOf\(s\), unit\(\)\)\}<\/b>/);
  assert.match(train, /X\.sessionHeadline\(ses, unit\(\)\)/);
});
