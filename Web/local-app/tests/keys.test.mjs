// Keyboard handling (keys.mjs, 7.89.0): search filters and never picks on Enter, arrows move, forms save.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { onSmartKey, enterAction, focusSelector, ENTER_ACTIONS } from "../keys.mjs";
import { searchByName } from "../plan-text.mjs";
import { searchNames } from "../move-swap.mjs";

const library = JSON.parse(readFileSync(new URL("../exercise_library.json", import.meta.url))).exercises;
const names = q => searchByName(library, q).map(e => e.name);

test("searching run finds running, not crunches", () => {
  const found = names("run");
  assert.ok(found.includes("Running, Treadmill"));
  assert.equal(found.filter(n => /crunch/i.test(n)).length, 0, found.join(", "));
  assert.ok(found[0].toLowerCase().startsWith("run"), "names that start with it come first");
  assert.deepEqual(searchNames("run", library, { limit: 50 }), found);
});

test("search still finds joined words and, with nothing better, letters inside a word", () => {
  assert.ok(names("pull up").some(n => /pullups/i.test(n)));
  assert.ok(names("bell").some(n => /dumbbell|barbell|kettlebell/i.test(n)));
  assert.equal(names("").length, library.length);
  assert.deepEqual(names("zzzqq"), []);
});

/** Just enough of a page: a search box over three results. */
function page({ value = "run", enter } = {}) {
  const focused = [], clicked = [];
  const node = (matches, extra = {}) => ({ matches: s => matches.includes(s), dataset: {}, focus() { focused.push(this); }, ...extra });
  const rows = ["", "ex1", "ex2"].map(id => node([], { dataset: { id } }));
  const button = { click: () => clicked.push("search") };
  const input = node(["input[data-results]", "input, textarea"], {
    value, dataset: { results: "list", ...(enter ? { enter } : {}) },
    parentElement: { querySelector: () => button, parentElement: null }, blur() {}, dispatchEvent() {},
    ownerDocument: { defaultView: { Event } },
  });
  const list = { querySelectorAll: () => rows, contains: t => rows.includes(t) };
  const doc = { getElementById: () => list, querySelectorAll: () => [input], querySelector: () => null };
  const key = (target, k) => { let stopped = false; onSmartKey({ key: k, target, preventDefault() {}, stopPropagation() { stopped = true; } }, doc); return stopped; };
  return { input, rows, focused, clicked, key };
}

test("Enter in a search box picks nothing and stays put", () => {
  const p = page();
  assert.ok(p.key(p.input, "Enter"));
  assert.deepEqual(p.focused, []);
  assert.deepEqual(p.clicked, []);
});

test("Enter runs a search that has a Search button", () => {
  const p = page({ enter: "nutSearch" });
  p.key(p.input, "Enter");
  assert.deepEqual(p.clicked, ["search"]);
});

test("the arrows move from the box into the results and back", () => {
  const p = page();
  p.key(p.input, "ArrowDown");
  assert.equal(p.focused.at(-1), p.rows[1], "first real match, past the custom row");
  p.key(p.rows[1], "ArrowDown");
  assert.equal(p.focused.at(-1), p.rows[2]);
  p.key(p.rows[0], "ArrowUp");
  assert.equal(p.focused.at(-1), p.input);
});

test("the first Esc clears the search; an empty box lets Esc close the panel", () => {
  const p = page();
  assert.ok(p.key(p.input, "Escape"));
  assert.equal(p.input.value, "");
  assert.equal(p.key(p.input, "Escape"), false);
});

test("Enter saves the form being typed in, and only that", () => {
  assert.equal(enterAction({ name: "friendCode", dataset: {} }), "addFriend");
  assert.equal(enterAction({ name: "", dataset: { ob: "name" } }), "obNext");
  assert.equal(enterAction({ name: "nutQuery", dataset: { results: "foodResults", enter: "nutSearch" } }), "nutSearch");
  assert.equal(enterAction({ name: "pickerQ", dataset: { results: "pickList" } }), null);
  assert.equal(enterAction({ name: "restSeconds", dataset: {} }), null);
  const source = ["app.mjs", "views-train.mjs", "views-community.mjs", "views-nutrition.mjs", "views-checkin.mjs", "views-coach.mjs", "views-goals.mjs", "views-goal-setup.mjs", "views-programming.mjs", "views-game.mjs"]
    .map(f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8")).join("");
  for (const [box, act] of Object.entries(ENTER_ACTIONS)) {
    assert.ok(source.includes(`name="${box}"`) || source.includes(`name="\${`), `no box named ${box}`);
    assert.ok(source.includes(`data-act="${act}"`), `no button for ${act}`);
  }
});

test("typing in a result row's own quantity box stays there (Backspace edits the amount, not the search)", () => {
  const p = page();
  const qty = { tagName: "INPUT", type: "number", matches: () => false, dataset: {}, focus() { p.focused.push("qty"); } };
  p.input.focus = () => p.focused.push(p.input);
  // the row's quantity box lives inside the results list, beside the Log buttons
  const doc = { getElementById: () => ({ querySelectorAll: () => [], contains: t => t === qty || p.rows.includes(t) }), querySelectorAll: () => [p.input], querySelector: () => null };
  const key = k => onSmartKey({ key: k, target: qty, preventDefault() {}, stopPropagation() {} }, doc);
  key("5"); key("Backspace");
  assert.deepEqual(p.focused, [], "no keystroke yanks focus back to the search box");
});

test("a control is found again after a redraw by what marks it", () => {
  const el = attrs => ({ tagName: "INPUT", type: "text", getAttribute: a => attrs[a] ?? null });
  assert.equal(focusSelector(el({ "data-change": "setReps", "data-ei": "1", "data-si": "2" })), 'input[data-change="setReps"][data-ei="1"][data-si="2"]');
  assert.equal(focusSelector(el({})), null);
});
