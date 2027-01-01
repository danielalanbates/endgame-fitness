// finish-flow.test.mjs — skipping everything left then pressing Finish ends the workout: Home stops asking to finish it.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";

globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
globalThis.location = { hostname: "localhost", pathname: "/", hash: "" };
globalThis.document = { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, documentElement: { dataset: {}, style: {} }, activeElement: null, hidden: false,
  createElement: () => ({ style: {}, click() {}, classList: { add() {}, remove() {} }, append() {}, setAttribute() {} }), body: { append() {}, classList: { add() {}, remove() {}, toggle() {} } } };
const core = await import("../core.mjs"), L = await import("../local-game.mjs");
const PM = await import("../program-model.mjs"), PG = await import("../program-generator.mjs");
const VT = await import("../views-train.mjs");
const TM = await import("../today-card.mjs");
const PT = await import("../plan-text.mjs");
const { store, T, G, actions, ui } = core;

function player() {
  const p = L.addPlayer(store, { name: `Finisher ${store.players.length + 1}` });
  store.currentPlayerId = p?.id || p;
  const t = T(); G().onboarded = true;
  t.profile = { sex: "male", age: 35, weight: 190 };
  // Whatever weekday the suite runs on, today is a training day: the finish flow is what is tested, not the schedule.
  const dayName = new Date().toLocaleDateString("en-US", { weekday: "long" });
  const daysPerWeek = [2, 3, 4, 5, 6, 7].find(n => PG.SPREAD[n].includes(dayName)) ?? 7;
  PM.buildFromAnswers(t, PG.normalizeAnswers({ ...PG.defaultAnswers(), priorities: ["muscle"], equipment: "Full Gym", daysPerWeek, trainingYears: 3, age: 35, sex: "male" }), Date.now());
  ui.sheet = null;
  return t;
}
/** Skip every set still open, the way the Skip Exercise button does untouched exercises. */
function skipAll(a) {
  for (const e of a.exercises) {
    if (e.sets.some(s => s.completed)) e.sets = e.sets.filter(s => s.completed);
    else { e.skipped = true; e.skipReason = "tired"; }
    e.closed = true;
  }
}

test("skip everything left, press Finish, close the questions: the workout is saved, Home moves on", () => {
  const t = player();
  const w = PT.todaysWorkout(t, new Date());
  assert.ok(w, "today is a training day");
  VT.startScheduled(w);
  const a = t.active;
  assert.ok(a, "a workout is in progress");
  const lift = a.exercises.find(e => e.kind === "lift" && (e.sets || []).length);
  assert.ok(lift, "there is a lift to log");
  lift.sets[0].completed = true; // something done earlier, the rest skipped
  skipAll(a);
  actions.finishWorkout(); // nothing left open: straight to the after-workout questions
  assert.equal(ui.sheet?.name, "postCheck");
  actions.ckPostBack(); // the x: nothing is left open, so it finishes instead of stranding the workout
  assert.equal(t.active, null, "no workout in progress anymore");
  const saved = t.sessions.at(-1);
  assert.equal(saved?.completed, true, "the session is saved as finished");
  const kind = TM.todayModel(t, { now: new Date() }).kind;
  assert.ok(kind === "partly" || kind === "done", `Home shows a finished state, not an in-progress one (got ${kind})`);
});

test("closing the after-workout questions with sets still open goes back to the workout", () => {
  const t = player();
  const w = PT.todaysWorkout(t, new Date());
  assert.ok(w, "today is a training day");
  VT.startScheduled(w);
  assert.ok(t.active, "a workout is in progress");
  ui.sheet = { name: "postCheck", d: {} };
  actions.ckPostBack();
  assert.ok(t.active, "the workout is still in progress");
  assert.equal(ui.sheet, null);
});

test("a game-rules PR with no e1rm record still earns the finish fanfare", async () => {
  const PGX = await import("../progress.mjs"), R = await import("../game-rules.mjs");
  // Last week: bench 100x5. Today: bench 100x13. Estimated-max tables stop past 12 reps,
  // so progress.mjs stays silent — but the game rules count the new rep count that beats
  // the best estimated max, and the Session Complete sheet says so. The ding must follow.
  const at = i => new Date(Date.now() - i * 864e5).toISOString();
  const mk = (id, daysAgo, sets) => ({ id, date: at(daysAgo), programName: "Upper", exercises: [{ key: "bench", name: "Bench Press", sets: sets.map(([reps, weight]) => ({ reps, weight, completed: true })) }] });
  const prior = [mk("s0", 7, [[5, 100]])];
  const session = mk("s1", 0, [[13, 100]]);
  assert.deepEqual(PGX.sessionRecords(session, prior), [], "no e1rm record past the rep cap");
  const records = {};
  R.detectPRs(prior[0].exercises, records);
  assert.equal(R.detectPRs(session.exercises, records), 1, "the game counts the new rep count");
  assert.equal(VT.sessionEarnedPR([], { prs: 1 }), true, "a claimed PR dings even without an e1rm record");
  assert.equal(VT.sessionEarnedPR([], { prs: 0 }), false, "no PR, no ding");
});
