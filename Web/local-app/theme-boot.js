// theme-boot.js — set Light or Dark before the first paint (8.17.0, GUI idea 34).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
// A plain blocking script in <head>: the modules load after the first paint, so without this a Light player saw a dark flash.
// It mirrors theme.mjs (same key, same colours); theme.mjs still owns the setting and keeps following the device.
(function () {
  try {
    var v = localStorage.getItem("ef-theme");
    var light = v === "light" || (v === "auto" && matchMedia("(prefers-color-scheme: light)").matches);
    document.documentElement.setAttribute("data-theme", light ? "light" : "dark");
    if (light) { var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", "#F1F3EE"); }
  } catch (e) { /* private mode or no storage: the dark default stands */ }
})();
