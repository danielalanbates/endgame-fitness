// pain-kind.test.mjs — a pain entry can say what kind of pain it was and which set it came on, a sore rib is not chest pain,
// and logging pain in a workout no longer skips anything unless the player says so.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Daniel (2026-12-22): "it would also be useful if the user could select which set caused pain, so that it doesn't just auto-delete
// the exercise or movement pattern by default … i had a sharp bone twinge pain in my rib. i would not call that a joint or muscle
// pain, and selecting chest pain makes the app think i'm dying."
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as PR from "../pain-rules.mjs";
import * as PP from "../pain-plan.mjs";
import * as PS from "../pain-skip.mjs";

const NOW = 1_800_000_000;
const ev = (more = {}) => ({ id: "pain-0001-abcd", exercise: "Dumbbell Bench Press", severity: 3, at: NOW, ...more });
const src = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");

test("kind and set are optional, kept when valid and refused when not", () => {
  const plain = PR.validatePainEvent(ev(), NOW);
  assert.equal(plain.kind, null); assert.equal(plain.set, null);
  const full = PR.validatePainEvent(ev({ area: "Ribs", kind: "bone", set: "2" }), NOW);
  assert.equal(full.area, "Ribs"); assert.equal(full.kind, "bone"); assert.equal(full.set, 2);
  assert.equal(PR.validatePainEvent(ev({ kind: "", set: "" }), NOW).kind, null, "Not sure is stored as nothing");
  assert.throws(() => PR.validatePainEvent(ev({ kind: "ghost" }), NOW), /kind/);
  for (const bad of [0, -1, 100, 1.5, "x"]) assert.throws(() => PR.validatePainEvent(ev({ set: bad }), NOW), /set/, `set ${bad}`);
  assert.deepEqual([...PR.PAIN_KINDS], ["muscle", "joint", "bone", "nerve"]);
});

test("a sore rib has its own area: it never gets the stop-everything chest advice", () => {
  assert.ok(PR.PAIN_AREAS.includes("Ribs")); assert.ok(PR.PAIN_AREAS.includes("Chest"));
  assert.equal(PP.areaLabel("Ribs"), "Ribs or chest wall"); assert.equal(PP.areaLabel("Chest"), "Chest (pressure or tightness)"); assert.equal(PP.areaLabel("Knee"), "Knee");
  const events = [PR.validatePainEvent(ev({ area: "Ribs", kind: "bone", severity: 3 }), NOW)];
  const plan = PP.painPlan({ exercise: "Dumbbell Bench Press", events, now: NOW });
  assert.equal(plan.area, "Ribs"); assert.equal(plan.level, "watch", "one mild entry eases the lift; it does not remove it");
  assert.doesNotMatch(plan.avoid, /Stop exercising/); assert.match(plan.avoid, /pressing/);
  assert.equal(plan.kind, "bone"); assert.match(plan.kindNote, /bone pain/); assert.match(plan.kindNote, /should not be trained through/);
  assert.ok(plan.redFlags.some(x => /not rib pain: stop and call emergency services/.test(x)), "the heart warning is still there, as the thing to rule out");
  const chest = PP.painPlan({ area: "Chest", events: [PR.validatePainEvent(ev({ area: "Chest" }), NOW)], now: NOW });
  assert.match(chest.avoid, /Stop exercising/, "chest pressure keeps its urgent advice");
  for (const a of PR.PAIN_AREAS) assert.ok(PP.AREA_TIPS[a], `tips for ${a}`);
  for (const [k] of PP.KINDS) assert.ok(PP.KIND_NOTES[k], `a note for ${k}`);
  assert.equal(PP.painPlan({ exercise: "Dumbbell Bench Press", events: [PR.validatePainEvent(ev(), NOW)], now: NOW }).kindNote, "", "no kind named: no extra paragraph");
});

