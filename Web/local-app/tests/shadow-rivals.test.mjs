// shadow-rivals.test.mjs — private shadow rivals math, safety gating, and custom pixel-art dragon avatars.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { computeShadowRivals, shadowRivalsBlocked, DESSERT_KCAL_DAY } from "../shadow-rivals.mjs";
import { hasEmoji } from "../icons.mjs";

const here = new URL("..", import.meta.url);
const src = f => readFileSync(new URL(f, here), "utf8");
const MON = Date.UTC(2026, 11, 28, 12, 0); // Monday

function training(daysPerWeek = 4, sessions = []) {
  return { profile: { weight: 180 }, programming: { daysPerWeek }, sessions };
}

test("shadow rivals rank Perfect You >= Real You and model 1 dessert/day + occasional skipped workout", () => {
  const s1 = {
    date: new Date(MON).toISOString(),
    exercises: [{ sets: [{ weight: 180, reps: 10, completed: true }, { weight: 180, reps: 10, completed: true }] }], // 3600 lb = 20x BW
  };
  const m = computeShadowRivals(training(4, [s1]), {
    diet: { missing: [], kind: "lose", block: { kind: "lose" }, tdee: { kcal: 2500 }, targets: { kcal: 2000 }, weekTargets: { kcal: 2000 } },
    metric: "relVolume",
    nowMs: MON,
    name: "Daniel",
  });
  assert.ok(m);
  assert.equal(m.dessertKcalDay, DESSERT_KCAL_DAY);
  assert.equal(m.extraKcal12, 250 * 7 * 12);
  assert.equal(m.weightGapLb, 6);
  assert.equal(m.weightGapKg, 2.7);
  assert.equal(m.plannedIn12, 48);
  assert.equal(m.missedIn12, 6);
  assert.equal(m.entries[0].id, "perfect");
  assert.equal(m.entries[0].avatar, "./dragon-perfect.webp");
  assert.ok(m.entries.some(e => e.id === "drift" && e.avatar === "./dragon-drift.webp"));
  assert.equal(m.entries.find(e => e.id === "perfect").days, 4);
  assert.equal(m.entries.find(e => e.id === "drift").days, 3.5);
  assert.ok(m.entries.find(e => e.id === "drift").relVolume < m.entries.find(e => e.id === "perfect").relVolume);
  assert.equal(m.dailyDeficit, 500);
  assert.equal(m.extraDays12, 42, "21,000 extra kcal / 500 kcal daily deficit = 42 extra days");
  assert.equal(m.cutTimePct, 50, "250 kcal dessert cuts 500 kcal deficit in half (+50% of deficit)");
});

test("days metric orders by training days and handles zero logged workouts cleanly", () => {
  const m = computeShadowRivals(training(4, []), { metric: "days", nowMs: MON, name: "Alex" });
  assert.deepEqual(m.entries.map(e => e.id), ["perfect", "drift", "me"]);
  assert.equal(m.entries[2].value, 0);
  assert.match(m.status, /Behind Off-Plan You/);
});

test("shadow rivals are strictly hidden in ED-safe, minor, caution, hidden-numbers, and blocked-leaderboard modes", () => {
  const cases = [
    [{ safety: { mode: "edSafe", allow: {} } }, null],
    [{ safety: { mode: "minor", allow: {} } }, null],
    [{ safety: { mode: "standard", caution: true, allow: {} } }, null],
    [{ safety: { mode: "standard", allow: { leaderboards: false } } }, null],
    [{ safety: { mode: "standard", allow: { streaks: false } } }, null],
    [{ safety: { mode: "standard", allow: { dailyNumber: false } } }, null],
    [{ safety: { mode: "standard", allow: {} } }, { tracking: "hidden" }],
  ];
  for (const [diet, settings] of cases) {
    assert.equal(shadowRivalsBlocked(diet, settings), true);
    assert.equal(computeShadowRivals(training(), { diet, settings, nowMs: MON }), null);
  }
  assert.equal(shadowRivalsBlocked({ safety: { mode: "standard", caution: false, allow: { leaderboards: true, streaks: true, dailyNumber: true } } }, { tracking: "full" }), false);
});

test("shadow-rivals ships cleanly with custom pixel-art dragon portraits and zero emojis", () => {
  const build = readFileSync(new URL("../../../scripts/build-web.mjs", import.meta.url), "utf8");
  const sw = src("sw.js");
  for (const asset of ["shadow-rivals.mjs", "dragon-perfect.webp", "dragon-drift.webp"]) {
    assert.ok(existsSync(new URL(asset, here)), `${asset} exists`);
    assert.ok(build.includes(`"${asset}"`), `${asset} in build-web.mjs`);
    assert.ok(sw.includes(`'${asset}'`), `${asset} in sw.js`);
  }
  assert.equal(hasEmoji(src("shadow-rivals.mjs")), false, "uses custom pixel-art dragons and Forge icons, zero emoji");
});
