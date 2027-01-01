// gui-batch-4.test.mjs — GUI batch 4 (8.53.0, Docs/GUI_IDEAS.md ideas 10, 14, 24, 26, 29, 39, 40, 43, 44, 45, 48) and the
// preview-only test mode used to check it in a browser.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as TM from "../test-mode.mjs";
import * as FR from "../friend-row.mjs";
import { swipeDir, installDaySwipe, SWIPE_MIN_PX } from "../day-swipe.mjs";
import { emptyState, shimmer } from "../core.mjs";

const src = f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const app = src("app.mjs"), css = src("style.css"), train = src("views-train.mjs"), prog = src("views-progress.mjs"), comm = src("views-community.mjs");
const batch = css.slice(css.indexOf("/* ---------- 8.53.0: GUI batch 4"));
const loc = (hostname, search = "?testmode=1") => ({ hostname, search });

test("test mode never switches on in the live app", () => {
  for (const h of ["endgamefitness.app", "www.endgamefitness.app", "endgame-fitness-app.pages.dev", "main.endgame-fitness-app.pages.dev",
    "production.endgame-fitness-app.pages.dev", "www.endgame-fitness-app.pages.dev", "batesai.org", "localhost", "evil.com",
    "claude-gui.endgame-fitness-app.pages.dev.evil.com", "a.b.endgame-fitness-app.pages.dev", "endgame-fitness-app.pages.dev.", ""]) {
    assert.equal(TM.testModeAllowed(loc(h)), false, h);
    assert.equal(TM.isPreviewHost(h), false, h);
  }
  assert.equal(TM.testModeAllowed(null), false);
});

test("test mode switches on only on a preview build opened with ?testmode=1", () => {
  assert.equal(TM.testModeAllowed(loc("claude-gui-batch-4.endgame-fitness-app.pages.dev")), true);
  assert.equal(TM.testModeAllowed(loc("3f9a2c1d.endgame-fitness-app.pages.dev")), true);
  assert.equal(TM.testModeAllowed(loc("CLAUDE-GUI-BATCH-4.Endgame-Fitness-App.Pages.Dev")), true, "host case doesn't matter");
  assert.equal(TM.testModeAllowed(loc("3f9a2c1d.endgame-fitness-app.pages.dev", "")), false, "no flag, no test mode");
  assert.equal(TM.testModeAllowed(loc("3f9a2c1d.endgame-fitness-app.pages.dev", "?testmode=0")), false);
  assert.equal(TM.testModeAllowed(loc("3f9a2c1d.endgame-fitness-app.pages.dev", "?testmode=true")), false);
});

test("test mode seeds only an empty device, leaves the terms unaccepted, and shows its bar only on a preview", () => {
  assert.match(app, /if \(TM\.testModeAllowed\(location\) && !store\.players\.length\) seedTestMode\(\);/);
  assert.match(app, /if \(!testMode\) t\.settings\.terms = \{ v: TERMS_VERSION, at: Date\.now\(\) \};/, "nobody agreed, so Home keeps asking");
  const seed = app.slice(app.indexOf("function seedTestMode()"), app.indexOf("function seedTestMode()") + 700);
  assert.match(seed, /store\.deviceOnly = true; store\.testMode = true;/, "device only: nothing sent to an account");
  assert.doesNotMatch(seed, /settings\.terms|agreeTerms|waiver: true/, "the seed never ticks the terms");
  assert.match(app, /store\.testMode && TM\.isPreviewHost\(location\.hostname\)/, "the bar needs a preview address too");
  assert.match(comm, /store\.testMode && TM\.isPreviewHost\(globalThis\.location\?\.hostname\)/, "sample friends need a preview address too");
});

test("sample data: twelve finished workouts in the past, lifts getting heavier, friends with one who trained today", () => {
  const now = Date.parse("2026-12-31T18:00:00Z"), list = TM.sampleSessions(now);
  assert.equal(list.length, 12);
  assert.ok(list.every(s => Date.parse(s.date) < now && s.completed && s.exercises.every(e => e.sets.every(x => x.completed && x.weight > 0 && x.reps > 0))));
  const squats = list.flatMap(s => s.exercises.filter(e => e.key === "Barbell_Full_Squat").map(e => e.sets[0].weight));
  assert.ok(squats.length >= 4 && squats[squats.length - 1] > squats[0], "the squat goes up");
  const f = TM.sampleFriends(now);
  assert.equal(f.filter(x => FR.trainedToday(x.lastAt, now)).length, 1);
  assert.ok(f.every(x => x.name.startsWith("Sample ")), "never mistaken for real people");
});

