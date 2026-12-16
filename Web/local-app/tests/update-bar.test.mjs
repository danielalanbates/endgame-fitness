// update-bar.test.mjs — the "A new version is ready" prompt: phone-sized, out of the page flow, never mid-workout.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { updateBusy, showUpdateBar, updateBarHtml } from "../update-bar.mjs";

const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");

test("the prompt waits while a workout or a Tabata is running", () => {
  assert.equal(updateBusy({ active: null }, {}), false);
  assert.equal(updateBusy({ active: { id: "w" } }, {}), true, "a workout in progress, timers included");
  assert.equal(updateBusy({ active: null }, { tabata: { running: true } }), true);
  assert.equal(updateBusy({ active: null }, { tabata: { running: false } }), false, "Tabata lives inside a workout, which already counts");
  assert.equal(updateBusy(null, null), false);
});

test("shows only when an update is ready, not dismissed, and nothing would be interrupted", () => {
  const idle = { active: null };
  assert.equal(showUpdateBar({ updateReady: false }, idle), false);
  assert.equal(showUpdateBar({ updateReady: true }, idle), true);
  assert.equal(showUpdateBar({ updateReady: true, updateDismissed: true }, idle), false, "Not now hides it");
  assert.equal(showUpdateBar({ updateReady: true }, { active: { id: "w" } }), false, "never during a workout");
});

test("markup: phones read Update, big screens Reload, both reload; Not now dismisses", () => {
  const h = updateBarHtml();
  assert.match(h, /data-act="reloadApp"[^>]*><span class="ub-phone">Update<\/span><span class="ub-desk">Reload<\/span>/);
  assert.match(h, /data-act="dismissUpdate">Not now</);
  assert.match(h, /role="status"/);
});

test("style: phones float the card above the tab bar with 48 px buttons; big screens put it top right; no longer a flex column in .shell", () => {
  const css = read("style.css");
  const base = css.match(/\n\.updatebar \{([^}]*)\}/)[1];
  assert.match(base, /position: fixed/, "out of the .shell flex row (it used to become a thin column beside the page)");
  assert.match(base, /bottom: calc\(66px \+ env\(safe-area-inset-bottom\)\)/, "sits above the 56 px tab bar, clear of the timers at the top");
  assert.match(css, /\.updatebar \.btn \{[^}]*min-height: 48px/);
  assert.match(css, /\.ub-desk \{ display: none; \}/);
  const big = css.match(/@media \(min-width: 900px\) and \(min-height: 560px\) \{\n  \.updatebar \{([^}]*)\}/);
  assert.ok(big, "a big-screen rule for the prompt");
  assert.match(big[1], /top: 16px/);
  assert.doesNotMatch(css, /\.updatebar \{ position: sticky/);
});

test("app wires Not now, and a new service worker mid-workout offers the update instead of reloading", () => {
  const app = read("app.mjs");
  assert.match(app, /dismissUpdate\(\) \{ ui\.updateDismissed = true; render\(\); \}/);
  assert.match(app, /controllerchange", \(\) => \{ if \(!had \|\| reloaded\) return; if \(updateBusy\(safeT\(\), ui\)\) \{ ui\.updateReady = true;/);
  assert.match(app, /showUpdateBar\(ui, safeT\(\)\) \? updateBarHtml\(\)/);
});