test("in a workout a twinge changes nothing by itself; worse pain stops the exercise; severe pain or chest pressure routes around the area", () => {
  assert.equal(PS.todayDefault({ severity: 1 }), "keep");
  assert.equal(PS.todayDefault({ severity: 3, area: "Ribs", kind: "muscle" }), "keep");
  assert.equal(PS.todayDefault({ severity: 2, area: "Ribs", kind: "bone" }), "keep");
  assert.equal(PS.todayDefault({ severity: 3, kind: "bone" }), "stop", "moderate bone pain does not default to carrying on");
  assert.equal(PS.todayDefault({ severity: 3, kind: "nerve" }), "stop");
  assert.equal(PS.todayDefault({ severity: 5, area: "Knee" }), "stop");
  assert.equal(PS.todayDefault({ severity: 7, area: "Knee" }), "route");
  assert.equal(PS.todayDefault({ severity: 1, area: "Chest" }), "route");
  assert.equal(PS.todayDefault({ severity: 2, area: "Head" }), "route", "head pain reads as a same-day headache: today adjusts");
  assert.equal(PS.todayDefault({ severity: 8, area: "Head" }), "route", "even severe head pain routes today rather than carrying on");
  assert.deepEqual([...PS.TODAY_CHOICES], ["keep", "stop", "route"]);
});

test("the pain sheet asks where, what kind and which set, and offers the three choices for today", () => {
  const v = src("views-train.mjs"), a = src("app.mjs");
  for (const name of ["painArea", "painKind", "painSeverity", "painToday", "painNote"]) assert.match(v, new RegExp(`name="${name}"`), name);
  assert.doesNotMatch(v, /name="painSet"/, "the set dropdown is gone: chips like the questionnaire");
  assert.ok(v.indexOf("What kind of pain") < v.indexOf(">Where<"), "kind comes before where");
  assert.match(v, /data-act="painSet"/, "set chips toggle on the sheet");
  assert.doesNotMatch(v, /name="painSkip"/, "the ticked-by-default skip box is gone");
  assert.match(v, /PS\.todayDefault\(\{ severity: sev, area, kind \}\)/);
  assert.match(v, /A sore rib or chest muscle that hurts when you press on it or twist belongs under Ribs or chest wall/);
  assert.match(v, /actions\.painStopHere = /);
  assert.match(v, /\.find\(a => a !== "Head" && a !== "Chest" && PR\.PAIN_AREAS\.includes\(a\)\)/, "a pressing lift never opens the sheet on Chest: there the word means pressure in the chest");
  assert.match(a, /kind: val\("painKind"\) \|\| null, set: ui\.sheet\?\.set \?\? null/, "the saved set is the chip picked on the sheet");
  assert.match(a, /today === "route" \? actions\.painInWorkout\?\.\(ei, area\) \|\| "" : today === "stop" \? actions\.painStopHere\?\.\(ei\)/);
  assert.match(src("core.mjs"), /kind: e\.kind \?\? null, set: e\.set \?\? null/, "the account gets the two new fields");
});

test("the kind of pain and the set it came on decide how soon a lift is stopped", () => {
  const DAY = 86400, at = d => NOW - d * DAY;
  const level = evs => PR.restrictionFor(evs, NOW).level, why = evs => PR.restrictionFor(evs, NOW).reasons.join("; ");
  const e = (severity, more = {}) => PR.validatePainEvent(ev({ severity, ...more }), NOW);
  // Not said, or joint pain: as before, twice at 4 or more stops the lift.
  assert.equal(level([e(5, { at: at(1) })]), "watch");
  assert.equal(level([e(5, { at: at(1) }), e(4, { at: at(6) })]), "stop");
  assert.equal(level([e(5, { at: at(1), kind: "joint" }), e(4, { at: at(6), kind: "joint" })]), "stop");
  // Bone or nerve pain is not trained through: once at 4 or more is enough.
  for (const kind of ["bone", "nerve"]) {
    assert.equal(level([e(4, { at: at(1), kind })]), "stop", kind);
    assert.match(why([e(4, { at: at(1), kind })]), /bone or nerve pain/);
    assert.equal(level([e(3, { at: at(1), kind })]), "watch", `mild ${kind} pain is watched`);
  }
  // Muscle pain, or pain that only came on in the third set or later: the lift drops a set first, and stops the third time.
  const muscle = n => Array.from({ length: n }, (_, i) => e(5, { at: at(1 + i * 3), kind: "muscle" }));
  assert.equal(level(muscle(2)), "watch"); assert.equal(level(muscle(3)), "stop"); assert.match(why(muscle(3)), /three times/);
  const late = n => Array.from({ length: n }, (_, i) => e(5, { at: at(1 + i * 3), set: 3 + i }));
  assert.equal(level(late(2)), "watch"); assert.equal(level(late(3)), "stop");
  assert.equal(level([e(5, { at: at(1), set: 4 }), e(5, { at: at(4), set: 1 })]), "stop", "pain on the first set is the movement, not fatigue");
  assert.equal(level([e(5, { at: at(1), kind: "muscle" }), e(5, { at: at(4), kind: "joint" })]), "stop");
  // Severe pain stops at once, whatever kind or set.
  assert.equal(level([e(7, { at: at(1), kind: "muscle", set: 5 })]), "stop");
  // The area follows the same rule.
  assert.deepEqual(PR.stopAreas([e(4, { at: at(1), area: "Ribs", kind: "bone" })], NOW), ["Ribs"]);
  assert.deepEqual(PR.stopAreas([e(5, { at: at(1), area: "Knee", kind: "muscle" }), e(5, { at: at(3), area: "Knee", kind: "muscle" })], NOW), []);
  assert.deepEqual(PR.stopAreas([e(5, { at: at(1), area: "Knee" }), e(5, { at: at(3), area: "Knee" })], NOW), ["Knee"]);
  assert.equal(src("pain-rules.mjs"), src("../../Server/functions/_lib/pain-rules.mjs"), "the server keeps the same rules");
});

