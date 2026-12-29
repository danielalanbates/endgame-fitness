// workout-status.test.mjs — a planned workout is not done, partly done or done, and a partly done one can be picked up again.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Daniel (2026-12-22): "it is marking workout as completed when I have not completed all of them … there should definitely be a
// delineation between completed and partially completed and not done."
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as CAL from "../calendar.mjs";
import * as WX from "../workout-exit.mjs";
import * as PM from "../program-model.mjs";
import * as AS from "../account-sync.mjs";

const at = (h, day = 22) => new Date(2026, 11, day, h).toISOString();
const ses = (id, h, sets, done, more = {}) => ({ id, date: at(h), programName: "Upper A", plan: { sets, done }, exercises: [], ...more });
const src = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");

test("a workout saved with sets left is partly done; one full pass is done; nothing logged is null", () => {
  assert.equal(CAL.workStatus([]), null);
  assert.deepEqual(CAL.workStatus([ses("a", 8, 14, 9)]), { status: "partly", planned: 14, done: 9, left: 5, rootId: "a" });
  assert.equal(CAL.workStatus([ses("a", 8, 14, 14)]).status, "done");
  assert.equal(CAL.workStatus([ses("a", 8, 14, 3), ses("b", 17, 14, 14)]).status, "done", "doing it again in full counts");
  assert.equal(CAL.workStatus([{ id: "m", date: at(9), exercises: [{ name: "Curl", sets: [{}, {}] }] }]).status, "done", "a workout with no plan has nothing left over");
});

test("a session that picks up the rest adds to the first one instead of counting as a second workout", () => {
  const first = ses("a", 8, 14, 9), rest = ses("b", 17, 5, 5, { continues: "a" }), some = ses("b", 17, 5, 2, { continues: "a" });
  assert.deepEqual(CAL.workFills([first, rest]), [{ id: "a", planned: 14, done: 14 }]);
  assert.equal(CAL.workStatus([first, rest]).status, "done");
  assert.deepEqual(CAL.workStatus([first, some]), { status: "partly", planned: 14, done: 11, left: 3, rootId: "a" });
  assert.equal(CAL.workStatus([first, some, ses("c", 20, 3, 3, { continues: "a" })]).status, "done", "a third sitting finishes it");
  assert.equal(CAL.workStatus([ses("a", 8, 15, 4), ses("b", 17, 10, 10, { continues: "a" })]).status, "done", "the plan eased a set in between: doing all that was asked still finishes it");
  assert.equal(CAL.workStatus([ses("a", 8, 15, 4), ses("b", 17, 10, 7, { continues: "a" })]).left, 3, "what is left is what the last sitting left open");
  assert.equal(CAL.workStatus([ses("a", 8, 15, 9), ses("b", 17, 13, 1, { continues: "a" })]).done, 9, "the count never goes backwards");
  assert.equal(CAL.partlyText(first, [first]), "Partly done · 9 of 14 sets");
  assert.equal(CAL.partlyText(first, [first, rest]), "", "finished later the same day: no longer partly done");
  assert.equal(CAL.partlyText(some, [first, some]), "Partly done · 11 of 14 sets", "the later session reads as the same workout");
});

test("the calendar counts a workout and its rest as one workout", () => {
  const t = { schedule: [], sessions: [ses("a", 8, 14, 9), ses("b", 17, 5, 5, { continues: "a" })] };
  const day = CAL.dayStatuses(t, new Date(2026, 11, 22).getTime(), new Date(2026, 11, 22, 23).getTime(), new Date(2026, 11, 22, 23).getTime()).get("2026-12-22");
  assert.equal(day.status, "done"); assert.equal(day.sets, "14 of 14 sets");
  t.sessions.pop();
  const half = CAL.dayStatuses(t, new Date(2026, 11, 22).getTime(), new Date(2026, 11, 22, 23).getTime(), new Date(2026, 11, 22, 23).getTime()).get("2026-12-22");
  assert.equal(half.status, "partly"); assert.equal(half.sets, "9 of 14 sets");
});

