// cache-busting.test.mjs — the live host caches style.css for 4 hours (max-age=14400) while index.html and
// the .mjs modules revalidate every load. A returning visitor therefore got the NEW app.mjs with the OLD v7
// style.css ("super broken"). The stylesheet URL carries a content hash so every CSS change is a new URL.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const hash = createHash("sha256").update(readFileSync(new URL("../style.css", import.meta.url))).digest("hex").slice(0, 8);

test("index.html links style.css with its current content hash (edit CSS → update ?v= in index.html and sw.js)", () => {
  const m = read("index.html").match(/href="\.\/style\.css\?v=css-([0-9a-f]{8})"/);
  assert.ok(m, "stylesheet link must be ./style.css?v=css-<hash>");
  assert.equal(m[1], hash, `style.css changed: set ?v=css-${hash} in index.html and sw.js`);
});

test("service worker precaches the same versioned stylesheet, bumps its cache name, and bypasses the HTTP cache", () => {
  const sw = read("sw.js");
  assert.match(sw, new RegExp(`const CACHE='endgame-local-[^']*css-${hash}'`));
  assert.ok(sw.includes(`'style.css?v=css-${hash}'`));
  assert.match(sw, /fetch\(e\.request,\{cache:'no-(cache|store)'\}\)/);
});

test("the home page stylesheet is cache-busted the same way", () => {
  const h = createHash("sha256").update(readFileSync(new URL("../landing.css", import.meta.url))).digest("hex").slice(0, 8);
  assert.ok(read("index.html").includes(`href="./landing.css?v=css-${h}"`), `landing.css changed: set ?v=css-${h} in index.html and sw.js`);
  assert.ok(read("sw.js").includes(`'landing.css?v=css-${h}'`));
});
