// rest-timer.test.mjs — which exercises get a rest timer, how long, and that the two kinds of rest sound different.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as RT from "../rest-timer.mjs";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as GL from "../goals.mjs";
import { readFileSync } from "node:fs";

const ex = (name, kind, sets, more = {}) => ({ name, kind, sets: Array.from({ length: sets }, () => ({ completed: false })), ...more });
const tick = (e, n = 1) => { let k = 0; for (const s of e.sets) if (!s.completed && k < n) { s.completed = true; k++; } };
const S = { restSeconds: 90, exerciseRestSeconds: 60 };

test("warm-ups, stretches, cardio and walks never need a rest timer; lifts, power and skills do", () => {
  for (const kind of ["warmup", "mobility", "cardio", "walk", "intervals"]) assert.equal(RT.needsNoRest({ name: "x", kind }), true, kind);
  for (const kind of ["lift", "power", "stability", "metcon"]) assert.equal(RT.needsNoRest({ name: "Barbell Back Squats", kind }), false, kind);
  assert.equal(RT.needsNoRest({ name: "Treadmill Run", kind: null, category: "cardio" }), true, "a library cardio move you add yourself");
  assert.equal(RT.needsNoRest({ name: "Hamstring Stretch", kind: null, category: "stretching" }), true);
  assert.equal(RT.needsNoRest({ name: "Warm-up: Leg Swings (10 each leg)" }), true);
  assert.equal(RT.needsNoRest({ name: "Easy Cool-down" }), true);
  assert.equal(RT.needsNoRest({ name: "Bench Press", kind: null, category: "strength" }), false);
  assert.equal(RT.needsNoRest(null), false);
});

test("seconds between sets: the player's choice, then the program's number (0 counts), then the type, then the default", () => {
  assert.equal(RT.setRestSecs({ name: "Squat", kind: "lift", restSec: 180 }, 90), 180);
  assert.equal(RT.setRestSecs({ name: "Squat", kind: "lift", restSec: 180, restOverride: 45 }, 90), 45, "the player's choice wins");
  assert.equal(RT.setRestSecs({ name: "Squat", kind: "lift", restSec: 180, restOverride: 0 }, 90), 0, "Off");
  assert.equal(RT.setRestSecs({ name: "Warm-up: Hip Hinge Drill", kind: "warmup" }, 90), 0, "was 90 s before this fix");
  assert.equal(RT.setRestSecs({ name: "Cat-Cow", kind: "mobility" }, 90), 0);
  assert.equal(RT.setRestSecs({ name: "Zone 2 Cardio", kind: "cardio" }, 90), 0);
  assert.equal(RT.setRestSecs({ name: "Skill: Box Pistol Squats", kind: "power" }, 90), 60);
  assert.equal(RT.setRestSecs({ name: "Dead Bug", kind: "stability" }, 90), 30);
  assert.equal(RT.setRestSecs({ name: "Kettlebell Swings (explosive)", kind: "power" }, 90), 90, "power work uses the default");
  assert.equal(RT.setRestSecs({ name: "Something I added", kind: null }, 75), 75);
  assert.equal(RT.setRestSecs({ name: "x", kind: "lift", restOverride: 99999 }, 90), 900, "capped at 15 minutes");
  assert.equal(RT.setRestSecs({ name: "Something", kind: null }, undefined), 90);
});

test("supersets: no rest after the first exercise of a pair, rest after the second; giant sets share a label", () => {
  const list = [ex("Bench", "lift", 2, { superset: true, restSec: 60 }), ex("Row", "lift", 2, { superset: true, restSec: 60 }), ex("Curl", "lift", 2, { restSec: 75 })];
  assert.deepEqual(RT.supersetGroup(list, 0), [0, 1]); assert.deepEqual(RT.supersetGroup(list, 2), [2]);
  tick(list[0]);
  assert.deepEqual(RT.afterSet(list, 0, S), { kind: "superset", next: "Row", nextIndex: 1 }, "straight to the partner");
  tick(list[1]);
  let d = RT.afterSet(list, 1, S);
  assert.equal(d.kind, "set"); assert.equal(d.secs, 60); assert.equal(d.setNo, 2); assert.equal(d.setTotal, 2, "rest after the pair, before set 2");
  tick(list[0]);
  assert.equal(RT.afterSet(list, 0, S).kind, "superset");
  tick(list[1]);
  d = RT.afterSet(list, 1, S);
  assert.equal(d.kind, "exercise"); assert.equal(d.next, "Curl");
  // two pairs in a row (true, true, true, true) pair up in order
  const four = ["A", "B", "C", "D"].map(n => ex(n, "lift", 1, { superset: true }));
  assert.deepEqual(RT.supersetGroup(four, 1), [0, 1]); assert.deepEqual(RT.supersetGroup(four, 2), [2, 3]);
  // a giant set shares a label
  const giant = ["A", "B", "C"].map(n => ex(n, "lift", 2, { superset: "g1" }));
  tick(giant[0]); assert.equal(RT.afterSet(giant, 0, S).next, "B");
  tick(giant[1]); assert.equal(RT.afterSet(giant, 1, S).next, "C");
  tick(giant[2]); assert.equal(RT.afterSet(giant, 2, S).kind, "set");
});

