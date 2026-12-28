// priority-mode-strongman.test.mjs — 7.63.0: goal or custom priorities, and strongman goals with event training.
// Daniel, Dec 18 2026: "the user has to pick between a goal or customizing it themselves? That way the goal programming can
// be accurate" and "make sure we have strong man goals and training modalities in there too".
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as PG from "../program-generator.mjs";
import * as GL from "../goals.mjs";
import * as GP from "../goal-plan.mjs";
import * as SM from "../strongman.mjs";
import { hasEmoji } from "../icons.mjs";

const ALL = [...PG.PRIORITY_IDS];
const mine = ["mobility", "longevity", "muscle", "strength", "fatloss", "conditioning", "sport"];
const gen = a => PG.generateProgram(a);
const events = p => p.days.flatMap(d => d.items.filter(i => i.event).map(i => ({ event: i.event, name: i.name, substitute: !!i.substitute })));
const STRONG_GEAR = ["barbell", "dumbbell", "kettlebell", "rack", "sled", "log", "axle", "yoke", "farmersHandles", "atlasStone", "sandbag", "keg"];

test("an old save with no priority mode reads as 'goal' and keeps its own order", () => {
  const a = PG.normalizeAnswers({ priorities: ["fatloss", "muscle"] });
  assert.equal(a.priorityMode, "goal");
  assert.deepEqual(a.priorities.slice(0, 2), ["fatloss", "muscle"]);
  assert.deepEqual(a.styles, []);
  const withGoal = PG.normalizeAnswers({ priorities: mine, pursuitGoal: { id: "marathon", level: "beginner" } });
  assert.deepEqual(withGoal.priorities.slice(0, 3), GL.goalById("marathon").priorities.slice(0, 3), "a goal still decides the order in goal mode");
});

test("custom mode: the player's ranking drives the program and the goal is parked, not deleted", () => {
  const goal = GL.applyGoalToAnswers(PG.defaultAnswers(), { id: "general-strength", level: "beginner" });
  const custom = GL.setPriorityMode(goal, "custom");
  assert.equal(custom.priorityMode, "custom");
  assert.equal(custom.pursuitGoal, null);
  assert.equal(custom.parkedGoal.id, "general-strength");
  const ranked = PG.normalizeAnswers({ ...custom, priorities: mine, priorityPercents: PG.percentsFromOrder(mine) });
  assert.deepEqual(ranked.priorities, mine, "normalizing keeps the custom order");
  assert.deepEqual(gen(ranked).answers.priorities, mine);
  const back = GL.setPriorityMode(ranked, "goal");
  assert.equal(back.pursuitGoal.id, "general-strength", "switching back restores the goal");
  assert.deepEqual(back.priorities.slice(0, 3), GL.goalById("general-strength").priorities.slice(0, 3));
  assert.deepEqual(back.customPriorities, mine, "and remembers the player's own ranking");
  assert.deepEqual(GL.setPriorityMode(back, "custom").priorities, mine, "which comes back on the next switch");
});

test("goal mode ignores a hand-made ranking; picking a goal leaves custom mode", () => {
  const a = PG.normalizeAnswers({ priorityMode: "goal", priorities: mine, pursuitGoal: { id: "fat-loss", level: "beginner" } });
  assert.notDeepEqual(a.priorities, mine);
  const c = PG.normalizeAnswers({ priorityMode: "custom", priorities: mine });
  const picked = GL.applyGoalToAnswers(c, { id: "fat-loss", level: "beginner" });
  assert.equal(picked.priorityMode, "goal");
  assert.deepEqual(picked.customPriorities, mine);
  assert.equal(GL.applyGoalToAnswers(c, null).priorityMode, "custom", "clearing a goal keeps custom mode");
});

test("the program changes when the custom ranking changes", () => {
  const base = { priorityMode: "custom", daysPerWeek: 4, sessionsPerDay: 2, equipment: "Full Gym" };
  const strength = JSON.stringify(gen({ ...base, priorities: ["strength", "muscle", ...ALL.filter(x => !["strength", "muscle"].includes(x))] }).days.map(d => d.items.map(i => i.name)));
  const cardio = JSON.stringify(gen({ ...base, priorities: ["conditioning", "fatloss", ...ALL.filter(x => !["conditioning", "fatloss"].includes(x))] }).days.map(d => d.items.map(i => i.name)));
  assert.notEqual(strength, cardio);
});

