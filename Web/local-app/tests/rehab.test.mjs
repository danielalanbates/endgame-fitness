// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// Staged rehab: the engine (rehab.mjs) plus the program wiring (injury tick, staged moves first,
// review moves the stage, easing brings the usual lifts back at 60%).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as RH from "../rehab.mjs";
import * as L from "../local-game.mjs";

const NOW = 1_800_000_000_000; // fixed "now" (unix ms)
const DAY = 864e5;
const at = agoDays => NOW - agoDays * DAY;
const base = { priorities: ["muscle", "strength", "longevity"], age: 30, sex: "male", trainingYears: 3, injuries: [], equipment: "Full Gym", daysPerWeek: 4, sessionLength: 60 };

function playerWith(training) {
  const store = L.freshStore(), p = L.addPlayer(store, { name: "Ada" }, NOW);
  const t = L.training(store, p.id);
  Object.assign(t, { sessions: [], pain: [], prefs: {}, ...training });
  return { store, p, t };
}
const rehabSession = (agoDays, names) => ({ date: new Date(at(agoDays)).toISOString(), exercises: names.map(name => ({ name, kind: "mobility", sets: [{ completed: true }] })) });
const quietScores = ago => [{ at: at(ago + 4), n: 1 }, { at: at(ago + 2), n: 2 }, { at: at(ago), n: 0 }];

// ---------- engine ----------
test("startPlan stages by soreness and since, and red flags block with a clinician note", () => {
  assert.equal(RH.startPlan({ sore: "moderate", since: "weeks" }).stage, 1);
  assert.equal(RH.startPlan({ sore: "severe", since: "long" }).stage, 1);
  assert.equal(RH.startPlan({ sore: "mild", since: "weeks" }).stage, 2);
  assert.equal(RH.startPlan({ sore: "mild", since: "long" }).stage, 2);
  assert.equal(RH.startPlan({ sore: "none", since: "long" }).stage, 3);
  const blocked = RH.startPlan({ sore: "severe", since: "long", flags: ["nerve"] }, NOW);
  assert.deepEqual(blocked.flags, ["nerve"]);
  assert.equal(RH.isBlocked(blocked), true);
  assert.equal(RH.isBlocked(RH.startPlan({ sore: "mild", since: "weeks" })), false);
  const fresh = RH.startPlan({ sore: "moderate", since: "weeks" }, NOW);
  const need = RH.review(fresh, { reports: [], sessions: [], area: "Shoulder" }, NOW).need;
  assert.ok(need && need.sessions === 3, "a clean stage 1 still needs its three sessions");
  assert.match(RH.needText(need, 1), /session/i);
});

test("review moves up on quiet weeks with sessions, back on pain, done at the end", () => {
  const plan = { ...RH.startPlan({ sore: "moderate", since: "weeks" }, at(10)), stageAt: at(10) };
  const done = { sessions: [rehabSession(9, ["Rehab: Pendulum Swings"]), rehabSession(7, ["Rehab: Pendulum Swings"]), rehabSession(5, ["Rehab: Pendulum Swings"]), rehabSession(3, ["Rehab: Pendulum Swings"])], area: "Shoulder" };
  const up = RH.review(plan, { ...done, reports: quietScores(1) }, NOW);
  assert.equal(up.change, "up");
  assert.equal(up.plan.stage, 2);
  const sore = RH.review(plan, { ...done, reports: [{ at: at(1), n: 7 }] }, NOW);
  assert.equal(sore.change, "back");
  assert.equal(sore.plan.stage, 1);
  const early = RH.review(plan, { ...done, reports: quietScores(1) }, at(7));
  assert.equal(early.change, null, "three days on the stage is under the five-day minimum: nothing happens");
  const stage4 = { ...plan, stage: 4, stageAt: at(30), scores: plan.scores };
  const fin = RH.review(stage4, { ...done, reports: quietScores(1) }, NOW);
  assert.equal(fin.change, "done");
});

test("todaysMoves caps at six, skips blocked plans, and every move has a how and a time", () => {
  const rehab = {
    Shoulder: { ...RH.startPlan({ sore: "mild", since: "weeks" }, NOW), area: "Shoulder" },
    Knee: { ...RH.startPlan({ sore: "mild", since: "weeks" }, NOW), area: "Knee" },
  };
  const moves = RH.todaysMoves(rehab, ["bodyweight"], 6);
  assert.ok(moves.length > 0 && moves.length <= 6);
  assert.ok(moves.every(m => m.how && m.dose && m.minutes > 0));
  const blocked = { Shoulder: { ...rehab.Shoulder, flags: ["nerve"] } };
  assert.deepEqual(RH.todaysMoves(blocked, ["bodyweight"]), [], "a red-flag plan contributes no moves");
});

