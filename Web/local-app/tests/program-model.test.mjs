// Single-program model: migration of every old program shape, per-answer sensitivity, the calendar mesocycle,
// prescriptions, swaps, generator quality sweeps (audit 2026-11-29: E1-E4), the science.mjs cross-check and the
// guard that keeps the archived prebuilt programs out of the shipped app.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as SP from "../smart-planner.mjs";
import * as S from "../science.mjs";
import * as L from "../local-game.mjs";
import { makeExercise } from "../core.mjs";
import * as AS from "../account-sync.mjs";
import { LANDMARKS } from "../smart-coach.mjs";
import { validateState } from "../../../Server/functions/_lib/endgame-engine.mjs";

const NOW = new Date(2026, 10, 30, 12).getTime(); // Monday 30 Nov 2026, local noon
const DAY = 864e5;
const lifts = p => p.days.flatMap(d => d.items.filter(i => i.kind === "lift"));
const sig = p => JSON.stringify(p.days.map(d => [d.weekday, d.label, d.items.map(i => `${i.name}|${i.sets}|${i.reps}|${i.minutes}`)]));
const base = { priorities: ["muscle", "strength", "longevity"], age: 30, sex: "male", trainingYears: 1, injuries: [], equipment: "Full Gym", daysPerWeek: 4, sessionLength: 60 };

// ---------- Migration: every prior program shape ----------
function playerWith(training, game = {}) {
  const store = L.freshStore(), p = L.addPlayer(store, { name: "Ada" }, NOW);
  Object.assign(L.game(store, p.id), { onboarded: true, xp: 4321, level: 9, streak: { lastDate: "2026-11-29", current: 6, longest: 11, freezes: 1 },
    records: { "barbell bench press": { 5: 205 } }, achievements: { first_workout: 1 }, ...game });
  const t = L.training(store, p.id);
  Object.assign(t, { profile: { name: "Ada", age: 41, experienceLevel: "Intermediate", primaryGoals: ["Get Stronger"], availableEquipment: "Home Gym", benchPress5RM: 185 },
    sessions: [{ id: "s1", date: "2026-11-20T10:00:00.000Z", programName: "Day A", exercises: [{ key: "barbell bench press", name: "Barbell Bench Press", sets: [{ reps: 5, weight: 205, completed: true }] }], completed: true }],
    customRanges: { "barbell bench press": [4, 6] }, ...training });
  return { store, p, t, g: L.game(store, p.id) };
}
const keep = ({ t, g }) => JSON.stringify([t.sessions, t.customRanges, g.xp, g.level, g.streak, g.records, g.achievements, g.onboarded]);
const answers = { priorities: ["strength", "muscle"], age: 41, sex: "female", trainingYears: 3, injuries: ["Knee"], equipment: "Home Gym", daysPerWeek: 3, sessionLength: 45,
  step: 8, waiver: true, name: "Ada", weight: "150", goals: ["Get Stronger"] }; // old saves carried every onboarding field
