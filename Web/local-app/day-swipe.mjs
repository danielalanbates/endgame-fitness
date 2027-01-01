// day-swipe.mjs — GUI idea 14: on a phone, swipe the day card left for the next day and right for the one before.
// The ◀ ▶ arrows stay, and a swipe simply presses one of them, so both do exactly the same thing. Sideways-scrolling
// strips, fields and buttons inside the card keep their own touches. No animation, so Reduce Motion has nothing to stop.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org

export const SWIPE_MIN_PX = 60;
const MAX_MS = 700;

/** 1 = next day (finger moved left), -1 = previous day (moved right), 0 = not a day swipe. */
export function swipeDir(dx, dy, ms) {
  if (!(ms >= 0 && ms <= MAX_MS)) return 0;
  if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dy) > Math.abs(dx) * 0.6) return 0;
  return dx < 0 ? 1 : -1;
}

const CARD = ".wk-sched-card";
const KEEP = "input, textarea, select, button, a, details, [data-noswipe], .day-pills, .wk-pills, .scroll-x";

/** One listener pair on the document, so redrawing the card never leaves an old listener behind. */
export function installDaySwipe(doc = globalThis.document) {
  if (!doc?.addEventListener || doc.__daySwipe) return false;
  doc.__daySwipe = true;
  let start = null;
  doc.addEventListener("touchstart", e => {
    const t = e.touches?.[0], el = e.target;
    start = t && e.touches.length === 1 && el?.closest?.(CARD) && !el.closest(KEEP) ? { x: t.clientX, y: t.clientY, at: Date.now(), card: el.closest(CARD) } : null;
  }, { passive: true });
  doc.addEventListener("touchend", e => {
    const s = start; start = null;
    const t = e.changedTouches?.[0];
    if (!s || !t) return;
    const d = swipeDir(t.clientX - s.x, t.clientY - s.y, Date.now() - s.at);
    if (!d) return;
    const btn = s.card.querySelector(`[data-act="browse"][data-d="${d}"]`);
    if (btn && !btn.disabled) btn.click();
  }, { passive: true });
  doc.addEventListener("touchcancel", () => { start = null; }, { passive: true });
  return true;
}
