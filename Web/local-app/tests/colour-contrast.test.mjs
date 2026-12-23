// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// Marks and symbols have to be seen: a coloured mark reads at 3:1 or better against what it sits on, in both themes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as L from "../local-game.mjs";

const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");
const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
const shade = (hex, t) => "#" + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");
/** A token's value in the dark theme (first definition) and the light theme (second). */
const token = name => { const m = [...css.matchAll(new RegExp(`--${name}: (#[0-9A-Fa-f]{6});`, "g"))].map(x => x[1]); assert.equal(m.length, 2, `--${name} is set once per theme`); return { dark: m[0], light: m[1] }; };

test("gold marks (level ring, meters, achievement icons) read on every panel, in both themes", () => {
  const gold = token("gold-mark"), panels = ["bg", "panel", "panel-2", "panel-3"].map(token);
  for (const look of ["dark", "light"]) for (const p of panels) assert.ok(ratio(gold[look], p[look]) >= 3, `${look}: gold mark ${gold[look]} on ${p[look]} is ${ratio(gold[look], p[look]).toFixed(2)}:1`);
  // Marks use the mark colour; plain gold is only ever a fill with its own dark label on it.
  for (const line of css.split("\n").filter(l => l.includes("var(--gold)"))) assert.match(line, /background: (linear-gradient\(135deg, )?var\(--gold\)[^}]*color: var\(--on-gold\)/, line.trim().slice(0, 120));
  for (const look of ["dark", "light"]) assert.ok(ratio(token("on-gold")[look], token("gold")[look]) >= 4.5);
});

test("the symbol on a player's badge reads on all eight colours", () => {
  // The badge fades from its colour to 55% of it; the symbol covers the middle (27.5% to 72.5% of the way).
  const white = "#FFFFFF", dark = token("on-accent").dark;
  assert.equal(L.COLORS.length, 8);
  L.COLORS.forEach((c, i) => {
    const ink = L.PALE_COLORS.has(i) ? dark : white, worst = Math.min(...[0.275, 0.725].map(f => ratio(ink, shade(c, 1 - 0.45 * f))));
    assert.ok(worst >= 3, `colour ${i} ${c}: its ${L.PALE_COLORS.has(i) ? "dark" : "white"} symbol is ${worst.toFixed(2)}:1`);
  });
  assert.match(css, /\.badge-av \{[^}]*background: linear-gradient\(135deg, var\(--c\), color-mix\(in srgb, var\(--c\) 55%, var\(--black\)\)\)/);
});
