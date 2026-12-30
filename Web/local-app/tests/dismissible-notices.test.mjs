// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// A message that stays on screen until something changes must offer a way out. The Health check prompt on the
// Nutrition page had none, and three things could keep it there for good: no Dismiss, a Done button in its sheet
// that saved nothing, and a saved answer that a stale tab or an empty account row could erase.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");

const mem = new Map();
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i], get length() { return mem.size; } };
globalThis.document = {
  querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, documentElement: { dataset: {}, style: {} }, activeElement: null, hidden: false,
  createElement: () => ({ style: {}, click() {}, classList: { add() {}, remove() {} }, append() {}, setAttribute() {} }), body: { append() {}, classList: { add() {}, remove() {}, toggle() {} } },
};
const core = await import("../core.mjs");
const L = await import("../local-game.mjs");
const N = await import("../nutrition.mjs");
const NS = await import("../nutrition-sync.mjs");
const V = await import("../views-nutrition.mjs");
const GS = await import("../views-goal-setup.mjs");
const dates = await import("../diet-dates.mjs");
const { ui, store, actions } = core;
const KEY = "endgamefitness.nutrition.v1.p1";
const answered = { answeredAt: "2026-12-10T00:00:00.000Z", conditions: [], scoff: [false, false, false, false, false] };

function player({ age = 34, health = null, settings = {} } = {}) {
  store.players = [{ id: "p1", name: "Probe" }]; store.currentPlayerId = "p1";
  const t = L.training(store, "p1"), g = L.game(store, "p1");
  g.units = "lb";
  t.profile = { ...(t.profile || {}), weight: 180, height: 70, age };
  t.weighins = []; t.bannersOff = {};
  t.programming = { priorities: ["muscle"], sex: "male", age, trainingYears: 3, daysPerWeek: 4, sessionLength: 60 };
  ui.nutrition = null; ui.nutPhoto = null; ui.nutritionQuery = ""; ui.nutritionSearch = null; ui.nutritionPlan = []; ui.nutritionAuto = null; ui.pdImportTried = true; ui.user = null; ui.sheet = null;
  mem.set(KEY, JSON.stringify({ v: 2, settings: { ...N.defaultNutritionSettings(), ...settings }, log: {}, weights: [], wearable: [], customFoods: [], savedMeals: [], sleep: [], daily: {}, health, plan: {}, body: [] }));
  return t;
}
const text = html => String(html || "").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const stored = () => JSON.parse(mem.get(KEY) || "null");
const acts = html => [...String(html).matchAll(/data-act="([^"]+)"/g)].map(m => m[1]);
const PROMPT = /Your targets stay extra careful until you answer the health check/;

test("the Health check prompt on Nutrition can be answered in one tap or dismissed", () => {
  player();
  const html = V.nutritionGoalCard();
  assert.match(text(html), PROMPT);
  const prompt = /<div class="nut-prompt"[\s\S]*?<\/div>/.exec(html)[0];
  assert.deepEqual(acts(prompt), ["nutHealthOpen", "nutHealthNone", "nutDismissPrompt"], "answer, none apply, dismiss");
  assert.match(prompt, /data-k="healthPromptDismissed"/);
});

test("Dismiss hides the prompt for good, on Nutrition and on Home, and the careful target stays explained", () => {
  player();
  actions.nutDismissPrompt({ dataset: { k: "healthPromptDismissed" } });
  assert.equal(stored().settings.healthPromptDismissed, true, "saved with the nutrition settings");
  const html = V.nutritionGoalCard(), t = text(html);
  assert.doesNotMatch(t, PROMPT);
  assert.doesNotMatch(html, /nutDismissPrompt/);
  assert.equal(V.dietToday().safety.needs.screen, true, "dismissing a message changes no limit");
  assert.match(t, /gentlest setting until you answer the health check/, "the reason is listed under How this was worked out");
  assert.equal(V.weeklyCheckinCard(), "", "the Home card that asked the same thing is gone too");
  ui.nutrition = null;                                                        // a new visit reads the stored flag
  assert.doesNotMatch(text(V.nutritionGoalCard()), PROMPT);
});

test("Dismiss only accepts the prompts it is for", () => {
  player();
  actions.nutDismissPrompt({ dataset: { k: "tracking" } });
  assert.equal(stored().settings.tracking, N.defaultNutritionSettings().tracking);
  actions.nutDismissPrompt({ dataset: {} });
  assert.match(text(V.nutritionGoalCard()), PROMPT);
});

