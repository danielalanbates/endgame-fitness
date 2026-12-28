// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// Pixel dragons for the splash page and goal pages, drawn in code in the app's
// ember theme (no image files, no emoji). One dragon, six activities; every
// sprite is rects, circles and paths on a 120x100 grid so it stays crisp with
// `image-rendering: pixelated`.
const OUT = "#26130A", BODY = "#FF6A1A", SHADE = "#C4470A", CREAM = "#FFD9B8", ICE = "#8FD8FF";
const R = (x, y, w, h, f, s = OUT) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" stroke="${s}" stroke-width="2"/>`;
const C = (cx, cy, r, f, s = OUT) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${f}" stroke="${s}" stroke-width="2"/>`;
// The dragon, standing and facing right: tail, body, belly, wing, legs, head, horn, eye.
const base = (opts = {}) => `
  <path d="M46 62 L14 56 L14 66 L46 70 Z" fill="${BODY}" stroke="${OUT}" stroke-width="2" stroke-linejoin="round"/>
  ${R(44, 50, 32, 22, BODY)}
  ${R(58, 54, 18, 18, CREAM, "none")}
  <path d="M50 50 L30 18 L62 42 Z" fill="${SHADE}" stroke="${OUT}" stroke-width="2" stroke-linejoin="round"/>
  ${R(48, 70, 10, 18, BODY)}${R(62, 70, 10, 18, BODY)}
  ${R(44, 86, 16, 4, SHADE)}${R(58, 86, 16, 4, SHADE)}
  ${R(72, 44, 12, 12, BODY)}
  ${R(76, 26, 24, 22, BODY)}
  ${R(96, 36, 12, 12, BODY)}
  ${R(80, 16, 6, 12, CREAM)}
  ${R(90, 32, 6, 6, CREAM, "none")}${R(91, 33, 4, 4, OUT, "none")}
  ${opts.arm || R(76, 56, 10, 12, BODY)}`;
const bar = (y, x0 = 30, x1 = 90) => `${R(x0, y, x1 - x0, 4, SHADE)}${R(x0 + 2, y - 8, 4, 20, CREAM)}${R(x1 - 6, y - 8, 4, 20, CREAM)}`;
const lines = (rows, x0 = 8, len = 14) => rows.map(y => `<rect x="${x0}" y="${y}" width="${len}" height="3" fill="${ICE}"/>`).join("");
export const ACTIVITIES = ["lift", "run", "ride", "fight", "stretch", "flex"];
/** A pixel dragon doing an activity. Returns an inline SVG string. */
export function dragonSprite(activity, label = "") {
  const motion = { lift: "", run: lines([30, 44, 58]), ride: lines([70, 80]), fight: "", stretch: "", flex: "" }[activity] || "";
  const scene = {
    lift: `${bar(20)}${base({ arm: `${R(78, 30, 8, 12, BODY)}${R(74, 30, 8, 12, BODY)}` })}`,
    run: `<rect x="8" y="90" width="104" height="4" fill="${SHADE}"/>${base({ arm: `${R(76, 56, 12, 8, BODY)}` })}`,
    ride: `${C(36, 82, 10, "none")}${C(84, 82, 10, "none")}${R(36, 60, 48, 4, SHADE)}<g transform="translate(0,-14)">${base()}</g>`,
    fight: `${base({ arm: `${R(84, 52, 10, 10, BODY)}${C(97, 53, 7, CREAM)}` })}`,
    stretch: `<rect x="8" y="88" width="104" height="4" fill="${SHADE}"/>${base({ arm: R(80, 22, 8, 16, BODY) })}`,
    flex: `${base({ arm: `${R(78, 48, 8, 10, BODY)}${R(78, 40, 12, 8, BODY)}` })}<path d="M104 24 l3 6 6 1 -4 4 1 6 -6 -3 -6 3 1 -6 -4 -4 6 -1 Z" fill="${CREAM}" stroke="${OUT}" stroke-width="1.5"/>`,
  }[activity] || base();
  return `<svg viewBox="0 0 120 100" role="img" aria-label="${label}" shape-rendering="crispEdges">${motion}${scene}</svg>`;
}