test("normalizeRehab keeps only plans for ticked injuries, and easing starts at 60%", () => {
  const norm = RH.normalizeRehab({ Shoulder: { ...RH.startPlan({ sore: "mild", since: "weeks" }, NOW) }, Knee: { stage: 9 } }, ["Shoulder"]);
  assert.deepEqual(Object.keys(norm), ["Shoulder"], "Knee has no plan for a ticked injury and drops");
  assert.deepEqual(RH.normalizeRehab("nope", ["Shoulder"]), {});
  const ease = RH.easing({ Shoulder: { stage: 4, stageAt: at(3) } }, ["Shoulder"], NOW);
  assert.equal(ease.share, 0.6, "the first week back is 60%");
  assert.equal(RH.easing({ Shoulder: { stage: 4, stageAt: at(10) } }, ["Shoulder"], NOW).share, 0.7);
  assert.equal(RH.easing({ Shoulder: { stage: 2, stageAt: at(8) } }, ["Shoulder"], NOW), null, "only the last stage eases");
  assert.deepEqual(RH.easing({}, ["Shoulder"], NOW), null);
});

// ---------- wiring ----------
test("startRehab ticks the injury and opens lifting days with the staged moves", () => {
  const { t } = playerWith({ programming: { ...base } });
  PM.buildFromAnswers(t, { ...base }, NOW);
  const plan = PM.startRehab(t, "Shoulder", { sore: "moderate", since: "weeks" }, NOW);
  assert.equal(plan.stage, 1);
  assert.ok(t.programming.injuries.includes("Shoulder"), "the joint is ticked");
  assert.ok(t.programming.rehab.Shoulder, "the plan is saved with the answers");
  const lifting = t.customProgram.days.filter(d => d.items.some(i => i.kind === "lift") && d.items.some(i => i.kind === "mobility" && i.name.startsWith("Rehab: ")));
  assert.ok(lifting.length > 0, "lifting days open with staged moves");
  for (const d of lifting) {
    const firstMob = d.items.find(i => i.kind === "mobility");
    assert.ok(firstMob.name.startsWith("Rehab: "), `${d.label}: staged moves come before generic drills`);
  }
  assert.ok(!t.customProgram.days.flatMap(d => d.items).some(i => PG.injuryFlags(i.name.replace(/^Warm-up:\s*/, "")).includes("Shoulder")), "nothing loads the sore joint");
});

test("a red flag gives no rehab moves, says so, and keeps the joint out of the program", () => {
  const { t } = playerWith({ programming: { ...base } });
  PM.buildFromAnswers(t, { ...base }, NOW);
  const before = JSON.stringify(t.customProgram.days.map(d => d.items.map(i => i.name)));
  const plan = PM.startRehab(t, "Shoulder", { sore: "severe", since: "long", flags: ["nerve"] }, NOW);
  assert.equal(plan.blocked, true);
  assert.deepEqual(t.programming.rehab.Shoulder.flags, ["nerve"], "the answer is kept, so the Program page says see a clinician first");
  const after = t.customProgram.days.flatMap(d => d.items);
  assert.notEqual(JSON.stringify(t.customProgram.days.map(d => d.items.map(i => i.name))), before, "the program changes around it");
  assert.ok(!after.some(i => RH.isRehab(i.name)), "no rehab moves until a clinician clears it");
  assert.ok(!after.some(i => PG.injuryFlags(i.name.replace(/^Warm-up:\s*/, "")).includes("Shoulder")), "someone who can't use the joint is never told to load it");
  assert.equal(PM.endRehab(t, "Shoulder", NOW), true, "and it can be ended once they are cleared");
});