test("None apply to me answers the Health check and lifts the careful setting", () => {
  player();
  assert.equal(V.dietToday().safety.needs.screen, true);
  actions.nutHealthNone();
  assert.ok(stored().health.answeredAt);
  assert.equal(stored().health.declined, false);
  assert.ok(!V.dietToday().safety.needs?.screen);
  assert.doesNotMatch(text(V.nutritionGoalCard()), /health check/i);
});

test("Done on the Health check sheet saves the answers as they stand", () => {
  player();
  const sheet = V.nutritionSheets({ name: "nutSettings", g: "health" });
  assert.match(sheet, /data-act="nutHealthDone">Done</, "Done is not a plain close");
  assert.match(sheet, /aria-label="Close"/, "the X still closes without answering");
  assert.match(text(sheet), /Done saves your answers as they stand/);
  actions.nutHealthDone();
  assert.ok(stored().health.answeredAt, "reading the list and pressing Done with nothing on means none apply");
  assert.ok(!V.dietToday().safety.needs?.screen);
  assert.doesNotMatch(text(V.nutritionGoalCard()), PROMPT);
  // Other settings sheets keep the plain Done, and Done never rewrites an answered check.
  assert.match(V.nutritionSheets({ name: "nutSettings", g: "more" }), /data-act="closeSheet">Done</);
  player({ health: answered });
  actions.nutHealthDone();
  assert.equal(stored().health.answeredAt, answered.answeredAt);
});

test("a record marked declined can be answered: the sheet offers None of these apply and Settings says Not answered", () => {
  player({ health: { ...answered, declined: true } });
  assert.equal(V.dietToday().safety.needs.screen, true);
  assert.match(text(V.nutritionGoalCard()), PROMPT);
  assert.match(V.nutritionSheets({ name: "nutSettings", g: "health" }), /data-act="nutHealthNone"/);
  assert.match(text(V.nutritionSettingsCard()), /Health check\s+Not answered/);
  actions.nutHealthDone();
  assert.equal(stored().health.declined, false);
  assert.ok(!V.dietToday().safety.needs?.screen);
  assert.match(text(V.nutritionSettingsCard()), /Health check\s+Answered/);
});

test("a tab opened before the Health check was answered cannot write the old record back", () => {
  player({ health: answered });
  const stale = { ...stored(), health: null, daily: { "2026-12-29": { waterMl: 500 } } };
  V.saveNutrition(stale);
  assert.equal(stored().health.answeredAt, answered.answeredAt, "the answer survives");
  assert.equal(stored().daily["2026-12-29"].waterMl, 500, "the rest of the stale tab's save still lands");
  assert.equal(stale.health.answeredAt, answered.answeredAt, "and the stale tab now holds the answer");
  // A newer answer replaces an older one as before.
  const newer = { ...stored(), health: { ...answered, answeredAt: "2026-12-20T00:00:00.000Z", unwell: true } };
  V.saveNutrition(newer);
  assert.equal(stored().health.unwell, true);
});

test("an empty account row never erases an answered Health check", () => {
  const doc = { v: 2, settings: N.defaultNutritionSettings(), log: {}, weights: [], wearable: [], customFoods: [], savedMeals: [], sleep: [], daily: {}, health: { ...answered }, plan: {}, body: [] };
  NS.stamp(null, doc, 1000);
  NS.mergeRemote(doc, [{ k: "health", v: null, t: 9_000_000_000_000 }], false);
  assert.equal(doc.health?.answeredAt, answered.answeredAt);
  NS.mergeRemote(doc, [{ k: "health", v: null, t: 9_000_000_000_001 }], true);
  assert.equal(doc.health?.answeredAt, answered.answeredAt, "on a first sync too");
});

