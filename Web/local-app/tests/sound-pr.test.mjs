// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// The PR fanfare: short, soft, rising — modest volume by Daniel's rule.
import test from "node:test";
import assert from "node:assert/strict";
import { PR_FANFARE, soundOn } from "../sound.mjs";

test("the PR fanfare is short, soft and rising", () => {
  assert.ok(PR_FANFARE.length >= 2 && PR_FANFARE.length <= 5, "a few steps, not a song");
  const end = Math.max(...PR_FANFARE.map(t => t.at + t.len));
  assert.ok(end <= 1.5, `under a second and a half (ends at ${end}s)`);
  for (const t of PR_FANFARE) assert.ok((t.gain ?? 0.6) <= 0.5, `modest gain on every step (${t.gain})`);
  const hz = PR_FANFARE.map(t => t.hz);
  assert.deepEqual([...hz].sort((a, b) => a - b), hz, "rises");
  assert.ok(Object.isFrozen(PR_FANFARE), "frozen");
});

test("timer sounds default to on; the switch turns them off", () => {
  assert.equal(soundOn(undefined), true);
  assert.equal(soundOn({}), true);
  assert.equal(soundOn({ restSound: false }), false);
});
