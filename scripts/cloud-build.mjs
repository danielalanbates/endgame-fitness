// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// The release build. Cloudflare Pages (project endgame-fitness-app) runs this for every pushed branch:
// a branch gets a preview, `main` goes live. A failing test stops the build and the old release stays up.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const run = (...args) => execFileSync(process.execPath, args, { cwd: root, stdio: "inherit" });
const tests = async (dir) => (await readdir(root + dir)).filter((name) => name.endsWith(".test.mjs")).map((name) => dir + "/" + name);

run("scripts/build-web.mjs"); // also refreshes the schema bundle the API imports
run("--test", ...(await tests("Web/local-app/tests")), ...(await tests("Server/tests")));

const { version } = JSON.parse(await readFile(root + "package.json", "utf8"));
const commit = process.env.CF_PAGES_COMMIT_SHA || execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
const info = { app: "endgame-fitness", version, commit };
await writeFile(root + "Server/functions/_lib/build-info.mjs",
  "// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.\nexport default " + JSON.stringify({ version, commit }) + ";\n");

await rm(root + "dist", { recursive: true, force: true });
await mkdir(root + "dist", { recursive: true });
// 7.86.0: the app lives at the domain root (endgamefitness.app) and stays reachable under
// /endgamefitness/ while batesai.org redirects over. Same files, both paths.
await cp(root + "build/web", root + "dist", { recursive: true });
await cp(root + "build/web", root + "dist/endgamefitness", { recursive: true });
// check-live compares what is served with these, so a half-published or stale release shows up.
// Folders (splash/ since 7.58.0) are listed file by file as "splash/launch-750x1334.png".
const files = {};
for (const name of (await readdir(root + "dist/endgamefitness", { recursive: true, withFileTypes: true }))
  .filter((d) => d.isFile()).map((d) => (d.parentPath ?? d.path).slice((root + "dist/endgamefitness").length).replace(/^[\\/]/, "").split(/[\\/]/).concat(d.name).filter(Boolean).join("/")).sort())
  files[name] = createHash("sha256").update(await readFile(root + "dist/endgamefitness/" + name)).digest("hex");
await writeFile(root + "dist/version.json", JSON.stringify({ ...info, files }) + "\n");
await writeFile(root + "dist/endgamefitness/version.json", JSON.stringify({ ...info, files }) + "\n");
// The domain root is the app now (endgamefitness.app); /endgamefitness/ keeps working while batesai.org redirects over.
await rm(root + "dist/_redirects", { force: true });
// Without a 404 page Pages answers a missing module with the front page, which hides broken releases.
await writeFile(root + "dist/404.html", "<!doctype html><meta charset=utf-8><title>Not found</title><p>Not found. <a href=\"/\">Endgame Fitness</a></p>\n");
console.log(`Release ${version} (${commit.slice(0, 10)}) staged in dist/`);