test("the clinician prompt can be dismissed and stays explained", () => {
  player({ age: 66, health: answered });
  const before = V.nutritionGoalCard();
  assert.match(before, /Record a clinician's review/);
  assert.match(before, /data-k="clinicianPromptDismissed"/);
  actions.nutDismissPrompt({ dataset: { k: "clinicianPromptDismissed" } });
  const after = V.nutritionGoalCard();
  assert.doesNotMatch(after, /Record a clinician's review/);
  assert.match(text(after), /clinician/i, "How this was worked out still says what is needed");
});

test("the Home weekly check-in has Not this week, and comes back the week after", () => {
  player({ health: answered });
  const card = V.weeklyCheckinCard();
  assert.match(text(card), /Weekly check-in/);
  const week = /data-act="nutCheckinSkip" data-w="([^"]+)"/.exec(card)[1];
  assert.equal(week, V.photoPromptState(stored()).weekStart);
  actions.nutCheckinSkip({ dataset: { w: week } });
  assert.equal(V.weeklyCheckinCard(), "");
  assert.equal(stored().settings.checkinSkipWeek, week);
  const d = stored(); d.settings.checkinSkipWeek = dates.addDays(week, -7); mem.set(KEY, JSON.stringify(d)); ui.nutrition = null;
  assert.match(text(V.weeklyCheckinCard()), /Weekly check-in/, "last week's skip does not hide this week's card");
});

test("an unanswered Health check on Home offers the same three ways out", () => {
  player();
  assert.deepEqual(acts(V.weeklyCheckinCard()), ["nutHealthOpen", "nutHealthNone", "nutDismissPrompt"]);
});

test("a dismissed banner stays away while it says the same thing and returns when it says something new", () => {
  const t = player({ health: answered });
  assert.equal(core.bannerOff(t, "painStop", "Squat"), false);
  const btn = core.bannerDismiss("painStop", "Squat");
  assert.match(btn, /data-act="bannerDismiss" data-k="painStop" data-v="[a-z0-9]+">Dismiss</);
  actions.bannerDismiss({ dataset: { k: "painStop", v: /data-v="([^"]+)"/.exec(btn)[1] } });
  assert.equal(core.bannerOff(t, "painStop", "Squat"), true);
  assert.equal(core.bannerOff(t, "painStop", "Squat|Deadlift"), false, "a new lift flagged shows the banner again");
  assert.equal(core.bannerOff(t, "fatigue", "Squat"), false, "one banner's dismissal hides no other");
  actions.bannerDismiss({ dataset: {} });
  assert.deepEqual(Object.keys(t.bannersOff), ["painStop"]);
});

test("Pick your goal on Home has Not now", () => {
  const t = player({ health: answered });
  t.programming = { ...t.programming, pursuitGoal: null, priorityMode: "auto" };
  const card = GS.goalPromptCard();
  assert.match(text(card), /Pick your goal/);
  const m = /data-act="bannerDismiss" data-k="pickGoal" data-v="([^"]+)">Not now</.exec(card);
  assert.ok(m, "Not now is there");
  actions.bannerDismiss({ dataset: { k: "pickGoal", v: m[1] } });
  assert.equal(GS.goalPromptCard(), "");
});

// Every banner in the app either offers a way out or is on this short list, each with its reason.
const NO_DISMISS = [
  [/Our terms changed/, "agreeing to the terms is required to keep using the app"],
  [/endgame-card/, "the goal countdown is content, not a message"],
  [/Sign in to ask the coach/, "the empty state of the Coach page"],
  [/hidden while reports are reviewed/, "a moderation state the player needs to know about"],
  [/for benchmarks<\/b>|You set your own priorities/, "the heading card of the Goals page, with its own buttons"],
  [/Workout in progress/, "End and Resume are the ways out"],
  [/Picking up at Day/, "Skip Day is the way out"],
  [/Deload due/, "both buttons answer it"],
];
const WAY_OUT = /bannerDismiss\(|data-act="(dismiss\w*|nutDismiss\w*|needDismiss)"/;
test("every banner offers a way out", () => {
  const dir = new URL("../", import.meta.url);
  let seen = 0;
  for (const f of readdirSync(dir).filter(f => f.endsWith(".mjs"))) {
    const src = readFileSync(new URL(f, dir), "utf8");
    for (const m of src.matchAll(/<(section|div) class="(?:card banner[^"]*|banner)"[\s\S]*?<\/\1>`/g)) {
      seen++;
      if (WAY_OUT.test(m[0]) || NO_DISMISS.some(([re]) => re.test(m[0]))) continue;
      assert.fail(`${f}: this banner has no Dismiss and is not a listed exception:\n${m[0].slice(0, 160)}`);
    }
  }
  assert.ok(seen >= 25, `the scan found the banners (${seen})`);
  assert.match(read("app.mjs"), /class="offline-bar"[^`]*data-act="offlineBarOff"/, "the offline bar can be closed");
});