test("quiet weeks move the stage on; the usual lifts come back lighter at stage 4", () => {
  const { t } = playerWith({ programming: { ...base }, profile: { bodyWeight: 180 } });
  PM.buildFromAnswers(t, { ...base }, NOW);
  PM.startRehab(t, "Shoulder", { sore: "moderate", since: "weeks" }, NOW);
  const names = RH.todaysMoves(t.programming.rehab, ["bodyweight"], 2).map(m => `Rehab: ${m.move}`);
  assert.ok(names.length > 0);
  t.sessions = [rehabSession(9, names), rehabSession(7, names), rehabSession(5, names)];
  let plan = t.programming.rehab.Shoulder;
  plan.stageAt = at(10); plan.scores = quietScores(1);
  if (t.customProgram?.rehab?.Shoulder) t.customProgram.rehab.Shoulder = plan;
  const events = PM.refreshRehab(t, NOW);
  assert.equal(events.length, 1);
  assert.equal(events[0].change, "up");
  assert.equal(t.programming.rehab.Shoulder.stage, 2, "the saved answer and the program move together");
  // Jump to the last stage and check the easing on a real prescribed lift.
  const stage4 = { ...t.programming.rehab.Shoulder, stage: 4, stageAt: at(3) };
  t.programming.rehab.Shoulder = stage4;
  PM.buildFromAnswers(t, t.programming, NOW, { continueMeso: true }); // stage 4 lets the usual lifts back in, lighter
  // A weighted one: a bodyweight lift has no load to take 40% off, and is eased by stopping short instead.
  const plainOf = i => PM.prescribeSets({ ...i, baseName: i.baseName || i.name }, { ...t.customProgram, rehab: undefined }, { week: 1, dayIndex: 0 }, { sessions: [], profile: { bodyWeight: 180 }, unit: "lb", now: NOW });
  const ex = t.customProgram.days.flatMap(d => d.items).find(i => i.kind === "lift" && PG.injuryFlags(i.baseName || i.name).includes("Shoulder") && plainOf(i).sets.some(s => s.weight > 0));
  assert.ok(ex, "a weighted shoulder-loading lift exists to ease");
  const plain = plainOf(ex);
  const eased = PM.prescribeSets({ ...ex, baseName: ex.baseName || ex.name }, t.customProgram, { week: 1, dayIndex: 0 }, { sessions: [], profile: { bodyWeight: 180 }, unit: "lb", now: NOW });
  assert.match(eased.note || "", /Lighter on purpose: 60%/);
  for (let i = 0; i < eased.sets.length; i++) {
    if (plain.sets[i].weight > 0) assert.ok(Math.abs(eased.sets[i].weight / plain.sets[i].weight - 0.6) < 0.06, `set ${i} is about 60%`);
  }
});

test("rehab runs as a workout of its own, on the joint's own rhythm", () => {
  const plan = { ...RH.startPlan({ sore: "moderate", since: "weeks" }, at(1)) }, rehab = { Knee: plan };
  const s = RH.sessionFor(rehab, []);
  assert.equal(s.workoutType, "Rehab");
  assert.ok(s.exercises.length >= 3 && s.exercises.every(RH.isRehab), "only rehab moves");
  assert.ok(s.estimatedDuration > 0 && s.estimatedDuration <= 30);
  assert.equal(RH.sessionFor({ Knee: RH.startPlan({ flags: ["nerve"] }) }, []), null, "a red flag has nothing to start");
  const yesterday = [rehabSession(1, [`${RH.PREFIX}Thigh Squeeze`])], today = [rehabSession(0, [`${RH.PREFIX}Thigh Squeeze`])];
  assert.equal(RH.dueToday(plan, yesterday, "Knee", NOW), true, "daily while it settles");
  assert.equal(RH.dueToday(plan, today, "Knee", NOW), false, "once a day");
  assert.equal(RH.dueToday({ ...plan, stage: 2 }, yesterday, "Knee", NOW), false, "every other day once the moves load it");
  assert.deepEqual(RH.areasIn(today[0], rehab), ["Knee"]);
});

test("the Program page shows the joint, its stage, its moves and the way on; a blocked plan shows only the clinician note", async () => {
  const VR = await import("../views-rehab.mjs"), { actions, store } = await import("../core.mjs");
  const p = L.addPlayer(store, { name: "Rehab" }, NOW); store.currentPlayerId = p.id;
  const t = L.training(store, p.id);
  PM.buildFromAnswers(t, { ...base, injuries: ["Knee"] }, Date.now());
  assert.match(VR.rehabSection(), /data-act="rehabStart" data-area="Knee"/, "a ticked injury offers rehab");
  PM.startRehab(t, "Knee", { sore: "moderate", since: "weeks", flags: [] }, Date.now());
  const html = VR.rehabSection();
  assert.match(html, /Stage 1 of 4 · Calm/); assert.match(html, /Thigh Squeeze/); assert.match(html, /3 more sessions/);
  assert.match(html, /data-act="rehabToday"/, "rehab can be done any day");
  assert.ok(html.includes(VR.REHAB_NOTE) && /not a physical therapist/.test(VR.REHAB_NOTE) && /not medical advice/.test(VR.REHAB_NOTE));
  assert.match(VR.rehabTodayCard(t, ["Back Squats"]), /Knee rehab/, "Workouts offers it on a day without rehab");
  assert.equal(VR.rehabTodayCard(t, [`${RH.PREFIX}Thigh Squeeze`]), "", "and not when today's workout opens with it");
  t.programming.rehab.Knee.stageAt = Date.now() - 43 * DAY;
  assert.match(VR.rehabSection(), /Have a clinician look at it/, "six weeks in one stage says so");
  PM.startRehab(t, "Knee", { sore: "severe", since: "new", flags: ["trauma"] }, Date.now());
  const blocked = VR.rehabSection();
  assert.match(blocked, /see a clinician first/i); assert.doesNotMatch(blocked, /Thigh Squeeze|rehabToday/);
  for (const n of ["rehabStart", "rehabArea", "rehabSore", "rehabSince", "rehabFlag", "rehabBegin", "rehabScore", "rehabPick", "rehabSaveScore", "rehabEnd", "rehabHow"]) assert.equal(typeof actions[n], "function", n);
});

