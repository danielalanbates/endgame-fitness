// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// Screens speak to the player about their training. They never explain how the app changed, how it works inside, or who asked for it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const dir = new URL("../", import.meta.url), files = readdirSync(dir).filter(f => /\.(mjs|html)$/.test(f) && f !== "science.mjs"); // science.mjs: the reference calculator, not a screen
/** The words between tags in a view's templates, and the text of messages: code, comments, attributes and ${...} are left out. */
function wordsOf(src, html) {
  const clean = html ? src.replace(/<(script|style)[\s\S]*?<\/\1>/g, "").replace(/<!--[\s\S]*?-->/g, "") : src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/ .*$/gm, "$1");
  const out = [...clean.matchAll(/>([^<>`]{12,}?)</g)].map(m => m[1]);
  if (!html) for (const m of clean.matchAll(/(?:note|toast|text|message|caption|desc|hint):?\s*\(?\s*["`]([^"`]{12,})["`]/g)) out.push(m[1]);
  return out.map(x => x.replace(/\$\{[^}]*\}/g, " ").replace(/\s+/g, " ").trim()).filter(x => /[a-z]{3,} [a-z]{2,}/i.test(x) && !/=>|\) \?|&&|\|\|/.test(x));
}
const LOG = [/\bDaniel\b(?! Bates)/, /\bMuse\b/, /\bpreviously\b/i, /\bas of version\b/i, /\bin (version )?\d+\.\d+\.\d+/, /\bthe (new|old) (version|layout|engine|algorithm|generator)\b/i, /\bwe('ve| have)? (moved|removed|changed|replaced|redesigned|renamed|fixed)\b/i,
  /\b(is|are|was|were) (now )?(gone|removed|replaced|renamed)\b/i, /\bnow (shows|uses|reads|lives|says)\b/i, /\bused to (be|show|say|live)\b/i, /\bso that (you|the player) (don't|doesn't) (see|have)\b/i, /\bthe engine\b(?! and)/i, /\bautoregulat/i, /\bMRV\b|\bMEV\b/];
test("no screen reads like a change log or explains the app's insides", () => {
  const bad = [];
  for (const f of files) for (const w of wordsOf(readFileSync(new URL(f, dir), "utf8"), f.endsWith(".html"))) { const hit = LOG.find(r => r.test(w)); if (hit) bad.push(`${f}: ${hit} in "${w.slice(0, 140)}"`); }
  assert.deepEqual(bad, []);
});
