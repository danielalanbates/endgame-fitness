// picker-enter.test.mjs — Enter in an exercise search focuses the top result, never adds it.
import test from "node:test";
import assert from "node:assert/strict";
import { firstPickIndex } from "../core.mjs";

test("Enter focuses the first library match, skipping the custom row", () => {
  assert.equal(firstPickIndex(["", "ex1", "ex2"]), 1);
});

test("Enter with no library match focuses the first row", () => {
  assert.equal(firstPickIndex(["", ""]), 0);
});

test("Enter with a single top match focuses it", () => {
  assert.equal(firstPickIndex(["ex1"]), 0);
});

test("Enter with no rows focuses nothing", () => {
  assert.equal(firstPickIndex([]), -1);
});
