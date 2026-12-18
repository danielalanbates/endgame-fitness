// log-pain-once.test.mjs — the exercise card offers Log pain exactly once.
// From Daniel's report on 2026-12-18: the ⋯ menu doesn't need Log pain when it's a button already displayed.
// The ⋯ entry was removed; the footer button (🩹 Log pain) is the one.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const v = readFileSync(new URL("../views-train.mjs", import.meta.url), "utf8");
const card = v.slice(v.indexOf("/** The one control that finishes a set"), v.indexOf("/** The same exercise built again"));

test("Log pain lives on the card footer, not in the ⋯ menu", () => {
  assert.match(card, /data-act="logPain"[^>]*>\$\{I\("bandage"\)\} Log pain<\//, "footer button stays");
  assert.doesNotMatch(card, />Log pain…<\//, "no duplicate menu entry");
});