const catalogDay = { id: "x", dayOfWeek: "Monday", workoutType: "Workout A", exercises: ["Squats 5x5", "Bench Press 5x5"], estimatedDuration: 45, plan: [] };
const SHAPES = {
  "catalog pick": { programName: "5x5 Strength", schedule: [catalogDay, { ...catalogDay, dayOfWeek: "Wednesday" }, { ...catalogDay, dayOfWeek: "Friday" }], programming: answers,
    customProgram: { source: "generated", days: [] } },
  "quick builder": { programName: "3-Day Strength", schedule: [catalogDay], programming: answers },
  wizard: { programName: "Power & Hypertrophy (PHUL) Program", schedule: [catalogDay], programConfig: { split: "Power & Hypertrophy (PHUL)" }, plannerVersion: 3, programming: answers,
    customProgram: { source: "generated", days: [] }, mesoPhases: [{ name: "Hypertrophy", weeks: 4 }] },
  combined: { programName: "Combined: 5x5 Strength + My priorities", schedule: [catalogDay], programming: answers, customProgram: { source: "combined", sources: ["5x5 Strength"], days: [] }, programEditedByUser: true },
  "custom edited": { programName: "Leg Day Forever", schedule: [catalogDay], programming: answers, programEditedByUser: true },
  "old generated (pre-v3)": { programName: "My Custom Program", schedule: [catalogDay], programming: answers, customProgram: { source: "generated", days: [] } },
};
for (const [shape, training] of Object.entries(SHAPES)) {
  test(`migration: ${shape} → generated program from saved answers; history, XP, PRs, streak untouched`, () => {
    const pl = playerWith(structuredClone(training)), before = keep(pl);
    assert.equal(PM.migrateStore(pl.store, NOW), 1);
    const t = pl.t;
    assert.equal(t.customProgram.source, "generated");
    assert.equal(t.programName, PM.PROGRAM_NAME);
    assert.ok(t.schedule.length === 3 && t.schedule.every(w => w.dayIndex != null));
    assert.equal(t.programConfig, undefined);
    assert.equal(t.programEditedByUser, false);
    assert.equal(t.customProgram.answers.priorities[0], "strength");
    assert.deepEqual(t.customProgram.answers.injuries, ["Knee"]);
    assert.equal(t.programming.step, undefined, "answers are whitelisted");
    assert.equal(keep(pl), before, "sessions, ranges, XP, level, streak, records, achievements, onboarded byte-identical");
    assert.equal(t.previousProgram.kind, shape.startsWith("old generated") ? "rebuilt" : "replaced");
    if (!shape.startsWith("old generated")) assert.equal(t.previousProgram.name, training.programName);
    assert.notEqual(t.programmingReview, "pending", "saved answers need no review");
    assert.equal(PM.migrateStore(pl.store, NOW + DAY), 0, "idempotent");
  });
}
test("migration: no saved answers → derived from the profile and flagged for review; deferred during a workout", () => {
  const pl = playerWith({ programName: "Starting Strength", schedule: [catalogDay, { ...catalogDay, dayOfWeek: "Thursday" }] });
  pl.t.active = { id: "a", exercises: [] };
  assert.equal(PM.migrateStore(pl.store, NOW), 0, "never swaps the program under a running workout");
  pl.t.active = null;
  assert.equal(PM.migrateStore(pl.store, NOW), 1);
  assert.equal(pl.t.programmingReview, "pending");
  const a = pl.t.customProgram.answers;
  assert.equal(a.priorities[0], "strength"); assert.equal(a.age, 41); assert.equal(a.equipment, "Home Gym"); assert.equal(a.trainingYears, 1); assert.equal(a.daysPerWeek, 2);
});
test("migration: v7 legacy save (no schedule at all) gets a program; nobody is re-onboarded", () => {
  const mem = new Map([["endgamefitness.local.v1", JSON.stringify({ version: 1, selected: "acc1", rivals: [], players: [{ id: "acc1", name: "Daniel", goal: "muscle", equipment: "dumbbells", days: 3, minutes: 45,
    unit: "lb", created: 1, claimed: [], recovery: 3, active: null, plan: null, assessment: { experience: "advanced", age: 52 },
    sessions: [{ id: "w1", name: "Workout", started: NOW - 3 * DAY, finished: NOW - 3 * DAY + 3e6, exercises: [{ id: "catalog:Bench Press", sets: [{ weight: 100, reps: 8, rir: 2, done: true }] }] }] }] })]]);
  const storage = { get length() { return mem.size; }, key: i => [...mem.keys()][i], getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const store = L.freshStore();
  AS.migrateLegacy(store, storage);
  const p = store.players[0], t = L.training(store, p.id), xp = L.game(store, p.id).xp, sessions = JSON.stringify(t.sessions);
  assert.equal(t.schedule.length, 0);
  assert.equal(PM.migrateStore(store, NOW), 1);
  assert.equal(L.game(store, p.id).onboarded, true);
  assert.equal(t.customProgram.answers.daysPerWeek, 3); assert.equal(t.customProgram.answers.sessionLength, 45); assert.equal(t.customProgram.answers.equipment, "Home Gym");
  assert.equal(L.game(store, p.id).xp, xp); assert.equal(JSON.stringify(t.sessions), sessions);
  assert.equal(t.previousProgram, undefined, "nothing was replaced");
});
test("migration: cloud restore on a new device (answers, no schedule) builds the program from them", () => {
  const store = L.freshStore(), p = L.addPlayer(store, { name: "Daniel" }, NOW);
  const port = { version: 1, profile: { name: "Daniel", age: 33, experienceLevel: "Advanced", primaryGoals: ["Build Muscle"], availableEquipment: "Full Gym" },
    programming: { ...base, priorities: ["fatloss", "muscle"], daysPerWeek: 5 }, needsReview: false, game: { trainingGoal: "Build Muscle" } };
  const mapped = AS.mapLegacyPlayer({ id: "acc1", name: "Daniel", port, sessions: [] });
  assert.ok(AS.applyMapped(store, p.id, mapped));
  assert.ok(PM.ensureProgram(L.training(store, p.id), L.game(store, p.id), NOW));
  const t = L.training(store, p.id);
  assert.equal(t.schedule.length, 5); assert.equal(t.customProgram.answers.priorities[0], "fatloss");
  assert.equal(PM.ensureProgram(t, L.game(store, p.id), NOW), false);
});
test("v7 catalog movement ids still validate on the server after the catalog was archived", () => {
  const state = { version: 1, selected: "a", rivals: [], players: [{ id: "a", name: "A", goal: "muscle", equipment: "gym", days: 3, minutes: 45, unit: "lb", created: 1, claimed: [], recovery: 3,
    active: null, plan: null, sessions: [{ id: "s", name: "W", started: NOW - DAY, finished: NOW - DAY + 3e6, day: "2026-11-29", exercises: [{ id: "catalog:Bench Press", sets: [{ weight: 100, reps: 5, rir: 2, done: true }] }, { id: "catalog:Farmer's Carry", sets: [] }] }] }] };
  assert.doesNotThrow(() => validateState(state));
});

// ---------- Every answer measurably changes the program ----------
test("answer sensitivity: priorities (top three), age, sex, experience, days, weekdays, session length, equipment, injuries", () => {
  const g = a => PG.generateProgram({ ...base, ...a });
  const b = sig(g({}));
  assert.notEqual(sig(g({ priorities: ["strength", "muscle", "longevity"] })), b, "#1 ↔ #2");
  assert.notEqual(sig(g({ priorities: ["muscle", "longevity", "strength"] })), b, "#2 ↔ #3");
  assert.notEqual(sig(g({ priorities: ["muscle", "strength", "conditioning"] })), b, "#3 changes");
  assert.notEqual(sig(g({ age: 62 })), b, "age 62"); assert.notEqual(sig(g({ age: 45 })), b, "age 45");
  assert.notEqual(sig(g({ sex: "female" })), b, "female");
  for (const [, years] of PM.EXPERIENCE_OPTIONS) if (years !== base.trainingYears) assert.notEqual(sig(g({ trainingYears: years })), b, `experience ${years}`);
  const days = new Set([2, 3, 4, 5, 6, 7].map(d => sig(g({ daysPerWeek: d })))); assert.equal(days.size, 6, "every days/week answer differs");
  assert.notEqual(sig(g({ weekdays: ["Tuesday", "Wednesday", "Friday", "Saturday"] })), b, "preferred weekdays");
  const lens = new Set([30, 45, 60, 75, 90, 120].map(m => sig(g({ sessionLength: m })))); assert.equal(lens.size, 6, "every session length differs");
  const gear = new Set(["Full Gym", "Home Gym", "Minimal", "Bodyweight"].map(e => sig(g({ equipment: e })))); assert.equal(gear.size, 4, "every equipment level differs");
  // An injury changes the program when the program would otherwise load that area: a strength-first week does for all seven.
  const heavy = sig(g({ priorities: ["strength", "muscle", "sport"] }));
  for (const area of PG.INJURY_AREAS) assert.notEqual(sig(g({ priorities: ["strength", "muscle", "sport"], injuries: [area] })), heavy, `injury ${area}`);
});
test("answer sensitivity: onboarding goals pre-order the ranking; experience sets years; 5RMs set starting loads", () => {
  assert.deepEqual(PM.prioritiesFromGoals(["Lose Weight"]).slice(0, 2), ["fatloss", "muscle"]);
  assert.deepEqual(PM.prioritiesFromGoals(["Longevity", "Get Stronger"]).slice(0, 2), ["longevity", "strength"]);
  assert.notEqual(sig(PG.generateProgram({ ...base, priorities: PM.prioritiesFromGoals(["Lose Weight"]) })), sig(PG.generateProgram({ ...base, priorities: PM.prioritiesFromGoals(["Build Muscle"]) })));
  assert.deepEqual(PM.EXPERIENCE_OPTIONS.map(o => PM.yearsFor(o[0])), [0, 1, 3, 10, 10], "Veteran spans 6–9 and 10+; both imply a decade-scale training age");
  assert.equal(PM.levelFor(PM.yearsFor("Advanced")), "Advanced");
  const seeded = PM.seedLoad("Barbell Bench Press", { benchPress5RM: 225 }, 8, 2);
  assert.ok(seeded > 150 && seeded < 225, `bench 8 reps @2 RIR from a 225 5RM: ${seeded}`);
  assert.equal(PM.seedLoad("Barbell Bench Press", { benchPress5RM: 0 }, 8, 2), null, "no 5RM, no guess");
  assert.ok(PM.seedLoad("Dumbbell Bench Press", { benchPress5RM: 225 }, 10, 2) < seeded / 2, "per-dumbbell loads");
});

test("planned time off bends the mesocycle: the deload week moves to cover the window", () => {
  const t = {};
  PM.buildFromAnswers(t, base, NOW);
  const total = t.customProgram.meso.weeks.length;
  const di = t.customProgram.meso.weeks.findIndex(w => w.deload);
  const winFrom = NOW + 14 * DAY, winTo = winFrom + 3 * DAY; // two weeks out, mid-meso
  assert.equal(PM.mesoPosition(t, winFrom + DAY).deload, false, "the window starts on a loading week");
  t.timeOff = [{ id: "xmas", label: "Christmas", from: winFrom, to: winTo }];
  assert.deepEqual(PM.timeOffAt(t, winFrom + DAY).label, "Christmas");
  assert.equal(PM.timeOffAt(t, winTo + 2 * DAY), null, "outside the window");
  const win = PM.alignDeloadToTimeOff(t, NOW);
  assert.equal(win.label, "Christmas", "the next window is covered");
  assert.equal(PM.mesoPosition(t, winFrom + DAY).deload, true, "the deload week moved onto the window");
  assert.equal(PM.alignDeloadToTimeOff(t, NOW), null, "already covered: no second move");
  t.timeOff = [];
  assert.equal(PM.alignDeloadToTimeOff(t, NOW), null, "no windows: nothing to do");
  const far = NOW + total * 7 * DAY + 60 * DAY;
  t.timeOff = [{ id: "far", label: "Far away", from: far, to: far + 2 * DAY }];
  assert.equal(PM.alignDeloadToTimeOff(t, NOW), null, "far-future windows wait for their own cycle");
});

test("veterans (10+ years) train a muscle hard at most twice a week; younger lifters keep every day", () => {
  const hardDays = (p, g) => p.days.filter(d => d.items.some(it => it.kind === "lift" && (it.muscles?.[g] || 0) >= 0.5 && (it.sets || 0) > 2)).length;
  const mk = years => PG.generateProgram({ ...PG.defaultAnswers(), trainingYears: years, daysPerWeek: 6, gear: ["barbell", "dumbbell"] });
  const vet = mk(10), young = mk(3);
  for (const g of ["Chest", "Back", "Quads", "Hamstrings"]) {
    assert.ok(hardDays(vet, g) <= 2, `veteran ${g}: ${hardDays(vet, g)} hard days`);
  }
  assert.ok(["Chest", "Back", "Quads", "Hamstrings"].some(g => hardDays(young, g) >= 2), "a younger lifter still stacks hard days");
});

test("the Program page offers holidays, custom ranges and removal; the calendar marks the days", () => {
  const v = readFileSync(new URL("../views-programming.mjs", import.meta.url), "utf8");
  assert.match(v, /Planned time off/);
  assert.match(v, /data-act="timeOffPreset"/);
  assert.match(v, /data-act="timeOffAdd"/);
  assert.match(v, /data-act="timeOffDelete"/);
  const c = readFileSync(new URL("../views-train.mjs", import.meta.url), "utf8");
  assert.match(c, /Planned time off · \$/);
  assert.match(c, /d-off/);
  const cal = readFileSync(new URL("../calendar.mjs", import.meta.url), "utf8");
  assert.match(cal, /never counts as missed/);
});

test("holiday presets land on real dates", () => {
  const pres = PM.timeOffPresets(Date.UTC(2026, 5, 1));
  const byId = Object.fromEntries(pres.map(p => [p.id, p]));
  assert.deepEqual([new Date(byId["preset-Christmas"].from).getMonth(), new Date(byId["preset-Christmas"].from).getDate()], [11, 24]);
  const th = new Date(byId["preset-Thanksgiving"].from);
  assert.equal(th.getDay(), 4, "Thanksgiving is a Thursday");
  assert.ok(pres.every(p => p.to > p.from), "windows span days");
});

// ---------- Mesocycle on the calendar ----------
test("mesocycle position follows the calendar, ends in a deload, rolls into a new cycle and can repeat a week", () => {
  const t = {};
  PM.buildFromAnswers(t, base, NOW);
  const total = t.customProgram.meso.weeks.length;
  assert.equal(PM.mesoPosition(t, NOW).week, 1);
  assert.equal(PM.mesoPosition(t, NOW + 6 * DAY).week, 1, "same calendar week");
  assert.equal(PM.mesoPosition(t, NOW + 7 * DAY).week, 2);
  const dl = PM.mesoPosition(t, NOW + (total - 1) * 7 * DAY);
  assert.ok(dl.deload && dl.week === total && dl.rir === 4);
  const next = PM.mesoPosition(t, NOW + total * 7 * DAY);
  assert.equal(next.week, 1); assert.equal(next.cycle, 2);
  PM.pushBackWeek(t);
  assert.equal(PM.mesoPosition(t, NOW + 7 * DAY).week, 1, "repeat this week");
  const built = new Date(2026, 11, 3).getTime(); // a Thursday: week 1 starts that Monday
  PM.buildFromAnswers(t, base, built);
  assert.equal(new Date(t.cycleStartDay).getDay(), 1);
});
test("each week's sessions scale sets and carry the week's RIR; the deload halves them; the table covers every week", () => {
  const t = {}; const p = PM.buildFromAnswers(t, base, NOW);
  const sets = w => PM.dayPlan(p, 0, w).filter(x => x.kind === "lift").reduce((a, x) => a + x.sets, 0);
  const L1 = p.meso.loadingWeeks, D = p.meso.totalWeeks;
  assert.ok(sets(L1) > sets(1), "volume ramps"); assert.ok(sets(D) < sets(1), "deload has fewer sets");
  assert.ok(PM.dayPlan(p, 0, 1).filter(x => x.kind === "lift").every(x => x.rir === p.meso.weeks[0].rir));
  assert.ok(PM.dayPlan(p, 0, 1).filter(x => x.kind === "lift" && !x.protocol).every(x => x.restSec >= 45));
  assert.ok(PM.dayPlan(p, 0, 1).filter(x => x.kind === "lift" && x.protocol).every(x => x.restSec === 20), "intensifiers rest 20s");
  assert.ok(PM.dayPlan(p, 0, D).filter(x => x.kind === "lift").every(x => x.rir === 4));
  const table = PM.mesoTable(p);
  assert.equal(table.length, D); assert.ok(table.at(-1).deload);
  for (const r of table) for (const g of SP.MUSCLE_GROUPS) assert.ok(r.sets[g] <= p.targets[g].mrv + 1e-9, `${g} over MRV in week ${r.week}`);
  assert.equal(PM.workoutPlan(t, 0, NOW + 7 * DAY).filter(x => x.kind === "lift").reduce((a, x) => a + x.sets, 0), sets(2));
});
test("prescriptions: 5RM seed, then SmartCoach from history, deload week lighter, calibration without either", () => {
  const t = {}; const p = PM.buildFromAnswers(t, { ...base, priorities: ["strength", "muscle"] }, NOW);
  const ex = { name: "Barbell Bench Press", key: "barbell bench press", tracking: "weighted", targetRepMin: 4, targetRepMax: 6, targetSets: 4, targetRir: 3, baseSets: 4, primaryMuscles: ["chest"] };
  const pos = PM.mesoPosition(t, NOW);
  const seeded = PM.prescribeSets(ex, p, pos, { profile: { benchPress5RM: 225 }, now: NOW });
  assert.equal(seeded.sets.length, 4); assert.ok(seeded.sets[0].weight > 150); assert.match(seeded.note, /5-rep max/);
  const blank = PM.prescribeSets(ex, p, pos, { profile: {}, now: NOW });
  assert.ok(blank.sets[0].weight > 0); assert.match(blank.note, /estimate to start with/);
  assert.ok(PM.estimateLoad("Cable Lateral Raise", {}, { trainingYears: 2 }, 12, 2) > 0, "any added lift gets an estimate");
  assert.equal(PM.estimateLoad("Pull-ups", {}, {}, 8, 2), null);
  const sessions = [{ id: "a", date: new Date(NOW - 3 * DAY).toISOString(), exercises: [{ key: "barbell bench press", name: "Barbell Bench Press", sets: [6, 6, 6, 6].map(r => ({ reps: r, weight: 200, rir: 2, completed: true })) }] }];
  const coached = PM.prescribeSets(ex, p, pos, { sessions, profile: { benchPress5RM: 225 }, now: NOW });
  assert.ok(coached.sets[0].weight > 0 && coached.note && !/5-rep max/.test(coached.note));
  const deloadPos = PM.mesoPosition(t, NOW + (p.meso.totalWeeks - 1) * 7 * DAY);
  const dl = PM.prescribeSets({ ...ex, targetSets: 2 }, p, deloadPos, { sessions, now: NOW + (p.meso.totalWeeks - 1) * 7 * DAY });
  assert.ok(dl.sets.length <= 2 && dl.sets[0].weight < 200, "deload: half the sets, lighter");
});

// ---------- Swaps, explanations ----------
test("engine-approved swaps: same pattern, available gear, injury-safe, capped; anything else is refused", () => {
  const p = PG.generateProgram({ ...base, equipment: "Home Gym", injuries: ["Shoulder"] });
  const [di, ii] = PM.findLift(p, lifts(p).find(x => x.pattern === "hPush" || x.pattern === "squat").name);
  const it = p.days[di].items[ii], opts = PM.swapOptions(p, di, ii);
  assert.ok(opts.length > 0);
  for (const n of opts) {
    const m = SP.CATALOG.find(x => x.name === n);
    assert.equal(m.pattern, it.pattern); assert.ok(!m.gear.every(g => ["machine", "cable"].includes(g)), `${n} needs gym gear`);
    assert.ok(!PG.injuryFlags(n).includes("Shoulder"));
  }
  const swapped = PM.applySwap(p, di, ii, opts[0]);
  assert.equal(swapped.days[di].items[ii].name, opts[0]); assert.equal(swapped.days[di].items[ii].sets, it.sets); assert.equal(p.days[di].items[ii].name, it.name, "original untouched");
  assert.throws(() => PM.applySwap(p, di, ii, "Barbell Bench Press"));
  assert.throws(() => PM.applySwap(p, di, ii, "Lateral Raises"));
});
test("plain-words reasons cover every answer, and a rebuild lists what changed", () => {
  const p = PG.generateProgram({ ...base, injuries: ["Knee"] }), why = PM.explainProgram(p, { benchPress5RM: 200 });
  for (const k of ["Focus", "Experience", "Schedule", "Equipment", "Working around"]) assert.ok(why.some(([x]) => x === k), k);
  assert.match(why.find(([k]) => k === "Working around")[1], /Knee/);
  const q = PG.generateProgram({ ...base, priorities: ["conditioning", "fatloss"], daysPerWeek: 5 });
  const changes = PM.explainChanges(p, q).join("\n");
  assert.match(changes, /Priorities: Build muscle > Get stronger > Longevity & healthspan → Conditioning/);
  assert.match(changes, /Days per week: 4 → 5/); assert.match(changes, /Injuries: Knee → none/);
  assert.deepEqual(PM.explainChanges(p, structuredClone(p)), []); // no changes: no card, nothing said
});

// ---------- Generator quality (audit 2026-11-29) ----------
const clashes = p => p.days.filter((d, i) => { const n = p.days[(i + 1) % p.days.length]; return p.days.length > 1 && PG.daysClash(d, n) && (n.day - d.day + 7) % 7 === 1; }).length;
test("E2: no back-to-back hard days for the same region in any sweep case; muscle/strength-first 4-day weeks lift 4 days", () => {
  const bad = [];
  for (const top of PG.PRIORITY_IDS) for (const sec of PG.PRIORITY_IDS) if (sec !== top) for (const age of [25, 62]) for (const d of [4, 5, 6, 7]) for (const len of [45, 60, 90]) {
    const p = PG.generateProgram({ priorities: [top, sec], age, daysPerWeek: d, sessionLength: len, trainingYears: 2 });
    if (clashes(p)) bad.push(`${top}>${sec} ${age} ${d}d ${len}m`);
    if (d === 4 && ["muscle", "strength"].includes(top)) assert.equal(p.days.filter(x => x.kind === "strength").length, 4, `${top}>${sec} ${age} ${len}m`);
  }
  assert.deepEqual(bad, []);
});
test("E1: muscle-first programs reach MEV for every group (age-scaled) when there is time and gear", () => {
  const mev = Object.fromEntries(LANDMARKS.map(l => [l.group, l.mev])), bad = [];
  for (const sec of PG.PRIORITY_IDS.slice(1)) for (const age of [25, 45, 62]) for (const d of [4, 5, 6]) for (const len of [60, 90]) for (const sex of ["male", "female"]) for (const eq of ["Full Gym", "Home Gym", "Minimal", "Bodyweight"]) {
    const p = PG.generateProgram({ priorities: ["muscle", sec], age, sex, daysPerWeek: d, sessionLength: len, equipment: eq, trainingYears: 2 });
    const v = PG.weeklySets(p), k = PG.ageTier(age).volume;
    for (const g of SP.MUSCLE_GROUPS) {
      // Known limit: bodyweight-only has no curl in the exercise catalog, so biceps only get the 0.5 credit from rows.
      if (eq === "Bodyweight" && g === "Biceps") continue;
      if (v[g] < mev[g] * k - 0.01) bad.push({ text: `${sec} ${age} ${d}d ${len}m ${sex} ${eq} ${g} ${v[g]} < ${mev[g] * k}`, len, gap: mev[g] * k - v[g] });
    }
  }
  // Known trade-off: sessions never run more than SLACK (6) minutes over the asked length (fitTime enforces it), so at
  // 60 minutes a #2 priority that takes session time (a conditioning finisher, mobility block or power block) can leave a
  // small group up to 2 sets short.
  const real = bad.filter(b => b.len > 60 || b.gap > 2.01);
  assert.deepEqual(real.map(b => b.text), []);
  // 24 before the time limit was enforced (sessions ran up to ~10 minutes over); all near-misses are at 60 minutes.
  assert.ok(bad.length <= 60, `${bad.length} near-misses:\n${bad.map(b => b.text).join("\n")}`);
});
test("E3: no item of any kind (lift, drill, warm-up, finisher) loads a marked injury", () => {
  for (const area of PG.INJURY_AREAS) for (const top of PG.PRIORITY_IDS) for (const eq of ["Full Gym", "Bodyweight"]) for (const age of [25, 62]) {
    const p = PG.generateProgram({ ...base, priorities: [top], equipment: eq, age, injuries: [area] });
    const bad = p.days.flatMap(d => d.items).filter(it => PG.injuryFlags(it.name.replace(/^Warm-up:\s*/, "")).includes(area)).map(it => it.name);
    assert.deepEqual(bad, [], `${area} ${top} ${eq} ${age}`);
  }
});
test("E4: quads, hamstrings, back and chest get two days a week whenever there are 3+ lifting days (60+ min sessions)", () => {
  const bad = [];
  for (const top of PG.PRIORITY_IDS) for (const sec of PG.PRIORITY_IDS) if (sec !== top) for (const age of [25, 45, 62]) for (const d of [3, 4, 5]) for (const len of [60, 90]) for (const eq of ["Full Gym", "Bodyweight"]) {
    const p = PG.generateProgram({ priorities: [top, sec], age, daysPerWeek: d, sessionLength: len, equipment: eq, trainingYears: 2 });
    const ld = p.days.filter(x => x.items.some(i => i.kind === "lift"));
    if (ld.length < 3) continue;
    for (const g of ["Quads", "Hamstrings", "Back", "Chest"]) if (ld.filter(x => x.items.some(i => i.kind === "lift" && (i.muscles[g] || 0) >= 0.5)).length < 2) bad.push(`${top}>${sec} ${age} ${d}d ${len}m ${eq} ${g}`);
  }
  assert.deepEqual(bad, []);
});
test("generator audit >= 90 across a broad matrix with 60+ minute sessions (documented exceptions only)", () => {
  const low = [];
  let n = 0;
  for (const top of PG.PRIORITY_IDS) for (const sec of PG.PRIORITY_IDS) if (sec !== top) for (const age of [25, 45, 62]) for (const d of [2, 3, 4, 5, 6, 7]) for (const len of [60, 90]) for (const eq of ["Full Gym", "Home Gym", "Bodyweight"]) {
    const p = PG.generateProgram({ priorities: [top, sec], age, daysPerWeek: d, sessionLength: len, equipment: eq, trainingYears: 2 }); n++;
    for (const g of SP.MUSCLE_GROUPS) assert.ok(PG.weeklySets(p)[g] <= p.targets[g].mrv + 1e-9);
    if (p.audit.score < 90) low.push(`${top}>${sec} ${age} ${d}d ${len}m ${eq}: ${p.audit.score}`);
  }
  // Why some miss: 2-3 bodyweight days cannot fit calf, core and arm work in an hour (time and gear are hard limits).
  assert.ok(low.every(l => / [23]d .*Bodyweight/.test(l)), low.join("\n"));
  assert.ok(low.length <= n * 0.01, `${low.length}/${n}`);
});

// science.mjs (the v7 evidence audit) as an independent check of generated programs.
const SCI_MUSCLE = { Chest: "chest", Back: "back", Shoulders: "shoulders", Quads: "legs", Hamstrings: "posterior", Glutes: "posterior", Calves: "calves", Core: "core", Biceps: "arms", Triceps: "arms" };
function toScience(p) {
  const sessions = p.days.map((d, di) => ({ name: d.label, exercises: PM.dayPlan(p, di, 1).filter(x => x.kind === "lift").map(x => {
    const it = d.items.find(i => i.name === (x.baseName || x.name)), top = Object.entries(it.muscles).sort((a, b) => b[1] - a[1])[0]?.[0];
    return { name: x.name, sets: x.sets, low: x.repMin, high: x.repMax ?? x.repMin, rir: x.rir, rest: x.restSec, muscle: SCI_MUSCLE[top] };
  }) }));
  // What the app really does: SmartCoach double progression recalibrated by logged RIR/e1RM, the generated mesocycle
  // (ramp + scheduled deload), SmartCoach fatigue deloads (needsDeload) and plateau resets (isStalled).
  return { sessions, science: { days: p.days.length, progression: "double+rir", mesocycle: p.meso.weeks.map(w => ({ volume: w.volumeFactor, deload: w.deload })),
    deload: { scheduled: true, fatigueTriggered: true }, plateauDetection: true, level: { Beginner: "beginner", Intermediate: "intermediate" }[p.experience] || "advanced" } };
}
test("science.mjs cross-check: muscle- or strength-first programs (3+ days, 60+ min) score >= 90 in at least 90% of cases", () => {
  const scores = [];
  for (const top of ["muscle", "strength"]) for (const sec of PG.PRIORITY_IDS) if (sec !== top) for (const age of [25, 45, 62]) for (const d of [3, 4, 5, 6]) for (const len of [60, 90]) for (const eq of ["Full Gym", "Home Gym", "Bodyweight"]) {
    scores.push(S.auditProgram(toScience(PG.generateProgram({ priorities: [top, sec], age, daysPerWeek: d, sessionLength: len, equipment: eq, trainingYears: 2 })), {}).score);
  }
  // Why not all: science.mjs scores every program against whole-body hypertrophy landmarks (MEV for all seven groups,
  // credited one muscle per exercise) and rewards rep-range undulation per muscle. 3-day x 60-min weeks with a #2 priority
  // that takes time (mobility, conditioning, longevity) and 55+ joint-safe weeks (no sets under 8 reps) land at 79-89.
  assert.ok(scores.filter(s => s >= 90).length >= scores.length * 0.9, `${scores.filter(s => s >= 90).length}/${scores.length}`);
  assert.ok(Math.min(...scores) >= 75, `min ${Math.min(...scores)}`);
});

// ---------- Guard: the prebuilt programs and the library UI stay archived ----------
const CATALOG_NAMES = ["Push-Pull-Legs", "PPL x6", "Upper-Lower Split", "Full Body 3x", "Starting Strength", "5x5 Strength", "Powerlifting Peaking", "Bodybuilding Bro Split",
  "Circuit Training", "Fat Loss Shred", "Athlete Performance", "Olympic Lifting", "Calisthenics Foundations", "Longevity & Mobility", "Time-Crunched 2x", "Home Dumbbell Only"];
const LIBRARY_UI = ["Pre-Built Programs", "Combine Programs", "Quick Program Builder", "Create Your Own Workout", "Choose Your Program", "Program Combiner", "Reset to Classic 12-Week"];
export const FORBIDDEN = [...CATALOG_NAMES, ...LIBRARY_UI];
test("guard: no prebuilt program, library, combiner or custom editor in any shipped file, the precache list or build/web", () => {
  const root = new URL("../../../", import.meta.url), app = new URL("../", import.meta.url);
  const files = JSON.parse(readFileSync(new URL("scripts/build-web.mjs", root), "utf8").match(/const FILES = (\[[^\]]*\])/)[1]);
  const sw = readFileSync(new URL("sw.js", app), "utf8"), precache = JSON.parse(sw.match(/const FILES=(\[[^\]]*\])/)[1].replace(/'/g, '"'));
  for (const f of ["programs.mjs", "native-programs.mjs"]) {
    assert.ok(!files.includes(f), `build-web ships ${f}`); assert.ok(!precache.includes(f), `sw.js precaches ${f}`);
    assert.ok(!existsSync(new URL(f, app)), `${f} is back in Web/local-app`);
  }
  const texts = files.filter(f => /\.(mjs|html|css|js|webmanifest)$/.test(f)).map(f => [f, readFileSync(new URL(f, app), "utf8")]);
  const built = new URL("build/web/", root);
  if (existsSync(built)) for (const f of readdirSync(built).filter(f => /\.(mjs|html|css|js)$/.test(f))) texts.push(["build/web/" + f, readFileSync(new URL(f, built), "utf8")]);
  for (const [f, src] of texts) for (const name of FORBIDDEN) assert.ok(!src.includes(name), `${f} mentions "${name}"`);
  for (const [f, src] of texts) assert.doesNotMatch(src, /from "\.\/(native-)?programs\.mjs"/, `${f} imports an archived module`);
  assert.ok(existsSync(new URL("_archive/prebuilt-programs-2026-11-29/web/programs.mjs", root)), "archived copy kept in the repo");
});
test("rebuild: continue keeps the mesocycle week, restart goes back to week 1; rolling sets today's Day", async () => {
  const PMm = await import("../program-model.mjs"), PGm = await import("../program-generator.mjs"), P = await import("../plan-text.mjs");
  const DAYMS = 86400000, t0 = Date.UTC(2026, 10, 2, 12), t = {};
  PMm.buildFromAnswers(t, PGm.defaultAnswers(), t0);
  const later = t0 + 15 * DAYMS;
  const w = PMm.mesoPosition(t, later).week;
  assert.ok(w > 1);
  PMm.buildFromAnswers(t, { ...PGm.defaultAnswers(), age: 50 }, later, { continueMeso: true });
  assert.equal(PMm.mesoPosition(t, later).week, w);
  PMm.buildFromAnswers(t, { ...PGm.defaultAnswers(), scheduleMode: "rolling", daysOn: 2, daysOff: 1 }, later, { continueMeso: false });
  assert.equal(PMm.mesoPosition(t, later).week, 1);
  assert.equal(P.todaysWorkout(t, new Date(later)).dayOfWeek, "Day 1");
  assert.equal(P.todaysWorkout(t, new Date(later + 2 * DAYMS)).dayOfWeek, "Day 1", "nothing done yet: the plan waits at Day 1, it does not move on without you");
  const mains = t.schedule.filter(w => /^Day \d+$/.test(w.dayOfWeek) && !t.customProgram.days[w.dayIndex].session);
  const done = (k, at) => ({ id: `s${k}`, date: new Date(at).toISOString(), programName: mains[k - 1].workoutType, dayIndex: mains[k - 1].dayIndex });
  t.sessions = [done(1, later), done(2, later + DAYMS)];
  assert.equal(P.todaysWorkout(t, new Date(later + 2 * DAYMS)), null, "after two training days the third day is a rest day");
  assert.equal(P.todaysWorkout(t, new Date(later + 3 * DAYMS)).dayOfWeek, "Day 1", "then the cycle starts again");
});
test("skipToDeload moves the current calendar week onto the mesocycle deload week and fatigueFlagged detects effort creep", async () => {
  const PMm = await import("../program-model.mjs"), PGm = await import("../program-generator.mjs");
  const t0 = Date.UTC(2026, 10, 2, 12), t = {};
  PMm.buildFromAnswers(t, PGm.defaultAnswers(), t0);
  assert.equal(PMm.mesoPosition(t, t0).deload, false);
  assert.equal(PMm.skipToDeload(t, t0), true);
  assert.equal(PMm.mesoPosition(t, t0).deload, true);
  const lift = t.customProgram.days.flatMap(d => d.items).find(i => i.kind === "lift");
  const name = PMm.displayName(lift.name, PMm.itemImplement(lift, t.customProgram));
  // 3 sessions with climbing effort (RIR 3 → 2 → 0) at same load triggers fatigueFlagged
  t.sessions = [0, 1, 2].map((k, i) => ({
    date: (t0 / 1000) + i * 86400 * 3,
    exercises: [{ key: name, name, sets: [{ weight: 100, reps: 8, rir: [3, 2, 0][i], completed: true }] }],
  }));
  assert.ok(PMm.fatigueFlagged(t).includes(name));
});

test("coach escape hatch: missed reps flag form checks, stalled sore lifts flag pain triage", () => {
  const prog = (injuries = []) => ({ answers: { injuries }, days: [{ kind: "strength", items: [{ kind: "lift", baseName: "Barbell Bench Press", name: "Barbell Bench Press", reps: "8-12", sets: 3 }] }] });
  const ses = (day, reps, rir, w = 200) => ({ date: `2026-11-${String(day).padStart(2, "0")}T10:00:00.000Z`, programName: "Upper", exercises: [{ key: "bench", name: "Barbell Bench Press", sets: [{ weight: w, reps, rir, completed: true }] }] });
  const grinding = [1, 4, 7, 10].map(d => ses(d, d < 7 ? 10 : 6, 1));
  const form = PM.coachFlags({ sessions: grinding }, prog());
  assert.equal(form.length, 1); assert.equal(form[0].kind, "form"); assert.equal(form[0].lift, "Barbell Bench Press");
  assert.match(form[0].text, /Drop the weight about 10%/); assert.doesNotMatch(form[0].text, /coach|@/i);
  const stalled = [1, 4, 7, 10, 13].map(d => ses(d, 8, 2));
  const pain = PM.coachFlags({ sessions: stalled }, prog(["Shoulder"]));
  assert.equal(pain.length, 1); assert.equal(pain[0].kind, "pain"); assert.deepEqual(pain[0].areas, ["Shoulder"]); assert.match(pain[0].text, /pain plan/); assert.doesNotMatch(pain[0].text, /coach|@/i);
  assert.deepEqual(PM.coachFlags({ sessions: [] }, prog()), []);
  assert.deepEqual(PM.coachFlags({ sessions: stalled }, prog()), []);
});

test("completion matches the exact program day, never a same-named sibling", () => {
  const wk = PM.weekStart(Date.now()), now = new Date();
  const wd = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][now.getDay()];
  const other = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].find(d => d !== wd);
  const logged = { id: "s1", date: now.toISOString(), programName: "Midday · Accessories" };
  const t = { sessions: [logged] };
  assert.ok(PM.dayDoneThisWeek(t, wk, { label: "Midday · Accessories", weekday: wd, dayIndex: 5 }));
  assert.ok(!PM.dayDoneThisWeek(t, wk, { label: "Midday · Accessories", weekday: other, dayIndex: 6 }), "same label, other weekday");
  assert.ok(!PM.dayDoneThisWeek(t, wk, { label: "Afternoon Zone 2", weekday: wd, dayIndex: 6 }), "other label");
  const indexed = { sessions: [{ ...logged, dayIndex: 5 }] };
  assert.ok(PM.dayDoneThisWeek(indexed, wk, { label: "Midday · Accessories", weekday: other, dayIndex: 5 }), "dayIndex decides when recorded");
  assert.ok(!PM.dayDoneThisWeek(indexed, wk, { label: "Midday · Accessories", weekday: wd, dayIndex: 7 }), "dayIndex mismatch");
  assert.ok(!PM.dayDoneThisWeek(t, wk + 7 * 864e5, { label: "Midday · Accessories", weekday: wd, dayIndex: 5 }), "last week does not count");
  assert.ok(PM.dayDoneThisWeek(t, wk, { label: "Midday · Accessories", weekday: "Day 1", dayIndex: null }), "rolling days fall back to the label");
  assert.ok(!PM.dayDoneThisWeek({ sessions: [] }, wk, { label: "Midday · Accessories", weekday: wd, dayIndex: 5 }));
});