test("there are four strongman goals under a Strongman branch, each with event sessions", () => {
  const ids = ["strongman", "strongman-static", "strongman-moving", "strongman-stones"];
  for (const id of ids) {
    const g = GL.goalById(id);
    assert.ok(g, id);
    const plan = GP.goalPlan({ id, level: "advanced" });
    assert.ok(plan.eventSessions >= 1, `${id} trains events`);
    assert.ok(plan.events.every(e => SM.EVENT_IDS.includes(e)));
  }
});

test("strongman with the implements trains the real events", () => {
  const a = GL.applyGoalToAnswers({ daysPerWeek: 5, sessionsPerDay: 2, equipment: "Full Gym", gear: STRONG_GEAR }, { id: "strongman", level: "competitor" });
  const ev = events(gen(a));
  assert.ok(ev.length >= 2, JSON.stringify(ev));
  assert.ok(ev.some(e => ["Yoke Walk", "Log Lift", "Farmer's Walk", "Atlas Stones"].includes(e.name)), JSON.stringify(ev));
  assert.ok(ev.every(e => !e.substitute));
  assert.equal(new Set(ev.map(e => e.name)).size, ev.length, "no event repeats in a week");
});

test("missing implements get a substitute, and what can't be covered shows as a limit", () => {
  assert.equal(SM.eventOption("log", ["dumbbell"], []).name, "Dumbbell Push Press");
  assert.equal(SM.eventOption("stones", ["barbell"], []).name, "Zercher Squats");
  assert.equal(SM.eventOption("sled", ["bodyweight"], []), null);
  const p = gen(GL.applyGoalToAnswers({ daysPerWeek: 4, sessionsPerDay: 2, equipment: "Full Gym" }, { id: "strongman-moving", level: "advanced" }));
  assert.ok((p.limits || []).some(l => l.cause === "equipment" && l.items.some(x => /sled/i.test(x))), JSON.stringify(p.limits));
});

test("an injury keeps events that load it out, as a limit", () => {
  assert.equal(SM.eventOption("yoke", STRONG_GEAR, ["Low back"]), null);
  const p = gen(GL.applyGoalToAnswers({ daysPerWeek: 4, sessionsPerDay: 2, equipment: "Full Gym", gear: STRONG_GEAR, injuries: ["Low back"] }, { id: "strongman", level: "advanced" }));
  assert.ok(events(p).every(e => !["Yoke Walk", "Atlas Stones", "Farmer's Walk"].includes(e.name)));
  assert.ok((p.limits || []).some(l => l.cause === "injury"));
});

test("custom mode can add training styles: strongman events, Olympic lifts, metcons", () => {
  assert.equal(GP.stylePlan([]), null);
  const plan = GP.stylePlan(["strongman", "olympic", "metcon"]);
  assert.equal(plan.eventSessions, 2);
  assert.ok(plan.olympic.length);
  assert.equal(plan.metconSessions, 2);
  const a = PG.normalizeAnswers({ priorityMode: "custom", styles: ["strongman"], daysPerWeek: 4, sessionsPerDay: 2, equipment: "Full Gym", gear: STRONG_GEAR });
  assert.ok(events(gen(a)).length >= 1);
  assert.deepEqual(PG.normalizeAnswers({ priorityMode: "goal", styles: ["strongman"] }).styles, [], "styles belong to custom mode");
});

test("event sessions are measured for strongman benchmarks", () => {
  const sessions = [{ date: Date.now() - 86400000, exercises: [{ name: "Yoke Walk", sets: [{ reps: 1, completed: true }] }] }];
  assert.ok(GL.conditioningFrom(sessions, Date.now()).eventsPerWeek > 0);
});

