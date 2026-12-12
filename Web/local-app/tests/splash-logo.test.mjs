// splash-logo.test.mjs — the launch splash shows the main dragon logo, not a lifter emoji
// (Daniel 2026-12-12: "the emoji of a guy lifting a barbell … should be replaced by the main dragon logo").
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../app.mjs", import.meta.url), "utf8");
const splash = src.match(/function splash\(\) \{[\s\S]*?\n\}/)[0];

test("splash shows dragon-logo.webp and no lifter emoji", () => {
  assert.match(splash, /<img src="\.\/dragon-logo\.webp"/);
  assert.doesNotMatch(splash, /🏋/);
});

test("the logo file is shipped and precached", () => {
  const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  assert.ok(sw.includes("'dragon-logo.webp'"));
});