test("metcon prescriptions: emom rounds, tabata 8x20, amrap logs rounds, myo/rest-pause minis", () => {
  const ex = kind => ({ name: "Test", kind, tracking: "timed", protocol: kind === "metcon" ? undefined : "myo", targetSets: 3, baseSets: 3 });
  const em = PM.prescribeSets({ ...ex("metcon"), kind: "metcon", protocol: "emom", rounds: 10, minutes: 10, movements: [{ name: "Pushups", reps: 8 }, { name: "Bodyweight Squats", reps: 12 }] }, null, {}, {});
  assert.equal(em.sets.length, 10);
  assert.ok(em.sets.every(s => s.reps === 20 && s.completed === false));
  assert.match(em.note, /minute/);
  const tb = PM.prescribeSets({ ...ex("metcon"), protocol: "tabata", rounds: 8, minutes: 4, movements: [{ name: "Burpees" }] }, null, {}, {});
  assert.equal(tb.sets.length, 8); assert.ok(tb.sets.every(s => s.durationSecs === 20));
  const am = PM.prescribeSets({ ...ex("metcon"), protocol: "amrap", minutes: 15, rounds: 0, movements: [{ name: "Pushups", reps: 8 }] }, null, {}, {});
  assert.deepEqual(am.sets, []);
  const myo = PM.prescribeSets({ name: "Lateral Raises", kind: "lift", tracking: "weighted", protocol: "myo", activation: 10, miniSets: 2, miniReps: 5, targetSets: 3, baseSets: 3, targetRepMin: 10, targetRepMax: 15, targetRir: 2 }, null, { rir: 2 }, { profile: {} });
  assert.equal(myo.sets.length, 3);
  assert.equal(myo.sets[0].reps, 10); assert.equal(myo.sets[1].reps, 5); assert.equal(myo.sets[2].reps, 5);
  assert.ok(myo.sets.every(s => s.completed === false));
  const rp = PM.prescribeSets({ name: "Dumbbell Curl", kind: "lift", tracking: "weighted", protocol: "restpause", activation: 8, miniSets: 2, targetSets: 3, baseSets: 3, targetRepMin: 6, targetRepMax: 10, targetRir: 2 }, null, { rir: 2 }, { profile: {} });
  assert.equal(rp.sets.length, 3); assert.ok(rp.sets[0].reps >= rp.sets[1].reps);
});

