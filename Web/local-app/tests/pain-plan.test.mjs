// pain-plan.test.mjs — the app's built-in answer to pain, and a guard that injury screens never point to an email.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as PP from "../pain-plan.mjs";
import * as PR from "../pain-rules.mjs";

const NOW = 1_800_000_000, DAY = 86400;
const ev = (id, exercise, severity, daysAgo, area = "Knee") => ({ id, exercise, key: PR.painKey(exercise), area, severity, timing: "during", at: NOW - daysAgo * DAY, note: "" });
const SQUAT = "Barbell Back Squats";

test("a severe entry stops the lift and its area, names the date it lifts, and says what the app already did", () => {
  const plan = PP.painPlan({ exercise: SQUAT, events: [ev("a1111111", SQUAT, 8, 2)], now: NOW });
  assert.equal(plan.level, "stop"); assert.equal(plan.severe, true); assert.equal(plan.area, "Knee");
  assert.ok(plan.clearsOn > NOW + 20 * DAY && plan.clearsOn <= NOW + 28 * DAY, "about four weeks from the entry");
  assert.match(plan.appDid.join(" "), /out of your program/); assert.match(plan.appDid.join(" "), /every lift that loads your knee/i);
  assert.match(plan.appDid.join(" "), /full hold of 28 days/); // 28 by default; the app passes the goal-level hold (pain-hold.mjs)
  assert.match(plan.headline, /stopped for now/);
  assert.equal(plan.avoid, PP.AREA_TIPS.Knee.avoid);
});

test("a recent mild entry is 'watch'; nothing recent is clear; an old one is clear", () => {
  const watch = PP.painPlan({ exercise: SQUAT, events: [ev("b1111111", SQUAT, 3, 5)], now: NOW });
  assert.equal(watch.level, "watch"); assert.equal(watch.severe, false); assert.match(watch.appDid.join(" "), /one set fewer/);
  assert.ok(watch.clearsOn > NOW && watch.clearsOn <= NOW + 10 * DAY);
  const clear = PP.painPlan({ exercise: SQUAT, events: [], now: NOW });
  assert.equal(clear.level, "clear"); assert.equal(clear.clearsOn, null); assert.match(clear.appDid.join(" "), /Nothing from your pain log is restricted/);
  assert.equal(PP.painPlan({ exercise: SQUAT, events: [ev("c1111111", SQUAT, 9, 50)], now: NOW }).level, "clear", "50 days ago");
});

test("without an exercise: by area, from the whole log; the profile's own injuries are mentioned", () => {
  const events = [ev("d1111111", SQUAT, 8, 3), ev("d2222222", "Walking Lunges", 4, 20, "Hip")];
  assert.equal(PP.painPlan({ area: "Knee", events, now: NOW }).level, "stop");
  assert.equal(PP.painPlan({ area: "Shoulder", events, now: NOW }).level, "clear");
  assert.equal(PP.painPlan({ area: "Hip", events, now: NOW }).level, "clear", "one moderate entry 20 days ago is not recent enough to watch");
  const marked = PP.painPlan({ area: "Shoulder", events: [], injuries: ["Shoulder"], now: NOW });
  assert.match(marked.appDid.join(" "), /You marked your shoulder as an injury/);
  const none = PP.painPlan({ events: [], now: NOW }); assert.equal(none.area, null); assert.equal(none.avoid, PP.AREA_TIPS.Other.avoid);
  assert.equal(PP.painPlan({ area: "Elbow", events: [], now: NOW }).area, "Elbow");
  assert.equal(PP.painPlan({ area: "Not an area", events: [], now: NOW }).area, null);
});

test("every area has tips, there is a way back and a list of when to get medical care", () => {
  for (const a of PP.AREAS) { const t = PP.AREA_TIPS[a]; assert.ok(t && t.avoid && t.train && t.care, a); }
  assert.ok(PP.RETURN_STEPS.length >= 4); assert.ok(PP.RED_FLAGS.some(f => /Numbness/.test(f)) && PP.RED_FLAGS.some(f => /Chest pain/.test(f)));
  const plan = PP.painPlan({ area: "Low back", events: [], now: NOW });
  assert.deepEqual(plan.redFlags, [...PP.RED_FLAGS]); assert.deepEqual(plan.comeBack, [...PP.RETURN_STEPS]);
});

test("the plan never points to an email address or a person to write to", () => {
  const plans = [PP.painPlan({ exercise: SQUAT, events: [ev("e1111111", SQUAT, 9, 1)], now: NOW }), PP.painPlan({ area: "Neck", events: [], now: NOW })];
  for (const p of plans) assert.doesNotMatch(JSON.stringify(p), /@|mailto|email|e-mail|ask a coach|see a coach/i);
  assert.doesNotMatch(JSON.stringify(PP.AREA_TIPS), /@|email|ask a coach/i);
});

test("injury screens are built in: no email link or address in the pain, form, program and check-in screens", () => {
  const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
  for (const f of ["views-pain.mjs", "pain-plan.mjs", "pain-rules.mjs", "views-programming.mjs", "views-checkin.mjs", "checkins.mjs", "program-model.mjs"]) {
    assert.doesNotMatch(read(f), /mailto:|help@batesai\.org/, `${f} must not point an injury to an email`);
  }
  const train = read("views-train.mjs");
  assert.doesNotMatch(train, /mailto:|help@batesai\.org|see a coach/, "views-train.mjs: the pain chip and the Log pain sheet stay in the app");
  assert.doesNotMatch(read("../../Server/functions/_lib/pain-rules.mjs"), /help@batesai\.org/);
});
