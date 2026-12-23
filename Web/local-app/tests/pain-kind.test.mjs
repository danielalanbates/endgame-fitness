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
  assert.deepEqual([...PS.TODAY_CHOICES], ["keep", "stop", "route"]);
});

test("the pain sheet asks where, what kind and which set, and offers the three choices for today", () => {
  const v = src("views-train.mjs"), a = src("app.mjs");
  for (const name of ["painArea", "painKind", "painSet", "painSeverity", "painToday", "painNote"]) assert.match(v, new RegExp(`name="${name}"`), name);
  assert.doesNotMatch(v, /name="painSkip"/, "the ticked-by-default skip box is gone");
  assert.match(v, /PS\.todayDefault\(\{ severity: sev, area, kind \}\)/);
  assert.match(v, /A sore rib or chest muscle that hurts when you press on it or twist belongs under Ribs or chest wall/);
  assert.match(v, /actions\.painStopHere = /);
  assert.match(v, /\.find\(a => a !== "Head" && a !== "Chest" && PR\.PAIN_AREAS\.includes\(a\)\)/, "a pressing lift never opens the sheet on Chest: there the word means pressure in the chest");
  assert.match(a, /kind: val\("painKind"\) \|\| null, set: val\("painSet"\) \|\| null/);
  assert.match(a, /today === "route" \? actions\.painInWorkout\?\.\(ei, area\) \|\| "" : today === "stop" \? actions\.painStopHere\?\.\(ei\)/);
  assert.match(src("core.mjs"), /kind: e\.kind \?\? null, set: e\.set \?\? null/, "the account gets the two new fields");
});