test("intensifiers keep activation-then-minis when owned weights cap the load", () => {
  // The rack topping out must not flatten a rest-pause/myo row into straight sets: the protocol IS the progression.
  const answers = { equipment: "Home Gym", weights: { dumbbell: [5, 10, 15] }, weightsUnit: "lb", age: 35, sex: "male" };
  const program = { answers, primaryGoal: "Build Muscle", experience: "Intermediate", meso: { loadingWeeks: 3, weeks: [{ rir: 1 }] } };
  const prev = [{ reps: 17, weight: 30, rir: 1, completed: true }, { reps: 9, weight: 30, rir: 0, completed: true }, { reps: 9, weight: 30, rir: 0, completed: true }];
  const sessions = [{ id: "s1", date: new Date(NOW - 3 * DAY).toISOString(), programName: "x", exercises: [{ key: "dumbbell curl", name: "Dumbbell Curl", sets: prev }] }];
  const ex = { name: "Dumbbell Curl", key: "dumbbell curl", baseName: "Dumbbell Curl", kind: "lift", tracking: "weighted", implement: "dumbbell", protocol: "restpause", activation: 17, miniSets: 2, miniReps: 9, targetSets: 3, baseSets: 3, targetRepMin: null, targetRepMax: null, targetRir: 1 };
  const rx = PM.prescribeSets(ex, program, { week: 1, rir: 1 }, { sessions, profile: {}, unit: "lb", now: NOW });
  assert.deepEqual(rx.sets.map(s => s.weight), [15, 15, 15], "snapped to the heaviest owned dumbbell");
  assert.equal(rx.sets.length, 3);
  assert.ok(rx.sets[0].reps >= 17 && rx.sets[0].reps <= 21, `activation set, got ${rx.sets[0].reps}`);
  assert.deepEqual([rx.sets[1].reps, rx.sets[2].reps], [9, 9], "mini-sets stay small");
  assert.match(rx.note, /rest 20 seconds/, "the intensifier note stands, not the outgrown note");
  const myoPrev = [{ reps: 10, weight: 30, rir: 1, completed: true }, { reps: 5, weight: 30, rir: 0, completed: true }, { reps: 5, weight: 30, rir: 0, completed: true }];
  const myoSessions = [{ id: "s2", date: new Date(NOW - 3 * DAY).toISOString(), programName: "x", exercises: [{ key: "dumbbell curl", name: "Dumbbell Curl", sets: myoPrev }] }];
  const myo = { ...ex, protocol: "myo", activation: 10, miniSets: 2, miniReps: 5 };
  const mrx = PM.prescribeSets(myo, program, { week: 1, rir: 1 }, { sessions: myoSessions, profile: {}, unit: "lb", now: NOW });
  assert.deepEqual(mrx.sets.map(s => s.weight), [15, 15, 15]);
  assert.equal(mrx.sets.length, 3);
  assert.ok(mrx.sets[0].reps >= 10 && mrx.sets[0].reps <= 14, `myo activation set, got ${mrx.sets[0].reps}`);
  assert.deepEqual([mrx.sets[1].reps, mrx.sets[2].reps], [5, 5], "myo minis stay small");
});

