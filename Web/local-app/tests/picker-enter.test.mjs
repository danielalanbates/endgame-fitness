// picker-enter.test.mjs — Enter in a search never picks; the down arrow moves to the first real match.
import test from "node:test";
import assert from "node:assert/strict";
import { firstPickIndex } from "../core.mjs";

test("The down arrow goes to the first library match, skipping the custom row", () => {
  assert.equal(firstPickIndex(["", "ex1", "ex2"]), 1);
});

test("With no library match it goes to the first row", () => {
  assert.equal(firstPickIndex(["", ""]), 0);
});

test("With a single top match it goes there", () => {
  assert.equal(firstPickIndex(["ex1"]), 0);
});

test("With no rows there is nowhere to go", () => {
  assert.equal(firstPickIndex([]), -1);
});
