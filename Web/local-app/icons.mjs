// icons.mjs — the Endgame Fitness icon set: original artwork drawn for this app (no stock icon packs, no emoji).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
// Forge style: 24×24 grid, 2px square-capped strokes in currentColor, accent areas filled with --icon-tone (ember).
// Each icon is a list of parts [kind, data, tone]: kind p = SVG path, c = circle [cx, cy, r], r = rect [x, y, w, h, rx].
// tone "f" marks the filled accent area. How to add an icon: Docs/DESIGN_SYSTEM.md → "Icons".
const star = (cx, cy, R, r, n = 5) => { let d = ""; for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r : R; d += (i ? "L" : "M") + (cx + rr * Math.cos(a)).toFixed(2) + " " + (cy + rr * Math.sin(a)).toFixed(2); } return d + "Z"; };
const gear = (cx, cy, R, r, n = 8) => { let d = ""; const step = Math.PI * 2 / n; for (let i = 0; i < n; i++) { const a = i * step; for (const [t, rr] of [[-.22, R], [.22, R], [.32, r], [.68, r]]) { const b = a + t * step; d += (d ? "L" : "M") + (cx + rr * Math.cos(b)).toFixed(2) + " " + (cy + rr * Math.sin(b)).toFixed(2); } } return d + "Z"; };
const rays = (cx, cy, a, b, n = 8) => Array.from({ length: n }, (_, i) => { const t = i * Math.PI * 2 / n; return `M${(cx + a * Math.cos(t)).toFixed(2)} ${(cy + a * Math.sin(t)).toFixed(2)}L${(cx + b * Math.cos(t)).toFixed(2)} ${(cy + b * Math.sin(t)).toFixed(2)}`; }).join("");

