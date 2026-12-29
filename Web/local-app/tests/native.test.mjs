// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// Feels native (7.58.0): install to the home screen, works offline at the gym, haptics, timer alerts when the phone is locked.
// Daniel (2026-12-18) picked "Feels native: installable to the home screen, works offline at the gym, haptics, lock-screen timers".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";
import vm from "node:vm";
import * as NV from "../native.mjs";

const here = name => new URL(`../${name}`, import.meta.url);
const read = name => readFileSync(here(name), "utf8");

test("haptic patterns: names, raw numbers and arrays; nonsense gives nothing", () => {
  assert.equal(NV.hapticPattern("tap"), NV.HAPTICS.tap);
  assert.deepEqual(NV.hapticPattern("timer"), [200, 100, 200]);
  assert.equal(NV.hapticPattern(30), 30);
  assert.deepEqual(NV.hapticPattern([10, 20]), [10, 20]);
  for (const bad of ["nope", 0, -5, [], [10, -1], [NaN]]) assert.equal(NV.hapticPattern(bad), null, String(bad));
  // short and light: no everyday buzz longer than 60 ms
  for (const k of ["tap", "select"]) assert.ok(NV.HAPTICS[k] <= 60, k);
});

test("haptics follow Settings -> Vibration and never throw where the phone can't buzz", () => {
  assert.equal(NV.haptic("tap", { vibration: false }), "", "switched off");
  assert.equal(NV.haptic("nope", { vibration: true }), "", "unknown pattern");
  assert.doesNotThrow(() => NV.haptic("tap", { vibration: true }, { fromTap: true })); // Node has no vibrate and no document
});