test("idea 44: friend rows say when they last trained, with a ring when it was today", () => {
  const now = new Date(2026, 11, 31, 18, 0).getTime(), h = 3600000;
  assert.equal(FR.lastWorkoutText(now - 2 * h, now), "Trained 2 h ago");
  assert.equal(FR.lastWorkoutText(now - 10 * 60000, now), "Trained just now");
  assert.equal(FR.lastWorkoutText(new Date(2026, 11, 30, 9).getTime(), now), "Trained yesterday");
  assert.equal(FR.lastWorkoutText(now - 9 * 24 * h, now), "Last workout 9 days ago");
  assert.equal(FR.lastWorkoutText(null, now), "");
  assert.equal(FR.lastWorkoutText(now + 3 * h, now), "", "a date ahead of the clock says nothing");
  assert.equal(FR.trainedToday(new Date(2026, 11, 31, 0, 5).getTime(), now), true);
  assert.equal(FR.trainedToday(new Date(2026, 11, 30, 23, 55).getTime(), now), false);
  assert.equal(FR.monogram("  álex"), "Á"); assert.equal(FR.monogram(""), "•");
  assert.equal(FR.hueOf("abc"), FR.hueOf("abc")); assert.ok(FR.hueOf("x") >= 0 && FR.hueOf("x") < 6);
  assert.match(comm, /friend-badge h\$\{FR\.hueOf\(f\.id\)\}\$\{today \? " fb-today" : ""\}/);
  assert.match(batch, /\.friend-badge\.fb-today \{ box-shadow:[^}]*var\(--green\)/);
  const server = readFileSync(new URL("../../../Server/functions/_lib/social-api.mjs", import.meta.url), "utf8");
  assert.match(server, /lastAt: p\?\.lastAt \|\| null/, "the friends list carries when they last trained");
});

test("idea 14: a sideways swipe on the day card presses the same arrow; a short or mostly vertical one does nothing", () => {
  assert.equal(swipeDir(-SWIPE_MIN_PX - 10, 5, 200), 1, "finger left: next day");
  assert.equal(swipeDir(SWIPE_MIN_PX + 10, 5, 200), -1, "finger right: day before");
  assert.equal(swipeDir(-30, 0, 200), 0, "too short");
  assert.equal(swipeDir(-100, 90, 200), 0, "mostly a scroll");
  assert.equal(swipeDir(-100, 0, 2000), 0, "too slow");
  const handlers = {}, doc = { addEventListener: (k, fn) => { handlers[k] = fn; } };
  assert.equal(installDaySwipe(doc), true); assert.equal(installDaySwipe(doc), false, "installed once");
  let pressed = null;
  const btn = d => ({ disabled: false, click: () => { pressed = d; } });
  const card = { querySelector: q => (q.includes('data-d="1"') ? btn(1) : btn(-1)) };
  const target = { closest: q => (q === ".wk-sched-card" ? card : null) };
  handlers.touchstart({ touches: [{ clientX: 300, clientY: 100 }], target });
  handlers.touchend({ changedTouches: [{ clientX: 180, clientY: 110 }] });
  assert.equal(pressed, 1);
  assert.match(app, /installDaySwipe\(document\)/);
  assert.match(train, /data-act="browse" data-d="-1" aria-label="Previous day"/, "the arrows stay");
});

