// native.mjs — what makes the web app feel like a phone app (7.58.0): haptics, keeping the screen on during a workout,
// timer alerts while the app is in the background, and installing to the home screen.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Daniel (2026-12-18) picked "Feels native: installable to the home screen, works offline at the gym, haptics, lock-screen
// timers". What the web platform allows, and what it doesn't (also in Docs/NATIVE_FEEL.md):
//  - Haptics: navigator.vibrate on Android (Chrome, Edge, Samsung, Firefox). iPhone Safari has no vibrate; since iOS 17.4
//    toggling a hidden <input type="checkbox" switch> gives one light tick, and only right after a tap. So iPhone gets a
//    single tick for taps you make (ticking a set) and nothing for a timer that ends on its own.
//  - Screen on: the Screen Wake Lock API (Chrome/Android, Safari 16.4+; in a home-screen app on iPhone since iOS 18.4).
//    The lock is dropped by the browser when the app is hidden, so it is asked for again when the app comes back.
//  - Timer alerts in the background: a notification with the time the rest ends as soon as the app is hidden, and a
//    "Rest is over" notification at the end (Android keeps page timers running in the background, slowed). iPhone pauses
//    a web app as soon as it is hidden, so the "over" alert can't fire there; keeping the screen on is the iPhone answer.
//    A server-sent push at the end time would cover iPhone too; that needs push keys and a scheduler (not built).
//  - Install: Chrome/Edge/Samsung fire `beforeinstallprompt`, so the app shows its own Install button. iPhone has no
//    install API: the app tells you to use Share → Add to Home Screen in Safari.
// The pure parts (patterns, wording, the install advice) are exported for tests; the rest only runs in a browser.

const g = globalThis;
const nav = () => g.navigator || {};

// ---------- Haptics ----------
/** Vibration patterns in ms. Short and light: a phone that buzzes at every tap gets annoying. */
export const HAPTICS = Object.freeze({ tap: 30, select: 8, success: [18, 50, 28], warn: [40, 60, 40], timer: [200, 100, 200] });

/** A pattern for a kind name, or the pattern itself (a number or an array of numbers). Unknown names give null. */
export function hapticPattern(kind) {
  if (typeof kind === "number") return kind > 0 ? kind : null;
  if (Array.isArray(kind)) return kind.length && kind.every(n => Number.isFinite(n) && n >= 0) ? kind : null;
  return HAPTICS[kind] ?? null;
}

/** True for an iPhone or iPad (iPadOS reports itself as a Mac with touch). */
export function isIOS(n = nav()) {
  const ua = String(n.userAgent || "");
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && Number(n.maxTouchPoints) > 1);
}

let switchTicks = 0;
/** iPhone: one light tick by toggling a hidden switch (iOS 17.4+). Works only right after a tap. */
function iosTick() {
  const d = g.document; if (!d?.createElement) return false;
  try {
    const label = d.createElement("label"), input = d.createElement("input");
    input.type = "checkbox"; input.setAttribute("switch", ""); label.setAttribute("aria-hidden", "true");
    label.style.cssText = "position:fixed;left:-9999px;width:1px;height:1px;overflow:hidden";
    label.appendChild(input); d.body.appendChild(label); label.click(); label.remove(); switchTicks++;
    return true;
  } catch { return false; }
}

/**
 * Buzz once, following Settings → Vibration (`settings.vibration`, on by default for new players).
 * Android: the pattern. iPhone: one tick, and only when `fromTap` (the switch trick needs a tap that just happened).
 * Returns what it did: "vibrate", "tick" or "" (nothing).
 */
export function haptic(kind, settings, { fromTap = false } = {}) {
  if (settings && settings.vibration === false) return "";
  const pattern = hapticPattern(kind); if (!pattern) return "";
  const n = nav();
  if (n.userActivation && n.userActivation.hasBeenActive === false) return ""; // Chrome ignores (and warns about) a buzz before the first tap
  if (typeof n.vibrate === "function") { try { n.vibrate(pattern); return "vibrate"; } catch { return ""; } }
  if (fromTap && isIOS(n) && iosTick()) return "tick";
  return "";
}
export const _switchTicks = () => switchTicks; // tests

