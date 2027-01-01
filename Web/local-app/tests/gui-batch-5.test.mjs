// gui-batch-5.test.mjs — GUI batch 5 (8.54.0, Docs/GUI_IDEAS.md ideas 25, 46 and 50).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as WC from "../weight-chips.mjs";
import * as CT from "../chart-tip.mjs";
import * as WO from "../wk-outline.mjs";
import * as CH from "../charts.mjs";

const src = f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const app = src("app.mjs"), css = src("style.css"), train = src("views-train.mjs"), prog = src("views-progress.mjs");
const batch = css.slice(css.indexOf("/* ---------- 8.54.0: GUI batch 5"));

// ---------- idea 25: quick weight chips ----------
test("weight chips: the steps match the unit and never leave a value the screen can't show", () => {
  assert.deepEqual(WC.chipSteps("lb"), [-5, -2.5, 2.5, 5]);
  assert.deepEqual(WC.chipSteps("kg"), [-2.5, -1, 1, 2.5]);
  assert.deepEqual(WC.chipSteps(undefined), [-5, -2.5, 2.5, 5], "pounds unless the player picked kilograms");
  for (const u of ["lb", "kg"]) for (const d of WC.chipSteps(u)) assert.equal(Math.round(d * 10) / 10, d, "one decimal is enough");
});

test("weight chips: a step adds to what is there, never goes below zero and doesn't collect float dust", () => {
  assert.equal(WC.stepWeight(135, 5), 140);
  assert.equal(WC.stepWeight(135, -2.5), 132.5);
  assert.equal(WC.stepWeight(2.5, -5), 0);
  assert.equal(WC.stepWeight("", 2.5), 2.5, "an empty box starts at zero");
  assert.equal(WC.stepWeight(NaN, 5), 5);
  let v = 0; for (let i = 0; i < 30; i++) v = WC.stepWeight(v, 0.1); assert.equal(v, 3);
});

test("weight chips: four buttons for the set, out of the Tab order, named for a screen reader", () => {
  const h = WC.weightCellHtml(`<input data-change="setWeight" data-ei="2" data-si="1">`, 2, 1, "lb");
  assert.match(h, /^<span class="w-cell"><input data-change="setWeight"/);
  assert.equal((h.match(/class="wchip"/g) || []).length, 4);
  assert.equal((h.match(/tabindex="-1"/g) || []).length, 4, "Tab and Enter still go box to box");
  assert.equal((h.match(/data-act="weightStep" data-ei="2" data-si="1"/g) || []).length, 4);
  assert.match(h, /aria-label="Take off 5 lb">−5</);
  assert.match(h, /aria-label="Add 2.5 lb">\+2.5</);
  assert.match(WC.chipsHtml(0, 0, "kg"), /aria-label="Add 1 kg">\+1</);
  assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(h), "no emoji");
});