test("the priority screens use Forge icons, not emoji", () => {
  for (const f of ["views-programming.mjs", "views-goal-setup.mjs", "views-goals.mjs", "strongman.mjs"]) {
    const src = readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
    if (f !== "strongman.mjs") assert.ok(!hasEmoji(src), `${f} has emoji`);
  }
  const src = readFileSync(new URL("../views-programming.mjs", import.meta.url), "utf8");
  assert.ok(src.includes('I("sliders"') && src.includes('"lock"') && src.includes('"unlock"') && src.includes('iconName(icon)'));
});

test("Build Your Program opens on the goal-or-custom choice, and the percentage sliders and style actions edit the answers", async () => {
  const { store, ui, actions } = await import("../core.mjs");
  const L = await import("../local-game.mjs");
  const PM = await import("../program-model.mjs");
  const { progSheets } = await import("../views-programming.mjs");
  const pl = L.addPlayer(store, { name: `Prio-${Math.floor(Math.random() * 1e9)}` });
  store.currentPlayerId = pl.id;
  const t = L.training(store, pl.id);
  PM.buildFromAnswers(t, GL.applyGoalToAnswers(PG.defaultAnswers(), { id: "strongman", level: "intermediate" }));
  ui.sheet = { name: "builder", a: structuredClone(t.programming) };
  let html = progSheets(ui.sheet);
  assert.match(html, /How should your program set priorities\?/);
  assert.match(html, /Follow my goal/);
  assert.match(html, /Strongman \(all-round\)<\/b> sets this mix/);
  assert.doesNotMatch(html, /data-pct-slider=/, "goal mode shows the mix read-only");
  actions.pfPriorityMode({ dataset: { v: "custom" } });
  assert.equal(ui.sheet.a.priorityMode, "custom");
  assert.equal(ui.sheet.a.parkedGoal.id, "strongman");
  html = progSheets(ui.sheet);
  assert.match(html, /data-act="pfTier" data-k="muscle" data-v="primary"/, "default custom UI opens on Focus Tiers");
  assert.match(html, /data-act="pfPctMode" data-v="sliders"/, "Expert custom sliders toggle is offered");
  assert.doesNotMatch(html, /data-pct-slider="muscle"/, "sliders stay tucked behind Expert mode until toggled");
  actions.pfPctMode({ dataset: { v: "sliders" } });
  html = progSheets(ui.sheet);
  assert.match(html, /data-pct-slider="muscle"/);
  assert.match(html, /data-act="pfPctPreset" data-v="hypertrophy90"/);
  assert.match(html, /data-act="pfStyle" data-v="strongman"/);
  actions.pfPctPreset({ dataset: { v: "hypertrophy90" } });
  assert.equal(ui.sheet.a.priorityPercents.muscle, 90);
  assert.equal(ui.sheet.a.priorities[0], "muscle");
  actions.pfStyle({ dataset: { v: "olympic" } });
  assert.deepEqual(ui.sheet.a.styles, ["olympic"]);
  const p = PM.buildFromAnswers(t, ui.sheet.a);
  assert.equal(p.answers.priorityMode, "custom");
  assert.equal(p.answers.priorityPercents.muscle, 90);
  assert.equal(p.answers.priorities[0], "muscle");
  ui.sheet = null;
});

test("first-run setup offers Set my own mix on the goal step", async () => {
  const { ui, actions } = await import("../core.mjs");
  const { onboardingGoalStep } = await import("../views-goal-setup.mjs");
  ui.onboarding = { ...PG.defaultAnswers(), pursuit: null, goalSkipped: false, medicalShown: true };
  assert.match(onboardingGoalStep(ui.onboarding), /data-act="obPriorityMode" data-v="custom"/);
  actions.obPriorityMode({ dataset: { v: "custom" } });
  const html = onboardingGoalStep(ui.onboarding);
  assert.match(html, /What matters most to you\?/);
  assert.match(html, /data-act="pfTier" data-k="muscle"/);
  assert.match(html, /data-act="pfPctMode" data-v="sliders"/);
  assert.match(html, /data-pct-total/);
  ui.onboarding = null;
});
