// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Rewards: joyful and fast (Daniel: "Getting exp needs to be more joyous and celebratory but still a fast process").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as C from "../celebrate.mjs";

test("a plain set gets a small pop; combos and finished exercises get a bigger one", () => {
  const a = C.setCheer({ gain: 12, combo: 0 }), b = C.setCheer({ gain: 12, combo: 2 }), c = C.setCheer({ gain: 12, combo: 4 }), d = C.setCheer({ gain: 12, combo: 0, exerciseDone: true });
  assert.deepEqual([a.tier, b.tier, c.tier, d.tier], [1, 2, 3, 3]);
  assert.equal(a.label, "+12 XP"); assert.equal(a.sub, "");
  assert.equal(b.sub, "Combo x2"); assert.equal(c.sub, "Combo x4"); // 7.56.0: no emoji in the text, the sparkles carry the fire
  assert.equal(d.sub, "Exercise complete!");
  assert.equal(C.setCheer({ gain: 9, combo: 5, exerciseDone: true }).sub, "Exercise complete! · Combo x5");
  assert.ok(a.sparks < b.sparks && b.sparks < c.sparks, "more sparkles as it gets better");
  assert.ok(a.scale < b.scale && b.scale < c.scale, "bigger bubble as it gets better");
  assert.deepEqual([a.palette, b.palette, c.palette], ["cool", "warm", "gold"]);
  assert.equal(c.stars, true); assert.equal(a.stars, false);
  assert.deepEqual([a.cue, b.cue, d.cue], ["xp", "combo", "exercise"]);
  assert.equal(C.setCheer({ gain: 0 }).label, "Set logged", "a set with no XP still gets its pop"); assert.equal(C.setCheer({ gain: "x", combo: -3 }).tier, 1, "junk is a plain pop");
});

test("it is fast: every set effect is under a second and the finish effects under two and a half", () => {
  for (const combo of [0, 2, 4, 9]) for (const exerciseDone of [false, true]) {
    const ch = C.setCheer({ gain: 20, combo, exerciseDone });
    assert.ok(ch.ms <= C.MAX_SET_MS, `bubble ${ch.ms} ms`);
    for (const sp of C.sparksPlan(ch.sparks, { seed: 3, tier: ch.tier })) assert.ok(sp.delay + sp.ms <= C.MAX_SET_MS, `spark ${sp.delay + sp.ms} ms`);
    const notes = C.toneFor(ch.cue, ch.step), end = Math.max(...notes.map(t => t.at + t.len));
    assert.ok(end <= 0.6, `the notes for ${ch.cue} end by ${end.toFixed(2)} s`); // quicker than the bubble, never later than it
  }
  assert.ok(C.MAX_SET_MS < 1000);
  for (const p of C.confettiPlan(120, { seed: 11 })) assert.ok(p.delay + p.ms <= C.MAX_FINISH_MS, `confetti ${p.delay + p.ms} ms`);
  for (const total of [0, 5, 40, 400, 99999]) assert.ok(C.countMs(total) <= 900, "the XP count-up never takes more than 0.9 s");
  assert.ok(C.countMs(5) < C.countMs(100), "small numbers count quicker");
});

test("sparkles stay near the box and are the same every time for the same seed", () => {
  for (const tier of [1, 2, 3]) {
    const a = C.sparksPlan(14, { seed: 5, tier }), b = C.sparksPlan(14, { seed: 5, tier });
    assert.deepEqual(a, b, "seeded: the same tap makes the same burst");
    assert.equal(a.length, 14);
    for (const p of a) {
      assert.ok(Math.hypot(p.dx, p.dy) <= C.MAX_SPARK_DIST + 1.5, `${Math.hypot(p.dx, p.dy)} px out`);
      assert.ok(p.size >= 5 && p.size <= 20 && p.ms >= 480 && p.ms <= 620 && p.delay >= 0 && p.delay <= 60);
      assert.match(p.color, /^--/);
    }
  }
  assert.notDeepEqual(C.sparksPlan(8, { seed: 1 }), C.sparksPlan(8, { seed: 2 }));
  assert.equal(C.sparksPlan(8, { seed: 1, tier: 3 }).filter(p => p.star).length, 2, "gold bursts have stars");
  assert.equal(C.sparksPlan(8, { seed: 1, tier: 1 }).filter(p => p.star).length, 0);
  assert.deepEqual(C.sparksPlan(0), []); assert.equal(C.sparksPlan(500).length, 40, "capped");
});