test("break between exercises: the setting, or half the finished rest if longer, never over 2 minutes; none for easy work or when off", () => {
  const squat = ex("Squat", "lift", 3, { restSec: 180 }), curl = ex("Curl", "lift", 3, { restSec: 75 }), bench = ex("Bench", "lift", 3, { restSec: 120 });
  assert.equal(RT.breakSecs(squat, bench, S), 90, "heavy: half of 180");
  assert.equal(RT.breakSecs(bench, curl, S), 60, "half of 120 is not above the 60 s setting");
  assert.equal(RT.breakSecs(curl, bench, S), 60);
  assert.equal(RT.breakSecs(squat, bench, { ...S, exerciseRestSeconds: 100 }), 100);
  assert.equal(RT.breakSecs(ex("x", "lift", 1, { restSec: 900 }), bench, S), 120, "capped");
  assert.equal(RT.breakSecs(squat, bench, { ...S, exerciseRestSeconds: 0 }), 0, "the setting is off");
  assert.equal(RT.breakSecs(ex("Warm-up: x", "warmup", 1), bench, S), 0, "after a warm-up drill");
  assert.equal(RT.breakSecs(squat, ex("Cat-Cow", "mobility", 2), S), 0, "into a stretch");
  assert.equal(RT.breakSecs(squat, ex("Easy Cool-down", "cardio", 1), S), 0, "into a cool-down");
  assert.equal(RT.breakSecs({ ...squat, restOverride: 0 }, bench, S), 0, "timer turned off for the finished exercise");
  assert.ok(RT.breakSecs(squat, ex("Tabata: Pushups", "metcon", 8), S) > 0, "into a hard finisher");
});

test("after a set: nothing for warm-ups, a set rest mid-exercise, a break after the last set, nothing at the end", () => {
  const list = [ex("Warm-up: Leg Swings", "warmup", 1), ex("Warm-up: Ramp-up Sets for Squat", "warmup", 1), ex("Squat", "lift", 3, { restSec: 180 }), ex("Curl", "lift", 2, { restSec: 75 }), ex("Cat-Cow", "mobility", 2)];
  tick(list[0]); assert.equal(RT.afterSet(list, 0, S).kind, "none", "a warm-up drill");
  tick(list[1]); assert.equal(RT.afterSet(list, 1, S).kind, "none", "the last warm-up, into the first lift");
  tick(list[2]); let d = RT.afterSet(list, 2, S);
  assert.deepEqual([d.kind, d.secs, d.setNo, d.setTotal], ["set", 180, 2, 3]);
  tick(list[2]); tick(list[2]); d = RT.afterSet(list, 2, S);
  assert.deepEqual([d.kind, d.secs, d.next], ["exercise", 90, "Curl"]);
  tick(list[3]); assert.equal(RT.afterSet(list, 3, S).kind, "set");
  tick(list[3]); assert.equal(RT.afterSet(list, 3, S).kind, "none", "into a stretch: no break");
  tick(list[4]); tick(list[4]); assert.equal(RT.afterSet(list, 4, S).kind, "none", "the last exercise: the workout is over");
  // the last working lift of a day with nothing after it
  const solo = [ex("Squat", "lift", 1, { restSec: 120 })]; tick(solo[0]); assert.equal(RT.afterSet(solo, 0, S).kind, "none");
  // skipped or finished exercises are not "next"; an earlier unfinished one is
  const out = [ex("A", "lift", 1), ex("B", "lift", 1, { skipped: true }), ex("C", "lift", 1)];
  assert.equal(RT.nextOpen(out, 0), 2, "skips the skipped one");
  tick(out[2]); assert.equal(RT.afterSet(out, 2, S).next, "A");
  // a folded-away (closed) card with sets left still counts: collapsing is not finishing
  const folded = [ex("A", "lift", 1, { closed: true }), ex("B", "lift", 1)];
  tick(folded[1]); assert.equal(RT.afterSet(folded, 1, S).next, "A");
});

