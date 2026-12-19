// picker-enter.test.mjs — Enter in an exercise search adds the top match (7.84.0).
// Manual workouts live or die by the Add Exercise sheet: typing a name and hitting
// Enter must open that exercise, not sit there.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const src = await readFile(new URL("../views-train.mjs", import.meta.url), "utf8");

test("the Add Exercise and swap searches are Enter-pickable", () => {
  assert.match(src, /data-enter-pick="pickList"/);
  assert.match(src, /data-enter-pick="swapAnyList"/);
});

test("Enter prefers a library exercise over the custom row, and never fires on empty", () => {
  assert.match(src, /btns\.find\(b => b\.dataset\.id\) \|\| btns\[0\]/);
  assert.match(src, /if \(!el \|\| !el\.value\.trim\(\)\) return;/);
});
