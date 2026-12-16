// progress-survives-updates.test.mjs — a release (rebuild, reload, migration, cloud sync) never sends a days-on / days-off player
// back to Day 1 or takes the tick off a day they trained. Built from Daniel's report on 2026-12-16: "Every time it updates, I lose my
// progress in my workouts. I just finished day 4 strength session" while the app said Day 1. His account save had all four days.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import * as PM from "../program-model.mjs";
import * as PG from "../program-generator.mjs";
import * as RL from "../rolling.mjs";
import * as AF from "../auto-finish.mjs";
import * as AS from "../account-sync.mjs";
import * as L from "../local-game.mjs";
import { validateState } from "../../../Server/functions/_lib/endgame-engine.mjs";

const at = (m, d, h = 12) => new Date(2026, m - 1, d, h).getTime();
const iso = ms => new Date(ms).toISOString();
const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };
const ANSWERS = { ...PG.defaultAnswers(), scheduleMode: "rolling", daysOn: 4, daysOff: 1, sessionsPerDay: 2 };
const lift = (name, weight, reps) => ({ id: `e-${name}`, name, key: name.toLowerCase(), tracking: "weight", sets: [{ reps, weight, rir: 2, completed: true }] });

/** Daniel's week: Days 1 and 2 saved before 7.29.0 (no day number), Day 3 under a name a later rebuild changed, Day 4 today. */
function danielsWeek() {
  const store = L.freshStore(), p = L.addPlayer(store, { name: "Daniel" }), t = L.training(store, p.id), g = L.game(store, p.id);
  g.onboarded = true;
  PM.buildFromAnswers(t, ANSWERS, at(12, 12));
  const main = RL.mainDays(t).map(m => m.w);
  t.sessions.push(
    { id: "d1", date: iso(at(12, 13, 15)), programName: main[0].workoutType, dayIndex: main[0].dayIndex, exercises: [lift("Back Squat", 135, 5)], completed: true, clientRev: 1 },
    { id: "d2", date: iso(at(12, 14, 8)), programName: main[1].workoutType, dayIndex: main[1].dayIndex, exercises: [lift("Goblet Squat", 40, 10)], completed: true, clientRev: 1 },
    // the day was called "... (Push/Pull Superset)" when he trained it; the elbow rebuild dropped the note
    { id: "d3", date: iso(at(12, 15, 9)), programName: `${main[2].workoutType} (Push/Pull Superset)`, dayIndex: main[2].dayIndex, exercises: [lift("Dumbbell Bench Press", 35, 10)], completed: true, clientRev: 1 },
    { id: "d4", date: iso(at(12, 16, 6)), programName: main[3].workoutType, dayIndex: main[3].dayIndex, rollDay: 4, exercises: [lift("Sit-Up", 0, 12)], completed: true, clientRev: 1 });
  return { store, id: p.id, t, g };
}

test("Daniel's case: after Day 4 all four days are done, and the next one is Day 1 of the NEXT cycle, after the rest day", () => {
  const { t } = danielsWeek(), now = at(12, 16, 9);
  const r = RL.rollingState(t, now);
  assert.deepEqual([...r.lapDone].sort(), [1, 2, 3, 4], "Day 3 counts even though its name lost the note in brackets");
  assert.equal(r.k, 4); assert.equal(r.trainedToday, true);
  assert.equal(r.cycleDone, true, "the cycle is finished");
  assert.equal(r.next, 1);
  assert.equal(new Date(r.openFrom).getDate(), 18, "one rest day (Thursday), then Day 1 on Friday");
  // the session summary says when the next workout opens, so "Day 1" never reads as the day just finished
  const next = AF.nextWorkout(t, t.sessions.at(-1), now);
  assert.match(next.label, /^Day 1/);
  assert.equal(next.opensAt, r.openFrom); assert.equal(next.restDays, 1);
});

test("a release that rebuilds the program keeps every finished day, and pins each session to its day number", () => {
  const { t, g } = danielsWeek(), now = at(12, 16, 9);
  t.programModel = 0; // what a MODEL_VERSION bump does to every saved program
  assert.equal(PM.ensureProgram(t, g, now), true);
  assert.deepEqual(t.sessions.map(s => s.rollDay), [1, 2, 3, 4], "stamped before the rebuild replaced the schedule");
  // a later rebuild that renames every day (a new generator) cannot take them out of the cycle
  for (const w of t.schedule) w.workoutType = `Renamed ${w.workoutType}`;
  const r = RL.rollingState(t, now);
  assert.deepEqual([...r.lapDone].sort(), [1, 2, 3, 4]);
  assert.equal(r.cycleDone, true);
});

