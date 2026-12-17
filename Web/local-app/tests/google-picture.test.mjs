// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Daniel, 2026-12-17: "can we integrate the google user's profile pic when they're logged in?"
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { googlePictureFor } from "../local-game.mjs";

const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const PIC = "https://lh3.googleusercontent.com/a/EXAMPLE=s96-c";
const store = { membershipLinks: { m1: "p1" } }, user = { id: "acc", membership_user_id: "m1", avatar_url: PIC };

test("the Google picture shows on the signed-in account's own player only", () => {
  assert.equal(googlePictureFor(store, { id: "p1" }, user), PIC);
  assert.equal(googlePictureFor(store, { id: "p2" }, user), null, "another household player keeps their own picture");
  assert.equal(googlePictureFor(store, { id: "p1" }, null), null, "signed out: no Google picture");
  assert.equal(googlePictureFor(store, { id: "p1" }, { ...user, avatar_url: null }), null);
  assert.equal(googlePictureFor(store, { id: "p1" }, { ...user, avatar_url: "https://evil.example/x.png" }), null);
});
test("turning off Use my Google picture brings back the player's own picture; the editor can still offer it", () => {
  assert.equal(googlePictureFor(store, { id: "p1", useGooglePic: false }, user), null);
  assert.equal(googlePictureFor(store, { id: "p1", useGooglePic: false }, user, { ignoreSetting: true }), PIC);
  assert.equal(googlePictureFor(store, { id: "p1", useGooglePic: true }, user), PIC);
});
test("badge lays the Google picture over the player's own picture, which shows if it fails to load", () => {
  const app = read("app.mjs");
  assert.match(app, /const badge = [\s\S]*?\$\{own\}\$\{pic\}/);
  assert.match(app, /class="badge-img gpic" referrerpolicy="no-referrer"/);
  assert.match(app, /addEventListener\("error", e => \{ const im = e\.target; if \(im\?\.classList\?\.contains\("gpic"\)\)[^\n]*failedPictures[^\n]*im\.remove\(\)/);
  assert.match(read("style.css"), /\.badge-img\.gpic \{ position: absolute; inset: 0; \}/);
});
test("the picture address is never saved: only the on/off choice is stored on the player", () => {
  const app = read("app.mjs");
  assert.doesNotMatch(app, /avatar_url\s*[:=](?!=)/, "nothing assigns avatar_url into saved data");
  assert.match(app, /existing\.useGooglePic = checked\("useGooglePic"\)/);
});
test("a picture that fails to load never shows the 'didn't start' screen", () => {
  assert.match(read("launch-guard.mjs"), /e\.target\?\.tagName === "IMG"\) return/);
});