test("what is left: finished exercises go, started ones keep their open sets, a substitute counts, warm-ups stay", () => {
  const set = n => Array.from({ length: n }, (_, i) => ({ reps: 8, weight: 100 + i, completed: false }));
  const built = () => [
    { name: "Warm-up: Row", sets: set(1) },
    { name: "Warm-up: Ramp-up Sets for Bench Press", planned: true, sets: set(2) },
    { name: "Bench Press", baseName: "Bench Press", planned: true, sets: set(3) },
    { name: "Row", planned: true, sets: set(3) },
    { name: "Curl", planned: true, sets: set(2) },
    { name: "AMRAP 10", planned: true, protocol: "amrap", sets: [] },
  ];
  const did = [{ exercises: [{ name: "Dumbbell Press", swappedFrom: "Bench Press", sets: [{}, {}, {}] }, { name: "Row", sets: [{}] }, { name: "AMRAP 10", sets: [{}] }] }];
  const r = CAL.restOf(built(), did);
  assert.deepEqual(r.exercises.map(e => `${e.name}:${e.sets.length}`), ["Warm-up: Row:1", "Row:2", "Curl:2"]);
  assert.deepEqual(r.dropped, ["Bench Press", "AMRAP 10"]);
  const row = r.exercises.find(e => e.name === "Row");
  assert.deepEqual(row.sets.map(s => s.weight), [101, 102], "the sets left are the later ones"); assert.equal(row.sets0, 2);
  assert.deepEqual(CAL.restOf(built(), []).exercises.length, 6, "nothing logged: everything is still to do");
});

test("an exercise the app folded away before the first set is not counted as planned; one the player skipped is", () => {
  const ex = (name, done, more = {}) => ({ name, planned: true, sets0: 3, sets: Array.from({ length: 3 }, (_, i) => ({ completed: i < done })), ...more });
  assert.deepEqual(CAL.planCounts([ex("Squat", 3), ex("Lunge", 0, { skipped: true, autoSkip: true })]), { sets: 3, done: 3 });
  assert.deepEqual(CAL.planCounts([ex("Squat", 3), ex("Lunge", 0, { skipped: true })]), { sets: 6, done: 3 });
  assert.deepEqual(CAL.planCounts([ex("Squat", 3), ex("Lunge", 0, { autoSkip: true })]), { sets: 6, done: 3 }, "the skip was undone: it is asked for again");
});

test("Finish with planned sets open says it will be saved as partly done, and lets the player keep going", () => {
  const ex = (done, open) => ({ name: "Row", planned: true, sets0: done + open, sets: [...Array(done).fill({ completed: true }), ...Array(open).fill({ completed: false })] });
  const x = WX.exitChoices({ exercises: [ex(3, 0), ex(1, 2)] }, "finish");
  assert.equal(x.partly, true); assert.equal(x.title, "Finish with sets left?");
  assert.match(x.text, /4 of 6 planned sets are logged/); assert.match(x.text, /partly done/);
  assert.deepEqual(x.choices.map(c => c.act), ["endWorkoutSave", "closeSheet", "endWorkoutDiscard"]);
  assert.equal(x.choices[0].label, "Save as partly done (4 of 6 sets)"); assert.equal(x.choices[1].label, "Keep going");
  assert.equal(WX.exitChoices({ exercises: [ex(3, 0), ex(1, 2)] }, "close").choices[1].act, "closeSheet", "no Close / Keep it for later option");
  assert.ok(!WX.exitChoices({ exercises: [ex(3, 0), ex(3, 0)] }, "finish").partly, "every set done: nothing to ask");
  assert.ok(!WX.exitChoices({ exercises: [ex(3, 0), { ...ex(0, 3), skipped: true }] }, "finish").partly, "a skipped exercise is a choice already made, not an open set");
});

test("the Program page reads a day as partly done from the same count", () => {
  const monday = new Date(2026, 11, 21).getTime();
  const t = { sessions: [{ ...ses("a", 8, 14, 9), dayIndex: 1 }] };
  assert.equal(PM.dayStatusThisWeek(t, monday, { label: "Upper A", weekday: "Tuesday", dayIndex: 1 }).status, "partly");
  assert.equal(PM.dayStatusThisWeek(t, monday, { label: "Lower A", weekday: "Monday", dayIndex: 0 }), null);
  assert.equal(PM.dayDoneThisWeek(t, monday, { label: "Upper A", weekday: "Tuesday", dayIndex: 1 }), true, "the older yes/no answer still says it was trained");
});

