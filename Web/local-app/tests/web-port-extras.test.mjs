// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as AV from "../avatar.mjs";

test("avatar evolves like AvatarEvolutionEngine", () => {
  const a = AV.evolved({ ...AV.defaultBlob(), skinColor: "Gold" }, 3, 250000);
  assert.equal(a.muscleLevel, 25); assert.equal(a.shoulderWidth, 25); assert.ok(a.hasEyes && a.hasMouth);
  assert.equal(a.skinColor, "Blue"); // Gold unlocks at 30
  assert.equal(AV.evolved(AV.defaultBlob(), 1, 5e6).muscleLevel, 100);
  assert.equal(AV.progressDescription(a), "Your avatar is developing muscle and starting your journey!");
  assert.deepEqual(AV.decodeAvatar({ height: "Giant", muscleLevel: 400 }), { ...AV.defaultBlob(), muscleLevel: 100 });
  assert.match(AV.blobSvg(a), /<svg[^>]*class="blob"/);
});
