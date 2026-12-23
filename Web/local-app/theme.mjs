// theme.mjs — Appearance setting (7.56.0): Forge dark (default), Forge light, or match the device.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
// The choice lives on this device only (localStorage), like the other display settings, and is applied as <html data-theme="dark|light">.
export const THEMES = Object.freeze([["dark", "Dark"], ["light", "Light"], ["auto", "Match my device"]]);
const KEY = "ef-theme";
const COLORS = { dark: "#0A0C0B", light: "#F1F3EE" }; // the page colour (--bg) of each look, for the browser bar
export function getTheme(store = globalThis.localStorage) {
  try { const v = store?.getItem(KEY); return THEMES.some(([id]) => id === v) ? v : "dark"; } catch { return "dark"; }
}
/** The look to show for a choice: "auto" follows the device's light or dark setting. */
export function resolveTheme(choice, prefersLight = false) {
  if (choice === "light" || choice === "dark") return choice;
  return choice === "auto" && prefersLight ? "light" : "dark";
}
const prefersLight = () => { try { return !!globalThis.matchMedia?.("(prefers-color-scheme: light)").matches; } catch { return false; } };
export function applyTheme(choice = getTheme(), doc = globalThis.document) {
  if (!doc?.documentElement) return;
  const look = resolveTheme(choice, prefersLight());
  doc.documentElement.dataset.theme = look;
  doc.querySelector?.('meta[name="theme-color"]')?.setAttribute("content", COLORS[look]);
}
export function setTheme(choice, store = globalThis.localStorage) {
  try { store?.setItem(KEY, choice); } catch { /* private mode: still applies for this visit */ }
  applyTheme(choice);
}
let watching = false;
/** Apply the saved look now and follow the device when the choice is "Match my device". */
export function initTheme() {
  applyTheme();
  if (watching) return; watching = true;
  try { globalThis.matchMedia?.("(prefers-color-scheme: light)").addEventListener?.("change", () => { if (getTheme() === "auto") applyTheme("auto"); }); } catch { /* old browsers keep the saved look */ }
}
