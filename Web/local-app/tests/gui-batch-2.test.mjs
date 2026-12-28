// gui-batch-2.test.mjs — GUI batch 2 (8.16.0, Docs/GUI_IDEAS.md ideas 2, 4, 5, 7, 8, 15, 19, 23, 30, 32, 37, 38, 42, 47, 49).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { firstBanner, stripFades, noticeTone } from "../core.mjs";

const src = f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const app = src("app.mjs"), css = src("style.css"), train = src("views-train.mjs"), core = src("core.mjs"), icons = src("icons.mjs"), game = src("local-game.mjs");
const orderOf = cls => Number(new RegExp(`\\.dash \\.${cls}[^{]*\\{ order: (\\d+); \\}`).exec(css)?.[1]);

test("idea 2: Home cards in one order by what matters today (phones), and the same order on a Mac", () => {
  const seq = ["streak-hero", "dash-fuel", "dash-water", "dash-weight", "dash-quests", "dash-recent", "dash-ach", "dash-comm"].map(orderOf);
  assert.ok(seq.every(Number.isFinite), `every card has an order: ${seq}`);
  assert.deepEqual([...seq].sort((a, b) => a - b), seq, "streak, food, today's tiles, quests, recent, achievements, community");
  assert.doesNotMatch(css, /@media \(max-width: 1099px\) \{ \.dash \.dash-water/, "no second order for narrow windows");
  const side = app.slice(app.indexOf('<div class="dash-side">'), app.indexOf("/** \"Today, 3:47 PM\""));
  const at = k => side.indexOf(k);
  assert.ok(at("dash-fuel") < at("dash-ach") && at("dash-ach") < at("dash-comm"), "Mac side column: food first, community last");
  assert.ok(app.indexOf("todayCardHtml(todayModel(") < app.indexOf("streakCard(t, streakState)"), "the Today card leads");
});

test("idea 4: one setup banner at a time, in order", () => {
  assert.equal(firstBanner(["", "", "<b>save</b>", "<b>invite</b>"]), "<b>save</b>");
  assert.equal(firstBanner(["", ""]), "");
  assert.match(app, /return \[terms, finish, save, invite\];/, "terms, finish setup, save progress, invite");
  assert.doesNotMatch(app, /\$\{reviewCard\(\)\}\$\{setupCards\(\)\}/, "no stack of banners");
});

test("idea 5: Home opens with a small greeting line, not the big title", () => {
  assert.match(app, /<h1 class="page-title home-greet">/);
  assert.match(css, /\.page-title\.home-greet \{ font: 600 1rem\/1\.3 "EF Text"[^}]*text-transform: none;/);
});

test("idea 7: the Workouts page has one name everywhere", () => {
  assert.match(app, /\["workouts", "Workouts", "Workouts", "dumbbell"/);
  assert.match(train, /title\("Workouts"\)/);
});

test("idea 8: the sub-tab strip fades at an edge with more pages past it", () => {
  assert.deepEqual(stripFades({ scrollLeft: 0, scrollWidth: 300, clientWidth: 300 }), { left: false, right: false }, "everything fits: no fade");
  assert.deepEqual(stripFades({ scrollLeft: 0, scrollWidth: 500, clientWidth: 300 }), { left: false, right: true });
  assert.deepEqual(stripFades({ scrollLeft: 100, scrollWidth: 500, clientWidth: 300 }), { left: true, right: true });
  assert.deepEqual(stripFades({ scrollLeft: 200, scrollWidth: 500, clientWidth: 300 }), { left: true, right: false });
  assert.match(app, /<div class="subtabs-in">/);
  assert.match(app, /strip\.onscroll = edges/);
  assert.match(css, /\.subtabs\.fade-r \.subtabs-in \{[^}]*mask-image: linear-gradient\(to right/);
  assert.match(css, /\.subtabs-in \{ display: flex;[^}]*overflow-x: auto;/, "the inner row scrolls, the sticky bar keeps its background");
});

test("idea 15: sets x reps is a right-aligned pill on every exercise row", () => {
  assert.match(css, /\.scheme-pill, \.wk-idle\.condensed \.scheme-pill \{ background: color-mix\(in srgb, var\(--accent\) 10%, transparent\);[^}]*border-radius: 10px;[^}]*text-align: right;[^}]*margin-left: auto;/);
  assert.ok((train.match(/class="scheme-pill"/g) || []).length >= 2, "plan rows and warm-ups");
  assert.match(src("today-card.mjs"), /class="scheme-pill"/, "the Today card");
});

test("idea 19: Swap has its own button on the exercise card (no duplicate link in the menu)", () => {
  assert.doesNotMatch(train, /sub-btn" data-act="swapActive"/, "no old sub-btn link");
  assert.match(train, /class="btn sm" data-act="swapActive" data-ei="\$\{ei\}"[^>]*>[\s\S]{0,60}Swap<\/button>/, "Swap has its own button");
  assert.match(train, /class="btn sm" data-act="swapMove" data-ei="\$\{ei\}"[^>]*>[\s\S]{0,60}Swap<\/button>/, "metcon Swap has its own button");
  const menu = train.slice(train.indexOf('class="ex-head-actions"'), train.indexOf("</details>", train.indexOf('class="ex-head-actions"')));
  assert.doesNotMatch(menu, /data-act="swapActive"/, "Swap is not duplicated inside the menu");
});

test("idea 23: the workout header keeps Finish and moves the rest into More (no Close button)", () => {
  const head = train.slice(train.indexOf("function activeWorkout("), train.indexOf("</header>", train.indexOf("function activeWorkout(")));
  assert.doesNotMatch(head, /class="btn sm"[^>]*data-act="(completeWarmups|foldDone|toggleCondensed)"/, "no loose header buttons");
  const menu = head.slice(head.indexOf('class="menu wk-menu"'));
  for (const act of ["completeWarmups", "foldDone", "expandAllEx", "toggleCondensed", "discardWorkout"]) assert.match(menu, new RegExp(`data-act="${act}"`), act);
  assert.doesNotMatch(head, /data-act="closeWorkout"/, "Close button removed");
  assert.match(head, /data-act="finishWorkout">Finish<\/button>/);
});

test("idea 30: sheet, alert and setup headings use the Forge display face", () => {
  assert.match(css, /\.sheet header h2, \.alert h2, \.ob-body > h2[^{]*\{ font-family: "EF Display"/);
});

test("idea 32: new players start on ember and the picker starts warm; old players keep their colour", () => {
  assert.match(game, /export const COLOR_ORDER = Object\.freeze\(\[1, 7, 5, 4, 2, 6, 3, 0\]\);/);
  assert.match(game, /export const DEFAULT_COLOR = 1;/);
  assert.match(game, /colorIndex = DEFAULT_COLOR, pinHash = null/);
  assert.match(game, /export const COLORS = \["#9466ED", "#FF9966"/, "the colours keep their numbers");
  assert.match(app, /L\.COLOR_ORDER\.map\(\(i, n\) =>/);
  const order = JSON.parse(/COLOR_ORDER = Object\.freeze\((\[[^\]]+\])\)/.exec(game)[1]);
  assert.deepEqual([...order].sort(), [0, 1, 2, 3, 4, 5, 6, 7], "every colour is still offered once");
});

test("idea 37: messages carry a done or warning mark", () => {
  assert.equal(noticeTone("That isn't a substitute for this exercise."), "warn");
  assert.equal(noticeTone("Couldn't save. Check your connection."), "warn");
  assert.equal(noticeTone("No substitute with your equipment"), "warn");
  assert.equal(noticeTone("Saved."), "ok");
  assert.equal(noticeTone("Rest over: set 2 of 3"), "ok");
  assert.equal(noticeTone("Nothing changes"), "ok", "a word that starts with no is not a no");
  assert.match(core, /el\.insertAdjacentHTML\?\.\("afterbegin", noticeMark\(tone\)\)/);
  assert.match(css, /#notice \.notice-ic \{/);
  assert.match(css, /#notice\.warn \.notice-ic \{/);
});

test("idea 38: every button shows a press, kinder under Reduce Motion; Log still buzzes", () => {
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{\s*button:active:not\(:disabled\), summary:active, a\.btn:active \{ transform: scale\(\.97\); \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ button:active:not\(:disabled\)[^}]*filter: brightness/);
  assert.match(train, /NV\.haptic\("tap", T\(\)\.settings, \{ fromTap: true \}\)/, "the Log tick on phones");
});

test("idea 42: the dumbbell and barbell drawings differ", () => {
  const draw = n => new RegExp(`^  ${n}: (\\[.*\\]),`, "m").exec(icons)[1];
  assert.notEqual(draw("dumbbell"), draw("barbell"));
  assert.match(draw("dumbbell"), /M8\.4 15\.6L15\.6 8\.4/, "a tilted handle");
  assert.ok(game.includes('"barbell"') && game.includes('"dumbbell"'), "both are still avatar symbols");
});

test("idea 47: reps use an inline minus/plus stepper matching the RIR stepper", () => {
  assert.match(train, /class="rep-step"[\s\S]{0,200}data-act="repStep"[\s\S]{0,120}data-d="-1"[\s\S]{0,120}>−<\/button>[\s\S]{0,160}data-change="setReps"[\s\S]{0,200}data-act="repStep"[\s\S]{0,120}data-d="1"[\s\S]{0,120}>\+<\/button>/);
  assert.match(css, /\.rep-step \{ display: grid; grid-template-columns: 28px minmax\(28px, 1fr\) 28px;/);
  assert.match(css, /\.rep-step \.btn\.step \{[^}]*min-height: 44px;/);
});

test("idea 49: every icon-only button has a name; a rest's end is announced", () => {
  for (const f of ["app.mjs", "views-train.mjs", "views-community.mjs", "views-nutrition.mjs", "views-goals.mjs", "views-progress.mjs", "views-checkin.mjs", "views-pain.mjs", "views-rehab.mjs", "views-coach.mjs", "views-programming.mjs", "today-card.mjs"]) {
    const bare = [...src(f).matchAll(/<button(?![^>]*aria-label)[^>]*>\$\{I\("[a-z0-9]+"(?:, \{[^}]*\})?\)\}<\/button>/g)].map(m => m[0]);
    assert.deepEqual(bare, [], `${f}: icon-only buttons without a name`);
  }
  assert.match(train, /export function ringRest\(kind, text, \{ counted = false \} = \{\}\) \{[\s\S]{0,360}if \(text\) note\(text\);/, "the end of a rest goes to the spoken status line");
  assert.match(src("index.html"), /<div id="notice" role="status" aria-live="polite">/);
});
