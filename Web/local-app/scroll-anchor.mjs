// scroll-anchor.mjs — keeps a tapped row where it was on screen while the page redraws around it.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
//
// Picking how hard a set was (RPE) finishes the set, and the redraw can add or remove things above it: the "Next"
// lead row moves on, the rest timer strip appears, a finished card folds. Restoring the old scroll offset alone is not
// enough, because the content above the row changed height. These helpers measure the row before the redraw and
// scroll the page by however far it moved afterwards, so the row stays under the finger on a phone and on a Mac.
// Pure: every function takes the document and window it works on, so tests can pass small stand-ins.

/** The selectors for a set row, most specific first. The set's own controls are replaced by the redraw, but the
 *  "last time" button at the start of the row and the exercise card stay. */
export function setRowSelectors(ei, si, cardId) {
  const at = `[data-ei="${ei}"][data-si="${si}"]`;
  return [`.setrow [data-act="usePrev"]${at}`, `[data-act="toggleSet"]${at}`, `[data-act="finishRir"]${at}`, `[data-act="finishRpe"]${at}`, ...(cardId ? [`#excard-${cardId}`] : [])];
}

/** The selectors for an exercise's own effort drop-down (cardio, intervals, conditioning). */
export function effortSelectors(ei, cardId) {
  return [`[data-act="exEffortStep"][data-ei="${ei}"]`, ...(cardId ? [`#excard-${cardId}`] : [])];
}

/** Where the first selector that matches sits on screen now, or null when none does. */
export function anchorOf(doc, selectors) {
  for (const selector of selectors || []) {
    const el = doc?.querySelector?.(selector);
    if (el?.getBoundingClientRect) return { selector, selectors, top: el.getBoundingClientRect().top };
  }
  return null;
}

/** The nearest parent that scrolls by itself (the Mac layout's content column), or null for the page itself (phones). */
export function scrollerOf(el, win) {
  for (let p = el?.parentElement; p; p = p.parentElement) {
    const oy = win?.getComputedStyle?.(p)?.overflowY || "";
    if ((oy === "auto" || oy === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}

/** Scrolls so the anchored row is back where it was. Returns how far it moved (0 when it stayed put or is gone). */
export function holdAnchor(doc, win, anchor) {
  if (!anchor) return 0;
  const order = [anchor.selector, ...(anchor.selectors || []).filter(s => s !== anchor.selector)];
  for (const selector of order) {
    const el = doc?.querySelector?.(selector);
    if (!el?.getBoundingClientRect) continue;
    if (selector !== anchor.selector) return 0; // a different element: its old place is unknown, so leave the page alone
    const moved = el.getBoundingClientRect().top - anchor.top;
    if (Math.abs(moved) < 1) return 0;
    const box = scrollerOf(el, win);
    if (box) box.scrollTop += moved; else win?.scrollBy?.(0, moved);
    return moved;
  }
  return 0;
}
