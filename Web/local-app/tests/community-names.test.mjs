// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Community: the name other players see, no account picture, and sheets that open.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const dir = new URL("../", import.meta.url), src = f => readFileSync(new URL(f, dir), "utf8");

test("a sheet's own name is never overwritten by what is passed to it", () => {
  // openSheet(name, data) spreads data over { name }: a top-level "name" in data opens a sheet nobody draws.
  for (const f of readdirSync(dir).filter(x => x.endsWith(".mjs"))) {
    for (const m of src(f).matchAll(/openSheet\("[A-Za-z]+",\s*\{([^{}]*)\}/g))
      assert.doesNotMatch(m[1], /(^|[,\s])name\s*[:,}]|(^|[,\s])name\s*$/, `${f}: openSheet(${m[0].slice(10, 40)}…) passes a top-level name`);
  }
  const c = src("views-community.mjs");
  assert.match(c, /openSheet\("onlineReport", \{ eventId: [^}]+ who: el\.dataset\.name/);
  assert.match(c, /<h2>Report \$\{esc\(s\.who \|\| "post"\)\}<\/h2>/);
});

test("Community shows the name other players see and the way to change it, and no account picture", () => {
  const c = src("views-community.mjs"), a = src("app.mjs");
  assert.match(c, /Other players see you as<\/small><b>\$\{esc\(ui\.user\.public_name/);
  assert.match(c, /data-act="visibleNameOpen">Change</);
  assert.match(c, /api\("social\/name", "PUT", \{ name \}\)/);
  // Enter in the name box saves what is typed. "Use my first name" is its own button, so Enter can never press it instead.
  assert.match(src("keys.mjs"), /visibleName: "visibleNameSave"/);
  assert.match(c, /data-act="visibleNameReset">Use my first name</);
  assert.equal(c.match(/data-act="visibleNameSave"/g)?.length, 1, "one Save button in the sheet");
  assert.match(c, /badge\(\{ \.\.\.p, useGooglePic: false \}, 48\)/, "the drawn badge, never the Google picture, heads Community");
  assert.match(c, /Your full account name and your account picture are never shown to other players/);
  assert.match(a, /\$\{seenAsRow\(\)\}/, "the same row sits under Privacy in Settings");
  // leaderboard, feed and friend rows draw a name and never an image from the server
  for (const pane of ["function leaderboardPane", "function feedPane", "function friendsPane"]) {
    const body = c.slice(c.indexOf(pane), c.indexOf("\nfunction ", c.indexOf(pane) + 10));
    assert.doesNotMatch(body, /<img|avatar_url|gpic/, pane + " shows no picture");
  }
  assert.match(a, /const first = ui\.user\.public_name \|\| ui\.user\.display_name;/, "a new player starts with the first name only");
  assert.match(src("privacy.html"), /Your full\s+account name and your account picture are never shown to other\s+players/);
  assert.match(src("privacy.html"), /A deleted account is never\s+restored/);
});
