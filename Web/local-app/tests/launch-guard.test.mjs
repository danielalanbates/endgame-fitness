// launch-guard.test.mjs — the app never sits on "Loading…" with no way out (Daniel, 2026-12-17: "it's also not
// loading" on his Mac after a run of releases). launch-guard.mjs runs on its own; app.mjs reports caught launch errors.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");

test("index.html loads launch-guard.mjs before app.mjs, and the guard imports nothing (it must run when app.mjs can't)", () => {
  const html = read("index.html");
  const g = html.indexOf('src="./launch-guard.mjs"'), a = html.indexOf('src="./app.mjs"');
  assert.ok(g > 0 && a > g, "launch-guard script tag comes first");
  assert.doesNotMatch(read("launch-guard.mjs"), /^\s*import\s/m);
});

test("launch-guard ships: web build list and service-worker precache", () => {
  assert.ok(readFileSync(new URL("../../../scripts/build-web.mjs", import.meta.url), "utf8").includes('"launch-guard.mjs"'));
  assert.ok(read("sw.js").includes("'launch-guard.mjs'"));
});

test("app.mjs marks a real screen as ready, and reports launch failures instead of hanging", () => {
  const app = read("app.mjs");
  assert.match(app, /if \(ui\.stage !== "start"[^\n]*window\.__egfReady = true/);
  assert.match(app, /async function afterLaunch\(\) \{\n {2}try \{[\s\S]*?\} catch \(e\) \{[^\n]*__egfLaunchProblem\(e\)/, "afterLaunch catches");
  assert.match(app, /if \(ui\.user\) try \{[\s\S]*?\} catch \(e\) \{\n\s*console\.error\("Account restore failed/, "account restore can't block the launch");
  assert.match(app, /catch \(e\) \{ if \(typeof window !== "undefined" && !window\.__egfReady && window\.__egfLaunchProblem\)/, "a paint error before the first screen is shown");
});

// A small stand-in for the browser, enough for the guard's own code.
function fakeBrowser() {
  const listeners = {}, timers = [];
  const make = () => {
    const el = { children: [], listeners: {}, innerHTML: "", textContent: "", id: "", className: "",
      querySelector(sel) { const m = sel.match(/data-guard="(\w+)"/); if (!m || !el.innerHTML.includes(`data-guard="${m[1]}"`)) return null; return (el.kids[m[1]] ||= make()); },
      addEventListener(t, f) { el.listeners[t] = f; }, replaceChildren(c) { el.children = [c]; }, kids: {} };
    return el;
  };
  const app = make(); let guard = null;
  globalThis.window = globalThis;
  globalThis.document = { getElementById: id => id === "app" ? app : id === "launch-guard" ? guard : null, createElement: () => (guard = make()) };
  globalThis.addEventListener = (t, f) => { (listeners[t] ||= []).push(f); };
  const realSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (f, ms) => { timers.push({ f, ms }); return 0; };
  return { app, listeners, timers, guard: () => guard, restore() { globalThis.setTimeout = realSetTimeout; delete globalThis.__egfReady; delete globalThis.__egfLaunchProblem; delete globalThis.document; delete globalThis.addEventListener; } };
}

test("a launch error shows the problem with Load the newest version; a ready app is left alone", async () => {
  const b = fakeBrowser();
  try {
    const m = await import("../launch-guard.mjs?case=" + Date.now());
    assert.ok(b.timers.some(t => t.ms === m.LAUNCH_WAIT_MS), "slow-start timer set");
    window.__egfLaunchProblem(new Error("boom <b>"));
    const g = b.guard();
    assert.ok(g, "guard screen built");
    assert.deepEqual(b.app.children, [g]);
    assert.match(g.innerHTML, /didn't start[\s\S]*Load the newest version[\s\S]*Try again[\s\S]*help@batesai\.org/);
    assert.equal(g.kids.detail.textContent, "boom <b>", "error text goes in as text, not HTML");
    assert.ok(!g.innerHTML.includes("<b>"));
  } finally { b.restore(); }
  const c = fakeBrowser();
  try {
    await import("../launch-guard.mjs?case2=" + Date.now());
    window.__egfReady = true;
    window.__egfLaunchProblem(new Error("late"));
    c.timers.forEach(t => t.f());
    assert.equal(c.guard(), null, "nothing shown once the app has painted a real screen");
  } finally { c.restore(); }
});
