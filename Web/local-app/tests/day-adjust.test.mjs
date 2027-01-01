// day-adjust.test.mjs — one adjustment for the day, sane rep counts, and a workout in progress that keeps up with the app.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// The workout tests here start a real workout through the same function the Start button calls, answer the check-in and
// reopen the workout, then read the sets a player would see.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
globalThis.location = { hostname: "localhost", pathname: "/", hash: "" };
globalThis.document = { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, documentElement: { dataset: {}, style: {} }, activeElement: null, hidden: false,
  createElement: () => ({ style: {}, click() {}, classList: { add() {}, remove() {} }, append() {}, setAttribute() {} }), body: { append() {}, classList: { add() {}, remove() {}, toggle() {} } } };
const core = await import("../core.mjs"), L = await import("../local-game.mjs");
const PM = await import("../program-model.mjs"), PG = await import("../program-generator.mjs"), CK = await import("../checkins.mjs");
const VT = await import("../views-train.mjs");
const { roundToLoadable } = await import("../smart-coach.mjs");
const { store, T, G, actions } = core;

const DAY = 864e5;
/** A fresh player with a generated program; `easy`/`brutal` rate the workout two days ago. */
function player(answers = {}, { last = null } = {}) {
  const p = L.addPlayer(store, { name: `Tester ${store.players.length + 1}` });
  store.currentPlayerId = p?.id || p;
  const t = T(); G().onboarded = true;
  t.profile = { sex: "male", age: 35, weight: 190 };
  PM.buildFromAnswers(t, PG.normalizeAnswers({ ...PG.defaultAnswers(), priorities: ["muscle"], equipment: "Full Gym", daysPerWeek: 4, trainingYears: 3, age: 35, sex: "male", ...answers }), Date.now());
  if (last) t.sessions.push({ id: `s-${last}`, date: new Date(Date.now() - 2 * DAY).toISOString(), programName: "x", exercises: [], checkin: { post: { effort: last } } });
  return t;
}
const start = t => { VT.startScheduled({ ...t.schedule[0], dayIndex: 0 }); return t.active; };
const liftsOf = a => a.exercises.filter(e => e.kind === "lift" && !e.skipped);
const shape = a => liftsOf(a).map(e => `${e.name}: ${e.sets.map(s => `${s.weight}x${s.reps}`).join(" ")} rir${e.targetRir}`);
const WIPED = { energy: 1, sleep: "lt5", sore: "none", stress: "high" }, FRESH = { energy: 5, sleep: "8+", sore: "none", stress: "low" };

test("the day's signals combine into one adjustment: asking for less always beats a push", () => {
  const easy = { id: "s", factor: 1.025, rirAdd: -1 }, brutal = { id: "s", factor: 0.95, rirAdd: 1 }, away = { days: 30, factor: 0.85, rirAdd: 1 };
  assert.equal(CK.dayAdjust({}), null);
  assert.equal(CK.dayAdjust({ pre: FRESH }), null, "a fresh check-in changes nothing");
  assert.deepEqual({ ...CK.dayAdjust({ feedback: easy }), advice: null }, { kind: "push", factor: 1.025, rirAdd: -1, mode: null, advice: null, reasons: ["easy"], setAside: null });
  const tired = CK.dayAdjust({ feedback: easy, pre: WIPED });
  assert.equal(tired.kind, "ease");
  assert.ok(tired.factor < 1 && tired.rirAdd >= 1);
  assert.equal(tired.setAside, "easy", "the push is set aside, not stacked");
  assert.deepEqual(tired.reasons, ["checkin"]);
  const both = CK.dayAdjust({ away, feedback: brutal });
  assert.equal(both.factor, 0.85, "the more cautious load");
  assert.equal(both.rirAdd, 1, "the larger reserve, not the sum");
  assert.deepEqual(both.reasons, ["away", "brutal"]);
  assert.equal(CK.dayAdjust({ away, feedback: easy }).setAside, "easy");
});

test("the note at the top is one line that says why and what was really changed", () => {
  const text = CK.dayAdjustText(CK.dayAdjust({ feedback: { factor: 1.025, rirAdd: -1 }, pre: WIPED }), { stepped: 2, trimmedSets: 3 });
  assert.match(text, /^Eased for today \(readiness \d+\/100\): 2 lifts one step lighter, a set off 3 lifts, more reps in reserve on every set\./);
  assert.match(text, /waits for a better day/);
  assert.doesNotMatch(text, /trimmed \d+%/, "no percentage the lifts do not show");
  assert.match(CK.dayAdjustText(CK.dayAdjust({ feedback: { factor: 1.025, rirAdd: -1 } }), { stepped: 1 }), /^Last one felt easy/);
  assert.equal(CK.dayAdjustText(null), "");
});

