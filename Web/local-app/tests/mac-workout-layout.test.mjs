// mac-workout-layout.test.mjs — the workout on a Mac: the ⋯ menu can be found, and the exercise rows keep a readable width.
// From Daniel's report on 2026-12-17: "there's no menu icon on mac. and the exercise columns gets strethced too wide".
// Until 7.45.0 the workout ⋯ menu (Fold, Expand, Discard) was a bare 28×24 px dot glyph on wide screens, and the detailed
// set rows stretched across the window (1,192 px cards at 1440 wide). Checked in a browser by hand too; see CHANGELOG 7.46.0.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const css = src("style.css");
const desktop = css.slice(css.indexOf("/* Active workout on a Mac / wide screen (7.46.0)"));

test("the workout menu is a labelled, framed button: '⋯ More' on a Mac, a framed ⋯ on a phone", () => {
  const v = src("views-train.mjs");
  assert.match(v, /<details class="menu wk-menu"><summary aria-label="Workout options" title="Workout options"><span aria-hidden="true">\$\{I\("more"\)\}<\/span><span class="wk-menu-label">More<\/span><\/summary>/);
  assert.match(v, /class="menu wk-menu">[\s\S]{0,800}data-act="discardWorkout"/, "Discard stays in that menu");
  assert.ok(desktop.length > 0, "the 7.44.0 block is in style.css");
  assert.match(desktop, /\.menu\.wk-menu summary \{[^}]*border: 1px solid var\(--line\)/, "framed like the buttons beside it");
  assert.match(desktop, /\.menu\.wk-menu \.wk-menu-label \{ display: none; \}/, "phones: no label (the row is tight)");
  assert.match(desktop, /@media \(min-width: 900px\) and \(min-height: 560px\) \{[\s\S]*\.menu\.wk-menu \.wk-menu-label \{ display: inline; \}/, "Mac: the word More shows");
});

test("the Mac workout keeps one readable column instead of stretching across the window", () => {
  const m = desktop.match(/@media \(min-width: 900px\) and \(min-height: 560px\) \{([\s\S]*?)\n\}/);
  assert.ok(m, "desktop rules");
  assert.match(m[1], /\.page\.workout \{ max-width: 960px; \}/);
  assert.match(m[1], /\.workout:not\(\.condensed\) \.sets \{ max-width: 720px; \}/, "detailed set rows capped like the condensed ones");
  // The condensed table was already capped (640 / 720 px); keep it.
  assert.match(css, /\.workout\.condensed \.sets \{ max-width: 720px; \}/);
});

test("the current set glows across the whole row, and each set reads as its own block", () => {
  const v = src("views-train.mjs");
  assert.match(v, /\$\{isNext \? " next" : ""\}/, "the current set row carries next");
  assert.match(css, /\.setrow\.next \{[^}]*background: rgb\(var\(--accent-rgb\) \/ \.12\)/, "the glow covers the row");
  assert.match(css, /\.setrow \{[^}]*background: rgb\(127 127 127 \/ \.08\)/, "rows have their own block tint");
  assert.match(css, /\.sethead \{ padding: 0 6px; \}/, "the header pads to match so columns stay aligned");
});