test("the two rests end differently: 3-2-1 ding-ding-dong versus three rising beeps and a longer buzz", () => {
  const a = RT.alertFor("set"), b = RT.alertFor("exercise");
  assert.equal(a.tones.length, 3); assert.equal(b.tones.length, 3);
  assert.ok(a.tones[0].hz === a.tones[1].hz && a.tones[2].hz < a.tones[1].hz && a.tones[2].len > a.tones[0].len, "ding-ding-dong");
  assert.ok(b.tones[0].hz < b.tones[1].hz && b.tones[1].hz < b.tones[2].hz, "rising");
  assert.ok(Array.isArray(a.vibrate) && Array.isArray(b.vibrate) && b.vibrate.reduce((x, y) => x + y, 0) > a.vibrate.reduce((x, y) => x + y, 0));
  assert.notDeepEqual(a, b);
  assert.deepEqual(RT.alertFor("nonsense"), a, "unknown kinds fall back to the set ding-ding-dong");
  const l1 = RT.labelFor({ kind: "set", setNo: 2, setTotal: 3 }), l2 = RT.labelFor({ kind: "exercise", next: "Curl" });
  assert.equal(l1.running, "Rest before set 2 of 3"); assert.equal(l1.over, "Rest over: set 2 of 3");
  assert.equal(l2.running, "Next exercise: Curl"); assert.equal(l2.over, "Next up: Curl");
});

test("real programs: no timer after any warm-up, stretch, cardio or walk set; every lift gets rests between its sets and a break after", () => {
  let checked = 0;
  for (const [goal, level, days] of [["general-strength", "beginner", 4], ["crossfit", "beginner", 5], ["marathon", "intermediate", 5], ["general-strength", "advanced", 3]]) {
    const p = PG.generateProgram(GL.applyGoalToAnswers({ daysPerWeek: days, sessionsPerDay: 1, equipment: "Full Gym" }, { id: goal, level }));
    for (let di = 0; di < p.days.length; di++) {
      const list = PM.dayPlan(p, di, 1).map(x => ex(x.name, x.kind, Math.max(1, x.sets || 1), { restSec: x.restSec ?? undefined, superset: x.superset || undefined }));
      list.forEach((e, i) => {
        for (let n = 0; n < e.sets.length; n++) {
          e.sets[n].completed = true;
          const d = RT.afterSet(list, i, S);
          checked++;
          if (RT.needsNoRest(e)) assert.equal(d.kind === "set" || d.kind === "exercise", false, `${goal}/${di}: ${e.name} (${e.kind}) set ${n + 1} must not start a timer, got ${d.kind}`);
          if (e.kind === "lift" && !e.superset && n < e.sets.length - 1) assert.equal(d.kind, "set", `${e.name} set ${n + 1}`);
          if (n === e.sets.length - 1 && i === list.length - 1) assert.equal(d.kind, "none", "no timer after the last set of the workout");
        }
      });
    }
  }
  assert.ok(checked > 300, `checked ${checked} sets`);
});

