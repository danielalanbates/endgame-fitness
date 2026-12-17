// mac-icons.test.mjs — on a Mac the app's icons are big enough to see and click.
// From Daniel's report on 2026-12-17, after 7.46.0: "the icons are still small on mac". Measured at 1440 x 900 before
// 7.49.0: sidebar emoji 13.5 px, the exercise card's "?" 12 px in a 29 x 30 button, its "⋯" about 20 px, the fold arrow
// 11 x 13 px, the delete-set "×" 15 px. Checked in a browser by hand too; see CHANGELOG 7.49.0.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");
const start = css.indexOf("/* Icons on a Mac / wide screen (7.49.0)");
const block = start >= 0 ? css.slice(start).match(/@media \(min-width: 900px\) and \(min-height: 560px\) \{([\s\S]*?)\n\}/)?.[1] : null;
const rem = (sel) => Number(block.match(new RegExp(sel + "[^{]*\\{[^}]*font-size: ([\\d.]+)rem"))?.[1]);

test("the Mac icon block exists and applies only at desktop widths", () => {
  assert.ok(start >= 0, "the 7.49.0 icon block is in style.css");
  assert.ok(block, "its rules sit inside the 900 x 560 desktop media query, so phones are unchanged");
});

test("each small icon gets a bigger glyph on a Mac", () => {
  assert.ok(rem("\\.sidebar \\.pill > span") >= 1.25, "sidebar emoji");
  assert.ok(rem("\\.card\\.ex \\.btn\\.icon-sm") >= 1, "exercise ? button");
  assert.ok(rem("\\.card\\.ex \\.menu:not\\(\\.wk-menu\\) summary") >= 1.5, "exercise ⋯ menu");
  assert.ok(rem("\\.card\\.ex \\.fold-btn") >= 1.1, "fold arrow");
  assert.ok(rem("\\.workout \\.setrow \\.del") >= 1.25, "delete-set ×");
  assert.ok(rem("\\.menu\\.wk-menu summary > span\\[aria-hidden\\]") >= 1.5, "workout ⋯ More glyph");
});

test("the small icon buttons get bigger click areas on a Mac", () => {
  assert.match(block, /\.card\.ex \.btn\.icon-sm \{[^}]*min-width: 34px; min-height: 34px;/);
  assert.match(block, /\.card\.ex \.menu:not\(\.wk-menu\) summary[^{]*\{[^}]*min-width: 40px; min-height: 34px;/);
  assert.match(block, /\.card\.ex \.fold-btn \{[^}]*min-width: 24px; min-height: 24px;/);
});
