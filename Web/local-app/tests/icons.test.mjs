// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
// Forge design system (7.56.0): every graphic is the app's own (Daniel: "Emojis aren't a good look", "All graphics should be custom made").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { ICONS, LEGACY, icon, iconName, iconPaths, stripEmoji, hasEmoji, iconizeHtml } from "../icons.mjs";
import { THEMES, resolveTheme, getTheme } from "../theme.mjs";

const here = new URL("../", import.meta.url);
const src = f => readFileSync(new URL(f, here), "utf8");
const PICT = /\p{Extended_Pictographic}/u;
const ALLOWED = new Set(["©", "®", "™", "↔", "↕", "‼", "⁉"]);
const emojiIn = s => [...s.matchAll(/\p{Extended_Pictographic}/gu)].map(m => m[0]).filter(c => !ALLOWED.has(c));

test("icons are drawn on one 24 by 24 grid with square 2 px strokes, and every one has a body", () => {
  assert.ok(Object.keys(ICONS).length >= 100, "a full set, not a handful");
  for (const name of Object.keys(ICONS)) {
    const svg = icon(name);
    assert.match(svg, new RegExp(`^<svg class="ico ico-${name}" viewBox="0 0 24 24"`), name);
    assert.match(svg, /stroke-width="2" stroke-linecap="square"/, name);
    assert.match(svg, /aria-hidden="true"/, `${name}: decoration only, the text next to it is the label`);
    assert.ok(iconPaths(name).length > 0, `${name} draws something`);
    assert.ok(!PICT.test(svg), `${name} holds no emoji`);
  }
});

test("a label makes an icon readable on its own; an unknown name falls back instead of breaking", () => {
  assert.match(icon("trophy", { label: "Won" }), /role="img" aria-label="Won"/);
  assert.match(icon("not-a-real-icon"), /ico-sparkle/);
  assert.match(icon("not-a-real-icon", { fallback: "castle" }), /ico-castle/);
  assert.match(icon("flame", { size: 32, cls: "big" }), /class="ico ico-flame big".*width="32" height="32"/);
});

test("older saves and wire values that hold emoji still draw the app's own icon", () => {
  for (const [e, name] of Object.entries(LEGACY)) assert.ok(ICONS[name], `${e} maps to a real icon (${name})`);
  assert.equal(iconName("🔥"), "flame"); assert.equal(iconName("🏋️"), "barbell"); assert.equal(iconName("🏆"), "trophy");
  assert.equal(iconName("castle"), "castle", "names pass through");
  assert.match(icon("🐉"), /ico-flame/);
});

test("every emoji still written in the app's data modules has an icon to stand in for it", () => {
  const missing = [];
  for (const f of readdirSync(here).filter(f => f.endsWith(".mjs") && f !== "icons.mjs" && f !== "qrcode.mjs"))
    for (const m of src(f).matchAll(/\p{Extended_Pictographic}[\uFE0F\u200D\p{Extended_Pictographic}\u2640\u2642]*/gu))
      if (!ALLOWED.has(m[0][0]) && !iconName(m[0])) missing.push(`${f}: ${m[0]}`);
  assert.deepEqual(missing, [], "add these to LEGACY in icons.mjs");
});

test("plain text loses its emoji but keeps the copyright sign and arrows", () => {
  assert.equal(stripEmoji("🔥 Combo x3 💪 © 2026 → ok"), "Combo x3 © 2026 → ok");
  assert.equal(stripEmoji("⏱ Time! Log your rounds."), "Time! Log your rounds.");
  assert.ok(hasEmoji("Nice 💪")); assert.ok(!hasEmoji("© Bates LLC"));
});

test("a whole screen is cleaned: emoji in text become icons, emoji inside tags and fields are dropped", () => {
  const out = iconizeHtml(`<b>🏆 Won</b><input value="🔥 hot" title="💪"><textarea>🎉 notes</textarea><p>🦄 unknown</p>`);
  assert.match(out, /<b><svg class="ico ico-trophy ico-em"[^>]*>.*<\/svg> Won<\/b>/);
  assert.match(out, /<input value=" ?hot" title="">/);
  assert.match(out, /<textarea> ?notes<\/textarea>/);
  assert.ok(!PICT.test(out.replace(/<svg[\s\S]*?<\/svg>/g, "")), "no emoji left anywhere");
});