test("when a tick starts no timer, the reason is named and the pop-up explains it", () => {
  const warm = [ex("Warm-up: Leg Swings", "warmup", 1), ex("Warm-up: Hip Hinge", "warmup", 1)];
  tick(warm[0]);
  let d = RT.afterSet(warm, 0, S);
  assert.deepEqual([d.kind, d.reason, d.next], ["none", "noRest", "Warm-up: Hip Hinge"]);
  assert.equal(RT.noteFor(d), "✓ Done. No rest needed. Next: Warm-up: Hip Hinge.");
  // a stretch mid-exercise: easy, no next named
  const stretch = [ex("Cat-Cow", "mobility", 2), ex("Hip Flexor Stretch", "mobility", 2)];
  tick(stretch[0]); d = RT.afterSet(stretch, 0, S);
  assert.deepEqual([d.kind, d.reason], ["none", "noRest"]); assert.equal(RT.noteFor(d), "✓ Done. No rest needed.");
  // the last working set with only a stretch after it
  const day = [ex("Squat", "lift", 1, { restSec: 120 }), ex("Cat-Cow", "mobility", 2)];
  tick(day[0]); d = RT.afterSet(day, 0, S);
  assert.deepEqual([d.kind, d.reason, d.next], ["none", "easyNext", "Cat-Cow"]);
  assert.equal(RT.noteFor(d), "✓ Exercise done. Next: Cat-Cow. No rest needed.");
  // the very last exercise
  const last = [ex("Squat", "lift", 1)]; tick(last[0]); d = RT.afterSet(last, 0, S);
  assert.deepEqual([d.kind, d.reason], ["none", "last"]); assert.match(RT.noteFor(d), /Last exercise done\. Tap Finish/);
  // turned off by the player, and the between-exercises setting at 0
  const off = [ex("Squat", "lift", 2, { restOverride: 0 }), ex("Curl", "lift", 2)]; tick(off[0]);
  assert.equal(RT.afterSet(off, 0, S).reason, "timerOff"); assert.match(RT.noteFor(RT.afterSet(off, 0, S)), /Rest timer is off here/);
  const two = [ex("Squat", "lift", 1, { restSec: 120 }), ex("Curl", "lift", 2)]; tick(two[0]);
  d = RT.afterSet(two, 0, { ...S, exerciseRestSeconds: 0 }); assert.deepEqual([d.reason, d.next], ["breakOff", "Curl"]);
  assert.equal(RT.noteFor({ reason: "noRest", next: "Warm-up: Knee-to-Wall Ankle Rocks (10 each side)" }), "✓ Done. No rest needed. Next: Warm-up: Knee-to-Wall Ankle Rocks.", "the \"(10 each side)\" tail is dropped");
  assert.equal(RT.noteFor({ kind: "set" }), "", "a running timer needs no pop-up");
  assert.equal(RT.noteFor(undefined), "");
});

// ---------- where the page goes after a tick ----------
const part = (done, total, more = {}) => ({ name: "Lift", sets: Array.from({ length: total }, (_, i) => ({ completed: i < done })), ...more });
test("ticking a set lower down never sends the page up to an exercise left undone", () => {
  // The first exercise was never started; the player is working on the third.
  const list = [part(0, 3), part(3, 3), part(1, 3), part(0, 3)];
  assert.equal(RT.nextStop(list, 2), 2, "sets left here: stay here");
  list[2] = part(3, 3);
  assert.equal(RT.nextStop(list, 2), 3, "this one done: the next one down");
  list[3] = part(3, 3);
  assert.equal(RT.nextStop(list, 3), null, "nothing left below: stay put, even with the first exercise undone");
  assert.equal(RT.nextOpen(list, 3), 0, "the rest timer still names it as what is left");
});
test("skipped exercises and circuits are passed over on the way down", () => {
  const list = [part(3, 3), part(0, 3, { skipped: true }), part(0, 1, { kind: "metcon" }), part(0, 3)];
  assert.equal(RT.nextStop(list, 0), 3);
});
test("a superset still goes to its partner, and back to its first exercise for the next round", () => {
  const list = [part(0, 3), part(1, 3, { superset: true }), part(0, 3, { superset: true }), part(0, 3)];
  assert.equal(RT.nextStop(list, 1), 2, "to the partner");
  list[2] = part(1, 3, { superset: true });
  assert.equal(RT.nextStop(list, 2), 1, "back to the first of the pair");
  list[1] = part(3, 3, { superset: true }); list[2] = part(3, 3, { superset: true });
  assert.equal(RT.nextStop(list, 2), 3, "pair done: the next exercise down, not the undone one above");
});

test("rest is program-set: no seconds anywhere in settings or the exercise menu", () => {
  const src = ["../app.mjs", "../views-train.mjs"].map(f => readFileSync(new URL(f, import.meta.url), "utf8")).join("\n");
  assert.ok(!src.includes('name="restSeconds"'), "no Rest between sets input");
  assert.ok(!src.includes('name="exerciseRestSeconds"'), "no Rest between exercises input");
  assert.ok(!src.includes("exRest"), "no per-exercise rest override picker");
  assert.ok(!src.includes("restField"), "no rest menu field");
});
