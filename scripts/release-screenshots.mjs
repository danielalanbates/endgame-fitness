// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Release screenshots for the real-device check (Docs/REAL_DEVICE_CHECK.md). https://batesai.org · help@batesai.org
//
// Walks a brand-new player through the app at a phone size and a Mac size and saves one picture per screen, so a person
// can look over a big release in a minute before (or after) the hands-on phone and Mac check. Signed out, device only:
// it never signs in and never uses real data. It writes nothing but PNGs.
//
//   BASE=http://127.0.0.1:4318/ node scripts/release-screenshots.mjs        local: serve first with
//                                                                           (cd Web/local-app && node tests/e2e/serve.mjs .)
//   BASE=https://batesai.org/endgamefitness/ node scripts/release-screenshots.mjs        the live app after a merge
//
// Needs Playwright somewhere on the machine (it is not a repo dependency; never add it to package.json):
//   PLAYWRIGHT_DIR=/path/to/folder/with/node_modules   CHROMIUM=/path/to/chrome (optional)
// Output: OUT (default release-shots/<version>/, gitignored). Exits non-zero if any screen failed; the rest still save.
import { createRequire } from "node:module";
import { mkdirSync, readFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
const BASE = process.env.BASE || "http://127.0.0.1:4318/";
const OUT = resolve(process.env.OUT || join(root, "release-shots", version));
mkdirSync(OUT, { recursive: true });
const require = createRequire(join(process.env.PLAYWRIGHT_DIR || process.cwd(), "noop.js"));
const { chromium } = require("playwright");

const SIZES = [["phone", 390, 844, true], ["mac", 1440, 900, false]];
const failures = [];
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});

for (const [label, width, height, mobile] of SIZES) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  page.on("dialog", d => d.dismiss());
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  let n = 0;
  const shot = async (name, steps) => {
    const file = `${String(++n).padStart(2, "0")}-${name}-${label}.png`;
    try { await steps(); await page.waitForTimeout(400); await page.screenshot({ path: join(OUT, file) }); console.log("saved", file); }
    catch (err) { failures.push(`${label} ${name}: ${err.message.split("\n")[0]}`); console.log("FAILED", file, "-", err.message.split("\n")[0]); }
  };
  const tab = async id => {
    const side = page.locator(`.sidebar [data-act="tab"][data-tab="${id}"]`);
    if (await side.isVisible()) return side.click();
    const group = { dashboard: "home", workouts: "train", programs: "train", progress: "progress", settings: "settings", community: "community" }[id];
    await page.locator(`.tabbar [data-group="${group}"]`).click();
    const sub = page.locator(`.subtabs [data-act="tab"][data-tab="${id}"]`);
    if (await sub.isVisible()) await sub.click();
  };

  await shot("sign-in", async () => { await page.goto(BASE); await page.getByText("Continue on this device without signing in").waitFor({ timeout: 20000 }); });
  await shot("setup-waiver", async () => {
    await page.getByRole("button", { name: "Continue on this device without signing in" }).click();
    await page.locator('[data-act="editPlayer"]').first().click();
    await page.fill('.sheet input[name="pname"], .sheet input[name="name"]', "Dana");
    await page.locator('.sheet [data-act="savePlayer"]').first().click();
    await page.waitForSelector('[data-ob="waiver"]');
  });
  await shot("setup-welcome", async () => { await page.check('[data-ob="waiver"]'); await page.locator('[data-act="obNext"]').click(); await page.getByText("Smart Progression").waitFor(); });
  await shot("setup-goal", async () => { await page.locator('[data-act="obNext"]').click(); await page.locator(".ob-step").getByText("Your goal").waitFor(); });
  await shot("home-starter-plan", async () => { await page.locator('[data-act="obSkip"]').click(); await page.getByText("Finish your setup").waitFor(); });
  await shot("program", async () => { await tab("programs"); await page.locator('[data-act="progHowTo"]').first().waitFor(); });
  await shot("exercise-demo", async () => { await page.locator('[data-act="progHowTo"]').first().click(); await page.locator(".sheet .ex-demo").waitFor(); });
  await shot("workouts", async () => { await page.keyboard.press("Escape"); await page.locator('.sheet [data-act="closeSheet"]').first().click({ timeout: 2000 }).catch(() => {}); await tab("workouts"); await page.waitForTimeout(300); });
  await shot("progress", async () => { await tab("progress"); });
  await shot("settings", async () => { await tab("settings"); await page.getByText("Appearance").first().waitFor(); });
  if (errors.length) failures.push(`${label}: page errors: ${errors.slice(0, 3).join(" | ")}`);
  await ctx.close();
}
await browser.close();
console.log(`\n${failures.length ? `${failures.length} problem(s):\n- ${failures.join("\n- ")}` : "All screens saved."}\nPictures: ${OUT}`);
process.exit(failures.length ? 1 : 0);