test("the screens and the app shell write no emoji of their own", () => {
  const UI = readdirSync(here).filter(f => /^(app|core|joy|celebrate|update-bar|launch-guard|views-[\w-]+)\.mjs$/.test(f));
  const found = [];
  for (const f of UI) src(f).split("\n").forEach((line, i) => {
    const code = line.replace(/^\s*(\/\/|\*|\/\*).*$/, "").replace(/\s\/\/\s.*$/, "");
    for (const e of emojiIn(code)) found.push(`${f}:${i + 1} ${e}`);
  });
  assert.deepEqual(found, [], "use icon(name) from icons.mjs instead");
});

test("the guild emblem is chosen from the app's own icons, and fits the server's 16-character field", () => {
  const v = src("views-community.mjs");
  assert.match(v, /<select name="gemblem">/);
  const list = v.match(/GUILD_EMBLEMS = \[([^\]]+(?:\][^\]]+)*?)\];/)?.[1] || "";
  for (const [, name] of list.matchAll(/\["([a-z0-9-]+)"/g)) { assert.ok(ICONS[name], name); assert.ok(name.length <= 16); }
});

test("Appearance: Forge dark by default, light on request, or follow the device", () => {
  assert.deepEqual(THEMES.map(([id]) => id), ["dark", "light", "auto"]);
  assert.equal(resolveTheme("dark", true), "dark");
  assert.equal(resolveTheme("light", false), "light");
  assert.equal(resolveTheme("auto", true), "light");
  assert.equal(resolveTheme("auto", false), "dark");
  assert.equal(resolveTheme("nonsense", true), "dark");
  const mem = k => ({ getItem: () => k });
  assert.equal(getTheme(mem(null)), "dark"); assert.equal(getTheme(mem("light")), "light"); assert.equal(getTheme(mem("pink")), "dark");
  assert.match(src("app.mjs"), /initTheme\(\);/);
  assert.match(src("app.mjs"), /segmented\("appTheme", THEMES, getTheme\(\)\)/);
});

test("both themes set every Forge token, and text on the accent stays readable", () => {
  const css = src("style.css");
  const block = sel => css.match(new RegExp(sel.replace(/[[\]()"]/g, "\\$&") + "\\s*\\{([^}]*)\\}"))?.[1] || "";
  const dark = block(':root, :root[data-theme="dark"]'), light = block(':root[data-theme="light"]');
  for (const t of ["--accent", "--on-accent", "--bg", "--panel", "--text", "--muted", "--line", "--accent-text"]) {
    assert.match(dark, new RegExp(`${t}:`), `dark ${t}`); assert.match(light, new RegExp(`${t}:`), `light ${t}`);
  }
  const hex = (b, t) => b.match(new RegExp(`${t}:\\s*(#[0-9A-Fa-f]{6})`))?.[1];
  const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const [name, b] of [["dark", dark], ["light", light]]) {
    assert.ok(ratio(hex(b, "--text"), hex(b, "--bg")) >= 7, `${name}: body text`);
    assert.ok(ratio(hex(b, "--muted"), hex(b, "--bg")) >= 4.5, `${name}: muted text`);
    assert.ok(ratio(hex(b, "--accent-text"), hex(b, "--bg")) >= 4.5, `${name}: accent text`);
  }
  assert.ok(ratio(hex(dark, "--on-accent"), hex(dark, "--accent")) >= 4.5, "label on an ember button");
});

test("the fonts ship with the app and their licence travels with them", () => {
  const build = readFileSync(new URL("../../../scripts/build-web.mjs", import.meta.url), "utf8"), sw = src("sw.js");
  for (const f of ["icons.mjs", "theme.mjs", "font-display-700.woff2", "font-display-800.woff2", "font-text-400.woff2", "font-text-500.woff2", "font-text-600.woff2", "font-text-700.woff2"]) {
    assert.ok(build.includes(`"${f}"`), `build ships ${f}`); assert.ok(sw.includes(`'${f}'`), `offline cache holds ${f}`);
  }
  assert.ok(build.includes('"fonts-OFL.txt"'));
  assert.match(src("fonts-OFL.txt"), /SIL OPEN FONT LICENSE/i);
});
