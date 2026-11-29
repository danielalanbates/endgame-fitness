// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as GP from "../gym-party.mjs";
import qrcode from "../qrcode.mjs";
import * as AV from "../avatar.mjs";

test("Gym Party QR link signs in with Google and returns to ?party=CODE", () => {
  const link = GP.partyLink("ABC234");
  assert.equal(link, "https://batesai.org/api/auth/oauth/google?return_to=%2Fendgamefitness%2F%3Fparty%3DABC234");
  assert.equal(new URL(link).searchParams.get("return_to"), "/endgamefitness/?party=ABC234");
});
test("party param read from query (QR return) or legacy hash, invalid ignored, stripped with signed_in", () => {
  assert.equal(GP.readPartyParam("?party=abc234&signed_in=1", ""), "ABC234");
  assert.equal(GP.readPartyParam("", "#party=ABC234"), "ABC234");
  assert.equal(GP.readPartyParam("?party=ABC10", ""), null);
  assert.equal(GP.stripPartyParams("?party=ABC234&signed_in=1&x=2", "#card=EGF1"), "?x=2#card=EGF1");
  assert.equal(GP.stripPartyParams("?party=ABC234&signed_in=1", "#party=ABC234"), "");
});
test("vendored QR generator encodes the party link offline", () => {
  const q = qrcode(0, "M"); q.addData(GP.partyLink("ABC234")); q.make();
  assert.ok(q.getModuleCount() >= 21);
  assert.match(q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }), /^<svg/);
});
test("avatar evolves like AvatarEvolutionEngine", () => {
  const a = AV.evolved({ ...AV.defaultBlob(), skinColor: "Gold" }, 3, 250000);
  assert.equal(a.muscleLevel, 25); assert.equal(a.shoulderWidth, 25); assert.ok(a.hasEyes && a.hasMouth);
  assert.equal(a.skinColor, "Blue"); // Gold unlocks at 30
  assert.equal(AV.evolved(AV.defaultBlob(), 1, 5e6).muscleLevel, 100);
  assert.equal(AV.progressDescription(a), "Your avatar is developing muscle and starting your journey!");
  assert.deepEqual(AV.decodeAvatar({ height: "Giant", muscleLevel: 400 }), { ...AV.defaultBlob(), muscleLevel: 100 });
  assert.match(AV.blobSvg(a), /<svg[^>]*class="blob"/);
});