test("a held sore rib keeps out what loads it, and leaves leg work, easy cardio and light arm work", async () => {
  const PG = await import("../program-generator.mjs"), SP = await import("../smart-planner.mjs");
  const ribs = n => PG.injuryFlags(n).includes("Ribs");
  for (const n of ["Barbell Bench Press", "Dumbbell Bench Press", "Neutral-Grip Dumbbell Press", "Push-ups", "Weighted Dips", "Dumbbell Flyes", "Pec Deck", "Pull-ups", "Lat Pulldowns", "Chest-Supported Rows",
    "Deadlifts", "Back Squats", "Plank", "Farmer's Carry", "Medicine Ball Slams", "Thoracic Rotations", "Cat-Cow", "Warm-up: Open-Book T-Spine Rotations (8 each side)", "Conditioning Finisher: 30 s hard / 30 s easy (Bike)"]) assert.ok(ribs(n), `${n} loads a sore rib`);
  for (const n of ["Leg Press", "Leg Extensions", "Leg Curls", "Bodyweight Squats", "Standing Calf Raises", "Dumbbell Curls", "Cable Pushdowns", "Lateral Raises", "Band Rows", "Glute Bridges", "Dead Bug",
    "Zone 2 Cardio (Brisk walk)", "Easy Walk", "Hip Flexor Stretch"]) assert.ok(!ribs(n), `${n} stays`);
  // A program built while the rib is held has none of it, in any kind of item, and still trains the legs.
  for (const equipment of ["Full Gym", "Home Gym", "Bodyweight"]) for (const top of ["muscle", "strength", "conditioning"]) {
    const p = PG.generateProgram({ ...PG.defaultAnswers(), priorities: [top], equipment, daysPerWeek: 4, trainingYears: 3 }, { painAreas: ["Ribs"] });
    const bad = p.days.flatMap(d => d.items).filter(it => ribs(it.name.replace(/^Warm-up:\s*/, ""))).map(it => it.name);
    assert.deepEqual(bad, [], `${equipment} ${top}`);
    assert.ok(p.days.some(d => d.items.some(it => it.kind === "lift" && (it.muscles.Quads || 0) >= 1)), `${equipment} ${top}: legs are still trained`);
  }
  // Without a held rib nothing changes: the bench press is still there.
  const free = PG.generateProgram({ ...PG.defaultAnswers(), priorities: ["muscle"], equipment: "Full Gym", daysPerWeek: 4, trainingYears: 3 });
  assert.ok(free.days.some(d => d.items.some(it => /Bench Press|Chest Press|Push-ups/.test(it.name))));
  assert.ok(SP.CATALOG.filter(m => !ribs(m.name)).length >= 30, "plenty is left to train with");
});
