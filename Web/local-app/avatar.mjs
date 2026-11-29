// avatar.mjs — port of AvatarSystem.swift (AvatarBodyProfile, AvatarEvolutionEngine) and AvatarViews.swift
// (AvatarQuestionnaireView steps, BlobFigure 2D drawing) for the web. Pure apart from the SVG string.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.

export const HEIGHTS = { Short: 0.85, Average: 1.0, Tall: 1.15 };
export const BODY_TYPES = { Slim: 0.85, Average: 1.0, Athletic: 1.1, Heavy: 1.3 };
export const BELLY = { Flat: 0.9, Small: 1.1, Medium: 1.3, Large: 1.5 };
/** BlobColor: swatch (AvatarSystem.swatch) and unlock level. */
export const COLORS = { Blue: ["#4D80E6", 1], Green: ["#4DCC66", 5], Purple: ["#994DE6", 10], Orange: ["#E68033", 15], Red: ["#E64D4D", 20], Gold: ["#E6B333", 30], Rainbow: ["#BF73D9", 50] };
export const OUTFITS = { None: 1, "Gym Shirt": 10, "Tank Top": 15, Hoodie: 20, "Champion Belt": 30, "Legend Crown": 50 };

export const defaultBlob = () => ({ height: "Average", bodyType: "Average", bellySize: "Medium", muscleLevel: 0, leanLevel: 0, shoulderWidth: 0, legThickness: 0, skinColor: "Blue", hasEyes: false, hasMouth: false, outfit: null });

const clamp100 = v => Math.max(0, Math.min(100, Math.trunc(Number(v) || 0)));
/** Lenient decode: every field falls back to the default blob. */
export function decodeAvatar(raw) {
  const d = defaultBlob(), r = raw && typeof raw === "object" ? raw : {};
  const pick = (v, table, f) => (Object.hasOwn(table, v) ? v : f);
  return { height: pick(r.height, HEIGHTS, d.height), bodyType: pick(r.bodyType, BODY_TYPES, d.bodyType), bellySize: pick(r.bellySize, BELLY, d.bellySize),
    muscleLevel: r.muscleLevel == null ? 0 : clamp100(r.muscleLevel), leanLevel: r.leanLevel == null ? 0 : clamp100(r.leanLevel),
    shoulderWidth: r.shoulderWidth == null ? 0 : clamp100(r.shoulderWidth), legThickness: r.legThickness == null ? 0 : clamp100(r.legThickness),
    skinColor: pick(r.skinColor, COLORS, d.skinColor), hasEyes: typeof r.hasEyes === "boolean" ? r.hasEyes : d.hasEyes,
    hasMouth: typeof r.hasMouth === "boolean" ? r.hasMouth : d.hasMouth, outfit: Object.hasOwn(OUTFITS, r.outfit) ? r.outfit : null };
}

/** AvatarEvolutionEngine.updateAvatar + AvatarBodyProfile.evolved: muscle from lifetime volume (lb), face from level 3, locked colour → Blue. */
export function evolved(avatar, level, totalVolume, weightChange = 0) {
  const a = decodeAvatar(avatar), pts = Math.min(100, Math.trunc(totalVolume / 10000));
  a.muscleLevel = pts; a.shoulderWidth = pts; a.legThickness = pts;
  if (weightChange < 0) a.leanLevel = Math.min(100, Math.trunc(Math.abs(weightChange) * 10));
  if (level >= 3) { a.hasEyes = true; a.hasMouth = true; }
  if (COLORS[a.skinColor][1] > level) a.skinColor = "Blue";
  return a;
}

/** AvatarEvolutionEngine.getProgressDescription. */
export function progressDescription(a) {
  const m = a.muscleLevel < 20 ? "building a foundation" : a.muscleLevel < 50 ? "developing muscle" : a.muscleLevel < 80 ? "looking strong" : "absolutely jacked";
  const l = a.leanLevel < 20 ? "starting your journey" : a.leanLevel < 50 ? "getting leaner" : a.leanLevel < 80 ? "looking fit" : "totally shredded";
  return `Your avatar is ${m} and ${l}!`;
}

