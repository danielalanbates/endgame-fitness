// mobile-nav.test.mjs — phones get a five-tab bottom bar (Daniel 2026-12-02: "menu bar at the bottom of the screen
// instead of the side; combine like categories if needed to make it fit"). Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../app.mjs", import.meta.url), "utf8");
const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");
// app.mjs touches the DOM on import; read the two tables from source instead.
const BARBELL = "<svg/>", DRAGON_TAB = "<span/>"; // the Equipment icon and the phone Home tab's dragon are inline constants in app.mjs
const table = name => Function("BARBELL", "DRAGON_TAB", `return ${src.match(new RegExp(`export const ${name} = (\\[[\\s\\S]*?\\n\\]);`))[1]}`)(BARBELL, DRAGON_TAB);

test("every desktop section sits in exactly one of five bottom tabs; Arena unites social, quests and achievements on phones", () => {
  const tabs = table("TABS").map(t => t[0]), groups = table("PHONE_GROUPS");
  assert.equal(groups.length, 5);
  const grouped = groups.flatMap(g => g[4]);
  assert.deepEqual([...grouped].sort(), [...tabs].sort());
  assert.equal(new Set(grouped).size, grouped.length);
  assert.ok(groups.find(g => g[0] === "train")[4].includes("programs"), "Program is one tap away on phones");
  assert.ok(groups.find(g => g[0] === "train")[4].includes("progress"), "Progress sits under Train on phones");
  const arena = groups.find(g => g[0] === "community");
  assert.equal(arena[1], "Arena", "mobile social-game tab is named Arena");
  assert.deepEqual(arena[4], ["community", "quests", "achievements"], "quests and achievements live in Arena on mobile");
  assert.deepEqual(groups.find(g => g[0] === "nutrition")[4], ["nutrition"], "Nutrition tab is dedicated to nutrition");
  assert.ok(!/data-act="more"/.test(src), "no More button");
});

test("sidebar only when the screen is wide AND tall enough; phones in landscape keep the bottom bar", () => {
  assert.match(css, /@media \(min-width: 900px\) and \(min-height: 560px\) \{\s*\.subtabs \{ display: none; \}/);
  assert.match(css, /\.tabbar \{ position: fixed; bottom: 0;/);
});
