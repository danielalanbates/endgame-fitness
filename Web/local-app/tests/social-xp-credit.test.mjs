// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../local-game.mjs";

test("server duel and achievement XP is credited once, growing only by the increase", () => {
  const store = L.freshStore();
  const id = "hero";
  const first = L.creditSocialXp(store, id, 250, { t: 1_800_000_000 });
  assert.equal(first.granted, 250);
  assert.equal(L.game(store, id).xp, 250);
  assert.equal(L.game(store, id).socialXpCredited, 250);

  const repeat = L.creditSocialXp(store, id, 250, { t: 1_800_000_000 });
  assert.equal(repeat.granted, 0);
  assert.equal(L.game(store, id).xp, 250);

  const grew = L.creditSocialXp(store, id, 400, { t: 1_800_000_000 });
  assert.equal(grew.granted, 150);
  assert.equal(L.game(store, id).xp, 400);
});

test("a lower or invalid server total never removes or double-pays XP", () => {
  const store = L.freshStore();
  const id = "hero";
  L.creditSocialXp(store, id, 300, { t: 1_800_000_000 });
  assert.equal(L.creditSocialXp(store, id, 100, { t: 1_800_000_000 }).granted, 0);
  assert.equal(L.creditSocialXp(store, id, Number.NaN, { t: 1_800_000_000 }).granted, 0);
  assert.equal(L.creditSocialXp(store, id, 1.5, { t: 1_800_000_000 }).granted, 0);
  assert.equal(L.game(store, id).xp, 300);
});
