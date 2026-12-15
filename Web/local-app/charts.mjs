// charts.mjs — the line chart on the Progress tab, drawn as plain SVG with labelled axes. Pure functions, no screens.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// "I'd like the volume per workout graph to have X and Y axis details" (Daniel, 2026-12-15): the up-and-down axis now says what it
// measures (a title with the unit, and number labels with grid lines) and the side-to-side axis says when each workout was.

/** Nice round tick values from 0 up to just past `max`: { top, step, ticks }. */
export function niceTicks(max, want = 4) {
  if (!(Number.isFinite(max) && max > 0)) return { top: 1, step: 1, ticks: [0, 1] }; // nothing logged yet: still a readable axis
  const m = max;
  const raw = m / Math.max(1, want), pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(k => k * pow).find(s => s >= raw) || 10 * pow;
  const top = Math.ceil(m / step - 1e-9) * step, ticks = [];
  for (let v = 0; v <= top + step / 1e6; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return { top, step, ticks };
}
/** 12400 → "12.4k", 950 → "950", 1250000 → "1.25M": short enough for an axis label. */
export function compact(n) {
  const v = Math.abs(Number(n) || 0), sign = n < 0 ? "-" : "";
  const trim = x => String(Math.round(x * 100) / 100);
  if (v >= 1e6) return `${sign}${trim(v / 1e6)}M`;
  if (v >= 1e4) return `${sign}${trim(v / 1e3)}k`;
  if (v >= 1e3) return `${sign}${trim(v / 1e3)}k`;
  return `${sign}${trim(v)}`;
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Which of `n` x labels to show so they never touch: every label for a few points, else about every k-th plus the last. */
export function labelIndexes(n, max = 6) {
  if (n <= 0) return [];
  if (n <= max) return Array.from({ length: n }, (_, i) => i);
  const step = Math.ceil((n - 1) / (max - 1)), out = [];
  for (let i = 0; i < n; i += step) out.push(i);
  if (out[out.length - 1] !== n - 1) { if (n - 1 - out[out.length - 1] < step / 2) out[out.length - 1] = n - 1; else out.push(n - 1); }
  return out;
}

/**
 * A line chart of one number per workout.
 * @param {{value:number, label:string, title?:string}[]} points  oldest first; `label` is the date under the point
 * @param {{unit:string, yTitle?:string, xTitle?:string, format?:(n:number)=>string, aria?:string}} o
 * Returns the <svg> as a string (empty when there are fewer than two points).
 */
export function lineChart(points, { unit = "", yTitle = "", xTitle = "Workout date", format = compact, aria = "Chart" } = {}) {
  if (!Array.isArray(points) || points.length < 2) return "";
  const W = 340, H = 190, L = 46, R = 10, T = 10, B = 46, pw = W - L - R, ph = H - T - B;
  const { top, ticks } = niceTicks(Math.max(...points.map(p => p.value)));
  const x = i => L + (i / (points.length - 1)) * pw, y = v => T + ph - (v / top) * ph;
  const grid = ticks.map(v => `<line class="ch-grid" x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="ch-y" x="${L - 6}" y="${(y(v) + 3.5).toFixed(1)}" text-anchor="end">${esc(format(v))}</text>`).join("");
  const poly = points.map((p, i) => `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const dots = points.map((p, i) => `<circle class="ch-dot" cx="${x(i).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="3.2"><title>${esc(p.title || `${p.label}: ${format(p.value)} ${unit}`)}</title></circle>`).join("");
  const xs = labelIndexes(points.length).map(i => `<line class="ch-tick" x1="${x(i).toFixed(1)}" x2="${x(i).toFixed(1)}" y1="${T + ph}" y2="${T + ph + 4}"/><text class="ch-x" x="${x(i).toFixed(1)}" y="${T + ph + 16}" text-anchor="middle">${esc(points[i].label)}</text>`).join("");
  const yT = yTitle || (unit ? `Volume (${unit})` : "");
  return `<svg viewBox="0 0 ${W} ${H}" class="line chart" role="img" aria-label="${esc(aria)}">
  ${grid}<line class="ch-axis" x1="${L}" x2="${L}" y1="${T}" y2="${T + ph}"/><line class="ch-axis" x1="${L}" x2="${W - R}" y1="${T + ph}" y2="${T + ph}"/>
  <polyline points="${poly}" fill="none" stroke="var(--purple)" stroke-width="2" stroke-linejoin="round"/>${dots}${xs}
  <text class="ch-title" x="${L + pw / 2}" y="${H - 6}" text-anchor="middle">${esc(xTitle)}</text>
  ${yT ? `<text class="ch-title" transform="translate(11 ${T + ph / 2}) rotate(-90)" text-anchor="middle">${esc(yT)}</text>` : ""}</svg>`;
}
