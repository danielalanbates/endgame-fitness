// gui-batch-3.test.mjs — GUI batch 3 (8.17.0, Docs/GUI_IDEAS.md ideas 3, 6, 9, 13, 17, 20, 22, 27, 28, 33, 34, 35, 36).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { swipeCloses } from "../core.mjs";

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const css = read("style.css"), app = read("app.mjs"), train = read("views-train.mjs"), html = read("index.html"), sw = read("sw.js");
const batch = css.slice(css.indexOf("/* GUI batch 3 (8.17.0)"));

test("idea 3: water, check-in, sleep and weight are tap tiles that open one card at a time", () => {
  assert.match(app, /const HOME_TILES = \[\["water"/);
  for (const id of ["water", "checkin", "sleep", "weight"]) assert.match(app, new RegExp(`shut\\("${id}"\\)`));
  assert.match(app, /homeTile\(el\) \{ ui\.homeTile = ui\.homeTile === el\.dataset\.tile \? null : el\.dataset\.tile/);
  assert.match(app, /aria-expanded="\$\{ui\.homeTile === id\}"/);
  assert.match(batch, /\.tile-shut \{ display: none; \}/);
  for (const [f, fn] of [["views-nutrition.mjs", "waterTile"], ["views-nutrition.mjs", "weightTile"], ["views-nutrition.mjs", "checkinTile"], ["views-game.mjs", "sleepTile"]]) assert.match(read(f), new RegExp(`export function ${fn}\\(`));
});

test("idea 6: the phone's Train tab holds Progress; Nutrition is its own tab", () => {
  assert.match(app, /\["train", "Train", "dumbbell", "var\(--accent\)", \[[^\]]*"progress"/);
  assert.match(app, /\["nutrition", "Nutrition", "plate", "var\(--accent\)", \["nutrition"\]\]/);
});

test("idea 9: the sidebar has Plan, Play and You headings, hidden from screen readers", () => {
  assert.match(app, /const SIDE_HEAD = \{ workouts: "Plan", community: "Play", tools: "You" \}/);
  assert.match(app, /<div class="side-head" aria-hidden="true">/);
  assert.match(batch, /\.side-head \{/);
});

test("idea 13: the microcycle arrows and day pills share one row", () => {
  assert.match(train, /<div class="wk-week-head">\$\{cycleNav\}\$\{dayPills\}<\/div>/);
  assert.match(batch, /\.wk-week-head \{ display: flex; flex-wrap: wrap;/);
});

test("idea 17: a slim workout strip sticks once the header scrolls away, and its clock ticks", () => {
  assert.match(train, /function miniHead\(a, done, planned\)/);
  assert.match(train, /\$\{miniHead\(a, done, planned\)\}<header class="wk-head">/);
  assert.match(train, /querySelectorAll\("#elapsed, \[data-elapsed\]"\)/);
  assert.match(batch, /\.workout\.mini-on \.wk-mini \{ opacity: 1;/);
});

test("idea 20: hint chips read as one quiet line", () => {
  assert.match(batch, /\.ex-meta-row \.chip\.hint \{ background: none;/);
  assert.match(batch, /\.chip\.hint ~ \.chip\.hint::before \{ content: "·"/);
});

test("idea 22: delete crosses show only in Remove Sets mode, never beside Log", () => {
  assert.match(train, /const editing = ui\.editSets === e\.id;/);
  assert.match(train, /\$\{editing \? `<span><\/span><button class="del" data-act="deleteSet"/);
  assert.match(train, /data-act="editSets"[^>]*aria-pressed="\$\{editing\}">\$\{editing \? "Done Removing" : "Remove Sets"\}/);
  assert.doesNotMatch(train, /isOpen\)\}<button class="del"/, "the cross no longer sits right after the Log cell");
});

test("ideas 27, 28: type and corner tokens exist and are used", () => {
  for (const t of ["--fs-xs", "--fs-s", "--fs-m", "--fs-base", "--fs-l", "--fs-xl", "--fs-2xl", "--r-s", "--r-m", "--r-l", "--r-xl"]) assert.match(css, new RegExp(`${t}: `));
  assert.ok((css.match(/var\(--fs-/g) || []).length > 150, "font sizes use the type scale");
  assert.ok((css.match(/var\(--r-/g) || []).length > 100, "corners use the radius scale");
});

test("idea 33: the current set row's pulse is the only glow", () => {
  assert.match(batch, /\.setrow \.check\.next, \.rpe-pick\.next select \{ box-shadow: none; \}/);
});

test("idea 34: the saved theme is set before the first paint", () => {
  const boot = read("theme-boot.js");
  assert.match(boot, /localStorage\.getItem\("ef-theme"\)/);
  assert.match(boot, /Copyright © 2026 Daniel Bates/);
  assert.ok(html.indexOf('<script src="./theme-boot.js"></script>') < html.indexOf("style.css"), "runs before the stylesheet loads");
  assert.match(sw, /'theme-boot\.js'/);
  assert.match(read("../../scripts/build-web.mjs"), /"theme-boot\.js"|'theme-boot\.js'/);
});

test("ideas 35, 36: phone sheets slide up once, close on a swipe and keep their buttons pinned", () => {
  assert.equal(swipeCloses(120, 400), true, "a long drag closes");
  assert.equal(swipeCloses(60, 50), true, "a quick flick closes");
  assert.equal(swipeCloses(60, 400), false, "a slow short drag does not");
  assert.equal(swipeCloses(0, 10), false);
  assert.match(app, /if \(sheet && name !== paintedSheet\) sheet\.classList\.add\("sheet-in"\)/);
  assert.match(app, /if \(close\) x\.click\(\)/);
  assert.match(batch, /\.sheet > header:has\(\.x\)::before \{ content: "";/);
  assert.match(batch, /\.sheet > \.row-end:last-child, \.sheet > form > \.row-end:last-child \{ position: sticky;/);
  assert.match(batch, /prefers-reduced-motion: no-preference\) \{ \.sheet\.sheet-in/);
});