export const ICONS = Object.freeze({
  dashboard: [["p", "M3.5 16.5a8.5 8.5 0 0 1 17 0"], ["p", "M12 16.5l4.2-5"], ["c", [12, 16.5, 1.8], "f"], ["p", "M3.5 20h17"], ["p", "M6.2 10.8l1.3 1.1M12 8v1.7M17.8 10.8l-1.3 1.1"]],
  home: [["p", "M3.5 11L12 3.5l8.5 7.5"], ["p", "M5.5 9.5v11h13v-11"], ["p", "M10 20.5V15h4v5.5z", "f"]],
  dumbbell: [["p", "M10.9 18.1L5.9 13.1 3.1 15.9 8.1 20.9z", "f"], ["p", "M20.9 8.1L15.9 3.1 13.1 5.9 18.1 10.9z", "f"], ["p", "M8.4 15.6L15.6 8.4"]], // 8.16.0 (GUI idea 42): tilted, two chunky heads, so it never reads as the barbell
  kettlebell: [["p", "M8.5 9.5V8a3.5 3.5 0 0 1 7 0v1.5"], ["p", "M7.6 9.5h8.8a7 7 0 0 1 1.6 4.5 6 6 0 0 1-12 0 7 7 0 0 1 1.6-4.5z", "f"], ["p", "M9 20.5h6"]],
  program: [["r", [5, 4.5, 14, 17, 2]], ["r", [9, 2.8, 6, 3.4, 1], "f"], ["p", "M8.5 11h7M8.5 14.5h7M8.5 18h4"]],
  trophy: [["p", "M7 4h10v5a5 5 0 0 1-10 0z", "f"], ["p", "M7 6H4.5v1a3.5 3.5 0 0 0 3.2 3.5M17 6h2.5v1a3.5 3.5 0 0 1-3.2 3.5"], ["p", "M12 14v4M9 18h6M8 20.5h8"]],
  medal: [["p", "M7.5 2.5l3.2 6.3M16.5 2.5l-3.2 6.3"], ["c", [12, 15, 6], "f"], ["p", star(12, 15.2, 2.9, 1.25)]],
  target: [["c", [12, 12, 9]], ["c", [12, 12, 5.4], "f"], ["c", [12, 12, 1.6]]],
  compass: [["c", [12, 12, 9]], ["p", "M15.8 8.2l-2.2 5.4-5.4 2.2 2.2-5.4z", "f"]],
  flag: [["p", "M6 21.5V3"], ["p", "M6 4h12l-2.8 4.2L18 12.5H6", "f"]],
  chart: [["p", "M4 3.5V20h16.5"], ["p", "M7.5 15.5l3.8-4 3 2.8 5-6"], ["p", "M15.5 8.3h3.8v3.8"], ["p", "M7.5 20v-2M11.3 20v-4.5M14.3 20v-2.5M19.3 20v-5", "f"]],
  bars: [["r", [4, 12.5, 3.4, 7.5, .8], "f"], ["r", [10.3, 5, 3.4, 15, .8], "f"], ["r", [16.6, 9, 3.4, 11, .8], "f"]],
  stopwatch: [["c", [12, 13.5, 7.5]], ["p", "M12 13.5V6a7.5 7.5 0 0 1 6.5 3.75z", "f"], ["p", "M10 2.5h4M12 2.5V6M18.2 6.3l1.6-1.6"]],
  chat: [["p", "M4 4.5h16v11.5h-9l-5 4.2V16H4z", "f"], ["p", "M8 9h8M8 12h5"]],
  people: [["c", [9, 8, 3.3], "f"], ["p", "M2.8 20.5v-.8a6.2 6.2 0 0 1 12.4 0v.8"], ["c", [16.8, 8.8, 2.6]], ["p", "M16.2 13.6a5 5 0 0 1 5.2 5v1.9"]],
  gear: [["p", gear(12, 12, 9.6, 7.3), "f"], ["c", [12, 12, 3.1]]],
  flame: [["p", "M12 21.8c-4.1 0-6.8-2.9-6.8-6.6 0-3.4 2.3-5.2 3.4-8 .6 1.6 1.5 2.6 2.6 3.1.3-3.5 1.8-6.2 4.3-8.1-.3 3.3 3.7 6.3 3.7 11.4 0 4.9-2.9 8.2-7.2 8.2z", "f"], ["p", "M12 21.8c-2 0-3.2-1.4-3.2-3.2 0-2 1.7-2.9 2.4-4.8 1.1 1.5 4 2.5 4 4.9 0 1.8-1.3 3.1-3.2 3.1z"]],
  sun: [["c", [12, 12, 4.2], "f"], ["p", rays(12, 12, 7, 9.6)]],
  moon: [["p", "M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z", "f"]],
  bolt: [["p", "M13.8 2.5L5 13.8h6.2l-1 7.7 8.8-11.3h-6.2z", "f"]],
  swords: [["p", "M4 3.5l10 10M20 3.5l-10 10M4 3.5h3.6M4 3.5v3.6M20 3.5h-3.6M20 3.5v3.6"], ["p", "M5.6 14.2l4.2 4.2M18.4 14.2l-4.2 4.2M7.7 16.3l-3.7 3.7M16.3 16.3l3.7 3.7", "f"]],
  arena: [["p", "M12 2.6l8 2.8v5.8c0 5.1-3.4 8.5-8 10.2-4.6-1.7-8-5.1-8-10.2V5.4z", "f"], ["p", "M8.2 8.4l7.6 7.6M15.8 8.4l-7.6 7.6M12 5.6v2.2"]],
  castle: [["p", "M4 21V7.5h3V10h2.5V7.5h5V10H17V7.5h3V21z", "f"], ["p", "M10 21v-4.2a2 2 0 0 1 4 0V21"]],
  calendar: [["r", [3.5, 5, 17, 15.5, 2]], ["p", "M3.5 9.5h17M8 3v4M16 3v4"], ["r", [7, 12.5, 4, 4, .6], "f"]],
  check: [["p", "M4.5 12.8l4.8 4.7L19.5 6.8"]],
  close: [["p", "M6 6l12 12M18 6L6 18"]],
  plus: [["p", "M12 5v14M5 12h14"]],
  play: [["p", "M7.5 4.5v15L19.5 12z", "f"]],
  prev: [["p", "M16.5 4.5v15L4.5 12z", "f"]],
  pause: [["r", [6.5, 5, 3.6, 14, .6], "f"], ["r", [13.9, 5, 3.6, 14, .6], "f"]],
  arrow: [["p", "M4 12h15M13.5 6.5L19 12l-5.5 5.5"]],
  // 7.58.0, Phone App card: no signal (offline bar) and install to the home screen.
  wifiOff: [["p", "M2.5 9a14 14 0 0 1 7-3.3M14.5 5.7A14 14 0 0 1 21.5 9M5.5 12.4a9.5 9.5 0 0 1 3.6-2M15 10.4a9.5 9.5 0 0 1 3.5 2M8.7 15.6a5 5 0 0 1 6.6 0"], ["c", [12, 19, 1.6], "f"], ["p", "M3.5 3.5l17 17"]],
  download: [["r", [6, 2.5, 12, 19, 2.2]], ["p", "M12 6.5v8M8.8 11.5L12 14.7l3.2-3.2"], ["r", [9, 17.2, 6, 1.8, .9], "f"]],
  chevron: [["p", "M9 5.5l6.5 6.5L9 18.5"]],
  chevdown: [["p", "M5.5 9l6.5 6.5L18.5 9"]],
  bandage: [["p", "M4.4 15.2L15.2 4.4a3 3 0 0 1 4.2 0l.2.2a3 3 0 0 1 0 4.2L8.8 19.6a3 3 0 0 1-4.2 0l-.2-.2a3 3 0 0 1 0-4.2z"], ["p", "M9.6 12L12 9.6l2.4 2.4L12 14.4z", "f"]],
  walk: [["c", [13.2, 4.3, 2], "f"], ["p", "M10.8 21.3l2.1-6.3-2.4-3 1.4-4.4 3.1 3.5h3.2M11.9 7.6l-3.8 2-1.5 3.6M12.9 15l3.1 6.3"]],
  run: [["c", [15.5, 4.3, 2], "f"], ["p", "M4 21l4.3-1.3 2.1-3.9M10.4 15.8l3.3 1.8L12 21.5M13.7 17.6l1.2-6.2-4.4-.6-3.2 3M14.9 11.4l2.2 2.7H20.5"]],
  star: [["p", star(12, 12.3, 9.3, 4.1), "f"]],
  crown: [["p", "M3.5 8l4.6 4.2L12 5l3.9 7.2L20.5 8l-1.6 11H5.1z", "f"]],
  versus: [["p", "M3 6.5l6.5 5.5L3 17.5M21 6.5L14.5 12l6.5 5.5"], ["c", [12, 12, 1.8], "f"]],
  broadcast: [["c", [12, 12, 2.2], "f"], ["p", "M8.3 8.3a5.3 5.3 0 0 0 0 7.4M15.7 8.3a5.3 5.3 0 0 1 0 7.4M5.3 5.3a9.5 9.5 0 0 0 0 13.4M18.7 5.3a9.5 9.5 0 0 1 0 13.4"]],
  list: [["p", "M8.5 6h12M8.5 12h12M8.5 18h12"], ["r", [3, 4.5, 3, 3, .6], "f"], ["r", [3, 10.5, 3, 3, .6], "f"], ["r", [3, 16.5, 3, 3, .6], "f"]],
  warning: [["p", "M12 3.2l9.8 17.3H2.2z", "f"], ["p", "M12 9.5v5M12 17.3v.4"]],
  heart: [["p", "M12 20.3s-8.3-4.9-8.3-10.8A4.6 4.6 0 0 1 12 6.9a4.6 4.6 0 0 1 8.3 2.6c0 5.9-8.3 10.8-8.3 10.8z", "f"]],
  lock: [["r", [5, 10.5, 14, 10.5, 2], "f"], ["p", "M8 10.5V7.5a4 4 0 0 1 8 0v3"]],
  unlock: [["r", [5, 10.5, 14, 10.5, 2], "f"], ["p", "M8 10.5V7.5a4 4 0 0 1 7.6-1.7"]],
  sliders: [["p", "M4 6h16M4 12h16M4 18h16"], ["c", [9, 6, 2], "f"], ["c", [15, 12, 2], "f"], ["c", [10, 18, 2], "f"]],
  bike: [["c", [5.8, 16.2, 3.8]], ["c", [18.2, 16.2, 3.8]], ["p", "M5.8 16.2l4-7.2h6.4l2 7.2M9.8 9l2.7 7.2h-6.7M14.5 6h2.5", "f"]],
  mountain: [["p", "M2 20.5l7-12 4 6.5 2.5-3.5 6.5 9z", "f"], ["p", "M7.2 11.6l1.8 1.6 1.6-1.4"]],
  sparkle: [["p", "M12 2.5l2 7.5 7.5 2-7.5 2-2 7.5-2-7.5-7.5-2 7.5-2z", "f"]],
  shield: [["p", "M12 2.8l8 3v6c0 5-3.4 8.4-8 9.9-4.6-1.5-8-4.9-8-9.9v-6z", "f"]],
  volume: [["p", "M4 9.5h3.5L12 5.5v13l-4.5-4H4z", "f"], ["p", "M15.5 9a4.3 4.3 0 0 1 0 6M18.3 6.5a8 8 0 0 1 0 11"]],
  mute: [["p", "M4 9.5h3.5L12 5.5v13l-4.5-4H4z", "f"], ["p", "M16 9.5l5 5M21 9.5l-5 5"]],
  menu: [["p", "M4 6.5h16M4 12h16M4 17.5h16"]],
  more: [["c", [5.5, 12, 1.6], "f"], ["c", [12, 12, 1.6], "f"], ["c", [18.5, 12, 1.6], "f"]],
  swap: [["p", "M4 8h14M14.5 4.5L18 8l-3.5 3.5M20 16H6M9.5 12.5L6 16l3.5 3.5"]],
  info: [["c", [12, 12, 9], "f"], ["p", "M12 11v6M12 7.5v.3"]],
  sleep: [["p", "M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z", "f"], ["p", "M14.5 3.5h4l-4 4h4"]],
  rest: [["p", "M3 18.5h18M5 18.5v-6.5h14v6.5M5 15h14"], ["r", [6.5, 9.5, 4.5, 2.5, 1.2], "f"]],
  chevup: [["p", "M5.5 15L12 8.5l6.5 6.5"]],
  muscle: [["p", "M3.5 20.5C4 15 7.5 11.5 12 11.5c2.2 0 3.6.8 4.5 1.8V9.2l-2.6-2V4.2h4.3l2.3 4.3v9.5c0 1.6-1.2 2.5-2.7 2.5z", "f"], ["p", "M8.6 16.2c1.3-1.3 3.2-1.7 4.9-1.2"]],
  barbell: [["r", [3, 6.5, 2.6, 11, .6], "f"], ["r", [5.6, 8.5, 2, 7, .5], "f"], ["r", [18.4, 6.5, 2.6, 11, .6], "f"], ["r", [16.4, 8.5, 2, 7, .5], "f"], ["p", "M7.6 12h8.8M1 12h2M21 12h2"]],
  scale: [["p", "M12 5.2V20.5M7.5 20.5h9M4 7.5h16"], ["c", [12, 4, 1.3], "f"], ["p", "M4 7.5l-2.6 6h5.2zM20 7.5l-2.6 6h5.2z", "f"]],
  book: [["p", "M12 6.5C10 4.9 7 4.4 3.5 5v13.6c3.5-.6 6.5-.1 8.5 1.5z", "f"], ["p", "M12 6.5c2-1.6 5-2.1 8.5-1.5v13.6c-3.5-.6-6.5-.1-8.5 1.5z"]],
  mobility: [["c", [12, 4.2, 2.1], "f"], ["p", "M3.5 6.2L12 9l8.5-2.8M12 9v5.5M12 14.5L7 21M12 14.5l5 6.5"]],
  medical: [["p", "M9 3.5h6V9h5.5v6H15v5.5H9V15H3.5V9H9z", "f"]],
  confetti: [["p", "M3.5 20.5l4.3-11.8 7.5 7.5z", "f"], ["p", "M12.5 3.5l.6 2.6M19.8 5.2l-2.2 2.1M20.5 11.2l-2.6.4M10 8.2c.6-1.6 2.2-2.2 3.4-1.6M15.8 13.4c1.6-.6 3.1 0 3.6 1.1"]],
  snowflake: [["p", "M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6M9.4 3.9L12 6.2l2.6-2.3M9.4 20.1L12 17.8l2.6 2.3M3.4 10.6l3.4-.7-1.1-3.3M20.6 13.4l-3.4.7 1.1 3.3M3.4 13.4l3.4.7-1.1 3.3M20.6 10.6l-3.4-.7 1.1-3.3"], ["c", [12, 12, 2], "f"]],
  rocket: [["p", "M12 2.5c3.5 2.6 5.1 6.6 4.5 11.5h-9C6.9 9.1 8.5 5.1 12 2.5z", "f"], ["p", "M7.6 11.2L4.5 14.8V18l3.4-1.8M16.4 11.2l3.1 3.6V18l-3.4-1.8M10 17.4l2 4.1 2-4.1"], ["c", [12, 8.8, 1.6]]],
  gem: [["p", "M6.5 4h11l4 5L12 20.5 2.5 9z", "f"], ["p", "M2.5 9h19M9 4L7.2 9 12 20.5 16.8 9 15 4"]],
  sprout: [["p", "M12 21v-9.5M7 21h10"], ["p", "M12 13.2c-4.6 0-7-2.5-7-7.2 4.6 0 7 2.6 7 7.2z", "f"], ["p", "M12 11.5c0-3.6 2-6.2 6.6-6.2 0 3.6-2 6.2-6.6 6.2z", "f"]],
  hammer: [["p", "M13 10.6l-9 9 1.4 1.4 9-9"], ["p", "M10.4 6.1l4.1-3.6 7 7-3.6 4.1z", "f"]],
  person: [["c", [12, 8, 4], "f"], ["p", "M4 21v-.4a8 8 0 0 1 16 0v.4"]],
  camera: [["r", [2.5, 7, 19, 13, 2]], ["p", "M8 7l1.5-3h5L16 7"], ["c", [12, 13.5, 3.6], "f"]],
  plate: [["c", [12, 12, 9]], ["c", [12, 12, 5], "f"], ["p", "M12 7.5c.8-2 2.4-3 4.5-3-.3 2-1.5 3.4-3.5 4"]],
  hand: [["p", "M7.5 12.2V6a1.5 1.5 0 0 1 3 0v5V4.5a1.5 1.5 0 0 1 3 0V11V6a1.5 1.5 0 0 1 3 0v7.6l1.4-2a1.6 1.6 0 0 1 2.7 1.7l-3.2 5.4a6 6 0 0 1-5.2 2.8h-.4a5 5 0 0 1-5-5v-3.2a1.6 1.6 0 0 1 .7-1.1z", "f"], ["p", "M10.5 11.2v2.3M13.5 11v2.5"]],
  zen: [["c", [12, 4.5, 2.1], "f"], ["p", "M12 7.6v5M6 13.8l6-3 6 3"], ["p", "M4 18.6c2.5-2 5.1-2.6 8-2.6s5.5.6 8 2.6c-2.5 1.5-5.1 2-8 2s-5.5-.5-8-2z", "f"]],
  finish: [["p", "M5 21.5V3M5 4h14v9H5"], ["p", "M5 4h3.5v3H5zM12 4h3.5v3H12zM8.5 7H12v3H8.5zM15.5 7H19v3h-3.5zM5 10h3.5v3H5zM12 10h3.5v3H12z", "f"]],
  climb: [["c", [13.5, 5, 2], "f"], ["p", "M13.5 8l-1.8 5 3 3.2V21M11.7 13l-4 1.8-.9 3.7M13.5 8.5L17.8 6l1.2-3M13 9.8L9.4 7.4 8.6 4"], ["c", [19.8, 2.6, 1.1], "f"], ["c", [8.3, 3, 1.1], "f"], ["c", [5.6, 18.8, 1.1], "f"]],
  swim: [["c", [17, 6.5, 2.1], "f"], ["p", "M3.5 12.2l5.2-3.6 4 3 3.3-1.8"], ["p", "M2 16.2c2 0 2-1.4 4-1.4s2 1.4 4 1.4 2-1.4 4-1.4 2 1.4 4 1.4 2-1.4 4-1.4M2 20.2c2 0 2-1.4 4-1.4s2 1.4 4 1.4 2-1.4 4-1.4 2 1.4 4 1.4 2-1.4 4-1.4"]],
  belt: [["p", "M2.5 9h19v4h-19z"], ["r", [9.5, 7.5, 5, 7, 1], "f"], ["p", "M10.8 14.5l-2.8 6.5M13.2 14.5l2.8 6.5"]],
  road: [["p", "M8.3 3h7.4L20 21H4z", "f"], ["p", "M12 4.5v3M12 10.5v3M12 16.5v3"]],
  tree: [["p", "M12 2.5l6 7.5h-2.8l4.8 6.5H4l4.8-6.5H6z", "f"], ["p", "M12 16.5v5"]],
  row: [["p", "M2.5 15.5h19l-2.6 4H5.1z", "f"], ["c", [11, 6.4, 1.9], "f"], ["p", "M11 9.2l1 6.3M4.5 7l14.5 12M12 11.5l5-1"]],
  boxing: [["p", "M7 20.5V17c-2-1.5-3-3.6-3-6.5C4 6 7 3.5 11 3.5h2.6c3.4 0 5.9 2.5 5.9 6v2c0 2.5-1.5 4-3.5 5v4z", "f"], ["p", "M7 17h9M4.5 11c2-.5 4.1 0 5.6 1.6"]],
  ball: [["c", [12, 12, 9], "f"], ["p", "M3.6 9.4c5.2 1.6 11.6 1.6 16.8 0M3.6 14.6c5.2-1.6 11.6-1.6 16.8 0M12 3c-2.6 5-2.6 13 0 18"]],
  wind: [["p", "M3 8.5h11a3 3 0 1 0-3-3M3 12.5h15.5a3 3 0 1 1-3 3M3 16.5h7"]],
  cone: [["p", "M9.5 3h5L19 19H5z", "f"], ["p", "M3 20.5h18M8 10h8M6.6 15h10.8"]],
  leaf: [["p", "M5 19C4 10 9 4 20 4c0 11-6 16-15 15z", "f"], ["p", "M5 19l10-10M9 13h4.5M11.5 10.5V7"]],
  stone: [["p", "M4 15c0-5 3.5-9 8.5-9S20 9.5 20 13.5c0 4-3.5 6.5-8 6.5S4 18.5 4 15z", "f"], ["p", "M3 20.5h18M9 10.5c1-1 2.5-1.5 4-1.2"]],
  repeat: [["p", "M4 11V9a3 3 0 0 1 3-3h12M16 2.5L19.5 6 16 9.5M20 13v2a3 3 0 0 1-3 3H5M8 21.5L4.5 18 8 14.5"]],
  wave: [["p", "M3 13.5c1-5 5-9 10-9 3.5 0 6 2 6 4.6 0 2-1.5 3.4-3.4 3.4-1.5 0-2.6-1-2.6-2.5", "f"], ["p", "M2 18c3 0 3-2 5-2s2 2 5 2 3-2 5-2 2 2 5 2"]],
  leg: [["p", "M8.5 2.5h6.5l-1.2 7.2 1.8 6.8v1.5h4.9v2.5H9.2l.7-4.2-2.1-6.6z", "f"], ["p", "M9 9.5h5"]],
  ski: [["c", [15.5, 4, 2.1], "f"], ["p", "M14.6 7.2l-3.2 5 3 3-1.4 4.4M11.4 12.2l-4.1 1.5M17 8.8l2.2 7.4"], ["p", "M2.5 17.2l18 4"]],
  bench: [["r", [3, 9.5, 18, 3, .8], "f"], ["p", "M6 12.5v8M18 12.5v8M4 20.5h4M16 20.5h4"]],
  rack: [["p", "M5 2.5v19M19 2.5v19M5 5.5h14M3 21.5h4M17 21.5h4M2.5 11h19"], ["r", [1.6, 8.4, 2.2, 5.2, .5], "f"], ["r", [20.2, 8.4, 2.2, 5.2, .5], "f"]],
  pullup: [["p", "M2.5 3.5h19M7 3.5l3.1 5.6M17 3.5l-3.1 5.6M12 12.3v5.2l-2 4M12 17.5l2 4"], ["c", [12, 10.2, 2.1], "f"]],
  rings: [["p", "M7 2.5v8M17 2.5v8"], ["c", [7, 15.2, 4.2]], ["c", [17, 15.2, 4.2]], ["r", [5.6, 9.6, 2.8, 2, .5], "f"], ["r", [15.6, 9.6, 2.8, 2, .5], "f"]],
  band: [["r", [2, 3, 6, 3.2, 1], "f"], ["r", [16, 17.8, 6, 3.2, 1], "f"], ["p", "M5 6.2c0 6.6 14 5 14 11.6"]],
  wheel: [["c", [12, 12, 6.6], "f"], ["c", [12, 12, 2]], ["p", "M2 12h3.4M18.6 12H22M2 9.5v5M22 9.5v5"]],
  box: [["p", "M3.5 8.5L12 4l8.5 4.5v9L12 22l-8.5-4.5zM12 13v9"], ["p", "M3.5 8.5L12 13l8.5-4.5L12 4z", "f"]],
  rope: [["r", [1.8, 14, 2.6, 6.5, 1], "f"], ["r", [19.6, 14, 2.6, 6.5, 1], "f"], ["p", "M3.1 14C3.1 3.5 20.9 3.5 20.9 14"]],
  stairs: [["p", "M3 21h18V4h-2.5v4h-4v4h-4v4h-4v5z", "f"]],
  luggage: [["r", [5, 7, 14, 13, 2], "f"], ["p", "M9 7V3.8h6V7M9 7v13M15 7v13M8 21.8v.2M16 21.8v.2"]],
  cheer: [["c", [12, 6, 2.2], "f"], ["p", "M12 9v6.2l-3 6M12 15.2l3 6M12 10.6L6.5 4.6M12 10.6l5.5-6M3 9.2l1.6.5M21 9.2l-1.6.5M4.6 13.2l1.5-.6M19.4 13.2l-1.5-.6"]],
  share: [["p", "M8 10H5.5v10.5h13V10H16M12 15V3M7.5 7.5L12 3l4.5 4.5"], ["r", [9.5, 17, 5, 1.6, .4], "f"]],
  drop: [["p", "M12 2.5c3.5 4.6 6.5 8.3 6.5 12a6.5 6.5 0 0 1-13 0c0-3.7 3-7.4 6.5-12z", "f"], ["p", "M9 15a3 3 0 0 0 3 3"]],
  ticket: [["p", "M3 7h18v3.2a1.8 1.8 0 0 0 0 3.6V17H3v-3.2a1.8 1.8 0 0 0 0-3.6z", "f"], ["p", "M14.5 7.5v2M14.5 11v2M14.5 14.5v2"]],
  chain: [["p", "M10.5 13.5l-1.8 1.8a3.2 3.2 0 0 1-4.5-4.5l3-3a3.2 3.2 0 0 1 4.5 0M13.5 10.5l1.8-1.8a3.2 3.2 0 0 1 4.5 4.5l-3 3a3.2 3.2 0 0 1-4.5 0M9.5 14.5l5-5"]],
  gift: [["r", [3.5, 10, 17, 11, 1], "f"], ["r", [2.5, 6.5, 19, 3.5, .8]], ["p", "M12 6.5V21M12 6.5C10 3 6.5 3 7 5.5c.3 1.3 2.5 1 5 1zM12 6.5c2-3.5 5.5-3.5 5-1-.3 1.3-2.5 1-5 1z"]],
  pin: [["p", "M12 21.5s-6.5-6.4-6.5-11.5a6.5 6.5 0 0 1 13 0c0 5.1-6.5 11.5-6.5 11.5z", "f"], ["c", [12, 10, 2.3]]],
  stop: [["p", "M8.3 2.5h7.4l5.3 5.3v7.4l-5.3 5.3H8.3L3 15.2V7.8z", "f"], ["p", "M7.5 12h9"]],
  brain: [["p", "M12 4.5c-1.2-1.8-4.5-1.6-5 .8-2.6.2-3.6 3.2-2 5-1.8 1.4-1.2 4.6 1 5 0 2.6 3.6 3.8 6 2zM12 4.5c1.2-1.8 4.5-1.6 5 .8 2.6.2 3.6 3.2 2 5 1.8 1.4 1.2 4.6-1 5 0 2.6-3.6 3.8-6 2z", "f"], ["p", "M12 4.5v13.8M8.5 9c1 0 2 .8 2 2M15.5 9c-1 0-2 .8-2 2"]],
  pen: [["p", "M4 20l1-4.5L15.5 5 19 8.5 8.5 19z", "f"], ["p", "M13.5 7L17 10.5M3.5 21.5h7"]],
  clock: [["c", [12, 12, 9]], ["p", "M12 3a9 9 0 0 1 9 9h-9z", "f"], ["p", "M12 7v5l3.5 2.2"]],
  shoe: [["p", "M3 17.5V11l3-.5 2-4h3l1.5 3.5c3 0 7 1.5 8.5 4v3.5z", "f"], ["p", "M3 20.5h18M8.6 9.6l1.6 1M10.4 8l1.6 1"]],
  circle: [["c", [12, 12, 7.5]]],
  half: [["c", [12, 12, 7.5]], ["p", "M12 4.5a7.5 7.5 0 0 0 0 15z", "f"]],
  burst: [["p", star(12, 12, 10, 5.2, 8), "f"]],
  battery1: [["r", [2.5, 7, 17, 10, 1.6]], ["p", "M21.5 10.5v3"], ["r", [5, 9.5, 2.4, 5, .3], "f"]],
  battery2: [["r", [2.5, 7, 17, 10, 1.6]], ["p", "M21.5 10.5v3"], ["r", [5, 9.5, 5.4, 5, .3], "f"]],
  battery3: [["r", [2.5, 7, 17, 10, 1.6]], ["p", "M21.5 10.5v3"], ["r", [5, 9.5, 8.4, 5, .3], "f"]],
  battery4: [["r", [2.5, 7, 17, 10, 1.6]], ["p", "M21.5 10.5v3"], ["r", [5, 9.5, 11.2, 5, .3], "f"]],
  battery5: [["r", [2.5, 7, 17, 10, 1.6]], ["p", "M21.5 10.5v3"], ["r", [5, 9.5, 12, 5, .3], "f"], ["p", "M12.5 8.5l-2.4 3.7h3l-2.2 3.3"]],
  building: [["r", [5, 3.5, 14, 17, 1], "f"], ["p", "M3 20.5h18M9 7.5h2M13 7.5h2M9 11h2M13 11h2M10.5 20.5v-4.5h3v4.5"]],
  bulb: [["p", "M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3z", "f"], ["p", "M9 19h6M10 21.5h4"]],
  map: [["p", "M3 6l6-2.5 6 2.5 6-2.5V18l-6 2.5L9 18l-6 2.5z"], ["p", "M9 3.5V18l6 2.5V6z", "f"]],
  note: [["r", [4.5, 3, 15, 18, 1.6]], ["p", "M8 8h8M8 11.5h8M8 15h5"], ["p", "M14.5 21L19.5 16h-5z", "f"]],
  paw: [["c", [12, 15.5, 4.2], "f"], ["c", [6, 10.5, 1.8], "f"], ["c", [9.5, 6, 1.8], "f"], ["c", [14.5, 6, 1.8], "f"], ["c", [18, 10.5, 1.8], "f"]],
  undo: [["p", "M9 5.5L4.5 10 9 14.5M4.5 10h10a5 5 0 0 1 0 10H11"]],
  flip: [["p", "M7 4.5L3.5 8 7 11.5M3.5 8h17M17 12.5l3.5 3.5-3.5 3.5M20.5 16h-17"]],
  // Strongman (7.63.0): the event implements, plus the drag handle for ranking priorities.
  yoke: [["p", "M6 21V4.5M18 21V4.5M3 7.5h18"], ["r", [3, 11, 4.5, 7, 1], "f"], ["r", [16.5, 11, 4.5, 7, 1], "f"]],
  log: [["r", [2.5, 7.5, 19, 9, 4.5], "f"], ["p", "M9.5 10v4M14.5 10v4"]],
  sandbag: [["p", "M5.5 9.5C5.5 7 8 6 12 6s6.5 1 6.5 3.5v7c0 2.5-2.5 3.5-6.5 3.5s-6.5-1-6.5-3.5z", "f"], ["p", "M9 6V3.5h6V6M5.5 13h13"]],
  keg: [["p", "M7 3.5h10l1.5 3.5v10L17 20.5H7L5.5 17V7z", "f"], ["p", "M5.5 9h13M5.5 15h13"]],
  grip: [["c", [9, 5.5, 1.4], "f"], ["c", [15, 5.5, 1.4], "f"], ["c", [9, 12, 1.4], "f"], ["c", [15, 12, 1.4], "f"], ["c", [9, 18.5, 1.4], "f"], ["c", [15, 18.5, 1.4], "f"]],
});