test("a push adds a rep only inside the lift's rep range; at the top the weight goes up instead", () => {
  const lift = reps => ({ name: "Leg Extensions", kind: "lift", implement: "machine", targetRepMin: 10, targetRepMax: 15, targetRir: 2, sets: [{ weight: 100, reps }, { weight: 100, reps }] });
  const opts = { ownedFor: () => null, unit: "lb", weightsUnit: "lb", roundFallback: roundToLoadable, rirFloor: 1 };
  const mid = [lift(12)], top = [lift(15)], over = [lift(25)];
  CK.strategicTrim(mid, { factor: 1.025, rirAdd: -1 }, opts);
  CK.strategicTrim(top, { factor: 1.025, rirAdd: -1 }, opts);
  CK.strategicTrim(over, { factor: 1.025, rirAdd: -1 }, opts);
  assert.deepEqual(mid[0].sets.map(s => s.reps), [13, 13]);
  assert.deepEqual(top[0].sets.map(s => [s.weight > 100, s.reps]), [[true, 15], [true, 15]], "at the top of the range the load steps up");
  assert.deepEqual(over[0].sets.map(s => s.reps), [25, 25], "reps already past the range are never pushed further");
});

test("barbell plates are not a weight limit: ticking them never caps a barbell lift at the bar", () => {
  const plates = { barbell: [2.5, 5, 10, 25, 35, 45] };
  const a = PG.normalizeAnswers({ ...PG.defaultAnswers(), priorities: ["muscle"], equipment: "Home Gym", trainingYears: 10, age: 35, sex: "male", weights: plates, weightsUnit: "lb" });
  assert.equal(PM.ownedList("barbell", a), null);
  assert.equal(PM.heaviestOwned("barbell", a), 0);
  assert.equal(PM.ownedList("plyoBox", { weights: { plyoBox: [12, 20] } }), null, "box heights are not loads either");
  assert.deepEqual(PM.ownedList("dumbbell", { equipment: "Home Gym", weights: { dumbbell: [10, 20] } }), [10, 20]);
  const p = PG.generateProgram(a), profile = { weight: 190, age: 35, sex: "male" };
  let barbell = 0;
  p.days.forEach((d, di) => {
    for (const it of PM.dayPlan(p, di, 1)) {
      if (it.kind !== "lift") continue;
      const imp = it.implement || PM.implementOf(it.baseName || it.name, p);
      const ex = { name: it.name, baseName: it.baseName || it.name, key: (it.baseName || it.name).toLowerCase(), kind: "lift", tracking: it.tracking || "weighted", implement: imp, targetRepMin: it.repMin, targetRepMax: it.repMax, targetSets: it.sets, targetRir: it.rir };
      const rx = PM.prescribeSets(ex, p, { week: 1, rir: 2 }, { sessions: [], profile, unit: "lb" });
      for (const s of rx.sets) assert.ok((s.reps || 0) <= PM.repCeiling(ex), `${it.name}: ${s.reps} reps is over the ceiling of ${PM.repCeiling(ex)}`);
      if (imp === "barbell" && /Squat|Deadlift|Bench Press/.test(it.name)) { barbell++; assert.ok(Math.max(...rx.sets.map(s => s.weight)) > 45, `${it.name} is loaded past the empty bar`); assert.ok(Math.max(...rx.sets.map(s => s.reps)) <= it.repMax, `${it.name} stays in its rep range`); }
    }
  });
  assert.ok(barbell >= 2, "the program has barbell lifts to check");
});

