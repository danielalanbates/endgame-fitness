// mac-streak-logo.test.mjs — on a Mac the streak icon is easy to see and the dragon logo spans the whole sidebar.
// From Daniel on 2026-12-17, after 7.53.0: "The streak icon is still very tiny on Mac." and "Like the dragon to be so large
// that the image is filling the width of the column." Measured at 1440 x 900 before 7.54.0: the sidebar 🔥 and 📊 were
// 16 px glyphs in 13 px text, and the logo was 180 x 180 with the picture's empty sides showing. See CHANGELOG 7.54.0.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");
const app = readFileSync(new URL("../app.mjs", import.meta.url), "utf8");
const start = css.indexOf("/* Mac / wide screen streak icon, other small icons and edge-to-edge logo (7.54.0)");
const block = start >= 0 ? css.slice(start).match(/@media \(min-width: 900px\) and \(min-height: 560px\) \{([\s\S]*?)\n\}/)?.[1] : null;

test("the 7.54.0 block exists and applies only at desktop sizes", () => {
  assert.ok(start >= 0, "the 7.54.0 block is in style.css");
  assert.ok(block, "inside the 900 x 560 desktop media query, so phones are unchanged");
});

test("the sidebar streak and week icons are their own big glyphs", () => {
  assert.match(app, /<span class="sf-ic" aria-hidden="true">\$\{I\("flame"\)\}<\/span> \$\{streak\} day streak/); // 7.56.0: the app's own icons, no emoji
  assert.match(app, /<span class="sf-ic" aria-hidden="true">\$\{I\("bars"\)\}<\/span>/);
  const rem = Number(block.match(/\.side-foot \.sf-ic \{[^}]*font-size: ([\d.]+)rem/)?.[1]);
  assert.ok(rem >= 1.4, "streak glyph at least 1.4rem (about 22 px), was about 16 px");
});

test("the dashboard streak is its own hero card, never inside Community (7.80.0)", () => {
  assert.match(app, /<section class="card streak-hero">/);
  assert.match(app, /streak-flame.*\$\{I\("flame"\)\}/);
  assert.ok(!app.includes('<div class="tstat"><b>${I("flame")}'), "the old Community streak tile is gone");
  assert.ok(!/<h3>Community<\/h3>[\s\S]{0,300}streak-flame/.test(app), "the hero is not inside the Community card");
  const px = Number(block.match(/\.streak-flame svg\.ico \{[^}]*width: ([\d.]+)px/)?.[1]);
  assert.ok(px >= 60, "desktop streak flame at least 60 px");
});

test("the dragon logo spans the full sidebar width, cropped to the dragon", () => {
  assert.match(app, /<div class="side-brand"><img class="side-logo" src="\.\/dragon-logo\.webp" alt="" width="200" height="260">/);
  assert.match(block, /\.side-brand \{ margin: -12px -10px/, "cancels the sidebar padding so it reaches both edges");
  assert.match(block, /\.side-logo \{[^}]*max-width: 100%;[^}]*aspect-ratio: 390 \/ 508; object-fit: cover;/, "crops the empty sides");
  assert.match(block, /\.side-logo \{[^}]*height: min\(260px, max\(110px, calc\(100vh - 640px\)\)\)/, "shrinks on short windows");
});