test("weight chips: a press keeps the box focused, and they show only while the box has focus", () => {
  const listeners = {}, doc = { addEventListener: (t, fn) => { listeners[t] = fn; } };
  assert.equal(WC.installWeightChips(doc), true);
  assert.equal(WC.installWeightChips(doc), false, "installs once");
  let stopped = false;
  listeners.mousedown({ target: { closest: s => (s === ".wchip" ? {} : null) }, preventDefault: () => { stopped = true; } });
  assert.ok(stopped, "a chip press doesn't take focus from the box");
  stopped = false;
  listeners.mousedown({ target: { closest: () => null }, preventDefault: () => { stopped = true; } });
  assert.ok(!stopped, "anything else behaves as before");
  assert.match(batch, /\.wchips \{ display: none;/);
  assert.match(batch, /\.w-cell:focus-within \.wchips \{ display: flex; \}/);
  assert.match(batch, /bottom: calc\(100% \+ var\(--sp-1\)\)/, "above the box: a phone keyboard covers below it");
  assert.match(batch, /\.wchip \{ min-width: 44px; min-height: 40px;/, "a finger-sized target");
});

test("weight chips: a box near the top scrolls just enough that its chips clear the sticky page bar", () => {
  const rect = top => ({ top, left: 20, width: 200, bottom: top + 40 });
  const bar = { parentElement: null, getBoundingClientRect: () => ({ bottom: 56 }) };
  const win = { getComputedStyle: el => ({ position: el === bar ? "sticky" : "static" }) };
  let chipTop = 30, hit = bar, scrolled = null;
  const chips = { getBoundingClientRect: () => rect(chipTop), contains: el => el === chips };
  const input = { style: { scrollMarginTop: "" }, parentElement: { querySelector: () => chips },
    getBoundingClientRect: () => rect(chipTop + 52), scrollIntoView: o => { scrolled = [o.block, input.style.scrollMarginTop]; } };
  const doc = { defaultView: win, body: {}, documentElement: {}, elementFromPoint: () => hit };
  assert.equal(WC.coverBottom(doc, chips), 56);
  assert.equal(WC.revealChips(doc, input), true);
  assert.deepEqual(scrolled, ["start", "116px"], "bar bottom + chip height gap + a little air");
  assert.equal(input.style.scrollMarginTop, "", "the box's own style is put back");
  hit = chips; scrolled = null;
  assert.equal(WC.revealChips(doc, input), false, "chips already in view: no scroll");
  assert.equal(scrolled, null);
  chipTop = -20; hit = { parentElement: null };
  assert.equal(WC.coverBottom(doc, chips), 0, "above the screen with no bar over them still counts as hidden");
  const listeners = {}, d2 = { addEventListener: (t, fn) => { listeners[t] = fn; }, defaultView: { requestAnimationFrame: fn => fn() } };
  WC.installWeightChips(d2);
  assert.equal(typeof listeners.focusin, "function");
  listeners.focusin({ target: { matches: () => false } });
});

test("weight chips: wired to the set's weight box only, and a press follows the same later-sets rule as typing", () => {
  assert.match(train, /: WC\.weightCellHtml\(`<input inputmode="decimal" value="\$\{s\.weight \? disp\(s\.weight\) : ""\}" placeholder="0" data-change="setWeight"/);
  assert.ok(!/WC\.weightCellHtml\([^)]*setAssist/.test(train), "band help keeps its own box");
  const step = train.slice(train.indexOf("  weightStep(el) {"), train.indexOf("  jumpEx(el) {"));
  assert.match(step, /box\.value\.trim\(\) !== "" \? X\.typedNumber\(box\.value\)/, "starts from what is typed, even before it is saved");
  assert.match(step, /applyWeight\(e, s, si, /);
  assert.match(train, /later = applyWeight\(e, s, si, w\);/, "typing uses the same rule");
  const rule = train.slice(train.indexOf("function applyWeight("), train.indexOf("function exSet("));
  assert.match(rule, /w > 0 && !e\.ramp \? e\.sets\.filter\(\(x, j\) => j > si && !x\.completed/, "ramp-up sets keep their own weights");
  assert.match(app, /installWeightChips\(document\);/);
});

// ---------- idea 46: tap a chart point ----------
test("chart points: each point gets a tall tap column with its date and value, and the chart stays three dots", () => {
  const svg = CH.lineChart([{ value: 8000, label: "Dec 1" }, { value: 12400, label: "Dec 3", mark: true }, { value: 9100, label: "Dec 5" }], { unit: "lb", markLabel: "record" });
  assert.equal((svg.match(/<circle class="ch-dot/g) || []).length, 3);
  assert.equal((svg.match(/class="ch-hit"/g) || []).length, 3);
  assert.match(svg, /data-chart-pt="1" data-x="188\.0" data-y="[\d.]+" data-tip="Dec 3: 12,400 lb, record" tabindex="0" role="button" aria-pressed="false"/);
  assert.match(svg, /<circle class="ch-dot on" data-chart-dot="1"/);
  assert.match(svg, /role="group"/, "a chart with buttons inside is not a flat picture to a screen reader");
  const cols = [...svg.matchAll(/class="ch-hit" x="([\d.]+)" y="\d+" width="([\d.]+)"/g)].map(m => [Number(m[1]), Number(m[2])]);
  for (let i = 1; i < cols.length; i++) assert.ok(Math.abs(cols[i - 1][0] + cols[i - 1][1] - cols[i][0]) < 0.2, "columns meet, no gaps and no overlap");
  assert.ok(!/#[0-9a-f]{3,6}\b/i.test(svg));
});

test("chart points: a point's own words win, bars use their title, and the words are escaped", () => {
  const svg = CH.lineChart([{ value: 1, label: "A", tip: "A: 225 × 5, est. 262 lb" }, { value: 2, label: "<b>" }], { unit: "lb" });
  assert.match(svg, /data-tip="A: 225 × 5, est\. 262 lb"/);
  assert.ok(!svg.includes("<b>"));
  const bars = CH.weekBars([{ value: 10, label: "Dec 7", title: "Week of Dec 7: 10 working sets" }, { value: 0, label: "Dec 14" }]);
  assert.match(bars, /data-tip="Week of Dec 7: 10 working sets"/);
  assert.equal((bars.match(/class="ch-hit"/g) || []).length, 2, "an empty week can still be tapped");
  assert.match(prog, /tip: `\$\{day\(p\.at\)\}: \$\{fmt\(disp\(p\.weight\)\)\} × \$\{p\.reps\}, est\. /, "the max chart shows the best set");
  assert.equal(CH.fullNumber(12400), "12,400");
  assert.equal(CH.fullNumber(262.54), "262.5");
});

test("chart points: the label stays inside the chart, above the point when there's room", () => {
  assert.deepEqual(CT.tipBox(170, 100, 80, 22, 340, 190), { x: 130, y: 69 });
  assert.equal(CT.tipBox(5, 100, 80, 22, 340, 190).x, 2, "never off the left edge");
  assert.equal(CT.tipBox(335, 100, 80, 22, 340, 190).x, 258, "never off the right edge");
  assert.equal(CT.tipBox(170, 12, 80, 22, 340, 190).y, 21, "flips below a point at the top");
  const b = CT.tipBox(170, 185, 80, 22, 340, 20); assert.ok(b.y >= 2);
});

test("chart points: one set of listeners; a second tap or a tap elsewhere closes the label, and focus opens it", () => {
  const on = {}, doc = { addEventListener: (t, fn) => { (on[t] ||= []).push(fn); } };
  assert.equal(CT.installChartTips(doc), true);
  assert.equal(CT.installChartTips(doc), false);
  for (const t of ["pointerdown", "click", "keydown", "focusin", "focusout"]) assert.ok(on[t]?.length, t);
  assert.equal(CT.showTip(null), false);
  assert.equal(CT.showTip({ closest: () => null }), false, "only inside a chart");
  assert.match(batch, /\.chart \.ch-hit \{ fill: transparent;/);
  assert.match(batch, /\.chart \.ch-tipbox \{ pointer-events: none; \}/, "the label never blocks the next tap");
  assert.match(app, /installChartTips\(document\);/);
});

// ---------- idea 50: the Mac's two-column workout ----------
const sample = {
  exercises: [
    { id: "a", name: "Warm-up: Bike", sets: [{ completed: true }], closed: true },
    { id: "b", name: "Back Squat", sets: [{ completed: true }, { completed: false }, { completed: false }] },
    { id: "c", name: "Cable <Row>", sets: [{ completed: false }] },
    { id: "d", name: "Plank", sets: [{ completed: false }], skipped: true, closed: true },
  ],
};

test("workout list: one row per exercise with sets done, and the one you're on marked", () => {
  assert.equal(WO.currentIndex("1:1"), 1);
  assert.equal(WO.currentIndex(""), -1);
  assert.equal(WO.currentIndex("x"), -1);
  const it = WO.outlineItems(sample, "1:1");
  assert.deepEqual(it.map(x => x.state), ["done", "current", "open", "skipped"]);
  assert.deepEqual(it.map(x => `${x.done}/${x.total}`), ["1/1", "1/3", "0/1", "0/1"]);
  const h = WO.outlineHtml(sample, "1:1");
  assert.match(h, /^<nav class="wk-outline" aria-label="Exercises in this workout"><ol>/);
  assert.match(h, /class="wk-ol-item current" data-act="jumpEx" data-ei="1" aria-current="step" aria-label="Back Squat, 1 of 3 sets, now"/);
  assert.match(h, /Cable &lt;Row&gt;/, "names are escaped");
  assert.match(h, /<small class="wk-ol-n">Skipped<\/small>/);
  assert.equal(WO.outlineHtml({ exercises: [sample.exercises[1]] }, "0:1"), "", "no list for a single exercise");
  assert.equal(WO.outlineHtml(null, ""), "");
});

test("workout list: wide screens only, the cards get the rest of the width, and a name scrolls to its card", () => {
  assert.match(batch, /\.wk-outline \{ display: none; \}\n@media \(min-width: 1200px\) and \(min-height: 560px\) \{/, "phones and narrow windows keep one column");
  assert.match(batch, /\.wk-cols\.has-outline \{ display: grid; grid-template-columns: 236px minmax\(0, 1fr\);/);
  assert.match(batch, /\.wk-outline \{ display: block; position: sticky;/);
  assert.match(train, /<div class="wk-cols\$\{outline \? " has-outline" : ""\}">\$\{outline\}<div class="wk-main">/);
  assert.match(train, /ei === cur \? card\.replace\('class="card ex', 'class="card ex is-current'\)/);
  assert.match(train, /\+ Add Exercise<\/button><\/div><\/div>\$\{autoFinishBar\(a\)\}<\/div>`;/, "the finish bar stays outside the columns");
  const jump = train.slice(train.indexOf("  jumpEx(el) {"), train.indexOf("  jumpEx(el) {") + 500);
  assert.match(jump, /prefers-reduced-motion: reduce\)"\)\?\.matches \? "auto" : "smooth"/, "no smooth scroll under Reduce Motion");
});

// ---------- build and cache ----------
test("batch 5: new files ship and cache, and the batch's styles use tokens only", () => {
  const build = readFileSync(new URL("../../../scripts/build-web.mjs", import.meta.url), "utf8"), sw = src("sw.js");
  for (const f of ["weight-chips.mjs", "chart-tip.mjs", "wk-outline.mjs"]) {
    assert.ok(build.includes(`"${f}"`), `build ships ${f}`);
    assert.ok(sw.includes(`'${f}'`), `offline cache has ${f}`);
    assert.match(src(f), /Copyright © 2026 Daniel Bates \/ Bates LLC\. All rights reserved\./, f);
  }
  assert.ok(!/#[0-9a-f]{3,8}\b|rgb\(/i.test(batch), "no raw colours");
});
