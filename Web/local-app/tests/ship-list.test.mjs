import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const here = f => new URL("../" + f, import.meta.url);
/** Every local module reachable from app.mjs. */
function graph(entry, seen = new Set()) {
  if (seen.has(entry)) return seen;
  seen.add(entry);
  for (const m of readFileSync(here(entry), "utf8").matchAll(/(?:import|from)\s*\(?\s*["']\.\/([\w.-]+\.mjs)["']/g)) graph(m[1], seen);
  return seen;
}
test("every module the app imports ships: web build list and service-worker precache (a missing one 404s and breaks the live app)", () => {
  const mods = [...graph("app.mjs")];
  const build = readFileSync(new URL("../../../scripts/build-web.mjs", import.meta.url), "utf8"), sw = readFileSync(here("sw.js"), "utf8");
  const missingBuild = mods.filter(m => !build.includes(`"${m}"`)), missingSw = mods.filter(m => !sw.includes(`'${m}'`));
  assert.deepEqual(missingBuild, [], "add to scripts/build-web.mjs FILES");
  assert.deepEqual(missingSw, [], "add to sw.js FILES");
});
