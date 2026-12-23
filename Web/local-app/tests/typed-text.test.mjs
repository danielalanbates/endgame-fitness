// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// A redraw the player did not ask for (a sync finishing, a list loading) must not put a field's starting text back over
// what they typed: the button they press next would send the old value.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { typedFields, restoreTyped } from "../keys.mjs";

/** Just enough of a page: fields with attributes, found by tag and [attr="value"]. */
function field(tag, attrs, state) {
  return { tagName: tag.toUpperCase(), type: attrs.type || (tag === "input" ? "text" : tag === "select" ? "select-one" : "textarea"), getAttribute: a => (a in attrs ? attrs[a] : null), ...state };
}
function page(fields) {
  return { querySelectorAll(sel) {
    if (sel === "input, textarea, select") return fields;
    const tag = /^[a-z]+/.exec(sel)[0], need = [...sel.matchAll(/\[([a-z-]+)="((?:[^"\\]|\\.)*)"\]/g)].map(m => [m[1], m[2]]);
    return fields.filter(f => f.tagName.toLowerCase() === tag && need.every(([a, v]) => (a === "value" && f.type === "radio" ? f.value : f.getAttribute(a)) === v));
  } };
}
const text = (name, value, defaultValue = "", more = {}) => field("input", { name, ...more }, { value, defaultValue });

test("typed text, a ticked box and a picked option come back after a redraw", () => {
  const before = page([text("visibleName", "Iron Ada", "Ada"), text("delConfirm", "DELE"), text("untouched", "same", "same"),
    field("textarea", { name: "ckNote" }, { value: "slept badly", defaultValue: "" }),
    field("input", { name: "oreportBlock", type: "checkbox" }, { checked: false, defaultChecked: true }),
    field("input", { name: "oreportReason", type: "radio" }, { value: "Spam", checked: true, defaultChecked: false }),
    field("input", { name: "oreportReason", type: "radio" }, { value: "Other", checked: false, defaultChecked: true }),
    field("select", { name: "gemblem" }, { value: "wolf", options: [{ value: "castle", defaultSelected: true }, { value: "wolf", defaultSelected: false }] })]);
  const typed = typedFields(before);
  assert.deepEqual(typed.map(t => t.sel), ['input[name="visibleName"]', 'input[name="delConfirm"]', 'textarea[name="ckNote"]', 'input[name="oreportBlock"]', 'input[name="oreportReason"][value="Spam"]', 'input[name="oreportReason"][value="Other"]', 'select[name="gemblem"]']);
  // The same screen drawn again: every field is back at what the app draws it with.
  const fresh = [text("visibleName", "Ada", "Ada"), text("delConfirm", "", ""), text("untouched", "same", "same"),
    field("textarea", { name: "ckNote" }, { value: "", defaultValue: "" }),
    field("input", { name: "oreportBlock", type: "checkbox" }, { checked: true, defaultChecked: true }),
    field("input", { name: "oreportReason", type: "radio" }, { value: "Spam", checked: false, defaultChecked: false }),
    field("input", { name: "oreportReason", type: "radio" }, { value: "Other", checked: true, defaultChecked: true }),
    field("select", { name: "gemblem" }, { value: "castle", options: [{ value: "castle", defaultSelected: true }, { value: "wolf", defaultSelected: false }] })];
  restoreTyped(page(fresh), typed);
  assert.deepEqual(fresh.map(f => f.type === "checkbox" || f.type === "radio" ? f.checked : f.value), ["Iron Ada", "DELE", "same", "slept badly", false, true, false, "wolf"]);
});

test("the app's own change to a field wins, and fields the app reads as you type are left alone", () => {
  // The app now draws the name with a new starting value (it was saved elsewhere): that is shown, not the stale typing.
  const typed = typedFields(page([text("visibleName", "Iron Ada", "Ada")]));
  const moved = [text("visibleName", "Ada L", "Ada L")];
  restoreTyped(page(moved), typed); assert.equal(moved[0].value, "Ada L");
  // The field is gone from the new screen: nothing happens.
  restoreTyped(page([text("other", "", "")]), typed);
  // A field saved by its own handler is never touched: restoring it would show text the app never took.
  for (const attr of ["data-change", "data-input", "data-ob"]) assert.deepEqual(typedFields(page([text("x", "typed", "", { [attr]: "something" })])), [], attr);
  assert.deepEqual(typedFields(page([field("input", { name: "f", type: "file" }, { value: "C:\\x", defaultValue: "" }), field("input", { type: "text" }, { value: "no name", defaultValue: "" })])), []);
});

test("only a redraw nobody asked for restores: an action the player started redraws the screen as it likes", () => {
  const app = readFileSync(new URL("../app.mjs", import.meta.url), "utf8");
  assert.match(app, /const typed = acting \|\| ui\.paintedStage !== ui\.stage \? \[\] : typedFields\(root\);/);
  assert.match(app, /root\.innerHTML = iconizeHtml\(html\); restoreTyped\(root, typed\);/);
  assert.match(app, /function act\(fn, \.\.\.args\) \{\s*acting\+\+;[\s\S]{0,160}return Promise\.resolve\(out\)\.finally\(\(\) => \{ acting--; \}\);/);
  assert.equal(app.match(/\bact\(fn, el, ev\)\.catch\(/g)?.length, 2, "taps and field changes both run as actions");
});
