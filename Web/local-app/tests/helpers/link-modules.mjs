// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Parses each module given and resolves every static import by name, without running any app code.
// Run with: node --experimental-vm-modules link-modules.mjs <file>...
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import vm from "node:vm";

const cache = new Map();
function load(url) {
  if (!cache.has(url)) cache.set(url, new vm.SourceTextModule(readFileSync(new URL(url), "utf8"), { identifier: url }));
  return cache.get(url);
}
const linker = (specifier, from) => load(new URL(specifier, from.identifier).href);
for (const file of process.argv.slice(2)) {
  try {
    const module = load(pathToFileURL(file).href);
    if (module.status === "unlinked") await module.link(linker);
  } catch (e) {
    console.error(`${file}: ${e.message}`);
    process.exit(1);
  }
}
