// Returning to a live workout (another tab, Resume) lands where the player was:
// the exercise last worked, or the first one with sets still open.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.document ??= { addEventListener() {}, getElementById: () => null };
const { resumeIndex } = await import("../views-train.mjs");

const done = { completed: true }, open = { completed: false };
const ex = (id, sets, extra = {}) => ({ id, name: id, kind: "lift", sets, ...extra });
const three = [ex("a", [done, done]), ex("b", [done, open]), ex("c", [open, open])];

test("the exercise last worked wins while it still has open sets", () => {
  assert.equal(resumeIndex(three, { at: 7, ei: 1 }, 7), 1);
  assert.equal(resumeIndex(three, { at: 7, ei: 2 }, 7), 2);
});

test("a finished last-worked exercise falls back to the first open one", () => {
  assert.equal(resumeIndex(three, { at: 7, ei: 0 }, 7), 1, "a is done, b is next");
  assert.equal(resumeIndex(three, { at: 9, ei: 2 }, 7), 1, "a stale mark from another workout is ignored");
  assert.equal(resumeIndex(three, null, 7), 1, "no mark still lands on the first open set");
});

test("skipped work and metcon never catch the scroll, and a finished workout stays put", () => {
  const list = [ex("a", [done]), ex("s", [open], { skipped: true }), ex("m", [open], { kind: "metcon" }), ex("b", [open])];
  assert.equal(resumeIndex(list, { at: 7, ei: 1 }, 7), 3);
  assert.equal(resumeIndex([ex("a", [done]), ex("b", [done])], { at: 7, ei: 1 }, 7), -1, "nothing open, no scroll");
});

test("tab switches and both Resume buttons route through the same scroll", () => {
  const train = readFileSync(new URL("../views-train.mjs", import.meta.url), "utf8");
  assert.match(train, /resumeWorkout\(\) \{[^}]*resumeScroll\(\)/);
  assert.match(train, /resumeCurrent\(\) \{[^}]*resumeScroll\(\)/);
  const app = readFileSync(new URL("../app.mjs", import.meta.url), "utf8");
  assert.match(app, /ui\.tab === "workouts" && T\(\)\.active\) resumeScroll\(\)/);
});
