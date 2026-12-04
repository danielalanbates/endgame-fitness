// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// A release goes live on merge, so a shipped file that cannot even load must fail the build.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = new URL("../../../", import.meta.url);
const web = new URL("../", import.meta.url);
const build = readFileSync(new URL("scripts/build-web.mjs", root), "utf8");
const shipped = JSON.parse(/const FILES = (\[[^\]]*\]);/.exec(build)[1]);

test("every shipped module parses and every import names something that exists", () => {
  const modules = shipped.filter((name) => name.endsWith(".mjs")).map((name) => fileURLToPath(new URL(name, web)));
  assert.ok(modules.length > 30);
  const helper = fileURLToPath(new URL("helpers/link-modules.mjs", import.meta.url));
  execFileSync(process.execPath, ["--experimental-vm-modules", "--no-warnings", helper, ...modules], { stdio: "pipe" });
});

test("the service worker parses", () => {
  assert.doesNotThrow(() => new vm.Script(readFileSync(new URL("sw.js", web), "utf8")));
});

test("every local file the page asks for is shipped", () => {
  const html = readFileSync(new URL("index.html", web), "utf8");
  const wanted = [...html.matchAll(/(?:src|href)="\.\/([^"?#]+)/g)].map((m) => m[1]);
  assert.deepEqual(wanted.filter((name) => !shipped.includes(name)), []);
});

test("the Cloudflare entry point loads and exports the API", async () => {
  const entry = await import(new URL("functions/api/endgame/[[path]].js", root).href);
  assert.equal(typeof entry.onRequest, "function");
});

// A root Wrangler file would override the dashboard bindings and could hand previews the production database.
test("no root Wrangler configuration", () => {
  for (const name of ["wrangler.toml", "wrangler.json", "wrangler.jsonc"]) assert.equal(existsSync(new URL(name, root)), false, name);
});