test("confetti spreads across the screen and is capped", () => {
  const p = C.confettiPlan(44, { seed: 9 });
  assert.equal(p.length, 44); assert.deepEqual(p, C.confettiPlan(44, { seed: 9 }));
  assert.ok(p.every(c => c.x >= 0 && c.x <= 100 && c.w > 0 && c.h > 0 && Math.abs(c.drift) <= 80));
  assert.ok(new Set(p.map(c => c.color)).size >= 5, "a mix of colours");
  assert.ok(Math.max(...p.map(c => c.x)) - Math.min(...p.map(c => c.x)) > 70, "all across the width");
  assert.equal(C.confettiPlan(9999).length, 120);
});

test("the notes: every reward sounds different, a combo climbs, nothing is sour", () => {
  const sig = n => JSON.stringify(n.map(t => [t.hz, Math.round(t.at * 100)]));
  const cues = ["xp", "combo", "exercise", "fanfare", "level"], seen = new Set();
  for (const k of cues) { const n = C.toneFor(k, 0); assert.ok(n.length >= 2 && n.every(t => t.hz > 200 && t.len > 0 && t.at >= 0 && t.gain > 0 && t.gain <= 0.5), k); assert.ok(!seen.has(sig(n)), `${k} repeats another cue`); seen.add(sig(n)); }
  const hz = s => C.toneFor("xp", s)[0].hz;
  assert.ok(hz(0) < hz(1) && hz(1) < hz(2) && hz(2) < hz(3), "each step of a combo is higher");
  assert.equal(hz(99), hz(3), "the climb stops at the top of the ladder");
  const ladder = new Set(C.LADDER);
  for (const s of [0, 1, 2, 3]) for (const k of ["xp", "combo"]) assert.ok(C.toneFor(k, s).every(t => ladder.has(t.hz)), `${k} step ${s} stays on the ladder`);
  const f = C.toneFor("fanfare"), l = C.toneFor("level");
  assert.ok(f[0].hz < f[3].hz, "the fanfare rises"); assert.ok(l.length > f.length, "levelling up is bigger than finishing");
  assert.ok(Math.max(...C.toneFor("fanfare").map(t => t.at + t.len)) <= 1.3 && Math.max(...C.toneFor("level").map(t => t.at + t.len)) <= 1.6, "fanfares are short");
  assert.ok(C.toneFor("xp").every(t => t.len < 0.2), "the every-set notes are short blips, not the long beeps the rest timers use");
});

test("the XP number counts up quickly and ends on the true value", () => {
  const total = 120, ms = C.countMs(total);
  assert.equal(C.countValue(total, 0), 0); assert.equal(C.countValue(total, ms), total); assert.equal(C.countValue(total, ms * 5), total);
  let prev = -1; for (let t = 0; t <= ms; t += 25) { const v = C.countValue(total, t, ms); assert.ok(v >= prev && v <= total && Number.isInteger(v)); prev = v; }
  assert.ok(C.countValue(total, ms / 2, ms) > total / 2, "eases out: more than half the way by the half-way time");
  assert.equal(C.countValue(0, 100), 0); assert.equal(C.countValue(50, -20), 0); assert.equal(C.countValue("x", 100), 0);
});

test("the effects layer cannot be tapped, honours the settings, and the app cannot go silent or still by accident", () => {
  const js = readFileSync(new URL("../joy.mjs", import.meta.url), "utf8"), css = readFileSync(new URL("../style.css", import.meta.url), "utf8");
  assert.match(css, /#joy \{[^}]*pointer-events: none/, "nothing in the layer takes a tap");
  assert.match(js, /prefers-reduced-motion: reduce/, "reduce motion is honoured");
  assert.match(js, /s\.xpPopups/, "XP pop-ups setting gates the per-set pop"); assert.match(js, /joySound !== false/); assert.match(js, /T\(\)\.settings\.vibration/);
  assert.match(js, /aria-live/, "screen readers are told");
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{[^}]*\.joy-in/s, "entrance animations only when motion is allowed");
  assert.doesNotMatch(js, /innerHTML/, "text goes in as text, never as markup");
  assert.match(js, /userActivation\?\.hasBeenActive/, "no buzz before the first tap (the browser refuses and warns)");
  assert.match(js, /offsetWidth/, "the bubble is measured and kept on the screen");
  // Decoration can never cost a result: every effect is wrapped, sound and buzz fail on their own, and the count-up always ends on the true number.
  assert.match(js, /export const cheerSet = safely\(/); assert.match(js, /export const confetti = safely\(/);
  assert.match(js, /onAfterRender\(safely\(/); assert.match(js, /const play = tones => \{ try/);
  assert.match(js, /setTimeout\(\(\) => \{ if \(el\.isConnected\) el\.textContent = final/, "a paused screen still ends on the real number");
  for (const name of ["joyIn", "joyPop"]) { const m = css.match(new RegExp(`@keyframes ${name} \\{([^\\n]*)\\}`)); assert.ok(m, `${name} exists`); assert.doesNotMatch(m[1], /opacity/, `${name} never starts from invisible`); }
});
