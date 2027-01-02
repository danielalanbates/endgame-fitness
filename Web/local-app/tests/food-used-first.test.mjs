// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// Foods the player has logged before lead a food search; meals are separated by rules in the Nutrition table.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { usageOf, usedFirst } from "../diet-food-search.mjs";

const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");

const food = (id, name, extra = {}) => ({ id, name, ...extra });

test("usageOf counts rows by foodId, falls back to name, and keeps the latest date", () => {
  const use = usageOf({
    "2026-12-01": [{ foodId: "usda:1", name: "Oats" }, { name: "Homemade Soup" }],
    "2026-12-03": [{ foodId: "usda:1", name: "Oats" }, { name: " homemade soup " }, null],
    "2026-12-02": [],
  });
  assert.deepEqual(use.get("id:usda:1"), { last: "2026-12-03", count: 2 });
  assert.deepEqual(use.get("name:homemade soup"), { last: "2026-12-03", count: 2 });
  assert.equal(use.size, 2);
});

test("usedFirst returns the list untouched when nothing was logged", () => {
  const foods = [food("a", "Apple"), food("b", "Banana")];
  assert.equal(usedFirst(foods, {}), foods);
  assert.equal(usedFirst(foods, null), foods);
});

test("a used food leads the search; unused foods keep their order", () => {
  const foods = [food("a", "Apple pie"), food("b", "Apple"), food("c", "Apple juice")];
  const out = usedFirst(foods, { "2026-12-01": [{ foodId: "c", name: "Apple juice" }] }).map(f => f.id);
  assert.deepEqual(out, ["c", "a", "b"]);
});

test("the most recently used food comes first, then the most used", () => {
  const foods = [food("a", "Apple"), food("b", "Apple juice"), food("c", "Apple sauce"), food("d", "Apple pie")];
  const log = {
    "2026-12-01": [{ foodId: "a", name: "Apple" }, { foodId: "a", name: "Apple" }, { foodId: "a", name: "Apple" }],
    "2026-12-02": [{ foodId: "b", name: "Apple juice" }],
    "2026-12-04": [{ foodId: "c", name: "Apple sauce" }],
  };
  assert.deepEqual(usedFirst(foods, log).map(f => f.id), ["c", "b", "a", "d"]);
  // Same day, same count: the order the search already gave wins.
  const tie = { "2026-12-05": [{ foodId: "b", name: "B" }, { foodId: "a", name: "A" }] };
  assert.deepEqual(usedFirst([food("a", "A"), food("b", "B"), food("z", "Z")], tie).map(f => f.id), ["a", "b", "z"]);
});

test("a food matches its usage by name when the id differs", () => {
  const foods = [food("x", "Oreos"), food(null, "Oreos", { brand: "" }), food("q", "Plain cookies")];
  const out = usedFirst(foods, { "2026-12-01": [{ name: "oreos" }] });
  assert.deepEqual(out.map(f => f.id), ["x", null, "q"]);
});

test("part matches never move up, even when used", () => {
  const foods = [food("a", "Bagel"), food("p", "Cream cheese", { partial: true })];
  const out = usedFirst(foods, { "2026-12-01": [{ foodId: "p", name: "Cream cheese" }] });
  assert.deepEqual(out.map(f => f.id), ["a", "p"]);
});

test("the meal tables carry a visible gap and rule between meals", () => {
  assert.match(css, /\.nut-table\.meals tbody \+ tbody \{ margin-top: 14px; \}/);
  assert.match(css, /\.nut-table\.meals > tbody \+ tbody > tr\.meal > th[^{]*\{ border-top: 10px solid var\(--card-bg\); \}/);
});