/** BlobFigure as SVG (same proportions as the SwiftUI Canvas). */
export function blobSvg(avatar, size = 120) {
  const a = decodeAvatar(avatar), w = 100, h = 100;
  const build = BODY_TYPES[a.bodyType], tall = HEIGHTS[a.height], muscle = a.muscleLevel / 100;
  const fill = a.skinColor === "Rainbow" ? "url(#egRainbow)" : COLORS[a.skinColor][0];
  const r = n => Math.round(n * 100) / 100;
  const parts = [];
  const legW = w * 0.12, legH = h * 0.24 * tall;
  for (const x of [w * 0.4, w * 0.6]) parts.push(`<rect x="${r(x - legW / 2)}" y="${r(h - legH - h * 0.02)}" width="${r(legW)}" height="${r(legH)}" rx="${r(legW / 2)}"/>`);
  const torsoW = w * 0.42 * build * (1 + 0.18 * muscle), torsoH = h * 0.4 * tall, torsoY = h * 0.74 - torsoH;
  parts.push(`<ellipse cx="${w / 2}" cy="${r(torsoY + torsoH / 2)}" rx="${r(torsoW / 2)}" ry="${r(torsoH / 2)}"/>`);
  const armW = w * 0.11 * (1 + 0.4 * muscle), armH = torsoH * 0.75;
  for (const side of [-1, 1]) { const cx = w / 2 + side * (torsoW / 2 + armW * 0.2); parts.push(`<rect x="${r(cx - armW / 2)}" y="${r(torsoY + torsoH * 0.12)}" width="${r(armW)}" height="${r(armH)}" rx="${r(armW / 2)}"/>`); }
  const headR = w * 0.16, hcx = w / 2, hcy = torsoY - headR * 1.75 + headR;
  parts.push(`<circle cx="${hcx}" cy="${r(hcy)}" r="${r(headR)}"/>`);
  let face = "";
  if (a.hasEyes) { const er = headR * 0.16; face += [-1, 1].map(s => `<circle cx="${r(hcx + s * headR * 0.38)}" cy="${r(hcy - er * 0.4)}" r="${r(er)}" fill="#000" fill-opacity="0.8"/>`).join(""); }
  if (a.hasMouth) { const mr = headR * 0.32, my = hcy + headR * 0.18, x1 = hcx + mr * Math.cos(Math.PI / 9), y1 = my + mr * Math.sin(Math.PI / 9), x2 = hcx + mr * Math.cos(Math.PI * 8 / 9), y2 = my + mr * Math.sin(Math.PI * 8 / 9);
    face += `<path d="M${r(x1)} ${r(y1)} A${r(mr)} ${r(mr)} 0 0 1 ${r(x2)} ${r(y2)}" fill="none" stroke="#000" stroke-opacity="0.7" stroke-width="${r(Math.max(1, headR * 0.1))}"/>`; }
  const grad = a.skinColor === "Rainbow" ? `<defs><linearGradient id="egRainbow" x1="0" y1="0" x2="1" y2="1">${["red", "orange", "yellow", "green", "blue", "purple"].map((c, i) => `<stop offset="${i / 5}" stop-color="${c}"/>`).join("")}</linearGradient></defs>` : "";
  return `<svg class="blob" viewBox="0 0 ${w} ${h}" width="${size}" height="${size}" role="img" aria-label="Avatar">${grad}<g fill="${fill}">${parts.join("")}</g>${face}</svg>`;
}

/** AvatarQuestionnaireView: 3 steps (height, build, midsection) then the preview. */
export const STEPS = [
  ["height", "How tall are you?", "", Object.keys(HEIGHTS)],
  ["bodyType", "What's your current build?", "Don't worry - this is just a starting point! Your avatar will transform as you progress.", Object.keys(BODY_TYPES)],
  ["bellySize", "Midsection shape?", "No judgment, it's just a starting point for your avatar.", Object.keys(BELLY)],
];
