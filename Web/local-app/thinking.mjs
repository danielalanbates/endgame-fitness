// thinking.mjs — the one-second "building your program" moment shown when a goal is picked or a program is built
// (7.88.0). It is only a curtain: the work has already run under it, so no saved data ever waits on the timer.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org

export const THINK_MS = 1000;
export const STEPS = {
  goal: ["Reading your goal", "Picking your lifts", "Pacing your weeks"],
  build: ["Checking your week", "Picking your lifts", "Pacing your block"],
  gear: ["Checking your gear", "Swapping moves", "Rebuilding your week"],
};

const escape = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** The drawing and the three steps: a barbell loading its plates while the list ticks off. */
export function thinkingHtml(title, steps = STEPS.build) {
  const plate = (x, h, i) => `<rect class="p p${i}" x="${x}" y="${32 - h / 2}" width="9" height="${h}" rx="3"/>`;
  return `<div class="think-box"><svg class="think-bar" viewBox="0 0 160 64" aria-hidden="true"><path class="bar" d="M4 32H156"/><g class="left">${plate(42, 52, 0)}${plate(31, 40, 1)}${plate(20, 28, 2)}</g><g class="right">${plate(109, 52, 0)}${plate(120, 40, 1)}${plate(131, 28, 2)}</g></svg><b>${escape(title)}</b><ol>${steps.map((s, i) => `<li style="--d:${(i * .3 + .08).toFixed(2)}s">${escape(s)}</li>`).join("")}</ol><span class="think-line"><i></i></span></div>`;
}

let curtain = null, timer = null;
const waiting = [];

/** Covers the page for `ms`, and not less than it takes `until` to settle. Resolves when the curtain lifts.
 *  Without a page (tests) it only waits for `until`. */
export function thinking(title = "Building your program", { steps = STEPS.build, ms = THINK_MS, until } = {}) {
  const doc = globalThis.document, held = Promise.resolve(until).catch(() => {});
  if (!doc?.body?.appendChild || !doc.createElement) return held.then(() => {});
  curtain?.remove(); clearTimeout(timer); // a second build while one is showing starts the second over
  const mine = curtain = doc.createElement("div");
  mine.className = "think";
  mine.setAttribute("role", "status");
  mine.innerHTML = thinkingHtml(title, steps);
  doc.body.appendChild(mine);
  doc.activeElement?.blur?.(); // Enter must not press the button hidden underneath
  return new Promise(resolve => {
    waiting.push(resolve);
    timer = setTimeout(() => held.then(() => {
      if (curtain !== mine) return; // replaced: the newer curtain resolves everyone
      mine.remove(); curtain = null;
      for (const done of waiting.splice(0)) done();
    }), ms);
  });
}