test("the screens show three states and the start loads only what is left", () => {
  const v = src("views-train.mjs");
  assert.match(v, /Partly done · \$\{st\.done\} of \$\{st\.planned\} sets/, "the workout page names the count");
  assert.match(v, /Finish the Rest · \$\{plural\(st\.left, "set"\)\}/, "the button says how much is left");
  assert.match(v, /CAL\.restOf\(built, earlier\)/, "a second start today is the rest of the workout");
  assert.match(v, /continues: stand\.rootId/); assert.match(v, /a\.continues \? \{ continues: a\.continues \}/);
  assert.match(v, /Saved as partly done\./, "the summary does not call it complete");
  assert.match(v, /WX\.exitChoices\(a, "finish"\)\.partly\) return openSheet\("endWorkout"/, "Finish asks before saving a workout with sets left");
  assert.match(src("views-programming.mjs"), /PM\.dayStatusThisWeek/);
  assert.match(src("app.mjs"), /Today is partly done/);
  assert.match(src("icons.mjs"), /\n {2}half: /, "the half disc is one of the app's own icons");
});

test("the plan count and the link to the workout it finished come back from the account, so another device reads the same", () => {
  const NOW = new Date(2026, 11, 22, 8).getTime();
  const meta = more => ({ clientRev: 1, updatedAt: new Date(NOW).toISOString(), programName: "Upper A", duration: 1800, ...more });
  const lift = [{ id: "web:bench", sets: [{ reps: 5, weight: 100, done: true }] }];
  const cloud = { port: { sessionsMeta: {
    "sess-aaaa-0001": meta({ plan: { sets: 14, done: 9 } }),
    "sess-bbbb-0002": meta({ plan: { sets: 5, done: 5 }, continues: "sess-aaaa-0001" }),
    "sess-cccc-0003": meta({ plan: { sets: -4, done: "x" }, continues: "<script>" }),
  } }, sessions: ["sess-aaaa-0001", "sess-bbbb-0002", "sess-cccc-0003"].map((id, i) => ({ id, name: "Upper A", started: NOW + i * 3600e3, finished: NOW + i * 3600e3 + 18e5, exercises: lift })) };
  const [a, b, c] = AS.mapLegacySessions(cloud);
  assert.deepEqual(a.plan, { sets: 14, done: 9 }); assert.equal(a.continues, undefined);
  assert.deepEqual(b.plan, { sets: 5, done: 5 }); assert.equal(b.continues, "sess-aaaa-0001");
  assert.equal(c.plan, undefined, "a count that makes no sense is dropped"); assert.equal(c.continues, undefined);
  assert.equal(CAL.workStatus([a]).status, "partly"); assert.equal(CAL.workStatus([a, b]).status, "done");
  const a2 = src("account-sync.mjs");
  assert.match(a2, /planOf\(s\.plan\) \? \{ plan: planOf\(s\.plan\) \}/, "saved to the account with the session");
  assert.match(a2, /\["dayIndex", "rollDay", "plan", "continues", "skipped", "xpEarned", "partialDraft"\]/, "a newer account copy keeps this device's link and draft");
});

