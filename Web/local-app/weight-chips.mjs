// weight-chips.mjs — GUI idea 25: while a set's weight box has focus, four quick chips sit above it (−5, −2.5, +2.5, +5 lb,
// or −2.5, −1, +1, +2.5 kg), so a small change is one tap instead of retyping. They sit above the box because a phone's
// keyboard covers what is below it. Pressing one keeps the box focused, so the chips stay up for the next tap.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org

/** The four steps for a unit. Kilograms use whole and half plates the screen can show to one decimal without drifting. */
export function chipSteps(unit) {
  return unit === "kg" ? [-2.5, -1, 1, 2.5] : [-5, -2.5, 2.5, 5];
}

/** The weight after one chip: never below zero, kept to two decimals so repeated taps don't collect float dust. */
export function stepWeight(current, d) {
  const now = Number(current), step = Number(d);
  const v = (Number.isFinite(now) ? now : 0) + (Number.isFinite(step) ? step : 0);
  return Math.max(0, Math.round(v * 100) / 100);
}

const sign = d => (d > 0 ? "+" : "−");

/** The chips for one set's weight box. They are out of the Tab order: Tab and Enter still move box to box. */
export function chipsHtml(ei, si, unit) {
  const u = unit === "kg" ? "kg" : "lb";
  return `<span class="wchips" role="group" aria-label="Change the weight">${chipSteps(u).map(d => `<button type="button" class="wchip" tabindex="-1" data-act="weightStep" data-ei="${ei}" data-si="${si}" data-d="${d}" aria-label="${d > 0 ? "Add" : "Take off"} ${Math.abs(d)} ${u}">${sign(d)}${Math.abs(d)}</button>`).join("")}</span>`;
}

/** The weight box with its chips, in one grid cell. */
export function weightCellHtml(inputHtml, ei, si, unit) {
  return `<span class="w-cell">${inputHtml}${chipsHtml(ei, si, unit)}</span>`;
}

/** One listener on the document: pressing a chip must not take focus from the box, or the chips would close first. */
export function installWeightChips(doc = globalThis.document) {
  if (!doc?.addEventListener || doc.__weightChips) return false;
  doc.__weightChips = true;
  doc.addEventListener("mousedown", e => { if (e.target?.closest?.(".wchip")) e.preventDefault(); }, true);
  return true;
}