test("an app update (save, reload, migrate) keeps the history and the place in the cycle", () => {
  const { store, t } = danielsWeek(), storage = mem();
  t.programModel = 0; L.save(storage, store);
  const reloaded = L.load(storage);
  PM.migrateStore(reloaded, at(12, 16, 9));
  const t2 = reloaded.training[reloaded.players[0].id];
  assert.equal(t2.sessions.length, 4, "no workout is lost");
  assert.equal(t2.programModel, PM.MODEL_VERSION, "the program was rebuilt");
  const r = RL.rollingState(t2, at(12, 16, 9));
  assert.deepEqual([...r.lapDone].sort(), [1, 2, 3, 4]);
  assert.equal(r.k, 4);
  // the next day after the rest day is a fresh cycle at Day 1, with nothing ticked yet
  const fri = RL.rollingState(t2, at(12, 18, 9));
  assert.equal(fri.k, 1); assert.equal(fri.cycleDone, false); assert.deepEqual([...fri.lapDone], []);
});

test("the Program page keeps a day's tick when a rebuild changes the note in brackets", () => {
  const { t } = danielsWeek(), now = at(12, 16, 9), r = RL.rollingState(t, now);
  const d3 = RL.mainDays(t)[2].w;
  assert.equal(PM.dayDoneThisWeek(t, r.lapStartMs, { label: d3.workoutType, weekday: "Day 3", dayIndex: d3.dayIndex }), true);
  assert.equal(RL.sameWorkout("Upper Body Strength-Endurance A (Push/Pull Superset)", "Upper Body Strength-Endurance A"), true);
  assert.equal(RL.sameWorkout("Full Body Strength A", "Full Body Strength B"), false, "a different day is still a different day");
});

test("an old session never lands on a day just because it shares a schedule index", () => {
  const { t } = danielsWeek();
  const d1 = RL.mainDays(t)[0].w;
  t.sessions.unshift({ id: "old", date: iso(at(12, 8, 3)), programName: "Before bed · Breathing & Recovery", dayIndex: d1.dayIndex, exercises: [], completed: true });
  assert.equal(RL.dayOfSession(t.sessions[0], RL.mainDays(t)), null);
  assert.equal(RL.stampDays(t), 3, "only the three real training days without a number are stamped");
  assert.equal(t.sessions[0].rollDay, undefined);
});

test("the account save carries each session's day: a cleared phone restores the cycle, and a stale cloud copy never strips it", () => {
  const user = { id: "acct-daniel", display_name: "Daniel" };
  const { store, id, t } = danielsWeek();
  t.profile = { name: "Daniel", primaryGoals: ["Get Stronger"], availableEquipment: "Home Gym", experienceLevel: "Intermediate", age: 39, weight: 200 };
  t.programming = ANSWERS; RL.stampDays(t);
  const cloud = validateState(JSON.parse(JSON.stringify(AS.cloudPayload(null, user, store, id)))).players[0];
  assert.equal(cloud.port.sessionsMeta.d3.rollDay, 3, "the day number goes up with the workout");

  // a phone whose storage was cleared signs in and restores from the account
  const phone = L.freshStore(), q = L.addPlayer(phone, { name: "Daniel" });
  assert.ok(AS.applyMapped(phone, q.id, AS.mapLegacyPlayer(cloud)));
  const tp = L.training(phone, q.id);
  PM.buildFromAnswers(tp, ANSWERS, at(12, 16, 7));
  for (const w of tp.schedule) w.workoutType = `Renamed ${w.workoutType}`; // even with every day renamed
  assert.deepEqual(tp.sessions.map(s => s.rollDay).sort(), [1, 2, 3, 4]);
  assert.deepEqual([...RL.rollingState(tp, at(12, 16, 9)).lapDone].sort(), [1, 2, 3, 4]);

  // an older account copy without day numbers, edited later on another device, replaces this device's copy but keeps its day
  const stale = JSON.parse(JSON.stringify(cloud));
  for (const m of Object.values(stale.port.sessionsMeta)) { delete m.rollDay; delete m.dayIndex; m.updatedAt = iso(at(12, 16, 10)); }
  AS.mergeCloudSessions(store, id, stale);
  assert.deepEqual(t.sessions.map(s => s.rollDay), [1, 2, 3, 4]);
  assert.equal(t.sessions.length, 4);
});