test("every joint has moves at every stage, each with steps to follow", () => {
  for (const area of RH.REHAB_AREAS) for (let stage = 1; stage <= 4; stage++) for (const gear of [[], ["band", "dumbbell"]]) {
    const moves = RH.movesFor(area, { stage }, gear);
    assert.ok(moves.length >= 2, `${area} stage ${stage} has moves`);
    for (const m of moves) assert.ok(m.how.length >= 2 && m.minutes > 0, m.name);
  }
});

test("Ankle ticks like any other injury: nothing loads it, and it clears the same way", () => {
  assert.ok(PG.INJURY_AREAS.includes("Ankle"));
  assert.ok(PG.injuryFlags("Single-Leg Calf Raises").includes("Ankle"));
  const { t } = playerWith({ programming: { ...base } });
  PM.buildFromAnswers(t, { ...base, injuries: ["Ankle"] }, NOW);
  const bad = t.customProgram.days.flatMap(d => d.items).filter(i => PG.injuryFlags(i.name.replace(/^Warm-up:\s*/, "")).includes("Ankle")).map(i => i.name);
  assert.deepEqual(bad, []);
  assert.ok(PM.clearInjury(t, "Ankle", NOW));
  assert.deepEqual(t.programming.injuries, []);
});

test("a joint rests from every lift that loads it in the first stage, and for as long as a danger sign is ticked", () => {
  const base = { ...PG.defaultAnswers(), trainingYears: 2, daysPerWeek: 4, equipment: "Full Gym" };
  const lifts = (area, intake, stage) => { const plan = { ...RH.startPlan(intake, Date.now()), ...(stage ? { stage } : {}) };
    return PG.generateProgram({ ...base, injuries: [area], rehab: { [area]: plan } }).days.flatMap(d => d.items.filter(i => i.kind === "lift").map(i => i.name)); };
  const squat = /squat|lunge|leg press|step-up|leg curl|leg extension/i, press = /press|push-up|fly|pec deck|pulldown|pull-up|raise(?!s?$)|lateral/i;
  assert.deepEqual(lifts("Knee", { sore: "moderate", since: "weeks" }).filter(n => squat.test(n)), []);
  const flag = RH.flagsFor("Knee")[0][0];
  for (const stage of [1, 3]) assert.deepEqual(lifts("Knee", { sore: "mild", since: "weeks", flags: [flag] }, stage).filter(n => squat.test(n)), [], "danger sign, stage " + stage);
  assert.deepEqual(lifts("Shoulder", { sore: "moderate", since: "weeks" }).filter(n => press.test(n) && !/calf/i.test(n) && !/leg press|pallof/i.test(n)), []);
  assert.ok(lifts("Knee", { sore: "moderate", since: "weeks" }, 3).some(n => squat.test(n)), "joint-friendly leg work comes back in later stages");
  assert.ok(lifts("Knee", { sore: "moderate", since: "weeks" }).length >= 8, "the rest of the body still trains");
});

test("severe pain that just started gets a clinician first, not exercises", () => {
  const plan = RH.startPlan({ sore: "severe", since: "new" });
  assert.ok(RH.isBlocked(plan)); assert.deepEqual(plan.flags, ["acute"]); assert.deepEqual(RH.movesFor("Knee", plan, []), []);
  assert.match(RH.flagLabel("Knee", "acute"), /^Severe pain/);
  assert.equal(RH.isBlocked(RH.normalizeRehab({ Knee: plan }, ["Knee"]).Knee), true, "it is still held after a save");
  for (const [sore, since] of [["severe", "weeks"], ["moderate", "new"], ["mild", "new"]]) assert.equal(RH.isBlocked(RH.startPlan({ sore, since })), false, `${sore}, ${since}`);
  assert.ok(!RH.flagsFor("Knee").some(([id]) => id === "acute"), "it follows from the answers, so it is not a box to tick");
});
