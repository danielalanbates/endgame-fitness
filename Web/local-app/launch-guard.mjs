// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// launch-guard.mjs — the app must never sit on "Loading…" with no way out (2026-12-17: a returning player's Mac
// browser stayed on Loading after a run of releases). This file imports nothing, so it still runs when app.mjs or one
// of its modules fails to load or throws while starting. app.mjs sets window.__egfReady once a real screen is painted.
// Until then: an error shows the problem within a moment, and after LAUNCH_WAIT_MS a slow start shows it anyway.
// "Load the newest version" clears this app's offline copies and its service worker, then reloads from the server.
// Help: batesai.org · help@batesai.org
export const LAUNCH_WAIT_MS = 15000;
const ERROR_GRACE_MS = 1500;

const problems = [];
const describe = (e) => {
  if (!e) return "";
  if (e.target && e.target !== window && (e.target.src || e.target.href)) return "Couldn't load " + String(e.target.src || e.target.href).split("/").pop().split("?")[0];
  const err = e.error || e.reason || e;
  return String((err && (err.message || err)) || "").slice(0, 200);
};
const ready = () => !!window.__egfReady;

/** Clears this app's caches and service worker, then reloads the page from the server. */
export async function loadNewest() {
  try { const keys = await caches.keys(); await Promise.all(keys.filter(k => k.startsWith("endgame-local-")).map(k => caches.delete(k))); } catch {}
  try { const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map(r => r.unregister())); } catch {}
  location.replace(location.pathname + "?fresh=" + Date.now() + location.hash);
}

function show() {
  if (ready() || document.getElementById("launch-guard")) return;
  const root = document.getElementById("app");
  if (!root) return;
  const box = document.createElement("main");
  box.id = "launch-guard";
  box.className = "center-card";
  const detail = problems.filter(Boolean).slice(-3);
  box.innerHTML = `<section class="card signin"><h1 class="grad">Endgame Fitness didn't start</h1>
    <p class="muted">${detail.length ? "Something went wrong while it was starting. Your workouts are saved on this device and in your account." : "It's taking longer than it should. Your workouts are saved on this device and in your account."}</p>
    <button class="btn primary wide" data-guard="newest">Load the newest version</button>
    <button class="btn wide" data-guard="retry">Try again</button>
    ${detail.length ? `<p class="caption">What went wrong: <span data-guard="detail"></span></p>` : ""}
    <p class="caption">Still stuck? Email help@batesai.org.</p></section>`;
  const d = box.querySelector('[data-guard="detail"]');
  if (d) d.textContent = detail.join(" · "); // textContent: an error message is never treated as HTML
  box.querySelector('[data-guard="newest"]').addEventListener("click", () => loadNewest());
  box.querySelector('[data-guard="retry"]').addEventListener("click", () => location.reload());
  root.replaceChildren(box);
}

function soon() { setTimeout(show, ERROR_GRACE_MS); }
if (typeof window !== "undefined" && typeof document !== "undefined") {
  // Capture phase also sees a module or stylesheet that failed to load.
  // A picture that fails (e.g. a Google profile picture) never stops the app from starting, so images don't count.
  addEventListener("error", e => { if (ready() || e.target?.tagName === "IMG") return; problems.push(describe(e)); soon(); }, true);
  addEventListener("unhandledrejection", e => { if (ready()) return; problems.push(describe(e)); soon(); });
  setTimeout(show, LAUNCH_WAIT_MS);
  /** app.mjs calls this when starting fails in a way it caught. */
  window.__egfLaunchProblem = (err) => { if (ready()) return; problems.push(describe(err)); show(); };
}