test("iPhone and iPad are told apart from a Mac", () => {
  assert.equal(NV.isIOS({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1" }), true);
  assert.equal(NV.isIOS({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15", maxTouchPoints: 5 }), true, "iPadOS");
  assert.equal(NV.isIOS({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15", maxTouchPoints: 0 }), false, "Mac");
  assert.equal(NV.isIOS({ userAgent: "Mozilla/5.0 (Linux; Android 15) Chrome/131 Mobile" }), false);
});

test("timer alerts: one heads-up at 10 seconds left, never a 'timer running' note", () => {
  const t = NV.alertText({ title: "Rest", done: "Rest over: set 3 of 4" });
  assert.equal(t.tenLeft.title, "Rest: 10 seconds left");
  assert.ok(!("running" in t), "no running note");
  assert.equal(t.over.title, "Rest over: set 3 of 4");
  assert.match(t.over.body, /back to your workout/);
  assert.equal(NV.alertText({}).over.title, "Rest is over. Next set.", "a sensible default");
});

test("timer alerts: notify 10 s before the end, at the end when 10 s or less are left, never for an ended timer", () => {
  assert.deepEqual(NV.alertPlan(10_000 + 60_000, 10_000), { notifyInMs: 50_000, atEnd: false, expired: false });
  assert.deepEqual(NV.alertPlan(10_000 + 10_000, 10_000), { notifyInMs: 0, atEnd: true, expired: false });
  assert.deepEqual(NV.alertPlan(10_000 + 2_000, 10_000), { notifyInMs: 0, atEnd: true, expired: false });
  assert.equal(NV.alertPlan(5_000, 10_000).expired, true);
  assert.equal(NV.alertPlan(5_000, 10_000).notifyInMs, 0);
});

test("timer alerts need the switch and the phone's permission; scheduling and cancelling keep one alert per timer", () => {
  assert.equal(NV.alertsAllowed({ bgAlerts: false }), false);
  assert.equal(NV.alertsAllowed(null), false);
  NV.scheduleAlert("rest", { endsAt: Date.now() + 90_000, title: "Rest", done: "Rest over" });
  NV.scheduleAlert("rest", { endsAt: Date.now() + 60_000, title: "Rest", done: "Rest over" }); // moved, not doubled
  assert.equal(NV._alerts().size, 1);
  NV.scheduleAlert("bad", { endsAt: NaN });
  assert.equal(NV._alerts().has("bad"), false);
  NV.cancelAlert("rest"); NV.cancelAlert("rest");
  assert.equal(NV._alerts().size, 0);
});

test("install advice: a button where the browser can install, Share -> Add to Home Screen on iPhone, nothing once installed", () => {
  assert.equal(NV.installAdvice({ standalone: true, canPrompt: true }).show, false);
  assert.equal(NV.installAdvice({ justInstalled: true }).kind, "installed");
  const p = NV.installAdvice({ canPrompt: true }); assert.equal(p.kind, "prompt"); assert.equal(p.button, "Install");
  const s = NV.installAdvice({ ios: true, safari: true }); assert.equal(s.kind, "ios-safari"); assert.match(s.text, /Share/); assert.match(s.text, /Add to Home Screen/); assert.equal(s.button, "");
  const o = NV.installAdvice({ ios: true, safari: false }); assert.equal(o.kind, "ios-other"); assert.match(o.text, /Safari/);
  globalThis.location = { host: "endgamefitness.app", pathname: "/" };
  assert.match(NV.installAdvice({ ios: true, safari: false }).text, /endgamefitness\.app\//, "install advice follows the address");
  delete globalThis.location;
  assert.equal(NV.installAdvice({}).show, false, "desktop Firefox and the like: no card");
  for (const a of [p, s, o]) assert.doesNotMatch(a.text + a.title, /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u, "no emoji");
});

test("the manifest makes it installable: standalone, its own scope, maskable icons that exist", () => {
  const m = JSON.parse(read("manifest.webmanifest"));
  assert.equal(m.display, "standalone");
  assert.equal(m.start_url, "."); assert.equal(m.scope, "."); assert.equal(m.id, ".", "one build installs at / and at /endgamefitness/");
  assert.ok(m.name && m.short_name && m.short_name.length <= 12, "a short name that fits under a home-screen icon");
  const sizes = p => m.icons.filter(i => i.purpose === p).map(i => i.sizes).sort();
  assert.deepEqual(sizes("any"), ["192x192", "512x512"]);
  assert.deepEqual(sizes("maskable"), ["192x192", "512x512"]);
  for (const i of m.icons) {
    assert.ok(existsSync(here(i.src.replace(/^\.\//, ""))), `${i.src} exists`);
    const png = readFileSync(here(i.src.replace(/^\.\//, ""))), [w, h] = i.sizes.split("x").map(Number);
    assert.equal(png.readUInt32BE(16), w, `${i.src} width`); assert.equal(png.readUInt32BE(20), h, `${i.src} height`);
  }
});

test("iPhone gets a home-screen icon, full-screen mode and a launch screen for each size, all on disk and shipped", () => {
  const html = read("index.html"), build = readFileSync(new URL("../../../scripts/build-web.mjs", import.meta.url), "utf8");
  assert.match(html, /<link rel="apple-touch-icon" href="\.\/apple-touch-icon\.png"\s*\/?>/);
  assert.match(html, /name="apple-mobile-web-app-capable" content="yes"/);
  assert.match(html, /name="apple-mobile-web-app-title" content="Endgame"/);
  const starts = [...html.matchAll(/rel="apple-touch-startup-image" media="([^"]+)" href="\.\/(splash\/launch-(\d+)x(\d+)\.png)"/g)];
  assert.ok(starts.length >= 8, "a launch screen for each current iPhone size");
  for (const [, media, file, w, h] of starts) {
    assert.ok(existsSync(here(file)), `${file} exists`);
    const png = readFileSync(here(file)); assert.equal(png.readUInt32BE(16), Number(w)); assert.equal(png.readUInt32BE(20), Number(h));
    assert.ok(statSync(here(file)).size < 400_000, `${file} stays small`);
    assert.match(media, /device-width: \d+px/);
    assert.ok(build.includes(`"${file}"`), `${file} is in the build`);
  }
});

test("offline: the service worker parses, keeps the app shell, and never mixes old and new files on a slow network", () => {
  const sw = read("sw.js");
  assert.doesNotThrow(() => new vm.Script(sw));
  for (const f of ["native.mjs", "app-icon-192.png", "app-icon-maskable-192.png", "apple-touch-icon.png", "index.html", "app.mjs"]) assert.ok(sw.includes(`'${f}'`), `${f} is kept for offline use`);
  assert.match(sw, /SLOW_MS\s*=\s*4000/, "a slow page load falls back to the saved app after 4 s");
  assert.match(sw, /savedUntil/, "after a slow load, the whole page comes from the saved files (no old/new mix)");
  assert.match(sw, /ignoreSearch/, "?v= links still find the saved page");
  assert.match(sw, /notificationclick/, "tapping a timer alert opens the app");
  assert.match(sw, /clients\.claim\(\)/); assert.match(sw, /skipWaiting\(\)/);
  assert.match(sw, /k\.startsWith\('endgame-local-'\)\s*&&\s*k\s*!==\s*CACHE/, "old caches are cleared on activate");
  assert.doesNotMatch(sw.replace(/^\/\/.*$/gm, ""), /localStorage|indexedDB/, "the worker never touches saved workouts");
});

test("sync later: a workout saved with no signal is flagged and retried, and the wording says so", async () => {
  const core = read("core.mjs"), app = read("app.mjs");
  assert.match(core, /markSyncPending\(true\)/); assert.match(core, /markSyncPending\(false\)/);
  assert.match(core, /export function retryPendingSync/);
  assert.match(app, /addEventListener\("online"[^\n]*retryPendingSync\(true\)/, "retried when the phone is back online");
  assert.match(app, /visibilitychange[^\n]*retryPendingSync\(\)/, "retried when the app is shown again");
  const { pendingText } = await import("../core.mjs");
  assert.match(pendingText("workouts", false), /^offline: saved on this device, syncs when you're back online/);
  assert.match(pendingText("answers", false), /offline: answers saved on this device/);
  assert.equal(pendingText("workouts", true), "saved on this device (sync pending)", "online wording unchanged");
});

test("workout timers use the shared helpers: alerts are set and cleared with the timer, haptics follow the setting", () => {
  const train = read("views-train.mjs"), work = read("views-work.mjs"), tabata = read("views-tabata.mjs");
  assert.match(train, /NV\.scheduleAlert\("rest"/); assert.match(train, /function stopRest\(\)[^\n]*NV\.cancelAlert\("rest"\)/);
  assert.match(work, /NV\.scheduleAlert\("work"/); assert.match(work, /function stopClock\(\)[^\n]*NV\.cancelAlert\("work"\)/);
  assert.match(tabata, /NV\.scheduleAlert\("tabata"/); assert.match(tabata, /function stopClock\(\)[^\n]*NV\.cancelAlert\("tabata"\)/);
  for (const [name, js] of [["views-train", train], ["views-work", work], ["views-tabata", tabata]]) assert.doesNotMatch(js, /navigator\??\.vibrate/, `${name} buzzes through native.mjs`);
});

test("Settings has the phone-app card: install, keep the screen on (on by default), timer alerts (asks first)", () => {
  const app = read("app.mjs");
  assert.match(app, /function phoneAppCard\(/);
  assert.match(app, /keepAwake !== false/, "keep the screen on is on unless switched off");
  assert.match(app, /NV\.keepScreenOn\(/);
  assert.match(app, /function askForAlerts\(/, "permission is asked from the switch, not on launch");
  assert.doesNotMatch(app, /requestPermission\(\)/, "no permission prompt fired straight from app.mjs");
});
