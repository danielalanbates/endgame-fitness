// today-card.test.mjs — Home's Today card (GUI idea 1, 8.15.0): what today is, and one button for it.
// Until 8.15.0 Home had no way to start today's workout; it took three taps through Train.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { todayModel, todayCardHtml } from "../today-card.mjs";

const src = f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const MON = new Date(2026, 11, 28, 9, 0); // a Monday
const TUE = new Date(2026, 11, 29, 9, 0);
const upper = { dayIndex: 0, workoutType: "Upper A", dayOfWeek: "Monday", estimatedDuration: 52,
  exercises: ["Warm-up: Arm Circles 1x10", "Bench Press 3x5", "Barbell Rows 3x8", "Overhead Press 3x8", "Chin-ups 3x6", "Face Pulls 2x15"] };
const base = () => ({ scheduleMode: "weekly", schedule: [upper, { dayIndex: 1, workoutType: "Lower A", dayOfWeek: "Wednesday", exercises: ["Back Squat 3x5"] }], sessions: [] });
const draw = (m, now = MON) => todayCardHtml(m, { now });

test("a training day names the workout, its first three exercises (no warm-up) and one Start button", () => {
  const m = todayModel(base(), { now: MON });
  assert.equal(m.kind, "workout");
  assert.equal(m.name, "Upper A");
  assert.equal(m.count, 5, "the warm-up drill is not counted");
  assert.deepEqual(m.first.map(x => x.name), ["Bench Press", "Barbell Rows", "Overhead Press"]);
  assert.equal(m.more, 2);
  const h = draw(m);
  assert.match(h, /data-act="startToday">Start Workout<\/button>/);
  assert.match(h, /\+ 2 more exercises/);
  assert.match(h, /~52 min/);
  assert.doesNotMatch(h, /Arm Circles/);
});

test("an off day is a rest day with the easy walk", () => {
  const m = todayModel(base(), { now: TUE });
  assert.equal(m.kind, "rest");
  assert.match(draw(m, TUE), /data-act="startSteps"/);
});

test("today's workout done: the card says so and offers the week instead of Start", () => {
  const t = base();
  t.sessions.push({ id: "s1", date: MON.toISOString(), programName: "Upper A", dayIndex: 0, exercises: [{ name: "Bench Press", sets: [{ reps: 5, weight: 135, completed: true }] }] });
  const m = todayModel(t, { now: MON });
  assert.equal(m.kind, "done");
  const h = draw(m);
  assert.doesNotMatch(h, /startToday/);
  assert.match(h, /See Your Week/);
});

test("a workout in progress: Resume, End and a progress bar", () => {
  const t = base();
  t.active = { name: "Upper A", exercises: [{ sets: [{ completed: true }, { completed: false }] }, { sets: [{ completed: false }] }] };
  const m = todayModel(t, { now: MON });
  assert.deepEqual([m.kind, m.done, m.planned], ["active", 1, 3]);
  const h = draw(m);
  assert.match(h, /data-act="endWorkoutAsk">End<\/button><button class="btn primary" data-act="resumeWorkout">Resume/);
  assert.match(h, /role="progressbar"[^>]*aria-valuenow="1"/);
});

test("no program yet: no card", () => {
  assert.equal(todayModel({ schedule: [], sessions: [] }, { now: MON }).kind, "none");
  assert.equal(draw({ kind: "none" }), "");
});

test("names from the program are escaped", () => {
  const t = base(); t.schedule[0] = { ...upper, workoutType: "<b>Upper</b>" };
  assert.doesNotMatch(draw(todayModel(t, { now: MON })), /<b>Upper<\/b>/);
});

test("Home draws the card first, and the Workouts page puts the day before Log a Manual Workout (GUI ideas 1 and 11)", () => {
  assert.match(src("app.mjs"), /todayCardHtml\(todayModel\(t, \{ plan: w => plansFor\(t, w\) \}\)/);
  const v = src("views-train.mjs"), wk = v.slice(v.indexOf("export function workoutsView()"), v.indexOf("/** What setup.mjs needs"));
  assert.ok(wk.indexOf("wk-sched-card") < wk.indexOf('data-act="startEmpty"'), "the day's card comes before the manual log button");
  assert.doesNotMatch(wk, /Mesocycle week \$\{pos\.week\} of/, "the week and RIR are said once, in the day header");
});

test("the live workout has a progress bar and custom icons, not text glyphs (GUI ideas 16 and 18)", () => {
  const v = src("views-train.mjs");
  assert.match(v, /class="wk-progress" role="progressbar"/);
  for (const g of ["▾", "▲", "▼", ">×<", 'menu">⋯<', "↔ "]) assert.ok(!v.includes(g), `no ${g} glyph left in the workout`);
});

test("delete a set, remove or skip an exercise: each can be undone (GUI idea 21)", () => {
  const v = src("views-train.mjs");
  for (const act of ["deleteSet", "removeEx", "skipEx"]) {
    const at = v.indexOf(`\n  ${act}(el) {`); assert.ok(at > 0, act);
    assert.match(v.slice(at, at + 600), /noteUndo\(/, `${act} offers Undo`);
  }
  assert.match(src("core.mjs"), /actions\.undoLast = /);
});

test("the PIN box hides until Lock with a PIN is ticked (GUI idea 41)", () => {
  assert.match(src("app.mjs"), /<label class="field pin-new">/);
  assert.match(src("style.css"), /\.toggle:has\(input\[name="usePin"\]:not\(:checked\)\) \+ \.pin-new \{ display: none; \}/);
});

const WED = new Date(2026, 11, 30, 9, 0); // a Wednesday
const started = () => ({ ...base(), cycleStartDay: new Date(2026, 11, 21).getTime() }); // program running since Dec 21

test("missed yesterday: a rest day names the missed workout with Do-it-today and Leave-skipped", () => {
  const m = todayModel(started(), { now: TUE }); // Tuesday rest; Monday Upper A has nothing logged
  assert.equal(m.kind, "rest");
  assert.deepEqual(m.missed, { name: "Upper A" });
  const h = draw(m, TUE);
  assert.match(h, /Yesterday's Upper A was missed/);
  assert.match(h, /data-act="missDoToday">Do it today<\//);
  assert.match(h, /data-act="missSkipIt">Leave skipped<\//);
});

test("missed yesterday: nothing logged Monday is still a plain workout card on Wednesday", () => {
  const t = started(); // Monday missed, but the card only replans yesterday (Tuesday was an off day)
  const m = todayModel(t, { now: WED });
  assert.equal(m.kind, "workout");
  assert.equal(m.missed, undefined);
});

test("a skipped yesterday is acknowledged, not nagged", () => {
  const t = started();
  t.workoutSkips = [{ at: new Date(2026, 11, 28, 9).getTime(), label: "Upper A", reason: "busy", effects: [] }];
  const m = todayModel(t, { now: TUE });
  assert.equal(m.missed, undefined);
  assert.doesNotMatch(draw(m, TUE), /was missed/);
});

test("planned time off is never a missed yesterday", () => {
  const t = started();
  t.timeOff = [{ from: new Date(2026, 11, 28).toISOString(), to: new Date(2026, 11, 28, 23, 59).getTime() }];
  const m = todayModel(t, { now: TUE });
  assert.equal(m.missed, undefined);
});

test("days-on/off cycles never nag: the cycle simply waits", () => {
  const t = started(); t.scheduleMode = "rolling";
  const m = todayModel(t, { now: TUE });
  assert.equal(m.missed, undefined);
});
