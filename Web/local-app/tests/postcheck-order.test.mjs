// postcheck-order.test.mjs — in the post-workout sheet the injury question comes before effort.
// From Daniel's report on 2026-12-18: "the injury box should go above the RPE because it needs to be entered
// first when there is a pain during an exercise". Pain (with its areas and the sharp-pain warning) now leads,
// then effort, then energy.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../views-checkin.mjs", import.meta.url), "utf8");

test("any pain is asked before how hard it felt", () => {
  const pain = src.indexOf("Any pain?</b>");
  const sharp = src.indexOf("Sharp pain is a stop sign", pain);
  const effort = src.indexOf("How hard did it feel?");
  const energy = src.indexOf("Energy left");
  assert.ok(pain >= 0 && effort >= 0, "both questions exist in the post-workout sheet");
  assert.ok(pain < effort, "injury first, effort second");
  assert.ok(sharp > pain && sharp < effort, "the sharp-pain warning stays with the pain question");
  assert.ok(effort < energy, "effort still before energy");
});