// ---------- Keep the screen on during a workout ----------
let wantAwake = false, sentinel = null, asking = false;
async function askWakeLock() {
  if (!wantAwake || sentinel || asking || g.document?.hidden) return;
  const wl = nav().wakeLock; if (!wl?.request) return;
  asking = true;
  try { sentinel = await wl.request("screen"); sentinel.addEventListener?.("release", () => { sentinel = null; }); }
  catch { sentinel = null; } // battery saver, or not allowed right now: try again next time the app is shown
  finally { asking = false; }
  if (!wantAwake) letScreenSleep();
}
function letScreenSleep() { try { sentinel?.release?.(); } catch { /* already gone */ } sentinel = null; }
/** Ask for the screen to stay on (true) or let it sleep (false). Safe to call on every render. */
export function keepScreenOn(want) {
  wantAwake = !!want;
  if (wantAwake) askWakeLock(); else if (sentinel) letScreenSleep();
}
export const screenKeptOn = () => !!sentinel;

// ---------- Timer alerts while the app is in the background ----------
/** "7:32:15 PM" in the phone's own clock style. */
export function clockAt(ms, locale) {
  try { return new Date(ms).toLocaleTimeString(locale || [], { hour: "numeric", minute: "2-digit", second: "2-digit" }); }
  catch { return new Date(ms).toTimeString().slice(0, 8); }
}
/** The two notifications for a timer: the one shown when the app is hidden, and the one at the end. */
export function alertText({ endsAt, title = "Rest", done = "Rest is over. Next set." } = {}, locale) {
  return { running: { title: `${title} ends at ${clockAt(endsAt, locale)}`, body: "Endgame Fitness is timing it. Open the app to see the clock." },
    over: { title: done, body: "Tap to go back to your workout." } };
}
/** When to act for a timer hidden at `now`: show the "ends at" note only if more than 3 s are left, and ring at the end. */
export function alertPlan(endsAt, now = Date.now()) {
  const left = endsAt - now;
  return { showRunning: left > 3000, ringInMs: Math.max(0, left), expired: left <= 0 };
}
/** Whether background alerts can be used: the switch is on and the phone allowed notifications. */
export function alertsAllowed(settings) {
  return !!settings?.bgAlerts && g.Notification?.permission === "granted";
}
/** What the Settings switch can say about notifications here: "granted", "denied", "default" or "unsupported". */
export function alertPermission() {
  if (!g.Notification || !nav().serviceWorker) return "unsupported";
  return g.Notification.permission;
}
/** Ask the phone for permission (must run from a tap). Resolves "granted", "denied", "default" or "unsupported". */
export async function askAlertPermission() {
  if (alertPermission() === "unsupported") return "unsupported";
  try { return await g.Notification.requestPermission(); } catch { return "denied"; }
}

const alerts = new Map(); // id -> { endsAt, title, done, timer }
let settingsFor = () => null;
/** Tell this module how to read the current Settings (core.mjs T().settings), so alerts follow the switch. */
export function useSettings(fn) { settingsFor = fn; }

async function registration() { try { return await nav().serviceWorker?.ready; } catch { return null; } }
async function notify(id, { title, body }, loud) {
  const reg = await registration(); if (!reg?.showNotification) return;
  try {
    await reg.showNotification(title, { body, tag: `egf-${id}`, renotify: !!loud, silent: !loud, icon: "./app-icon-192.png", badge: "./app-icon-maskable-192.png",
      vibrate: loud ? HAPTICS.timer : undefined, data: { url: "./" }, requireInteraction: false });
  } catch { /* blocked, or the phone said no: the in-app timer still rings when the app is opened */ }
}
async function closeNotes(id) {
  const reg = await registration(); if (!reg?.getNotifications) return;
  try { (await reg.getNotifications({ tag: `egf-${id}` })).forEach(n => n.close()); } catch { /* none */ }
}
function onHidden() {
  if (!alertsAllowed(settingsFor())) return;
  for (const [id, a] of alerts) {
    const plan = alertPlan(a.endsAt), text = alertText(a);
    if (plan.expired) continue;
    if (plan.showRunning) notify(id, text.running, false);
    clearTimeout(a.timer);
    a.timer = setTimeout(() => { if (g.document?.hidden && alerts.has(id)) notify(id, text.over, true); }, plan.ringInMs);
  }
}
function onShown() { for (const [id, a] of alerts) { clearTimeout(a.timer); a.timer = null; closeNotes(id); } }

