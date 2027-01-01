// wk-outline.mjs — GUI idea 50: on a Mac or wide screen the live workout is two columns. On the left, a short list of every
// exercise with how many sets are done; on the right, the exercise cards, wider than before. The exercise you are on is
// marked in the list and its card gets an accent edge. Pressing a name scrolls its card into view. Phones keep one column.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org

const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** The exercise index of the next box to tick ("3:1" → 3), or -1 when every set is done. */
export function currentIndex(nextBox) {
  const m = /^(\d+):\d+$/.exec(String(nextBox || ""));
  return m ? Number(m[1]) : -1;
}

/** One row per exercise: { ei, id, name, done, total, state } where state is current, done, skipped or open. */
export function outlineItems(a, nextBox) {
  const cur = currentIndex(nextBox);
  return (a?.exercises || []).map((e, ei) => {
    const sets = e.sets || [], done = sets.filter(s => s.completed).length, total = sets.length;
    const state = e.skipped ? "skipped" : ei === cur ? "current" : (e.closed || (total > 0 && done === total)) ? "done" : "open";
    return { ei, id: e.id, name: String(e.name || ""), done, total, state };
  });
}

const WORD = { current: "now", done: "done", skipped: "skipped", open: "" };

/** The left column. Hidden by CSS below the wide layout, so a phone never shows it. */
export function outlineHtml(a, nextBox) {
  const items = outlineItems(a, nextBox);
  if (items.length < 2) return "";
  return `<nav class="wk-outline" aria-label="Exercises in this workout"><ol>${items.map(it => `<li><button type="button" class="wk-ol-item ${it.state}" data-act="jumpEx" data-ei="${it.ei}"${it.state === "current" ? ` aria-current="step"` : ""} aria-label="${esc(it.name)}, ${it.done} of ${it.total} sets${WORD[it.state] ? `, ${WORD[it.state]}` : ""}"><span class="wk-ol-dot" aria-hidden="true"></span><span class="wk-ol-name">${esc(it.name)}</span><small class="wk-ol-n">${it.state === "skipped" ? "Skipped" : `${it.done}/${it.total}`}</small></button></li>`).join("")}</ol></nav>`;
}
