// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// Settings holds settings. The weekly workout goal (a number nothing read) and the Build Your Program card were taken
// out: the program is built from the Program tab, and from Home while setup is unfinished.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");

const mem = new Map();
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i], get length() { return mem.size; } };
globalThis.document = {
  querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, documentElement: { dataset: {}, style: {} }, activeElement: null, hidden: false,
  createElement: () => ({ style: {}, click() {}, classList: { add() {}, remove() {} }, append() {}, setAttribute() {} }), body: { append() {}, classList: { add() {}, remove() {}, toggle() {} } },
};
const core = await import("../core.mjs");
const L = await import("../local-game.mjs");
const VP = await import("../views-programming.mjs");

const settings = read("app.mjs").split("function settingsView()")[1].split("\n}\n")[0];

test("Settings has no weekly workout goal and no Build Your Program card", () => {
  assert.ok(settings.length > 500, "found the Settings page");
  assert.doesNotMatch(settings, /Weekly goal/i);
  assert.doesNotMatch(settings, /weeklyGoal/);
  assert.doesNotMatch(settings, /programmingCard|data-act="pfEdit"|Build Your Program/);
  assert.doesNotMatch(read("app.mjs"), /el\.name === "weeklyGoal"/, "its change handler is gone too");
  assert.equal(VP.programmingCard, undefined, "the Settings card is not left behind unused");
  for (const kept of ["Account", "Appearance", "Units", "Equipment", "Workout Settings", "Coaching", "Your Data"]) assert.ok(settings.includes(`<h3>${kept}</h3>`), `${kept} stays`);
});

test("Build Your Program stays on the Program tab, with or without a program", () => {
  core.store.players = [{ id: "p1", name: "Probe" }]; core.store.currentPlayerId = "p1";
  const t = L.training(core.store, "p1");
  t.customProgram = null;
  const title = s => `<h1>${s}</h1>`;
  const empty = VP.programView(title);
  assert.match(empty, /data-act="pfEdit">Build Your Program</);
  assert.match(read("views-programming.mjs"), /<button class="btn primary wide" data-act="pfEdit">Build Your Program<\/button>\n\s*\$\{\(a\.sessionsPerDay/, "and on a built program's header card");
  assert.match(read("app.mjs"), /data-act="pfEdit">Finish Setup</, "Home still leads an unfinished setup into the builder");
});