/** Start (or move) a timer alert. `endsAt` in ms. In the foreground this does nothing until the app is hidden. */
export function scheduleAlert(id, { endsAt, title, done }) {
  if (!Number.isFinite(endsAt)) return;
  const old = alerts.get(id); if (old) clearTimeout(old.timer);
  alerts.set(id, { endsAt, title, done, timer: null });
  if (g.document?.hidden) onHidden();
}
/** Stop a timer alert and take its notification away. */
export function cancelAlert(id) {
  const a = alerts.get(id); if (!a) return;
  clearTimeout(a.timer); alerts.delete(id); closeNotes(id);
}
export const _alerts = () => alerts; // tests

g.document?.addEventListener?.("visibilitychange", () => {
  if (g.document.hidden) onHidden();
  else { onShown(); if (wantAwake) askWakeLock(); }
});

// ---------- Install to the home screen ----------
let deferredPrompt = null, installed = false;
const installListeners = new Set();
/** Run `fn` when the install state changes (a prompt became available, or the app was installed). */
export function onInstallChange(fn) { installListeners.add(fn); return () => installListeners.delete(fn); }
g.addEventListener?.("beforeinstallprompt", e => { e.preventDefault(); deferredPrompt = e; installListeners.forEach(f => f()); });
g.addEventListener?.("appinstalled", () => { deferredPrompt = null; installed = true; installListeners.forEach(f => f()); });

/** True when running from the home screen (or as an installed desktop app), not in a browser tab. */
export function isStandalone(w = g) {
  try { if (w.matchMedia?.("(display-mode: standalone)").matches || w.matchMedia?.("(display-mode: window-controls-overlay)").matches) return true; } catch { /* old browser */ }
  return w.navigator?.standalone === true;
}

/**
 * What the Install card says. Pure: { show, kind, title, text, button }.
 *  kind "installed": already on the home screen (card hidden).
 *  kind "prompt": the browser can install it now (button).
 *  kind "ios-safari": iPhone/iPad in Safari: Share → Add to Home Screen.
 *  kind "ios-other": iPhone/iPad in another browser: open in Safari first (Chrome on iPhone 16.4+ also has Add to Home Screen in Share).
 *  kind "other": no install offer here (desktop Firefox and the like): bookmark it.
 */
export function installAdvice({ standalone, canPrompt, ios, safari, justInstalled } = {}) {
  if (standalone || justInstalled) return { show: false, kind: "installed", title: "Installed", text: "Endgame Fitness is on your home screen.", button: "" };
  if (canPrompt) return { show: true, kind: "prompt", title: "Install the app", text: "Put Endgame Fitness on your home screen. It opens full screen like any app and works at the gym without signal.", button: "Install" };
  if (ios && safari) return { show: true, kind: "ios-safari", title: "Add to your home screen", text: "Tap the Share button at the bottom of Safari, then Add to Home Screen. It opens full screen and works at the gym without signal.", button: "" };
  if (ios) return { show: true, kind: "ios-other", title: "Add to your home screen", text: `Open ${(globalThis.location?.host || "endgamefitness.app") + (globalThis.location?.pathname || "/")} in Safari, tap Share, then Add to Home Screen. Some other browsers have Add to Home Screen in their Share menu too.`, button: "" };
  return { show: false, kind: "other", title: "", text: "", button: "" };
}
/** installAdvice for this browser right now. */
export function installState() {
  const n = nav(), ua = String(n.userAgent || "");
  const ios = isIOS(n), safari = ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua);
  return installAdvice({ standalone: isStandalone(), canPrompt: !!deferredPrompt, ios, safari, justInstalled: installed });
}
/** Show the browser's own install dialog (from a tap). Resolves "accepted", "dismissed" or "unavailable". */
export async function promptInstall() {
  const p = deferredPrompt; if (!p) return "unavailable";
  deferredPrompt = null;
  try { await p.prompt(); const r = await p.userChoice; installListeners.forEach(f => f()); return r?.outcome || "dismissed"; }
  catch { return "unavailable"; }
}
