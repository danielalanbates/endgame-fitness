// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// A short run of the program sweep (scripts/sweep-programs.mjs) with every test run: programs built from random answers
// must never break a rule that has to hold. The full run (npm run sweep, 3,000 programs) also checks how many come out clean.
import { test } from "node:test";
import assert from "node:assert/strict";
import { sweep, inspect, randomAnswers, seed, isHard, isExpected, SOFT, CLEAN_FLOOR } from "../../../scripts/sweep-programs.mjs";

test("400 programs from random answers break no rule that must hold", () => {
  const { count, clean, tally } = sweep(400, 7);
  const broken = [...tally].filter(([check]) => isHard(check));
  assert.deepEqual(broken, [], "a rule that must hold was broken: " + broken.map(([c, n]) => `${c} (${n})`).join(", "));
  assert.ok(clean / count >= CLEAN_FLOOR - 0.02, `only ${clean} of ${count} programs came out clean`);
});

test("the same seed builds the same programs, and a finding is sorted into must hold, allowed or expected", () => {
  seed(11); const a = JSON.stringify(randomAnswers());
  seed(11); assert.equal(JSON.stringify(randomAnswers()), a);
  seed(12); assert.notEqual(JSON.stringify(randomAnswers()), a);
  assert.equal(isHard("day over its set ceiling"), true); assert.equal(isHard(SOFT[0]), false);
  assert.equal(isExpected("(expected) one-set lifts in minimum mode"), true); assert.equal(isHard("(expected) one-set lifts in minimum mode"), false);
  seed(3); const { out, p } = inspect(randomAnswers());
  assert.ok(p.days.length > 0); assert.ok(Array.isArray(out));
});