test("idea 10: Settings gets a side index on a Mac; phones never show it", () => {
  assert.match(app, /export function withSettingsIndex\(html\)/);
  assert.match(app, /\$\{withSettingsIndex\(`/);
  assert.match(batch, /\.set-index \{ display: none; \}/);
  assert.match(batch, /@media \(min-width: 1100px\) and \(min-height: 560px\) \{\n  \.settings-wrap/);
  assert.match(app, /settingsJump\(el\)[\s\S]{0,400}prefers-reduced-motion: reduce\)"\)\?\.matches \? "auto" : "smooth"/, "idea 48");
});

test("idea 24: on a phone the running timer is a pill just above the tab bar", () => {
  assert.match(batch, /@media \(max-width: 899px\), \(max-height: 559px\) \{\n  \.timer-bars, \.subtabs ~ \.page \.timer-bars \{ position: fixed; top: auto;[^}]*bottom: calc\(var\(--tabbar-h, 64px\)/);
  assert.match(batch, /\.timer-bars \.restbar, \.timer-bars > \* \{ border-radius: 999px;/);
});

test("idea 26: the finish summary is one card with one Done", () => {
  const sum = train.slice(train.indexOf('if (s.name === "summary")'), train.indexOf('if (s.name === "session")'));
  assert.equal((sum.match(/data-act="summaryDone"/g) || []).length, 1);
  assert.match(sum, /<section class="fin-card">/);
  assert.match(sum, /id="sumXP"/, "the XP count-up still finds its number");
  assert.doesNotMatch(sum, /<b>Next time<\/b>/, "no filler line");
});

test("idea 29: spacing tokens on a 4/8 px grid", () => {
  const m = /--sp-1: 4px; --sp-2: 8px; --sp-3: 12px; --sp-4: 16px; --sp-5: 20px; --sp-6: 24px; --sp-8: 32px;/.exec(css);
  assert.ok(m && m.index < css.indexOf(":root[data-theme=\"light\"]"), "declared once for both themes");
  assert.match(css, /\.card \{ background: var\(--card-bg\); border: 1px solid transparent; border-radius: 18px; padding: var\(--sp-4\);/);
  assert.doesNotMatch(batch, /(?:padding|margin|gap): [^;]*\b(?:5|6|7|9|10|11|13|14|15|18)px/, "new spacing stays on the grid");
});

test("ideas 39 and 40: shimmer instead of Loading…, one empty-state pattern", () => {
  assert.match(shimmer("friends"), /role="status" aria-label="Loading friends"/);
  assert.equal((shimmer("x", 4).match(/<i /g) || []).length, 4);
  assert.match(emptyState("people", "No friends <yet>", "<button>b</button>"), /<span class="es-ic" aria-hidden="true"><svg[\s\S]*<p>No friends &lt;yet&gt;<\/p><button>b<\/button><\/div>$/);
  assert.doesNotMatch(comm, /<span class="spinner"><\/span> Loading/);
  assert.doesNotMatch(app, /<span class="spinner"><\/span> Loading…/);
  assert.match(batch, /@media \(prefers-reduced-motion: reduce\) \{ \.shimmer i \{ animation: none; \} \}/, "idea 48");
  assert.match(comm, /emptyState\("people", "No friends yet\./);
  assert.match(app, /emptyState\("dumbbell", "No workouts yet\./);
});

test("idea 43: short choices are segmented buttons; long lists keep the drop-down; RIR keeps its stepper", () => {
  const pg = src("views-programming.mjs"), nut = src("views-nutrition.mjs");
  assert.match(pg, /opts\.length <= 4 && opts\.every\(\(\[, l\]\) => String\(l\)\.length <= 17\)/);
  assert.match(pg, /<input type="radio" name="\$\{key\}" value="\$\{v\}" data-change="pf"/, "same name and handler as the drop-down");
  assert.match(nut, /const pick = \(label, k, list, sel\) => list\.length <= 4 && list\.every\(\(\[, l\]\) => String\(l\)\.length <= 18\) \? seg\(label, k, list, sel\)/);
  assert.doesNotMatch(train, /<select[^>]*data-change="setRir"/, "RIR has no drop-down");
});

test("idea 45: records and strength rate come first on Progress, and each chart has one takeaway line", async () => {
  const at = k => train.indexOf(k, train.indexOf("export function progressView"));
  assert.ok(at("${recentHtml}${rate.has ? rate.html") < at("${VP.recapCard(t)}"), "records and rate above the recap");
  for (const card of ["maxCard", "muscleWeeksCard"]) { const b = prog.indexOf(`export function ${card}`); assert.ok(prog.slice(b, b + 2400).includes("takeaway("), card); }
  assert.ok((train.match(/VP\.takeaway\(/g) || []).length >= 4, "strength rate, consistency, workouts and volume");
  globalThis.document ??= { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
  globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 };
  const VP = await import("../views-progress.mjs");
  assert.equal(VP.volumeTakeaway([100, 100, 100, 120]), "Your last workout's volume was 20% above your average before it.");
  assert.equal(VP.volumeTakeaway([100, 102]), "Your last workout's volume was about your usual.");
  assert.equal(VP.muscleTakeaway("Chest", 8, [6, 10, 20]), "Chest got 8 working sets last week, inside its usual range of 6 to 20.");
  assert.equal(VP.muscleTakeaway("Back", 3, [6, 10, 20]), "Back got 3 working sets last week, below its usual range of 6 to 20.");
});

test("8.53.0: the floating Resume bar stays off Home and the Workout page, which carry their own End and Resume", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../app.mjs", import.meta.url), "utf8");
  assert.match(src, /if \(!a \|\| ui\.tab === "workouts" \|\| ui\.tab === "dashboard"\) return "";/);
  const today = readFileSync(new URL("../today-card.mjs", import.meta.url), "utf8");
  assert.match(today, /data-act="resumeWorkout"/);
});