test("the rep ceiling: twice the top of the range, between 15 and 25; an outgrown weight says so", () => {
  assert.equal(PM.repCeiling({ targetRepMin: 3, targetRepMax: 5 }), 15);
  assert.equal(PM.repCeiling({ targetRepMin: 6, targetRepMax: 10 }), 20);
  assert.equal(PM.repCeiling({ targetRepMin: 12, targetRepMax: 20 }), 25);
  const rx = { sets: [{ weight: 120, reps: 8 }, { weight: 120, reps: 8 }] }, ex = { targetRepMin: 6, targetRepMax: 10, targetRir: 2 };
  assert.equal(PM.heaviestIsTooLight(rx, 120, "dumbbell", { equipment: "Home Gym", weights: { dumbbell: [10, 20, 30] }, weightsUnit: "lb" }, ex), true);
  assert.deepEqual(rx.sets.map(s => [s.weight, s.reps]), [[30, 20], [30, 20]], "the heaviest owned weight at the ceiling, never 30 reps");
  assert.match(rx.note, /outgrown/);
  const near = { sets: [{ weight: 35, reps: 8 }] };
  PM.heaviestIsTooLight(near, 35, "dumbbell", { equipment: "Home Gym", weights: { dumbbell: [10, 20, 30] }, weightsUnit: "lb" }, ex);
  assert.ok(near.sets[0].reps > 8 && near.sets[0].reps < 20, "a little too light: a few more reps");
  assert.doesNotMatch(near.note, /outgrown/);
});

test("a workout after an easy one starts with one note and a real step; a wiped check-in replaces it, never stacks on it", () => {
  const plain = shape(start(player()));
  const t = player({}, { last: "easy" }), a = start(t), pushed = shape(a);
  assert.match(a.dayNote, /^Last one felt easy/);
  assert.notDeepEqual(pushed, plain, "the push changed the lifts");
  for (const e of liftsOf(a)) for (const s of e.sets) assert.ok(s.reps <= Math.max(e.targetRepMax || 0, PM.repCeiling(e)), `${e.name}: ${s.reps} reps`);
  a.pre = { ...WIPED };
  const note = actions.applyDay();
  assert.match(note, /^Eased for today \(readiness \d+\/100\)/);
  assert.match(note, /waits for a better day/);
  assert.equal(a.dayNote, note);
  // Exactly what a wiped check-in alone gives: the push left nothing behind.
  const alone = player(), b = start(alone); b.pre = { ...WIPED }; actions.applyDay();
  assert.deepEqual(shape(a), shape(b));
  // Answering again changes nothing: the adjustment is made from the plan each time, not piled on.
  const once = shape(a); actions.applyDay(); actions.applyDay();
  assert.deepEqual(shape(a), once);
});

test("a workout left open keeps what the player did and gets today's numbers for the rest", () => {
  const t = player(), a = start(t), lifts = liftsOf(a), [done, typed, stale, added] = lifts;
  assert.ok(lifts.length >= 4);
  const fresh = stale.sets.map(s => [s.weight, s.reps]);
  done.sets[0].completed = true;
  typed.sets[0].weight = 33; typed.sets[0].tweaked = true;
  stale.sets.forEach(s => { s.weight = 45; s.reps = 31; }); // numbers written by older rules
  added.sets.push({ ...added.sets.at(-1) }); added.edited = true;
  const addedCount = added.sets.length;
  assert.equal(VT.refreshStaleDay(t), false, "nothing changed since it was started: nothing is touched");
  assert.equal(stale.sets[0].reps, 31);
  delete a.rx; // started under older rules
  assert.equal(VT.refreshStaleDay(t), true);
  assert.deepEqual(stale.sets.map(s => [s.weight, s.reps]), fresh, "the untouched lift is prescribed again");
  assert.equal(done.sets[0].completed, true);
  assert.equal(typed.sets[0].weight, 33, "a typed weight stays");
  assert.equal(added.sets.length, addedCount, "a set the player added stays");
  assert.equal(VT.refreshStaleDay(t), false, "once is enough");
  // A rebuilt program makes the workout stale too.
  stale.sets.forEach(s => { s.reps = 31; });
  PM.buildFromAnswers(t, t.programming, Date.now() + 1000, { continueMeso: true });
  assert.equal(VT.refreshStaleDay(t), true);
  assert.ok(stale.sets.every(s => s.reps < 31));
});

test("dumbbell work and ramp-up sets only use weights the player owns, eased or not", () => {
  const owned = [10, 20, 30, 40];
  for (const pre of [null, WIPED]) {
    const t = player({ equipment: "Home Gym", weights: { dumbbell: owned }, weightsUnit: "lb" });
    let seen = 0;
    t.customProgram.days.forEach((d, di) => {
      if (d.kind !== "strength") return;
      t.active = null;
      VT.startScheduled({ ...t.schedule.find(w => w.dayIndex === di), dayIndex: di });
      const a = t.active;
      if (pre) { a.pre = { ...pre }; actions.applyDay(); }
      for (const e of a.exercises) {
        if (e.skipped || (e.implement || PM.implementOf(e.rampFor || e.baseName || e.name, t.customProgram)) !== "dumbbell") continue;
        for (const s of e.sets) if (s.weight > 0) { seen++; assert.ok(owned.includes(s.weight), `${e.name}: ${s.weight} lb is not a dumbbell they own`); }
      }
    });
    assert.ok(seen >= 4, `the week has dumbbell sets to check (${seen})`);
  }
});