test("chipper prescription: one row per movement, for time", () => {
  const rx = PM.prescribeSets({ kind: "metcon", protocol: "chipper", minutes: 15, rounds: 1, restSecs: 60, movements: [{ name: "Pushups", reps: 20 }, { name: "Bodyweight Squats", reps: 30 }] }, null, {}, {});
  assert.equal(rx.sets.length, 2);
  assert.deepEqual(rx.sets.map(s => s.reps), [20, 30]);
  assert.ok(rx.sets.every(s => s.completed === false));
  assert.match(rx.note, /for time/i);
});

test("audit: makeExercise preserves plan kind so kind-gated logger paths fire", () => {
  // Regression: makeExercise dropped `kind`, so metconSets, the metcon card, AMRAP logging and
  // the cardio RPE picker were dead in production while unit tests hand-built kind-bearing objects.
  const amrap = makeExercise({ kind: "metcon", protocol: "amrap", name: "AMRAP 12: Pushups 10", sets: 0, reps: "", minutes: 12, seconds: 720, restSecs: 0, rounds: 0, movements: [{ name: "Pushups", reps: 10 }] });
  assert.equal(amrap.kind, "metcon");
  assert.equal(amrap.tracking, "timed");
  const arx = PM.prescribeSets(amrap, null, {}, {});
  assert.deepEqual(arx.sets, []);
  assert.match(arx.note, /As many rounds as you can/);
  const emom = makeExercise({ kind: "metcon", protocol: "emom", name: "EMOM 10: Pushups 8", sets: 10, reps: "", minutes: 10, seconds: 60, restSecs: 60, rounds: 10, movements: [{ name: "Pushups", reps: 8 }] });
  assert.equal(emom.kind, "metcon");
  const erx = PM.prescribeSets(emom, null, {}, {});
  assert.equal(erx.sets.length, 10);
  assert.match(erx.note, /every minute/);
  const z2 = makeExercise({ kind: "cardio", name: "Zone 2: Bike", sets: 30, minutes: 30, seconds: 1800 });
  assert.equal(z2.kind, "cardio");
  assert.ok(z2.tracking === "timed" && ["cardio", "intervals", "metcon"].includes(z2.kind), "RPE picker gate inputs present");
  const lift = makeExercise({ kind: "lift", name: "Bench Press", sets: 3, repMin: 8, repMax: 12 });
  assert.equal(lift.kind, "lift");
  assert.equal(PM.prescribeSets(lift, null, { rir: 2 }, { profile: {} }).sets.length, 3);
  // Fallback path: a metcon notation string re-parsed off a schedule must also carry kind.
  const fb = makeExercise("EMOM 12: Deadlift 5, Push-ups 10");
  assert.equal(fb.kind, "metcon");
  assert.deepEqual(fb.movements, [{ name: "Deadlift", reps: 5 }, { name: "Push-ups", reps: 10 }]);
  assert.equal(PM.prescribeSets(fb, null, {}, {}).sets.length, 12);
});

test("chipper prescription: three movements scale the row count", () => {
  const rx = PM.prescribeSets({ kind: "metcon", protocol: "chipper", minutes: 15, rounds: 1, restSecs: 60, movements: [{ name: "Pushups", reps: 20 }, { name: "Bodyweight Squats", reps: 30 }, { name: "Mountain Climbers", reps: 20 }] }, null, {}, {});
  assert.equal(rx.sets.length, 3);
  assert.deepEqual(rx.sets.map(s => s.reps), [20, 30, 20]);
  assert.ok(rx.sets.every(s => s.completed === false && s.weight === 0));
  assert.match(rx.note, /for time/i);
});
