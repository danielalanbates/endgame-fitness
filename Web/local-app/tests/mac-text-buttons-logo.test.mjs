// mac-text-buttons-logo.test.mjs — on a Mac the text is one size bigger, no button is tiny and the logo fills the sidebar.
// From Daniel's report on 2026-12-17, after 7.49.0: "Some of the buttons are still too small on Mac. And I think the text
// should be one font bigger across the board. And I would like the logo to be larger as well to fill the sidebar."
// Measured at 1440 x 900 before 7.53.0: small buttons 26-30 px tall (Add Set, Log pain, Condensed, Start, Swap, ?), reps-left
// boxes 27 px (the RPE drop-down since 7.64.0), equipment chips 21 px, day pills 26 px, text 15 px, sidebar logo 56 px. Checked in a browser too; see CHANGELOG 7.53.0.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");
const start = css.indexOf("/* Mac / wide screen text, buttons and logo (7.53.0)");
const block = start >= 0 ? css.slice(start).match(/@media \(min-width: 900px\) and \(min-height: 560px\) \{([\s\S]*?)\n\}/)?.[1] : null;
const minH = (sel) => Number(block.match(new RegExp("(?:^|\\n|, )\\s*" + sel + "[^{]*\\{[^}]*min-height: (\\d+)px"))?.[1]);

test("the 7.53.0 block exists, applies only at desktop sizes and comes last so it wins", () => {
  assert.ok(start >= 0, "the 7.53.0 block is in style.css");
  assert.ok(block, "its rules sit inside the 900 x 560 desktop media query, so phones are unchanged");
  const end = css.indexOf("\n}\n", start);
  assert.ok(end > 0 && !/@media \(min-width: 900px\) and \(min-height: 560px\) \{\n  \.(btn|ichip|schip|rpe)/.test(css.slice(end)), "no later block shrinks these again");
});

test("desktop text is one size bigger (16 px, was 15 px)", () => {
  assert.match(css, /@media \(min-width: 900px\) and \(min-height: 560px\) \{\n  html, body \{ font-size: 16px;/);
});

test("small buttons, chips and the RPE menu get taller click areas on a Mac", () => {
  assert.ok(minH("\\.btn\\.sm") >= 36, "small buttons (Add Set, Log pain, Condensed, Got it)");
  assert.ok(minH("\\.prog-days-grid \\.card\\.day \\.btn\\.sm") >= 34, "program day Start, Swap and ?");
  assert.ok(minH("\\.workout\\.condensed \\.ex-foot \\.btn\\.sm") >= 34, "condensed Add Set and Log pain");
  assert.ok(minH("\\.workout\\.condensed \\.menu\\.wk-menu summary") >= 36, "condensed More button");
  assert.ok(minH("\\.ichip") >= 32, "equipment chips");
  assert.ok(minH("\\.schip") >= 32, "safety-gear chips");
  assert.ok(minH("\\.wk-day-pill") >= 32, "day pills");
  assert.ok(minH("\\.rpe-pick select") >= 36, "the RPE drop-down");
  assert.ok(minH("\\.workout\\.condensed \\.rpe-pick select") >= 32, "condensed RPE drop-down");
  assert.ok(minH("\\.pill") >= 42, "sidebar menu items");
});

test("the sidebar logo is stacked above the name and the sidebar can scroll", () => {
  assert.match(block, /\.side-brand \{[^}]*flex-direction: column;/, "logo above the name");
  assert.match(block, /\.sidebar \{[^}]*overflow-y: auto;/, "the menu still scrolls on a short window");
});
