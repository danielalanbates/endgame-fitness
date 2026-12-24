// Picking RPE keeps the page still: the tapped row stays where it was on screen after the redraw.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setRowSelectors, effortSelectors, anchorOf, holdAnchor, scrollerOf } from "../scroll-anchor.mjs";

/** A page with one row: `top` is where the row sits on screen; scrolling the page or a column moves it up. */
function page({ top = 300, column = false } = {}) {
  const win = { y: 0, scrollBy(_, dy) { this.y += dy; row.top -= dy; }, getComputedStyle: el => ({ overflowY: el.scrolls ? "auto" : "visible" }) };
  const col = { scrolls: column, scrollHeight: 4000, clientHeight: 800, parentElement: null, _st: 0,
    get scrollTop() { return this._st; }, set scrollTop(v) { row.top -= v - this._st; this._st = v; } };
  const row = { top, parentElement: { parentElement: col }, getBoundingClientRect() { return { top: this.top }; } };
  const doc = { found: true, querySelector(sel) { return this.found && sel.includes("usePrev") ? row : null; } };
  return { win, col, row, doc };
}

test("a row that moved down after the redraw is put back where it was (phone: the page scrolls)", () => {
  const { win, row, doc } = page();
  const anchor = anchorOf(doc, setRowSelectors(2, 1, "x"));
  assert.equal(anchor.top, 300);
  row.top = 372; // the rest timer strip and the next set's lead row appeared above it
  assert.equal(holdAnchor(doc, win, anchor), 72);
  assert.equal(row.top, 300);
  assert.equal(win.y, 72);
});

test("on the Mac layout the content column scrolls, not the page", () => {
  const { win, col, row, doc } = page({ column: true });
  assert.equal(scrollerOf(row, win), col);
  const anchor = anchorOf(doc, setRowSelectors(0, 0));
  row.top = 240; // a card above folded
  assert.equal(holdAnchor(doc, win, anchor), -60);
  assert.equal(row.top, 300);
  assert.equal(win.y, 0);
});

test("nothing moves when the row stayed put, is gone, or there was no row", () => {
  const { win, doc } = page();
  const anchor = anchorOf(doc, setRowSelectors(1, 1));
  assert.equal(holdAnchor(doc, win, anchor), 0);
  doc.found = false;
  assert.equal(holdAnchor(doc, win, anchor), 0);
  assert.equal(anchorOf(doc, setRowSelectors(1, 1)), null);
  assert.equal(holdAnchor(doc, win, null), 0);
  assert.equal(win.y, 0);
});

test("the selectors find the set row by its own buttons, then the card", () => {
  const s = setRowSelectors(3, 2, "abc");
  assert.ok(s[0].includes('data-act="usePrev"') && s[0].includes('data-ei="3"') && s[0].includes('data-si="2"'));
  assert.equal(s.at(-1), "#excard-abc");
  assert.deepEqual(effortSelectors(4, "z"), ['[data-act="exEffortStep"][data-ei="4"]', "#excard-z"]);
});

test("an RPE pick finishes the set without jumping to the next exercise", () => {
  const src = readFileSync(new URL("../views-train.mjs", import.meta.url), "utf8");
  const pick = src.slice(src.indexOf("  setRpe(el) {"), src.indexOf("  exRest(el) {"));
  assert.match(pick, /holdRow\(SA\.setRowSelectors/);
  assert.match(pick, /_stay: true/);
  const effort = src.slice(src.indexOf("  exEffort(el) {"), src.indexOf("  amrapExtra(el) {"));
  assert.match(effort, /holdRow\(SA\.effortSelectors/);
  assert.match(effort, /_stay: true/);
  assert.match(src, /if \(!el\._stay\) scrollToNextBox/);
  const done = src.slice(src.indexOf("  finishRir(el) {"), src.indexOf("globalThis.__changes"));
  assert.match(done, /holdRow\(SA\.setRowSelectors/, "the RIR Done button keeps the page still too");
  assert.match(done, /el\._stay = true/);
  assert.ok(readFileSync(new URL("../sw.js", import.meta.url), "utf8").includes("'scroll-anchor.mjs'"), "saved for offline use");
});

test("changing a finished set's RIR or RPE leaves the rest and exercise timers alone", () => {
  const src = readFileSync(new URL("../views-train.mjs", import.meta.url), "utf8");
  const toggle = src.slice(src.indexOf("  toggleSet(el) {"), src.indexOf("  usePrev(el) {"));
  assert.match(toggle, /const again = !s\.completed && !!s\.completedAt;/);
  assert.match(toggle, /if \(!el\._quiet && !again\) afterSetRest/);
  assert.doesNotMatch(toggle, /stopRest\(|stopWork/, "taking a set back never stops a timer");
  for (const name of ["setRirStep", "setRpeStep", "exEffortStep"]) {
    const start = src.indexOf(`  ${name}(el) {`), body = src.slice(start, src.indexOf("\n  },", start));
    assert.ok(start > 0, name);
    assert.doesNotMatch(body, /startRest|stopRest|toggleSet|stopWork/, `${name} only changes the number`);
  }
});

test("a re-rated set is not counted twice", () => {
  const src = readFileSync(new URL("../views-train.mjs", import.meta.url), "utf8");
  const toggle = src.slice(src.indexOf("  toggleSet(el) {"), src.indexOf("  usePrev(el) {"));
  assert.match(toggle, /if \(!again\) s\.completedAt = Date\.now\(\)/);
  assert.match(toggle, /const gain = again \|\|/);
  assert.match(toggle, /if \(!e\.ramp && !again\) \{ a\.vol \+=/);
});