/** Emoji and symbols that older builds saved into a player's data, or that other players send (kudos), mapped to icons.
 *  Only for reading old or shared data: new code names icons directly. Written as escapes so no emoji sits in the source. */
export const LEGACY = {
  "\u{1F4C8}":"chart", "\u{1F525}":"flame", "\u{1F4AA}":"muscle", "\u{1F3CB}":"barbell", "\u{1F3C5}":"medal", "\u{1F9ED}":"compass",
  "\u{2694}":"swords", "\u{1F3C6}":"trophy", "\u{1F3AF}":"target", "\u{1F465}":"people", "\u{2699}":"gear", "\u{1F4C4}":"program",
  "\u{1F6E0}":"stopwatch", "\u{1F4AC}":"chat", "\u{279C}":"arrow", "\u{1F512}":"lock", "\u{2696}":"scale", "\u{1F4DA}":"book", "\u{1F5D3}":"calendar",
  "\u{1F4C5}":"calendar", "\u{1F4C6}":"calendar", "\u{1F3E0}":"home", "\u{1F938}":"mobility", "\u{2713}":"check", "\u{2714}":"check",
  "\u{2705}":"check", "\u{2695}":"medical", "\u{1F4CA}":"bars", "\u{1F389}":"confetti", "\u{2B50}":"star", "\u{1F31F}":"star", "\u{2744}":"snowflake",
  "\u{2600}":"sun", "\u{1F680}":"rocket", "\u{26A1}":"bolt", "\u{1F451}":"crown", "\u{2728}":"sparkle", "\u{1F319}":"moon", "\u{1F48E}":"gem",
  "\u{1F3C3}":"run", "\u{1F331}":"sprout", "\u{1F528}":"hammer", "\u{1F4AF}":"target", "\u{1F464}":"person", "\u{2715}":"close", "\u{2716}":"close",
  "\u{274C}":"close", "\u{1F4F7}":"camera", "\u{1F634}":"battery1", "\u{1F971}":"battery2", "\u{1F610}":"battery3", "\u{1F642}":"battery4",
  "\u{270B}":"hand", "\u{26F0}":"mountain", "\u{1F9D8}":"zen", "\u{269C}":"shield", "\u{1F3C1}":"finish", "\u{1F9D7}":"climb", "\u{1F6B4}":"bike",
  "\u{1F3CA}":"swim", "\u{1F94B}":"belt", "\u{1F6E3}":"road", "\u{1F332}":"tree", "\u{1F947}":"medal", "\u{1F948}":"medal", "\u{1F949}":"medal",
  "\u{1F6A3}":"row", "\u{1F94A}":"boxing", "\u{26BD}":"ball", "\u{1F3C0}":"ball", "\u{1F3C8}":"ball", "\u{1F3C9}":"ball", "\u{1F3D0}":"ball",
  "\u{1F3D2}":"ball", "\u{26BE}":"ball", "\u{1F3BE}":"ball", "\u{26F3}":"flag", "\u{2764}":"heart", "\u{1F396}":"medal", "\u{1F4A8}":"wind",
  "\u{1F6A7}":"cone", "\u{1F3DE}":"mountain", "\u{1F342}":"leaf", "\u{1F531}":"crown", "\u{1FAA8}":"stone", "\u{1F351}":"muscle", "\u{1F98D}":"muscle",
  "\u{1FA9E}":"sparkle", "\u{1F35A}":"sprout", "\u{1F504}":"repeat", "\u{23F1}":"stopwatch", "\u{1F9F0}":"kettlebell", "\u{1F6B5}":"bike",
  "\u{1F3DF}":"trophy", "\u{1F30A}":"wave", "\u{1F6F6}":"row", "\u{1F93C}":"versus", "\u{1F97E}":"mountain", "\u{1F392}":"walk", "\u{1F3D4}":"mountain",
  "\u{26F7}":"ski", "\u{1F3C4}":"wave", "\u{1FA91}":"bench", "\u{1F9D3}":"person", "\u{1F692}":"shield", "\u{1F693}":"shield", "\u{1FA96}":"shield",
  "\u{1F343}":"leaf", "\u{1F407}":"bolt", "\u{1F422}":"shield", "\u{1F43E}":"paw", "\u{1F514}":"kettlebell", "\u{1F3D7}":"rack", "\u{1F4D0}":"barbell",
  "\u{1F517}":"chain", "\u{1F6F7}":"box", "\u{27B0}":"band", "\u{2B55}":"band", "\u{26AB}":"ball", "\u{1F535}":"ball", "\u{1F6DE}":"wheel", "\u{1F4E6}":"box",
  "\u{270A}":"hand", "\u{1F9FB}":"rest", "\u{1F300}":"repeat", "\u{1FA9C}":"stairs", "\u{1FAC0}":"heart", "\u{1FAA2}":"rope", "\u{1F9F1}":"bars",
  "\u{1F9B5}":"leg", "\u{1FA79}":"bandage", "\u{1F9E3}":"shield", "\u{1F9BA}":"shield", "\u{1F9B6}":"walk", "\u{1F64B}":"hand", "\u{1F9C2}":"hand",
  "\u{1F45F}":"shoe", "\u{1F9FD}":"rest", "\u{1F62E}":"battery1", "\u{1F912}":"medical", "\u{1F975}":"flame", "\u{1F9F3}":"luggage",
  "\u{1F44F}":"cheer", "\u{1F409}":"flame", "\u{26A0}":"warning", "\u{1F44B}":"hand", "\u{1F5E3}":"chat", "\u{1F3F0}":"castle", "\u{1F91D}":"versus",
  "\u{1F4E1}":"broadcast", "\u{1F4E4}":"share", "\u{1F4A5}":"burst", "\u{1FA78}":"drop", "\u{1F39F}":"ticket", "\u{26D3}":"chain", "\u{1F6A9}":"flag",
  "\u{1F381}":"gift", "\u{1F4A1}":"bulb", "\u{1F4CD}":"pin", "\u{1F5FA}":"map", "\u{25CB}":"circle", "\u{26D4}":"stop", "\u{1F6B6}":"walk",
  "\u{1F9EC}":"sparkle", "\u{1F501}":"repeat", "\u{1F9E0}":"brain", "\u{25B6}":"play", "\u{25C0}":"prev", "\u{23F8}":"pause", "\u{1F50A}":"volume",
  "\u{1F507}":"mute", "\u{25BE}":"chevdown", "\u{25A4}":"list", "\u{2630}":"menu", "\u{21C4}":"swap", "\u{1F4DD}":"note", "\u{1F447}":"chevdown",
  "\u{1F446}":"chevup", "\u{1F558}":"clock", "\u{270E}":"pen", "\u{1F3E5}":"medical", "\u{1F3E2}":"building", "\u{1F44D}":"cheer", "\u{1F64C}":"cheer", "\u{1F4AB}":"sparkle",
  "\u{26E9}":"yoke", "\u{1FAB5}":"log", "\u{1F4B0}":"sandbag", "\u{1F6E2}":"keg", "\u{1F529}":"barbell", "\u{283F}":"grip",
};
const bare = s => String(s).replace(/[\uFE0F\u200D\u2640\u2642]/g, "").trim();
const LEGACY_BARE = Object.fromEntries(Object.entries(LEGACY).map(([k, v]) => [bare(k), v]));

