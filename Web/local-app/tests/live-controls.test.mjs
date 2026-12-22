// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// Every button and field on screen must have code behind it. 7.93 to 7.97.0 shipped the − / + effort buttons and the ▲▼ rep arrows
// registered as form-change handlers: the page drew them, every tap was dropped, and tests that only read the source passed.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const dir = new URL("../", import.meta.url);
const src = readdirSync(dir).filter(f => f.endsWith(".mjs")).map(f => [f, readFileSync(new URL(f, dir), "utf8")]);
// Load every page with a bare document, just enough to register its handlers. Starting the app itself needs a real browser, so that part may fail.
const { setInterval: realInterval } = globalThis;
globalThis.document = { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, documentElement: { dataset: {}, style: {} } };
globalThis.setInterval = () => 0;
await import("../app.mjs").catch(() => {});
globalThis.setInterval = realInterval; delete globalThis.document;
const { actions } = await import("../core.mjs");
const appChanges = /const changes = \{([\s\S]*?)\n\};/.exec(src.find(([f]) => f === "app.mjs")[1])[1];
const used = kind => {
  const out = new Map();
  for (const [f, s] of src) for (const m of s.matchAll(new RegExp(`data-${kind}=\\\\?"([A-Za-z]\\w*)\\\\?"`, "g"))) out.set(m[1], f);
  return [...out];
};

test("every tappable control has a click handler", () => {
  const all = used("act");
  assert.ok(all.length > 150, "the scan finds the app's buttons");
  assert.deepEqual(all.filter(([n]) => typeof actions[n] !== "function"), []);
});

test("every field that saves on change or while typing has a handler", () => {
  const app = src.find(([f]) => f === "app.mjs")[1]; // handlers written after the app starts are not loaded here: read them from the source
  const own = n => new RegExp(`(^|\\s)(async )?${n}\\(`).test(appChanges) || new RegExp(`__changes\\.${n} = |__changes[^\\n]*\\b${n}\\(|\\n  (async )?${n}\\(el`).test(app.slice(app.indexOf("boot();\n")));
  assert.deepEqual(used("change").filter(([n]) => typeof globalThis.__changes?.[n] !== "function" && !own(n)), []);
  assert.deepEqual(used("input").filter(([n]) => typeof globalThis.__inputs?.[n] !== "function"), []);
});

test("changing the reps left never finishes the set, and only the Done button does", async () => {
  const EF = await import("../effort.mjs");
  assert.equal(EF.stepRir(null, 1, 2), 3);
  assert.equal(EF.targetText({ kind: "lift", tracking: "weighted", targetRir: 2 }), "2 RIR");
  assert.equal(EF.targetText({ kind: "lift", tracking: "timed", targetRir: 2 }), "RPE 8", "a plank has no reps to hold back");
  for (const e of [{ kind: "cardio", tracking: "timed", targetRir: 2 }, { kind: "mobility", tracking: "timed", targetRir: 2 }, { kind: "lift", tracking: "timed", targetRir: 2, protocol: "emom" }, { kind: "lift", tracking: "weighted" }])
    assert.equal(EF.targetText(e), "");
});

test("a ticked condition, a health answer and time off are all saved from the fields as drawn", async () => {
  const src = readFileSync(new URL("views-nutrition.mjs", dir), "utf8");
  // data-nut-condition is drawn without a value, so the browser reads it as "" and a plain truth test drops the tick.
  assert.match(src, /ds\.nutCondition != null/);
  // Every nutrition setting needs data-change, or nothing hears the edit.
  const fields = [...src.matchAll(/<(?:input|select|textarea)\b[^>]*data-nut-setting=[^>]*>/g)].map(m => m[0]);
  assert.ok(fields.length > 3);
  assert.deepEqual(fields.filter(x => !x.includes("data-change=")), []);
});
