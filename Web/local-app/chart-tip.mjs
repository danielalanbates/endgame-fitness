// chart-tip.mjs — GUI idea 46: tap (or click, or Tab to) a point on a Progress chart to see its date and value in a small
// label above it. Tap it again, or anywhere else, to close the label. The charts stay plain SVG strings from charts.mjs;
// each point carries a wide invisible column to tap, with its words in data-tip and its spot in data-x and data-y.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org

const NS = "http://www.w3.org/2000/svg";
export const TIP_PAD_X = 7;
export const TIP_H = 22;

/** Where the label's box goes: centred over the point, above it when there is room, and never outside the chart. */
export function tipBox(px, py, w, h, W, H, gap = 9) {
  const x = Math.min(Math.max(2, px - w / 2), Math.max(2, W - w - 2));
  let y = py - gap - h;
  if (y < 2) y = Math.min(py + gap, H - h - 2);
  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
}

function clear(svg) {
  svg.querySelectorAll(".ch-tipbox").forEach(n => n.remove());
  svg.querySelectorAll(".sel").forEach(n => n.classList.remove("sel"));
  svg.querySelectorAll("[data-chart-pt][aria-pressed]").forEach(n => n.setAttribute("aria-pressed", "false"));
}

/** Shows the label for one point. Returns false when the element is not a chart point. */
export function showTip(hit) {
  const svg = hit?.closest?.("svg.chart");
  if (!svg) return false;
  const doc = svg.ownerDocument, i = hit.getAttribute("data-chart-pt");
  clear(svg);
  const [, , W, H] = (svg.getAttribute("viewBox") || "0 0 340 190").split(/\s+/).map(Number);
  const px = Number(hit.getAttribute("data-x")), py = Number(hit.getAttribute("data-y"));
  const g = doc.createElementNS(NS, "g"), rect = doc.createElementNS(NS, "rect"), text = doc.createElementNS(NS, "text");
  g.setAttribute("class", "ch-tipbox"); g.setAttribute("aria-hidden", "true");
  rect.setAttribute("rx", "6"); rect.setAttribute("height", String(TIP_H));
  text.setAttribute("class", "ch-tiptext"); text.setAttribute("text-anchor", "middle");
  text.textContent = hit.getAttribute("data-tip") || "";
  g.append(rect, text); svg.append(g);
  let tw = 0;
  try { tw = text.getComputedTextLength(); } catch {}
  if (!(tw > 0)) tw = text.textContent.length * 6;
  const w = tw + TIP_PAD_X * 2, box = tipBox(px, py, w, TIP_H, W, H);
  rect.setAttribute("x", String(box.x)); rect.setAttribute("y", String(box.y)); rect.setAttribute("width", w.toFixed(1));
  text.setAttribute("x", (box.x + w / 2).toFixed(1)); text.setAttribute("y", (box.y + TIP_H / 2 + 4).toFixed(1));
  svg.querySelectorAll(`[data-chart-dot="${i}"]`).forEach(n => n.classList.add("sel"));
  hit.setAttribute("aria-pressed", "true");
  return true;
}

/** One set of listeners on the document, so a redrawn chart never leaves an old one behind. */
export function installChartTips(doc = globalThis.document) {
  if (!doc?.addEventListener || doc.__chartTips) return false;
  doc.__chartTips = true;
  // A tap focuses the point before its click lands, and focus already opens the label, so whether this press closes it
  // is decided by how things stood when the finger or button went down.
  let down = null;
  doc.addEventListener("pointerdown", e => { const hit = e.target?.closest?.("[data-chart-pt]"); down = hit ? { hit, open: hit.getAttribute("aria-pressed") === "true" } : null; }, true);
  const toggle = (hit, wasOpen) => { if (wasOpen) clear(hit.closest("svg.chart")); else showTip(hit); };
  doc.addEventListener("click", e => {
    const hit = e.target?.closest?.("[data-chart-pt]");
    if (hit) { toggle(hit, down?.hit === hit ? down.open : hit.getAttribute("aria-pressed") === "true"); down = null; return; }
    down = null;
    doc.querySelectorAll("svg.chart .ch-tipbox").forEach(n => clear(n.closest("svg.chart")));
  });
  doc.addEventListener("keydown", e => {
    const hit = e.target?.closest?.("[data-chart-pt]");
    if (hit && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); toggle(hit, hit.getAttribute("aria-pressed") === "true"); }
  });
  doc.addEventListener("focusin", e => { const hit = e.target?.closest?.("[data-chart-pt]"); if (hit) showTip(hit); });
  doc.addEventListener("focusout", e => { const hit = e.target?.closest?.("[data-chart-pt]"); const svg = hit?.closest?.("svg.chart"); if (svg && !svg.contains(e.relatedTarget)) clear(svg); });
  doc.addEventListener("keydown", e => { if (e.key === "Escape") doc.querySelectorAll("svg.chart .ch-tipbox").forEach(n => clear(n.closest("svg.chart"))); });
  return true;
}
