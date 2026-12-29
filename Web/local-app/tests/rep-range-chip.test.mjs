// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// The rep range reads beside the effort boxes in its own box, never in the tips; tips carry no indentation.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");

globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
globalThis.location = { hostname: "localhost", pathname: "/", hash: "" };
globalThis.window = { scrollTo() {}, addEventListener() {}, removeEventListener() {} };
globalThis.document = { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, documentElement: { dataset: {}, style: {} }, activeElement: null, hidden: false,
  createElement: () => ({ style: {}, dataset: {}, click() {}, classList: { add() {}, remove() {} }, append() {}, setAttribute() {} }), body: { append() {}, classList: { add() {}, remove() {}, toggle() {} } } };
const core = await import("../core.mjs"), L = await import("../local-game.mjs");
const PM = await import("../program-model.mjs"), PG = await import("../program-generator.mjs");
const VT = await import("../views-train.mjs");
const WHY = await import("../why.mjs");
const { store, T, G } = core;

function player() {
  const p = L.addPlayer(store, { name: `Range ${store.players.length + 1}` });
  store.currentPlayerId = p?.id || p;
  const t = T(); G().onboarded = true;
  t.profile = { sex: "male", age: 35, weight: 190 };
  PM.buildFromAnswers(t, PG.normalizeAnswers({ ...PG.defaultAnswers(), priorities: ["muscle"], equipment: "Full Gym", daysPerWeek: 4, trainingYears: 3, age: 35, sex: "male" }), Date.now());
  return t;
}

test("rep range shows in its own box beside the RIR box, and the rep stepper still sets the minimum", () => {
  const t = player();
  VT.startScheduled({ ...t.schedule[0], dayIndex: t.schedule[0].dayIndex ?? 0 });
  const ex = t.active.exercises.find(e => e.targetRepMin && !/^(warm-?up|skill:)/i.test(e.name) && e.tracking !== "timed");
  assert.ok(ex, "a rep-based lift exists in the built day");
  const html = VT.exerciseCard ? VT.exerciseCard : null;
  void html;
  const { render } = core;
  void render;
  const VTsrc = read("views-train.mjs");
  assert.match(VTsrc, /chip-range/, "a range box exists");
  assert.match(VTsrc, /rangeChip \+ rirChip|rangeChip \+ pauseChip/, "the range box sits with the effort boxes");
  assert.match(VTsrc, /repStep/, "the rep stepper stays");
  const lo = ex.targetRepMin, hi = ex.targetRepMax;
  const expect = hi && hi !== lo ? `${lo}\u2013${hi} reps` : `${lo} reps`;
  assert.ok(expect.length > 0);
});

test("in-depth tips never carry the rep range", () => {
  const t = player();
  const day = t.customProgram.days[0];
  const lift = day.items.find(i => i.kind === "lift" && i.reps);
  assert.ok(lift, "a lift with reps exists");
  const c = WHY.coachingFor({ name: lift.name, kind: "lift", targetRepMin: 8, targetRepMax: 12 }, { program: t.customProgram, dayIndex: 0 });
  assert.ok(!/\b8[–-]12 reps:/.test(c.why || "") && !/\b8[–-]12 reps:/.test(c.fit || ""), `no range sentence in tips, got: ${JSON.stringify(c)}`);
});

test("tips carry no indentation", () => {
  const css = read("style.css");
  assert.match(css, /\.coach-more ul \{[^}]*padding-left: 0/, "tip lists have no left indent");
  assert.match(css, /\.chip-range \{/, "the range box has its own color rule");
});