/** The icon name for an icon name or a legacy emoji; null when it is neither. */
export function iconName(x) {
  if (x == null || x === "") return null;
  const s = String(x);
  if (Object.hasOwn(ICONS, s)) return s;
  const k = bare(s);
  return LEGACY_BARE[k] || LEGACY_BARE[[...k][0]] || null;
}

const attr = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const part = ([k, d, tone]) => {
  const f = tone === "f" ? ' class="f"' : ' fill="none"';
  if (k === "c") return `<circle cx="${d[0]}" cy="${d[1]}" r="${d[2]}"${f}/>`;
  if (k === "r") return `<rect x="${d[0]}" y="${d[1]}" width="${d[2]}" height="${d[3]}" rx="${d[4] || 0}"${f}/>`;
  return `<path d="${d}"${f}/>`;
};

/** Inline SVG markup for an icon (or a legacy emoji). opts: size in px (default 20), cls extra classes,
 *  label (accessible name; leave it out for a decorative icon next to text), fallback (icon used when the
 *  name is unknown, default "sparkle"; null draws nothing). */
export function icon(name, opts = {}) {
  const { size = 20, cls = "", label = "", fallback = "sparkle" } = opts;
  const n = iconName(name) || (fallback && ICONS[fallback] ? fallback : null);
  if (!n) return "";
  const a11y = label ? `role="img" aria-label="${attr(label)}"` : `aria-hidden="true"`;
  return `<svg class="ico ico-${n}${cls ? " " + attr(cls) : ""}" viewBox="0 0 24 24" width="${size}" height="${size}" ${a11y} focusable="false" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter">${ICONS[n].map(part).join("")}</svg>`;
}