test("saving as partly done refreshes untouched sets but keeps hand-edited loads, ratings and notes", () => {
  const live = [
    { name: "Back Squats", baseName: "Back Squats", key: "back_squats", tracking: "weighted", targetRir: 2, sets: [{ weight: 225, reps: 5, rir: 1, completed: true }, { weight: 235, reps: 6, rir: 2, completed: false }] },
    { name: "Overhead Press", baseName: "Overhead Press", key: "overhead_press", tracking: "weighted", targetRir: 3, note: "belt on", boxIn: 0, sets: [{ weight: 105, reps: 8, rir: 1, tweaked: true, completed: false }, { weight: 105, reps: 8, rir: 2, completed: false }] },
    { name: "Zone 2 Cardio (Bike)", key: "zone_2_bike", tracking: "timed", effort: 7, sets: [{ durationSecs: 1200, rpe: 6, rir: 4, completed: false }] },
    { name: "Skipped Curl", key: "curl", skipped: true, sets: [{ weight: 40, reps: 10, rir: 0, completed: false }] },
  ];
  const draft = CAL.snapshotPartialDraft(live);
  assert.equal(draft.exercises.length, 3, "skipped exercises excluded; started and untouched exercises saved");
  const rebuilt = [
    { name: "Back Squats", baseName: "Back Squats", key: "back_squats", tracking: "weighted", targetRir: 2, sets: [{ weight: 200, reps: 8, rir: 2, completed: false }] },
    { name: "Overhead Press", baseName: "Overhead Press", key: "overhead_press", tracking: "weighted", targetRir: 3, sets: [{ weight: 95, reps: 8, rir: 3, completed: false }] },
    { name: "Zone 2 Cardio (Bike)", key: "zone_2_bike", tracking: "timed", effort: 6, sets: [{ durationSecs: 900, rpe: 6, rir: 4, completed: false }] },
  ];
  assert.equal(CAL.applyPartialDraft(rebuilt, draft), 3);
  assert.deepEqual([rebuilt[0].sets[0].weight, rebuilt[0].sets[0].reps, rebuilt[0].sets[0].completed], [200, 8, false], "untouched sets re-prescribe fresh instead of restoring stale numbers");
  assert.equal(rebuilt[1].sets.length, 2, "extra uncompleted set kept");
  assert.deepEqual([rebuilt[1].sets[0].weight, rebuilt[1].sets[0].reps, rebuilt[1].sets[0].completed], [105, 8, false], "the hand-edited set keeps the player's numbers");
  assert.equal(rebuilt[1].sets[1].weight, 105, "the extra saved set is kept with its numbers");
  assert.equal(rebuilt[1].note, "belt on");
  assert.deepEqual([rebuilt[2].effort, rebuilt[2].sets[0].durationSecs, rebuilt[2].sets[0].rpe], [7, 900, 6], "ratings come back; the fresh duration stands");
  // Round-trip through account sync metadata (rpe, effort, note, partialDraft).
  const NOW = new Date(2026, 11, 26, 10).getTime();
  const cloud = { port: { sessionsMeta: {
    "sess-part-0001": { clientRev: 1, updatedAt: new Date(NOW).toISOString(), programName: "Upper A", duration: 1800,
      plan: { sets: 6, done: 1 }, partialDraft: draft,
      lifts: [{ n: "Back Squats", lo: 5, hi: 8, p: 2, rpe: [[0, 9]], eff: 8, note: "felt fast" }] },
  } }, sessions: [{ id: "sess-part-0001", name: "Upper A", started: NOW, finished: NOW + 18e5,
    exercises: [{ id: "web:squat:Back Squats", sets: [{ reps: 5, weight: 225, rir: 1, done: true }] }] }] };
  const [restored] = AS.mapLegacySessions(cloud);
  assert.equal(restored.exercises[0].sets[0].rpe, 9, "set RPE restored from sync");
  assert.equal(restored.exercises[0].effort, 8, "exercise effort restored from sync");
  assert.equal(restored.exercises[0].note, "felt fast", "exercise note restored from sync");
  assert.equal(restored.partialDraft.exercises.length, 3, "partialDraft restored from sync");
});

test("a set taken off mid-workout shrinks the plan: the workout can still finish", () => {
  const ex = (name, n) => ({ kind: "lift", name, planned: true, sets0: n, sets: Array.from({ length: n }, () => ({ completed: false })) });
  const curls = ex("Dumbbell Curls", 4), rows = ex("Barbell Rows", 4);
  CAL.dropPlannedSet(curls, 3); // headache: one set off
  assert.equal(curls.sets0, 3, "the plan is the sets left");
  for (const e of [curls, rows]) e.sets.forEach(s => { s.completed = true; });
  assert.deepEqual(CAL.planCounts([curls, rows]), { sets: 7, done: 7 });
  const s = { id: "w1", date: new Date().toISOString(), plan: CAL.planCounts([curls, rows]), exercises: [curls, rows] };
  assert.equal(CAL.workStatus([s]).status, CAL.STATUS.done);
  // undo still brings the set back: putBack restores the whole exercise, sets0 included (views-train.mjs)
  const gone = CAL.dropPlannedSet(rows, 0);
  assert.ok(gone && rows.sets0 === 3);
});
