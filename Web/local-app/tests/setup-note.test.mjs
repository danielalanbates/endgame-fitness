// setup-note.test.mjs — every exercise has a notes box, and the note carries over from last time on its own.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as SU from "../setup.mjs";

test("a typed note is remembered at save and restored on a fresh card", () => {
  const mem = SU.remember({}, { baseName: "Barbell Bench Press", note: "left shoulder pinch at lockout" });
  const fresh = { baseName: "Barbell Bench Press", tracking: "weighted", sets: [] };
  SU.applySetup(fresh, mem, {});
  assert.equal(fresh.note, "left shoulder pinch at lockout");
});

test("clearing the note clears the memory, and a note already on the card is never overwritten", () => {
  const mem = SU.remember({ "barbell bench press": { note: "old" } }, { baseName: "Barbell Bench Press", note: " " });
  assert.deepEqual(mem, {}, "blanking the box forgets it");
  const fresh = { baseName: "Barbell Bench Press", tracking: "weighted", sets: [], note: "today's" };
  SU.applySetup(fresh, { "barbell bench press": { note: "last time" } }, {});
  assert.equal(fresh.note, "today's");
});