/** An icon followed by its text, for buttons, headings and list rows. */
export const withIcon = (name, html, opts) => `${icon(name, opts)}<span>${html}</span>`;

/** Path data for each part of an icon, for <canvas> (Path2D). [{ d, filled }] */
export function iconPaths(name) {
  const n = iconName(name); if (!n) return [];
  return ICONS[n].map(([k, d, tone]) => {
    let p = d;
    if (k === "c") { const [cx, cy, r] = d; p = `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`; }
    if (k === "r") { const [x, y, w, h, rx = 0] = d; const r = Math.min(rx, w / 2, h / 2); p = `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`; }
    return { d: p, filled: tone === "f" };
  });
}

/** Draws an icon on a canvas at (x, y), size px square, in the Forge style. */
export function drawIcon(ctx, name, x, y, size, { stroke = "#F3F1ED", tone = "#FF6A1A" } = {}) {
  const parts = iconPaths(name); if (!parts.length || typeof Path2D === "undefined") return;
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 24, size / 24);
  ctx.lineWidth = 2; ctx.lineCap = "square"; ctx.lineJoin = "miter"; ctx.strokeStyle = stroke; ctx.fillStyle = tone;
  for (const { d, filled } of parts) { const p = new Path2D(d); if (filled) ctx.fill(p); ctx.stroke(p); }
  ctx.restore();
}