test("typing a ramp-up weight changes only that set; typing a working weight still carries to later sets", () => {
  const t = player(), a = start(t);
  const ramp = { id: "r1", name: "Warm-up: Ramp-up Sets for Front Squat", kind: "warmup", ramp: true, rampFor: "Front Squat", tracking: "weighted", implement: "barbell", targetRir: 5,
    sets: [{ reps: 5, weight: 45, rir: 5, completed: false }, { reps: 3, weight: 95, rir: 5, completed: false }, { reps: 1, weight: 135, rir: 5, completed: false }] };
  const lift = { id: "l1", name: "Front Squat", baseName: "Front Squat", kind: "lift", tracking: "weighted", implement: "barbell", targetRepMin: 3, targetRepMax: 5, targetRir: 2, targetSets: 3,
    sets: [{ reps: 5, weight: 185, rir: 2, completed: false }, { reps: 5, weight: 185, rir: 2, completed: false }, { reps: 5, weight: 185, rir: 2, completed: false }] };
  a.exercises.unshift(lift); a.exercises.unshift(ramp);
  globalThis.__changes.setWeight({ dataset: { ei: "0", si: "0" }, value: "135" });
  assert.deepEqual(a.exercises[0].sets.map(s => s.weight), [135, 95, 135], "each ramp step keeps its own weight");
  globalThis.__changes.setWeight({ dataset: { ei: "1", si: "0" }, value: "190" });
  assert.deepEqual(a.exercises[1].sets.map(s => s.weight), [190, 190, 190], "working sets still follow one edit");
});

test("an early deload reads what the player did, not only what they said", () => {
  const at = n => new Date(Date.now() - n * DAY).toISOString();
  const lift = reps => ({ name: "Back Squats", kind: "lift", targetRepMin: 6, targetRepMax: 10, sets: reps.map(r => ({ reps: r, weight: 200, completed: true })) });
  const bad = n => ({ id: `b${n}`, date: at(n), dayIndex: 0, exercises: [lift([4, 3, 3]), lift([6, 4, 4])] }), fine = n => ({ id: `f${n}`, date: at(n), dayIndex: 0, exercises: [lift([8, 7, 6]), lift([7, 6, 6])] });
  assert.equal(CK.shortfall(bad(1)), 5 / 6);
  assert.equal(CK.shortfall(fine(1)), 0);
  assert.equal(CK.shortfall({ exercises: [lift([3])] }), null, "one set is too little to judge");
  assert.equal(CK.deloadDue([bad(1), bad(3), bad(5)]), "missed", "three workouts short of the reps, no check-in needed");
  assert.equal(CK.deloadDue([bad(1), fine(3), bad(5)]), null, "a good workout in between breaks the run");
  assert.equal(CK.deloadDue([bad(1), bad(3), bad(5)], Date.now() - 2 * DAY), null, "workouts before the last deload do not count again");
  assert.equal(CK.deloadDue([bad(1), bad(3), { ...bad(5), deload: true }]), null, "a deload week's light work is not a failure");
  assert.match(CK.deloadWhy("missed"), /fell short of the planned reps/);
  // The saved program moves to its deload week on its own.
  const t = player();
  t.sessions.push(bad(5), bad(3), bad(1));
  assert.equal(PM.mesoPosition(t)?.deload, false);
  assert.equal(PM.maybeAutoDeload(t), "auto");
  assert.equal(PM.mesoPosition(t)?.deload, true);
  assert.equal(t.autoDeloadWhy, "missed");
});

test("a reload lands on the card the player was working on", () => {
  const t = player(), a = start(t), lifts = liftsOf(a), second = lifts[1], ei = a.exercises.indexOf(second);
  assert.equal(VT.workAtOf(a), null, "nothing ticked yet");
  second.sets[0].completed = true;
  core.ui.workAt = null; // what a page reload leaves
  assert.equal(VT.workAtOf(a).ei, ei, "the last card with a ticked set");
  a.workAtId = lifts[2].id;
  assert.equal(VT.workAtOf(a).ei, a.exercises.indexOf(lifts[2]), "the saved card wins");
  assert.equal(VT.resumeIndex(a.exercises, VT.workAtOf(a), a.startedAt), a.exercises.indexOf(lifts[2]));
});