// A pictograph (emoji) with its variation selector, skin tone and joined parts. Typographic marks stay: © ® ™ ↔ ‼ and plain arrows.
const PICT = /(?![\u00A9\u00AE\u2122\u2194\u2195\u203C\u2049])\p{Extended_Pictographic}(?:[\uFE0F\u200D\u2640\u2642\u{1F3FB}-\u{1F3FF}]|(?<=\u200D)\p{Extended_Pictographic})*|[\u2713\u2715\u2630\u21C4\u25A4]\uFE0F?/gu;

/** Removes emoji and pictographs from plain text (titles, notifications, share text, canvas) and tidies the spaces. */
export const stripEmoji = s => String(s ?? "").replace(PICT, "").replace(/\uFE0F/g, "").replace(/ {2,}/g, " ").replace(/^ +| +$/gm, "");

/** True when a string still holds an emoji or pictograph. */
export const hasEmoji = s => { PICT.lastIndex = 0; const r = PICT.test(String(s ?? "")); PICT.lastIndex = 0; return r; };

/** Safety net for the whole screen (7.56.0): any emoji still in rendered HTML (old saved data, a name a player typed,
 *  text from the server) becomes the matching drawn icon; in places an icon can't go (attributes, <option>, <textarea>)
 *  it is removed. Source code should still use icon() directly; tests/icons.test.mjs checks that it does. */
export function iconizeHtml(html) {
  const s = String(html ?? "");
  if (!hasEmoji(s)) return s;
  let out = "", plainUntil = null;
  for (const seg of s.split(/(<[^>]*>)/)) {
    if (seg.startsWith("<")) {
      out += seg.replace(PICT, "");
      const m = /^<(\/?)(textarea|option|title|script|style)\b/i.exec(seg);
      if (m) plainUntil = m[1] ? null : m[2].toLowerCase();
      continue;
    }
    out += plainUntil ? seg.replace(PICT, "") : seg.replace(PICT, m => { const n = iconName(m); return n ? icon(n, { cls: "ico-em" }) : ""; });
  }
  return out;
}
