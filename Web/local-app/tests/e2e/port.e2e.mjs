// port.e2e.mjs — headless browser checks for the Mac → web port.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
//
// Run (needs Playwright installed somewhere and the app served on BASE):
//   node tests/e2e/serve.mjs .   (from Web/local-app; python http.server drops connections and makes tests flaky)
//   PLAYWRIGHT_DIR=/path/to/dir/with/node_modules node --test tests/e2e/port.e2e.mjs
// Optional: CHROMIUM=/path/to/chrome-headless-shell, SHOTS=dir for screenshots.
//
// Gym Party runs against a MOCKED /api/endgame: requests are intercepted with
// page.route and answered by the real Server/functions/_lib/party.mjs over an
// in-memory node:sqlite database built from migration 0005. It is not a
// wrangler/Worker run; auth (/me) is faked per browser context.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = process.env.BASE || "http://127.0.0.1:4318/";
const SHOTS = process.env.SHOTS || fileURLToPath(new URL("../../../../Docs/screenshots/web-port/", import.meta.url));
mkdirSync(SHOTS, { recursive: true });
const require = createRequire(join(process.env.PLAYWRIGHT_DIR || process.cwd(), "noop.js"));
const { chromium } = require("playwright");
const { partyAction, PartyError } = await import("../../../../Server/functions/_lib/party.mjs");

const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
test.after(() => browser.close());

const SIZES = [[1280, 860], [390, 844], [360, 740], [932, 430]]; // last: big phone in landscape (wide but short → bottom bar)
const sidebarSize = (w, h) => w >= 900 && h >= 560;
// Phones: five bottom tabs grouping the ten sections (2026-12-02); a group with several shows a sub-tab strip.
const PHONE_GROUPS = { dashboard: "home", workouts: "train", programs: "train", goals: "train", equipment: "train", coach: "train", tools: "train", progress: "progress", quests: "progress",
  achievements: "progress", community: "community", settings: "settings" };
// The Program tab (one generated program + its mesocycle) replaces the Mac Programs and Mesocycle tabs (decision 2026-11-29).
const TABS = [["dashboard", "Dashboard", "Home"], ["workouts", "Workouts", "Workout"], ["programs", "Program"], ["goals", "Goals"], ["equipment", "Equipment"], ["quests", "Quests"], ["achievements", "Achievements"], ["progress", "Progress"],
  ["tools", "Tools"], ["coach", "Coach"], ["community", "Community"], ["settings", "Settings"]];
const TITLES = { dashboard: /Welcome back|Dashboard/, workouts: /^Workouts$/, /* an active workout shows its own name instead */ programs: /^Program$/, equipment: /^Equipment$/, quests: /^Quests$/, achievements: /^Achievements$/, progress: /^Progress$/, goals: /^Goals$/,
  tools: /^Fitness Tools$/, coach: /^Coach$/, community: null, settings: /^Settings$/ };
// Archived 2026-11-29: none of these may appear in the rendered Program tab (or anywhere in the app).
const FORBIDDEN = ["Push-Pull-Legs", "PPL x6", "Upper-Lower Split", "Full Body 3x", "Starting Strength", "5x5 Strength", "Powerlifting Peaking", "Bodybuilding Bro Split",
  "Circuit Training", "Fat Loss Shred", "Athlete Performance", "Olympic Lifting", "Calisthenics Foundations", "Longevity & Mobility", "Time-Crunched 2x", "Home Dumbbell Only",
  "Pre-Built Programs", "Combine Programs", "Quick Program Builder", "Create Your Own Workout", "Choose Your Program"];
const COMMUNITY = ["Feed", "Leaderboard", "Friends", "Rivals", "Gym Party", "Guild", "Season", "Challenges", "Quests", "Share"];

/** Collects console errors and page errors; 401 from /api/endgame/me while signed out is expected. */
function watch(page) {
  const errors = [];
  page.on("dialog", d => d.accept()); // finish/discard use native confirm()
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { if (m.type() === "error" && !/401|Failed to load resource/.test(m.text())) errors.push("console: " + m.text()); });
  page.on("response", r => { if (r.status() >= 400 && !([401, 404].includes(r.status()) && r.url().includes("/api/endgame/"))) errors.push(`http ${r.status()} ${r.url()}`); });
  return errors;
}
async function newPage(ctx) { const page = await ctx.newPage(); const errors = watch(page); return { page, errors }; }
const click = (page, sel) => page.locator(sel).first().click();
// Quick check-ins (before / after a workout) are optional sheets; the flows below that aren't about them skip them.
// Asked once a day (7.41.0): after the day's first skip or answers, later workouts open with no sheet. The sheet and the
// workout render together, so wait for either and skip only if the sheet is there.
const skipPre = async page => {
  await page.waitForSelector('.sheet [data-act="ckPreSkip"], section.ex, .card.ex');
  if (await page.locator('.sheet [data-act="ckPreSkip"]').count()) await click(page, '.sheet [data-act="ckPreSkip"]');
};
const skipPost = page => click(page, '.sheet [data-act="ckPostSkip"]');
async function noOverflow(page, label) {
  const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  assert.ok(o.sw <= o.cw + 1, `${label}: horizontal overflow ${o.sw} > ${o.cw}`);
}
async function noOffline(page, label) {
  const txt = await page.evaluate(() => document.body.innerText);
  assert.ok(!/\bOffline\b/.test(txt), `${label}: says Offline while online`);
  assert.ok(!/Endgame Engine|Apple Health|HealthKit|Game Center/i.test(txt), `${label}: forbidden phrase`);
}

async function onboard(page, name = "Dana") {
  await page.waitForSelector('[data-act="obNext"]');
  await page.check('[data-ob="waiver"]'); await click(page, '[data-act="obNext"]');
  await page.getByText("Smart Progression").waitFor(); await click(page, '[data-act="obNext"]');
  // Goal first: Strength → General strength. Everyone starts at level 1 (Beginner); the goal puts Get stronger on top.
  await click(page, '[data-act="goalOpen"][data-id="strength"]');
  await click(page, '[data-act="goalOpen"][data-id="general-strength"]');
  assert.equal(await page.locator('[data-act="goalLevel"]').count(), 0, "no level to pick: it starts at level 1");
  await click(page, '[data-act="obGoalPick"]');
  await page.getByText("⚕️ Medical Reminder").waitFor(); await page.getByRole("button", { name: "I Understand" }).click();
  await click(page, '[data-act="obNext"]');
  await page.fill('[data-ob="name"]', name); await page.fill('[data-ob="age"]', "34"); await page.fill('[data-ob="weight"]', "180");
  await click(page, '[data-act="obNext"]');
  // Only the lifts the goal measures are asked for; they're optional (deadlift left empty).
  await page.getByText("Details for your goal").waitFor();
  await page.fill('[data-ob="bench"]', "185"); await page.fill('[data-ob="squat"]', "225");
  await click(page, '[data-act="obNext"]');
  await click(page, '[data-act="obPick"][data-v="Full Gym"]'); await click(page, '[data-act="obNext"]');
  await click(page, '[data-act="pfInjury"][data-v="Knee"]');
  assert.equal(await page.getByText("Any stiff joints?").count(), 0, "the body-movements question is gone"); // injuries are the last question
  await page.getByRole("button", { name: "✓ Get Started" }).click();
}
async function gotoTab(page, id) {
  const side = page.locator(`.sidebar [data-act="tab"][data-tab="${id}"]`);
  if (await side.isVisible()) return side.click();
  const sub = page.locator(`.subtabs [data-act="tab"][data-tab="${id}"]`);
  if (!(await sub.isVisible())) await page.locator(`.tabbar [data-group="${PHONE_GROUPS[id]}"]`).click();
  if (await sub.isVisible()) await sub.click();
}

// ---------- Solo flow (one context, signed out, static server only) ----------
const solo = await browser.newContext({ viewport: { width: 1280, height: 860 } });
const { page, errors } = await newPage(solo);

test("first launch → sign-in → new player → onboarding → program generated", async () => {
  await page.goto(BASE);
  await page.getByText("Real training. Epic progress. Your next level.").waitFor({ timeout: 15000 });
  await page.screenshot({ path: SHOTS + "01-signin-1280.png" });
  await page.getByRole("button", { name: "Continue on this device without signing in" }).click();
  await page.getByRole("heading", { name: "Who's training?" }).waitFor();
  await click(page, '[data-act="editPlayer"]');
  await page.fill('.sheet input[name="pname"], .sheet input[name="name"]', "Dana");
  await click(page, '.sheet [data-act="savePlayer"]');
  await page.screenshot({ path: SHOTS + "02-onboarding-waiver-1280.png" });
  await onboard(page);
  // Onboarding now builds a program from the ranked priorities and training profile.
  await page.getByText("Daily Quests").first().waitFor();
  assert.equal(await page.locator(".content").getByText("Warm-up").count(), 0, "dashboard has no warm-up");
  await page.screenshot({ path: SHOTS + "03-get-set-up-1280.png" });
  await gotoTab(page, "settings");
  assert.match(await page.locator(".content").innerText(), /1\. Get stronger · 2\. Build muscle[\s\S]*Knee/);
  await gotoTab(page, "programs");
  await page.waitForSelector("#meso");
  const prog = await page.locator(".content").innerText();
  assert.match(prog, /My Program[\s\S]*Build Your Program[\s\S]*Week 1 of \d+[\s\S]*Deload/);
  for (const f of FORBIDDEN) assert.ok(!prog.includes(f), `Program tab shows "${f}"`);
  assert.equal(await page.locator(".content .meso-table td.deload").count() > 0, true, "deload week highlighted");
  await page.screenshot({ path: SHOTS + "04-program-1280.png", fullPage: true });
  await gotoTab(page, "workouts");
  await page.getByRole("button", { name: "Start This Workout" }).waitFor();
  assert.deepEqual(errors, []);
});

test("reload keeps player and answers; no onboarding again", async () => {
  await page.reload();
  await page.waitForSelector(".shell", { timeout: 15000 });
  assert.equal(await page.locator('[data-act="obNext"]').count(), 0);
  await gotoTab(page, "settings");
  assert.match(await page.locator(".content").innerText(), /Dana/);
  await gotoTab(page, "dashboard");
  assert.match(await page.locator(".page-title").first().innerText(), /Welcome back, Dana/);
  assert.deepEqual(errors, []);
});

test("start and finish a workout with set logging and a progression suggestion", async () => {
  await gotoTab(page, "workouts");
  await page.getByRole("button", { name: "Start This Workout" }).click();
  await skipPre(page);
  await page.waitForSelector(".setrow");
  const row = page.locator('.card.ex:not(.ramp) .setrow:has(input[aria-label="Weight"])').first(); // skip timed warm-ups
  const w = row.locator('input[aria-label="Weight"]'), r = row.locator('input[aria-label="Reps"]');
  await w.fill("100"); await w.dispatchEvent("change");
  await r.fill("12"); await r.dispatchEvent("change");
  await page.locator('.card.ex:not(.ramp) .setrow:has(input[aria-label="Weight"])').first().locator('[data-act="rpe"][data-r="8"]').click();
  await page.waitForSelector('.setrow.done:has(input[aria-label="Weight"])');
  await page.screenshot({ path: SHOTS + "05-active-workout-1280.png" });
  await click(page, '[data-act="finishWorkout"]'); await skipPost(page);
  await page.getByText("Session Complete").waitFor();
  await page.screenshot({ path: SHOTS + "06-session-complete-1280.png" });
  await page.getByRole("button", { name: "Done" }).click();
  // Same workout again: the logged exercise now carries a suggestion chip.
  await gotoTab(page, "workouts");
  const start = page.getByRole("button", { name: "Start This Workout" });
  // browse back to the workout we did (first page) if the browser moved on
  for (let i = 0; i < 8 && !(await page.locator(".content").innerText()).includes("1 of"); i++) await click(page, '[data-act="browse"][data-d="-1"]');
  await start.click(); await skipPre(page);
  await page.waitForSelector(".chip.hint", { timeout: 3000 });
  // The logged lift is now prescribed from history (SmartCoach), with this mesocycle week's RIR target.
  const card = page.locator('section.ex:not(.ramp):has(input[aria-label="Weight"])').first();
  assert.match(await card.locator(".chip.hint").first().innerText(), /Target: \d RIR/);
  const note = await card.locator(".caption.coach").innerText();
  assert.ok(note && !/First time|5-rep max/.test(note), `coach note from history: ${note}`);
  await click(page, '.wk-head .menu summary');
  await click(page, '[data-act="discardWorkout"]');
  const discard = page.locator(".sheet, .alert").getByRole("button", { name: "Discard Workout" });
  if (await discard.isVisible().catch(() => false)) await discard.click();
  assert.deepEqual(errors, []);
});

test("Equipment tab: untick gear → program rebuilt without it; Find substitute swaps a lift in a workout", async () => {
  await gotoTab(page, "equipment");
  for (const g of ["barbell", "machine", "cable"]) await page.uncheck(`input[data-change="gearToggle"][value="${g}"]`);
  await page.locator('.weights [data-g="dumbbell"].on').first().waitFor();
  assert.equal(await page.locator('.weights [data-g="dumbbell"][data-w="100"]').getAttribute("aria-pressed"), "true", "dumbbells pre-ticked up to 100");
  assert.equal(await page.locator('.weights [data-g="dumbbell"][data-w="105"]').getAttribute("aria-pressed"), "false");
  await page.locator('.weights [data-g="dumbbell"][data-w="50"]').click();
  await page.check('input[data-change="gearToggle"][value="rower"]');
  await page.check('input[data-change="gearToggle"][value="plyoBox"]');
  await page.locator('.weights [data-g="plyoBox"][data-w="24"]').waitFor();
  await page.check('input[data-change="gearToggle"][value="jumpRope"]');
  await page.locator('.weights [data-g="jumpRope"][data-w="Speed"]').click();
  await page.locator('[data-act="skillToggle"][data-id="pushUp"]').click();
  await page.screenshot({ path: SHOTS + "46-equipment-options-1280.png", fullPage: true });
  await click(page, '[data-act="gearSave"]');
  await page.getByText("Equipment saved").waitFor();
  const saved = await page.evaluate(async () => (await import("./core.mjs")).T().programming);
  assert.ok(saved.gear.includes("rower") && !saved.weights.dumbbell.includes(50) && saved.weights.dumbbell.includes(45));
  assert.ok(saved.skillsAnswered && saved.skills.includes("pushUp") && saved.weights.plyoBox.includes(24));
  assert.ok(await page.evaluate(async () => (await import("./core.mjs")).T().customProgram.days.some(d => d.items.some(i => i.skill))), "skill block in the program");
  await page.screenshot({ path: SHOTS + "40-equipment-1280.png" });
  const used = await page.evaluate(async () => { const { T } = await import("./core.mjs"); const SP = await import("./smart-planner.mjs");
    return T().customProgram.days.flatMap(d => d.items.filter(i => i.kind === "lift").map(i => SP.CATALOG.find(m => m.name === i.name).gear)); });
  for (const g of used) assert.ok(g.some(x => ["dumbbell", "kettlebell", "pullupBar", "band", "bodyweight"].includes(x)), JSON.stringify(g));
  await gotoTab(page, "programs");
  const chip = page.locator(".day .ichip:not(.on)").first();
  await chip.waitFor();
  const impl = (await chip.innerText()).trim();
  await chip.click();
  await page.locator(".day li b", { hasText: new RegExp("^" + impl + " ") }).first().waitFor();
  await page.locator(".day .impl-chips").first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: SHOTS + "43-program-implements-1280.png" });
  await gotoTab(page, "workouts");
  await page.getByRole("button", { name: "Start This Workout" }).click();
  await skipPre(page);
  const card = page.locator(".card.ex:not(.ramp):has(.sub-btn)").filter({ has: page.locator('input[aria-label="Weight"]') }).first();
  const before = (await card.locator("b").first().innerText()).trim();
  await card.locator(".sub-btn").click();
  await page.locator(".sheet").getByText("Equipment taken?").waitFor();
  await page.screenshot({ path: SHOTS + "41-find-substitute-1280.png" });
  const pick = page.locator('.sheet [data-act="swapActivePick"]').first();
  const name = (await pick.innerText()).trim();
  await pick.click();
  await page.locator(".card.ex b", { hasText: name }).first().waitFor();
  assert.notEqual(name, before);
  // Safety gear: open the quick pick bar, add a belt, it shows as a chip on the exercise.
  const sCard = page.locator(".card.ex:has(.safety)").first();
  await sCard.locator(".schip.add").click();
  await sCard.locator('.safety-pick [data-id="belt"]').click();
  await sCard.locator('.safety-bar .schip.on[data-id="belt"]').waitFor();
  await page.screenshot({ path: SHOTS + "44-safety-gear-1280.png" });
  assert.deepEqual(await page.evaluate(async () => (await import("./core.mjs")).T().active.exercises.find(e => e.safety?.length).safety), ["belt"]);
  // Quick implement swap: tap another implement chip, the name follows ("Dumbbell X" → "Kettlebell X").
  const chipCard = page.locator(".card.ex:has(.impl-chips)").first();
  if (await chipCard.count()) {
    const off = chipCard.locator(".ichip:not(.on)").first(), label = (await off.innerText()).trim();
    await off.click();
    await page.locator(".card.ex b", { hasText: new RegExp("^" + label + " ") }).first().waitFor();
    await page.screenshot({ path: SHOTS + "42-implement-chips-1280.png" });
  }
  // Close asks how to end the workout: keep it for later brings the banner, Resume brings it back. Finish with nothing ticked offers
  // to end it, and End clears "Workout in progress" (7.43.0: before that Close and Finish only hid it, so it could never be stopped).
  await click(page, '[data-act="closeWorkout"]');
  await page.locator(".alert.end-workout").getByText("End this workout?").waitFor();
  await click(page, '.alert.end-workout [data-act="endWorkoutKeep"]');
  await page.locator(".banner").getByText("Workout in progress").waitFor();
  await click(page, '.banner [data-act="resumeWorkout"]');
  await page.waitForSelector(".wk-head");
  await page.evaluate(async () => { const c = await import("./core.mjs"); c.T().active.exercises.forEach(e => e.sets.forEach(s => { s.completed = false; })); c.render(); });
  const savedBefore = await page.evaluate(async () => (await import("./core.mjs")).T().sessions.length);
  await click(page, '[data-act="finishWorkout"]');
  await page.locator('.alert.end-workout [data-act="endWorkoutDiscard"]').getByText("End workout").waitFor();
  await click(page, '.alert.end-workout [data-act="endWorkoutDiscard"]');
  assert.equal(await page.evaluate(async () => (await import("./core.mjs")).T().active), null, "End stops the workout");
  assert.equal(await page.locator(".banner", { hasText: "Workout in progress" }).count(), 0, "ended: no banner left");
  assert.equal(await page.evaluate(async () => (await import("./core.mjs")).T().sessions.length), savedBefore, "saved workouts untouched");
  await page.evaluate(async () => { const c = await import("./core.mjs"); c.T().active = null; c.persist(); c.render(); });
  assert.deepEqual(errors, []);
});

test("learning: skip a planned lift, do a basically-same one instead → the program swaps it (engine-approved)", async () => {
  await gotoTab(page, "workouts");
  await page.getByRole("button", { name: "Start This Workout" }).click();
  await skipPre(page);
  await page.waitForSelector(".card.ex");
  const r = await page.evaluate(async () => {
    const c = await import("./core.mjs"), PM = await import("./program-model.mjs"), t = c.T(), a = t.active;
    const ei = a.exercises.findIndex(e => e.planned && e.baseName && t.customProgram && PM.findLift(t.customProgram, e.baseName, a.dayIndex) && PM.swapOptions(t.customProgram, ...PM.findLift(t.customProgram, e.baseName, a.dayIndex)).length);
    if (ei < 0) return null;
    const e = a.exercises[ei], to = PM.swapOptions(t.customProgram, ...PM.findLift(t.customProgram, e.baseName, a.dayIndex))[0];
    for (const x of a.exercises) x.sets.forEach(s => { s.completed = false; });
    const add = c.makeExercise({ name: to, sets: 3, repMin: 8, repMax: 10 });
    add.sets = [1, 2, 3].map(() => ({ reps: 8, weight: 50, completed: true, completedAt: Date.now() }));
    a.exercises.push(add); c.persist(); c.render();
    return { from: e.baseName, to };
  });
  assert.ok(r, "a swappable planned lift exists");
  await click(page, '[data-act="finishWorkout"]'); await skipPost(page);
  await page.getByText("Session Complete").waitFor();
  await page.locator(".learned").getByText(`now replaces ${r.from}`).waitFor();
  await page.screenshot({ path: SHOTS + "45-learned-1280.png" });
  await page.getByRole("button", { name: "Done" }).click();
  await page.evaluate(async () => (await import("./core.mjs")).closeSheet()); // a level-up popup may follow
  await gotoTab(page, "programs");
  await page.getByText("What your program learned").waitFor();
  assert.ok(await page.evaluate(async n => (await import("./core.mjs")).T().customProgram.days.some(d => d.items.some(i => i.name === n)), r.to));
  assert.deepEqual(errors, []);
});

test("tap a player to see their full progress; profile picture from any emoji or an uploaded photo; achievement rewards", async () => {
  await gotoTab(page, "community");
  await page.locator(".content").getByRole("button", { name: "Leaderboard" }).first().click();
  await page.locator('.content [data-act="viewPlayer"]').first().click();
  await page.locator(".sheet").getByText("Lifetime quests").waitFor();
  await page.locator(".sheet").getByText("Recent workouts").waitFor();
  await page.screenshot({ path: SHOTS + "47-player-profile-1280.png" });
  await click(page, '.sheet [data-act="closeSheet"]');
  const id = await page.evaluate(async () => (await import("./core.mjs")).cur().id);
  await page.evaluate(async id => (await import("./core.mjs")).actions.editPlayer({ dataset: { id } }), id);
  await page.fill('input[name="pemoji"]', "🦖");
  await page.locator('input[name="pemoji"]').dispatchEvent("input");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAf0lEQVR4nNXOQREAIAzAsFJJ8y8AWYjgsWsU5NwZyiRO4iRO4iRO4iRO4iRO4iRO4iRO4iRO4iRO4iRO4iRO4iRO4iRO4iRO4iRO4iRO4iRO4iRO4iRO4iRO4iRO4iRO4iRO4iRO4iRO4iRO4iRO4iRO4iRO4iRO4iRO4twO/HrNegGsoDR7IgAAAABJRU5ErkJggg==", "base64");
  await page.setInputFiles('input[data-change="pedPhoto"]', { name: "me.png", mimeType: "image/png", buffer: png });
  await page.waitForTimeout(500); const toast = await page.locator(".toast, .note").allInnerTexts().catch(() => []);
  await page.locator(".sheet .badge-img").first().waitFor({ timeout: 5000 }).catch(e => { throw Error("no photo; toast: " + toast.join("|")); });
  await click(page, '.sheet [data-act="savePlayer"]');
  const av = await page.evaluate(async () => { const p = (await import("./core.mjs")).cur(); return { img: (p.avatarImg || "").slice(0, 23), kb: (p.avatarImg || "").length * 0.75 / 1024 }; });
  assert.equal(av.img, "data:image/jpeg;base64,"); assert.ok(av.kb < 50, `photo ${av.kb.toFixed(1)} KB`);
  await gotoTab(page, "achievements");
  await page.locator(".ach-reward").first().waitFor();
  assert.match(await page.locator(".ach-reward").first().innerText(), /XP · title .* · badge/);
  assert.deepEqual(errors, []);
});

test("dashboard Your Training card, edit a past workout, avatar creator", async () => {
  await gotoTab(page, "dashboard");
  await page.locator(".content").getByText("Latest Achievement").waitFor();
  await page.locator(".content").getByText("First Blood").first().waitFor();
  for (const gone of ["Your Program", "Current Microcycle", "This Week", "Your Training"]) assert.equal(await page.locator(".content h3", { hasText: gone }).count(), 0, gone);
  await gotoTab(page, "quests"); await page.getByText("Lifetime Quests").waitFor(); await page.getByText("Iron Mover").waitFor();
  await page.screenshot({ path: SHOTS + "50-quests-1280.png", fullPage: true });
  await gotoTab(page, "achievements"); await page.locator(".ach.on").first().waitFor();
  await page.screenshot({ path: SHOTS + "51-achievements-1280.png" });
  await gotoTab(page, "dashboard");
  await click(page, ".session-row");
  await click(page, '[data-act="editSession"]');
  await page.getByRole("heading", { name: "Edit Workout" }).waitFor();
  await page.fill('input[name="edName"]', "Edited session");
  await click(page, '[data-act="edSave"]');
  await page.locator(".content").getByText("Edited session").first().waitFor();
  await page.evaluate(async () => (await import("./core.mjs")).actions.openAccount());
  await click(page, '[data-act="avatarStart"]');
  for (const v of ["Tall", "Athletic", "Flat"]) { await click(page, `[data-act="avatarPick"][data-v="${v}"]`); await click(page, '[data-act="avatarNext"]'); }
  await page.getByText("Meet Your Avatar!").waitFor();
  await click(page, '[data-act="avatarSave"]');
  await page.waitForSelector(".sheet svg.blob");
  await page.screenshot({ path: SHOTS + "07-avatar-1280.png" });
  await click(page, '[data-act="closeSheet"]');
  assert.deepEqual(errors, []);
});

// ---------- Programming: priorities / age / injuries change the program; combiner; mesocycle ----------
const progPrint = page => page.evaluate(async () => { const t = (await import("./core.mjs")).T(), p = t.customProgram;
  return { name: t.programName, loading: p.meso.loadingWeeks, minRir: p.meso.endRir, phases: (t.mesoPhases || []).map(x => x.name + x.weeks),
    lifts: p.days.flatMap(d => d.items.filter(i => i.kind === "lift").map(i => `${d.label}|${i.name}|${i.sets}|${i.reps}`)) }; });
async function rebuildFromProfile(page, tweak) {
  await gotoTab(page, "programs");
  await click(page, '.content [data-act="pfEdit"]');
  await page.locator(".sheet").getByRole("heading", { name: "Build Your Program" }).waitFor();
  await tweak();
  await noOverflow(page, "Build Your Program sheet");
  if (!rebuildFromProfile.shot) { rebuildFromProfile.shot = 1;
    await click(page, '.sheet [data-act="pfMode"][data-v="rolling"]');
    await page.locator('.rebuild-choice').scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(SHOTS, "13-rebuild-rolling-choice-390.png") });
    await click(page, '.sheet [data-act="pfMode"][data-v="weekly"]'); }
  await click(page, '[data-act="pfRebuild"]');
  await page.waitForSelector(".sheet", { state: "detached" });
}

test("program differs for injuries and age (Program → Build Your Program → Rebuild)", async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  const base = await progPrint(page); // onboarding: 1. Get stronger, 2. Build muscle, age 34, Knee
  assert.ok(base.lifts.length > 0);
  assert.equal(await page.locator(".rank-list").count(), 0, "the 'What matters most' ranking is gone");
  await rebuildFromProfile(page, () => click(page, '.sheet [data-act="pfInjury"][data-v="Shoulder"]')); // add a shoulder injury
  const reordered = await progPrint(page);
  assert.notDeepEqual(reordered.lifts, base.lifts, "injuries change the program");
  await rebuildFromProfile(page, () => page.fill('.sheet input[name="age"]', "65").then(() => page.dispatchEvent('.sheet input[name="age"]', "change")));
  const older = await progPrint(page);
  assert.ok(older.loading <= 3, `55+ caps loading weeks at 3 (got ${older.loading})`);
  assert.ok(older.minRir >= 2, `55+ never closer than 2 RIR (got ${older.minRir})`);
  assert.notDeepEqual(older.lifts, reordered.lifts, "age changes the program");
  await rebuildFromProfile(page, async () => { await page.fill('.sheet input[name="age"]', "34"); await page.dispatchEvent('.sheet input[name="age"]', "change"); await click(page, '.sheet [data-act="pfInjury"][data-v="Knee"]'); });
  const kneeFree = await progPrint(page);
  assert.notDeepEqual(kneeFree.lifts, older.lifts, "age and the knee flag change the program");
  assert.ok(!reordered.lifts.some(l => /Overhead Press|Behind.the.Neck|Upright Row/i.test(l)), "shoulder-flagged lifts removed: " + reordered.lifts.join("; "));
  await page.screenshot({ path: SHOTS + "08-program-rebuilt-390.png", fullPage: true });
  assert.deepEqual(errors, []);
});

test("ticking Elbow under Injuries keeps every press, row, pull-up and curl out of the program, then unticking brings them back (390, touch)", async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  const elbowMoves = () => page.evaluate(async () => { const t = (await import("./core.mjs")).T(), PG = await import("./program-generator.mjs");
    return [...new Set(t.customProgram.days.flatMap(d => d.items.map(i => i.name)).filter(n => PG.injuryFlags(n).includes("Elbow")))]; });
  await rebuildFromProfile(page, () => click(page, '.sheet [data-act="pfInjury"][data-v="Elbow"]'));
  assert.deepEqual(await elbowMoves(), [], "nothing that loads the elbow is left, in lifts, warm-ups, power work or Tabata");
  assert.ok((await progPrint(page)).lifts.length >= 8, "the program still has plenty of lifts");
  await gotoTab(page, "programs");
  assert.match(await page.locator(".content").innerText(), /Elbow: nothing in the program loads those areas \(left out:/, "the Program page says what the elbow kept out");
  await page.screenshot({ path: SHOTS + "63-elbow-program-390.png", fullPage: true });
  await rebuildFromProfile(page, () => click(page, '.sheet [data-act="pfInjury"][data-v="Elbow"]')); // untick
  assert.ok((await elbowMoves()).length > 0, "without the injury the pressing and pulling come back");
  assert.deepEqual(errors, []);
});

test("Build Your Program: days on / days off and a max daily time, honoured on the Program page", async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoTab(page, "programs");
  await click(page, '.content [data-act="pfEdit"]');
  await page.locator(".sheet").getByText("How do you want to schedule training?").waitFor();
  await click(page, '.sheet [data-act="pfMode"][data-v="rolling"]');
  await page.selectOption('.sheet select[name="daysOn"]', "2"); await page.selectOption('.sheet select[name="daysOff"]', "1");
  await page.fill('.sheet input[name="dailyMinutes"]', "60"); await page.dispatchEvent('.sheet input[name="dailyMinutes"]', "change");
  assert.equal(await page.locator('.sheet select[name="daysPerWeek"]').count(), 0, "rolling mode hides days per week");
  await page.locator('.sheet .sched').scrollIntoViewIfNeeded();
  await page.screenshot({ path: SHOTS + "14-schedule-days-on-off-390.png" });
  await click(page, '[data-act="pfRebuild"][data-meso="continue"]');
  await page.waitForSelector(".sheet", { state: "detached" });
  assert.match(await page.locator(".prog-head small").first().innerText(), /2 on \/ 1 off.*max 60 min a day/);
  const totals = await page.locator(".content .card.day small").allInnerTexts();
  assert.ok(totals.length >= 2, "day cards");
  for (const t of totals) for (const m of t.matchAll(/(\d+) min/g)) assert.ok(Number(m[1]) <= 60, `day over the limit: ${t}`);
  assert.deepEqual(await page.evaluate(async () => (await import("./core.mjs")).T().customProgram.days.filter(d => !d.session).map(d => d.weekday)), ["Day 1", "Day 2"]);
  await page.screenshot({ path: SHOTS + "15-program-days-on-off-390.png", fullPage: true });
  assert.deepEqual(errors, []);
});

test("Program page: week-by-week mesocycle, engine-approved swap, repeat a week; survives reload", async () => {
  for (const [w, h] of [[390, 844], [1280, 860]]) {
    await page.setViewportSize({ width: w, height: h });
    await gotoTab(page, "programs");
    await page.waitForSelector("#meso");
    await noOverflow(page, `program@${w}`); await noOffline(page, `program@${w}`);
    const weeks = await page.locator(".meso-table thead th").count() - 1;
    const total = await page.evaluate(async () => (await import("./core.mjs")).T().customProgram.meso.weeks.length);
    assert.equal(weeks, total, "one column per mesocycle week");
    await page.screenshot({ path: `${SHOTS}10-program-meso-${w}.png`, fullPage: true });
  }
  const before = await progPrint(page);
  await click(page, '.content [data-act="swapOpen"]');
  await page.locator(".sheet").getByText("Same movement, equipment you have").waitFor();
  const pick = await page.locator('.sheet [data-act="swapPick"]').first().getAttribute("data-name");
  await click(page, '.sheet [data-act="swapPick"]');
  const swapped = await progPrint(page);
  assert.ok(swapped.lifts.some(l => l.includes(`|${pick}|`)), `swapped in ${pick}`);
  assert.notDeepEqual(swapped.lifts, before.lifts);
  const startDay = await page.evaluate(async () => (await import("./core.mjs")).T().cycleStartDay);
  await click(page, '[data-act="pushBackWeek"]');
  assert.equal(await page.evaluate(async () => (await import("./core.mjs")).T().cycleStartDay), startDay + 7 * 864e5);
  await page.reload(); await page.waitForSelector(".shell", { timeout: 15000 });
  assert.deepEqual(await progPrint(page), swapped, "program survives reload");
  assert.deepEqual(errors, []);
});

test("onboarding → Program → Build Your Program has no ranking question → Rebuild → the program changes (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const P = await newPage(ctx), pg = P.page;
  await pg.goto(BASE);
  await pg.getByRole("button", { name: "Continue on this device without signing in" }).click({ timeout: 15000 });
  await click(pg, '[data-act="editPlayer"]');
  await pg.fill('.sheet input[name="pname"]', "Tess");
  await click(pg, '.sheet [data-act="savePlayer"]');
  await onboard(pg, "Tess");
  await gotoTab(pg, "programs");
  await pg.waitForSelector("#meso");
  const before = await progPrint(pg);
  await click(pg, '.content [data-act="pfEdit"]');
  await pg.locator(".sheet").getByRole("heading", { name: "Build Your Program" }).waitFor();
  assert.equal(await pg.locator(".sheet .rank-list, .sheet [data-rank-handle]").count(), 0, "no 'What matters most' ranking in Build Your Program");
  assert.ok(!/What matters most/.test(await pg.locator(".sheet").innerText()));
  await click(pg, '.sheet [data-act="pfInjury"][data-v="Shoulder"]');
  await pg.screenshot({ path: SHOTS + "11-build-your-program-390.png" });
  await noOverflow(pg, "builder@390");
  await click(pg, '[data-act="pfRebuild"]');
  await pg.waitForSelector(".sheet", { state: "detached" });
  const after = await progPrint(pg);
  assert.notDeepEqual(after.lifts, before.lifts, "a new injury → a new program");
  const txt = await pg.locator(".content").innerText();
  for (const f of FORBIDDEN) assert.ok(!txt.includes(f), `Program tab shows "${f}"`);
  await pg.screenshot({ path: SHOTS + "12-program-after-rebuild-390.png", fullPage: true });
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

test("goal banners: preferences the goal overrode and injuries that block it; step down brings your settings back (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const P = await newPage(ctx), pg = P.page;
  await pg.goto(BASE);
  await pg.getByRole("button", { name: "Continue on this device without signing in" }).click({ timeout: 15000 });
  await click(pg, '[data-act="editPlayer"]');
  await pg.fill('.sheet input[name="pname"]', "Rae");
  await click(pg, '.sheet [data-act="savePlayer"]');
  await onboard(pg, "Rae");
  await pg.evaluate(async () => {
    const core = await import("./core.mjs"), PM = await import("./program-model.mjs"), GL = await import("./goals.mjs"), t = core.T();
    const base = { ...PM.answersFor(t, {}).answers, daysPerWeek: 3, weekdays: [], injuries: ["Knee"] };
    PM.buildFromAnswers(t, GL.applyGoalToAnswers(base, { id: "marathon", level: "intermediate", goalTimeSecs: 12600 }));
    core.persist(); core.render();
  });
  await gotoTab(pg, "programs");
  await pg.locator(".goal-override").waitFor();
  assert.match(await pg.locator(".goal-override").innerText(), /Your goal overrode a setting[\s\S]*Training days: 3 → 4/);
  assert.match(await pg.locator(".goal-limits").innerText(), /Your injuries are preventing proper programming for Marathon[\s\S]*Knee injury keeps out: Back squat/);
  await noOverflow(pg, "goal banners@390");
  await pg.screenshot({ path: SHOTS + "13-goal-banners-390.png" });
  await click(pg, '.goal-override [data-act="goalStepDown"]');
  await pg.waitForFunction(() => !document.querySelector(".goal-override"));
  const st = await pg.evaluate(() => { const s = JSON.parse(localStorage.getItem("endgamefitness.mac-port.v1")), t = s.training[s.currentPlayerId]; return { level: t.programming.pursuitGoal.level, days: t.programming.daysPerWeek, tab: document.querySelector(".sidebar nav .on, .tabbar button.on")?.dataset?.tab || null }; });
  assert.equal(st.level, "beginner");
  assert.equal(st.days, 3, "the player's own 3 days were never changed");
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

test("a program saved before this release is rebuilt on launch: the goal's banners and new sessions appear without a manual rebuild (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const P = await newPage(ctx), pg = P.page;
  await pg.goto(BASE);
  await pg.getByRole("button", { name: "Continue on this device without signing in" }).click({ timeout: 15000 });
  await click(pg, '[data-act="editPlayer"]');
  await pg.fill('.sheet input[name="pname"]', "Ola");
  await click(pg, '.sheet [data-act="savePlayer"]');
  await onboard(pg, "Ola");
  await pg.evaluate(async () => {
    const core = await import("./core.mjs"), PM = await import("./program-model.mjs"), GL = await import("./goals.mjs"), t = core.T();
    const base = { ...PM.answersFor(t, {}).answers, daysPerWeek: 3, weekdays: [], injuries: ["Wrist"], equipment: "Full Gym" };
    PM.buildFromAnswers(t, GL.applyGoalToAnswers(base, { id: "crossfit", level: "advanced" }));
    // make it look like a program saved by an older release
    delete t.customProgram.overrides; delete t.customProgram.limits; t.programModel = PM.MODEL_VERSION - 1;
    core.persist();
  });
  await pg.reload(); await pg.waitForSelector(".shell", { timeout: 15000 });
  await gotoTab(pg, "programs");
  await pg.locator(".goal-override").waitFor();
  assert.match(await pg.locator(".goal-override").innerText(), /Training days: 3 → 5/);
  assert.match(await pg.locator(".goal-limits").innerText(), /Wrist injury keeps out: Clean and Jerk/);
  const text = await pg.locator(".content").innerText();
  assert.match(text, /Metcon:/, "CrossFit gets metcon sessions");
  assert.match(text, /Skill: /, "and gymnastics practice");
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

test("every screen renders at 1280/390/360 with no errors, no overflow, labels in Mac order", async () => {
  for (const [w, h] of SIZES) {
    await page.setViewportSize({ width: w, height: h });
    if (sidebarSize(w, h)) {
      const labels = await page.locator(".sidebar nav [data-act=tab]").allInnerTexts();
      assert.deepEqual(labels.map(s => s.replace(/^[^\p{L}\d]+/u, "").trim()), TABS.map(t => t[1]));
      assert.equal(await page.locator(".sidebar nav [data-tab=goals].sub").count(), 1, "Goals is shown as a sub-item right under Program (the label order above checks the position)");
      assert.equal(await page.locator(".sidebar nav [data-tab=equipment] svg.ico-barbell").count(), 1, "Equipment shows a barbell");
      assert.ok(!(await page.locator(".tabbar").isVisible()) && !(await page.locator(".subtabs").count() && await page.locator(".subtabs").isVisible()), `no phone bars @${w}x${h}`);
    } else {
      assert.ok(!(await page.locator(".sidebar").isVisible()), `no sidebar @${w}x${h}`);
      const labels = await page.locator(".tabbar button").allInnerTexts();
      assert.deepEqual(labels.map(s => s.split("\n").pop().trim()), ["Home", "Train", "Progress", "Community", "Settings"]);
      const bar = await page.locator(".tabbar").boundingBox();
      assert.ok(Math.abs(bar.y + bar.height - h) <= 1, `tab bar pinned to the bottom @${w}x${h}`);
      for (const b of await page.locator(".tabbar button").all()) { const bb = await b.boundingBox(); assert.ok(bb.width >= 44 && bb.height >= 44, `tab ≥44pt @${w}`); }
    }
    for (const [id] of TABS) {
      await gotoTab(page, id);
      await page.waitForTimeout(80);
      if (!sidebarSize(w, h)) {
        assert.equal(await page.locator(".tabbar button.on").getAttribute("data-group"), PHONE_GROUPS[id], `${id}: its bottom tab is lit @${w}`);
        const strip = page.locator(".subtabs");
        if (Object.values(PHONE_GROUPS).filter(g => g === PHONE_GROUPS[id]).length > 1) {
          assert.equal(await strip.locator("button.on").getAttribute("data-tab"), id, `${id}: sub-tab lit @${w}`);
          const sb = await strip.boundingBox(); assert.ok(sb.x >= 0 && sb.x + sb.width <= w + 1, `${id}: sub-tabs fit @${w}`);
        } else assert.equal(await strip.count(), 0, `${id}: no sub-tabs @${w}`);
      }
      if (TITLES[id] && !(id === "workouts" && await page.locator(".wk-head").count())) assert.match((await page.locator(".content .page-title").first().innerText()).trim(), TITLES[id], `${id} title`);
      await noOverflow(page, `${id}@${w}`); await noOffline(page, `${id}@${w}`);
      await page.screenshot({ path: `${SHOTS}tab-${id}-${w}.png`, fullPage: false });
      if (id === "community") {
        const secs = await page.locator(".content .secbar button, .content [data-act=communitySection], .content [data-act=section]").allInnerTexts();
        if (secs.length) assert.deepEqual(secs.map(s => s.replace(/^\S+\s*/u, "").trim()), COMMUNITY);
        for (const s of COMMUNITY) {
          await page.locator(".content").getByRole("button", { name: s, exact: false }).first().click();
          await page.waitForTimeout(40);
          await noOverflow(page, `community/${s}@${w}`);
          if (w === 390) await page.screenshot({ path: `${SHOTS}community-${s.replace(/\s/g, "-").toLowerCase()}-390.png` });
        }
      }
    }
  }
  assert.deepEqual(errors, []);
});

test("offline Gym Party on one device", async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoTab(page, "community");
  await page.locator(".content").getByRole("button", { name: "Gym Party" }).first().click();
  await click(page, '[data-act="partyLocal"]');
  await click(page, '[data-act="partySummon"]');
  await click(page, '[data-act="partyLog"]');
  const txt = await page.locator(".content").innerText();
  assert.match(txt, /1,080/); // 135 lb × 8 reps
  await click(page, '[data-act="partyLeave"]');
  assert.deepEqual(errors, []);
});

// ---------- Gym Party across two browser contexts (mocked API, real party.mjs) ----------
function partyDB() {
  const raw = new DatabaseSync(":memory:");
  raw.exec("PRAGMA foreign_keys=ON; CREATE TABLE ef_accounts(id TEXT PRIMARY KEY, display_name TEXT); INSERT INTO ef_accounts VALUES('uA','Avery'),('uB','Blake');");
  raw.exec(readFileSync(new URL("../../../../Server/migrations/0006_gym_party.sql", import.meta.url), "utf8"));
  const prepare = sql => ({ bind: (...a) => ({
    first: async () => raw.prepare(sql).get(...a) || null,
    all: async () => ({ results: raw.prepare(sql).all(...a) }),
    run: async () => ({ meta: { changes: Number(raw.prepare(sql).run(...a).changes) } }) }) });
  return { prepare, async batch(list) { raw.exec("BEGIN"); try { for (const s of list) await s.run(); raw.exec("COMMIT"); } catch (e) { raw.exec("ROLLBACK"); throw e; } } };
}
async function mockAPI(ctx, db, user) {
  await ctx.route("**/api/endgame/**", async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname.replace(/^\/api\/endgame\//, "");
    const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (path === "me") return json({ user: { id: user.id, membership_user_id: "m" + user.id, display_name: user.display_name } });
    // Like the real Worker: an account without a save answers { state: null, revision: 0 } (a 404/500 now means "couldn't load").
    if (path === "state") { db.saves ||= {}; const sv = db.saves[user.id] ||= { state: null, revision: 0 };
      if (req.method() === "GET") return json(sv);
      const b = JSON.parse(req.postData() || "{}"); if (b.revision !== sv.revision) return json({ error: "conflict" }, 409);
      Object.assign(sv, { state: b.state, revision: sv.revision + 1 }); return json({ revision: sv.revision, raidRewards: [] }); }
    if (path.startsWith("party/")) {
      const action = path.split("/")[1];
      const body = req.method() === "GET" ? { code: url.searchParams.get("code"), since: url.searchParams.get("since") } : JSON.parse(req.postData() || "{}");
      try { return json(await partyAction(db, user, action, body, Math.floor(Date.now() / 1000))); }
      catch (e) { return e instanceof PartyError ? json({ error: e.message }, e.status) : json({ error: String(e) }, 500); }
    }
    // Shapes match Server/functions/_lib/social-api.mjs, guilds.mjs and weekly-raids.mjs.
    if (path === "social") return json({ friends: [{ id: "x", name: "Rowan", level: 4, weeklyDays: 3 }], incoming: [], outgoing: [] });
    if (path === "social/profile") return json({ ok: true, bodyweightKg: 81.6, sex: "m" });
    if (path === "social/feed") return json({ events: [{ id: "x:s1", user: "x", name: "Rowan", mine: false, title: "Upper Power", at: Date.now() - 3600000, sets: 12, volumeKg: 2400, prs: [{ exercise: "bsquat", e1rm: 140 }], kudos: { "🔥": 1 }, myKudos: null }] });
    if (path === "social/kudos") return json({ ok: true });
    if (path === "social/leaderboard") return json({ scope: url.searchParams.get("scope"), metric: url.searchParams.get("metric"), week: 0, entries: [{ id: user.id, name: user.display_name, me: true, rank: 1, value: 2.5, scores: { normalized: true, prs: 1 } }, { id: "x", name: "Rowan", me: false, rank: 2, value: 1.25, scores: { normalized: true } }] });
    if (path === "social/challenges") return json({ challenges: [{ id: "ch1", metric: "relVolume", week: 0, status: "active", incoming: false, rival: { id: "x", name: "Rowan" }, myScore: 42.5, theirScore: 30.0, outcome: null, rewardXp: 0, endsAt: Math.floor(Date.now() / 1000) + 86400 }] });
    if (path === "social/challenges/respond") return json({ ok: true });
    if (path === "social/achievements") return json({ achievements: [{ id: "first-blood", name: "First Blood", desc: "Finish your first workout.", xp: 50, goal: 1, progress: 1, unlocked: true }], quests: [{ id: "q-spotter@1", name: "Spotter", desc: "Give 5 kudos this week.", xp: 50, goal: 5, progress: 2, done: false }] });
    if (path === "guild/status") return json({ guild: { id: "g1", name: "Iron Owls", motto: "Lift", emblem: "🦉", invite_code: "ABCDEF0123456789", role: "owner", members: [{ name: user.display_name, role: "owner" }] } });
    if (path === "raid/status") return json({ boss: "Not a real boss", group: "Guild", hp: 10000, damage: 2500, rewards: [] });
    if (path === "raid/contributors") return json({ week: 0, raid: null, contributors: [{ id: user.id, name: user.display_name, damage: 2500, hits: 3, me: true, share: 100 }] });
    return json({ error: "Not mocked" }, 404);
  });
}

test("Gym Party: create in one context, join by code in another, shared progress", async () => {
  const db = partyDB();
  const ctxA = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const ctxB = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  await mockAPI(ctxA, db, { id: "uA", display_name: "Avery" });
  await mockAPI(ctxB, db, { id: "uB", display_name: "Blake" });
  const A = await newPage(ctxA), B = await newPage(ctxB);
  for (const [P, n] of [[A, "Avery"], [B, "Blake"]]) { await P.page.goto(BASE); await onboard(P.page, n); await P.page.waitForSelector(".shell"); }
  await gotoTab(A.page, "community"); await A.page.locator(".content").getByRole("button", { name: "Gym Party" }).first().click();
  await click(A.page, '[data-act="partyStart"]');
  await A.page.waitForSelector(".joincode .code");
  const code = (await A.page.locator(".joincode .code").innerText()).trim();
  assert.match(code, /^[A-Z2-9]{6}$/);

  await gotoTab(B.page, "community"); await B.page.locator(".content").getByRole("button", { name: "Gym Party" }).first().click();
  await B.page.fill('input[name="partyCode"]', code.toLowerCase());
  await click(B.page, '[data-act="partyJoin"]');
  await B.page.waitForSelector(".joincode .code");
  await B.page.getByText("Avery").first().waitFor();
  await A.page.locator(".content").getByText("Blake").first().waitFor({ timeout: 6000 }); // via polling
  await click(B.page, '[data-act="partySummon"]');
  await click(B.page, '[data-act="partyLog"]'); // 135 × 8 = 1,080
  await A.page.waitForFunction(() => /14,920 \/ 16,000 HP/.test(document.querySelector(".content").innerText), null, { timeout: 6000 });
  await click(A.page, '[data-act="partyLog"]');
  await B.page.waitForFunction(() => /13,840 \/ 16,000 HP/.test(document.querySelector(".content").innerText), null, { timeout: 6000 });
  await A.page.screenshot({ path: SHOTS + "party-A-390.png" });
  await B.page.screenshot({ path: SHOTS + "party-B-1280.png" });
  for (const P of [A, B]) { await noOffline(P.page, "party"); await noOverflow(P.page, "party"); }
  const status = await A.page.evaluate(async () => (await import("./core.mjs")).statusText());
  assert.match(status, /^Signed in as Avery( · answers saved to your account)?$/); // the mock keeps an account save like the Worker
  assert.deepEqual([...A.errors, ...B.errors], []);
  await ctxA.close(); await ctxB.close();
});

test("Gym Party QR encodes Google sign-in → ?party=CODE, and opening that return URL auto-joins", async () => {
  const db = partyDB();
  const ctxA = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await mockAPI(ctxA, db, { id: "uA", display_name: "Avery" });
  await mockAPI(ctxB, db, { id: "uB", display_name: "Blake" });
  const external = []; // the QR must draw with no third-party fetch (vendored qrcode.mjs)
  for (const c of [ctxA, ctxB]) await c.route(u => !/^(127\.0\.0\.1|localhost)$/.test(u.hostname), r => { external.push(r.request().url()); return r.abort(); });
  const A = await newPage(ctxA), B = await newPage(ctxB);
  await A.page.goto(BASE); await onboard(A.page, "Avery"); await A.page.waitForSelector(".shell");
  await gotoTab(A.page, "community"); await A.page.locator(".content").getByRole("button", { name: "Gym Party" }).first().click();
  await click(A.page, '[data-act="partyStart"]');
  await A.page.waitForSelector(".joincode .qr svg");
  const code = (await A.page.locator(".joincode .code").innerText()).trim();
  const qr = await A.page.locator(".joincode .qr").getAttribute("data-qr");
  assert.equal(qr, `https://batesai.org/api/auth/oauth/google?return_to=${encodeURIComponent("/endgamefitness/?party=" + code)}`);
  await B.page.goto(BASE + `?party=${code}&signed_in=1`); await onboard(B.page, "Blake");
  await B.page.waitForSelector(".joincode .code");
  assert.equal((await B.page.locator(".joincode .code").innerText()).trim(), code);
  assert.ok(!B.page.url().includes("party="), "party param stripped: " + B.page.url());
  assert.ok(await A.page.locator(".joincode .qr svg rect, .joincode .qr svg path").count() > 0, "QR drawn");
  assert.deepEqual(external, [], "no external requests");
  await A.page.locator(".content").getByText("Blake").first().waitFor({ timeout: 6000 });
  assert.deepEqual([...A.errors, ...B.errors], []);
  await ctxA.close(); await ctxB.close();
});

test("signed in: Feed, Leaderboard, Guild, Challenges and Quests read the server (mocked shapes) with live workout sync", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await mockAPI(ctx, partyDB(), { id: "uA", display_name: "Avery" });
  const P = await newPage(ctx);
  await P.page.goto(BASE); await onboard(P.page, "Avery"); await P.page.waitForSelector(".shell");
  await gotoTab(P.page, "community");
  await P.page.locator(".content").getByText("Upper Power").waitFor();
  await P.page.locator('.content [data-act="onlineKudos"]').first().click();
  await P.page.locator(".content").getByRole("button", { name: "Leaderboard" }).first().click();
  await P.page.locator(".content").getByText("Rowan").waitFor();
  assert.match(await P.page.locator(".content").innerText(), /2\.5×[\s\S]*Synced automatically/);
  await P.page.locator(".content").getByRole("button", { name: "Challenges" }).first().click();
  await P.page.locator(".content").getByText("vs Rowan").waitFor();
  await P.page.locator(".content").getByRole("button", { name: "Quests" }).first().click();
  await P.page.locator(".content").getByText("Spotter").waitFor();
  await P.page.locator(".content").getByRole("button", { name: "Guild" }).first().click();
  await P.page.locator(".content").getByText("Iron Owls").waitFor();
  await P.page.locator(".content").getByText("2,500").first().waitFor();
  await noOverflow(P.page, "online community");
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

// ---------- Returning users never redo onboarding ----------
const LEGACY_PLAYER = { id: "uL", name: "Logan", goal: "strength", equipment: "gym", days: 4, minutes: 60, unit: "lb", created: 1, sessions: [], active: null,
  plan: null, claimed: [], recovery: 3, assessment: { experience: "intermediate", age: 41, weight: 200, height: 70, bench: 185, squat: 225, deadlift: 275, accepted: true } };

test("legacy local save from the previous web app → no onboarding, review card shown", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  await ctx.addInitScript(p => { if (!localStorage.getItem("endgamefitness.mac-port.v1")) localStorage.setItem("endgamefitness.local.v1", JSON.stringify({ version: 1, selected: p.id, players: [p], rivals: [] })); }, LEGACY_PLAYER);
  const P = await newPage(ctx);
  await P.page.goto(BASE);
  await P.page.waitForSelector(".shell", { timeout: 15000 });
  assert.equal(await P.page.locator('[data-act="obNext"]').count(), 0);
  assert.match(await P.page.locator(".content").innerText(), /Logan[\s\S]*Review your new programming questions/);
  assert.match(await P.page.locator(".sidebar").innerText(), /Saved on this device/);
  assert.ok(await P.page.evaluate(() => !!localStorage.getItem("endgamefitness.local.v1")), "legacy key kept");
  await click(P.page, '[data-act="dismissReview"]');
  assert.equal(await P.page.getByText("Review your new programming questions").count(), 0);
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

test("signed in with a cloud save → no onboarding; answers saved back with revision", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const puts = [];
  await ctx.route("**/api/endgame/**", async route => {
    const req = route.request(), path = new URL(req.url()).pathname.replace(/^\/api\/endgame\//, "");
    const json = (b, s = 200) => route.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(b) });
    if (path === "me") return json({ user: { id: "uL", membership_user_id: "muL", display_name: "Logan Lee" } });
    if (path === "state" && req.method() === "GET") return json({ state: { version: 1, selected: "uL", players: [LEGACY_PLAYER], rivals: [] }, revision: 7 });
    if (path === "state" && req.method() === "PUT") { puts.push(JSON.parse(req.postData())); return json({ revision: 8, raidRewards: [] }); }
    return json({ error: "Not mocked" }, 404);
  });
  const P = await newPage(ctx);
  await P.page.goto(BASE);
  await P.page.waitForSelector(".shell", { timeout: 15000 });
  assert.equal(await P.page.locator('[data-act="obNext"]').count(), 0);
  assert.match(await P.page.locator(".sidebar").innerText(), /Signed in as Logan Lee/);
  await click(P.page, '[data-act="dismissReview"]');
  await P.page.waitForFunction(() => /saved to your account/.test(document.querySelector(".sidebar").innerText), null, { timeout: 6000 });
  const put = puts.at(-1);
  assert.equal(put.revision, 7);
  assert.equal(put.state.players[0].id, "uL");
  assert.equal(put.state.players[0].port.programming.priorities[0], "strength");
  assert.equal(put.state.players[0].port.needsReview, false);
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

test("fresh user (no legacy save, no cloud save) → onboarding", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  await mockAPI(ctx, partyDB(), { id: "uN", display_name: "Nova" });
  const P = await newPage(ctx);
  await P.page.goto(BASE);
  await P.page.waitForSelector('[data-act="obNext"]', { timeout: 15000 });
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

test("API hung or down → falls back to local within the timeout, never stuck restoring", async () => {
  for (const mode of ["hang", "500", "401-me-hang-state"]) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await ctx.route("**/api/endgame/**", async route => {
      const path = new URL(route.request().url()).pathname.replace(/^\/api\/endgame\//, "");
      if (mode === "hang") return; // never answered
      if (mode === "500") return route.fulfill({ status: 401, contentType: "application/json", body: "{}" });
      if (path === "me") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ user: { id: "uH", display_name: "Hana" } }) });
      // state hangs for a signed-in user
    });
    const page = await ctx.newPage();
    const t0 = Date.now();
    await page.goto(BASE);
    await page.waitForFunction(() => !/Restoring your session/.test(document.body.innerText) && document.querySelector("#app")?.innerText.trim(), null, { timeout: 14000 });
    await page.waitForSelector('[data-act="deviceOnly"], [data-act="obNext"], .shell, [data-act="retryRestore"]', { timeout: 14000 });
    assert.ok(Date.now() - t0 < 14000, `${mode}: fell back in ${Date.now() - t0}ms`);
    // Signed in but the save never loaded: never start the questions over (2026-12-02 phone report)
    if (mode === "401-me-hang-state") assert.equal(await page.locator('[data-act="obNext"]').count(), 0, "signed-in user whose save didn't load is not re-onboarded");
    await ctx.close();
  }
});

// ---------- Returning visitor with the old v7 stylesheet in the HTTP cache ----------
// Live serves style.css with max-age=14400 but index.html/.mjs with max-age=0, so after the port deploy a
// returning v7 visitor got the new app.mjs + the cached v7 style.css: unstyled buttons/links, wrong layout.
// The route stands in for that HTTP cache: anything still asking for the bare ./style.css gets v7 CSS.
test("stale v7 style.css in the browser cache is never used: stylesheet URL is versioned", async () => {
  for (const w of [390, 1280]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 844 }, serviceWorkers: "block" });
    const stale = [];
    await ctx.route(/\/style\.css$/, route => { stale.push(route.request().url());
      return route.fulfill({ status: 200, contentType: "text/css", headers: { "cache-control": "public, max-age=14400" },
        body: ":root{color-scheme:dark;--bg:#11131b;--panel:#1a1d29}body{margin:0;background:var(--bg);color:#eef}a{color:#d7ff7a}" }); });
    const P = await newPage(ctx);
    await P.page.goto(BASE);
    await P.page.waitForSelector('[data-act="deviceOnly"]', { timeout: 15000 });
    assert.deepEqual(stale, [], "page requested the unversioned style.css");
    const href = await P.page.evaluate(() => document.querySelector('link[rel="stylesheet"]').href);
    assert.match(href, /style\.css\?v=css-[0-9a-f]{8}$/);
    const btn = await P.page.evaluate(() => { const s = getComputedStyle(document.querySelector(".btn.primary")); return { bg: s.backgroundColor + s.backgroundImage, deco: s.textDecorationLine, radius: s.borderTopLeftRadius }; });
    assert.notEqual(btn.deco, "underline", "primary button rendered as a bare link (stale CSS)");
    assert.notEqual(btn.radius, "0px");
    await P.page.screenshot({ path: SHOTS + `30-stale-css-guard-${w}.png` });
    assert.deepEqual(P.errors, []);
    await ctx.close();
  }
});

// ---------- Returning v7 player: workout history must come across (was: empty dashboard, Level 1, 0 workouts) ----------
const E7 = await import("../../../../Server/functions/_lib/endgame-engine.mjs");
function v7HistoryState(id) {
  const p = { ...E7.newPlayer("Daniel", "strength", "gym", 4, 60), unit: "lb", assessment: LEGACY_PLAYER.assessment };
  if (id) p.id = id;
  for (let i = 0; i < 3; i++) {
    const a = E7.startWorkout(p); a.started -= 3000e3;
    a.exercises.forEach(x => x.sets.forEach(t => { t.done = true; t.weight ||= 95; }));
    const d = E7.finishWorkout(p), off = 86400e3 * (3 - i) * 2; d.started -= off; d.finished -= off; d.day = E7.dayKey(new Date(d.finished));
  }
  E7.startWorkout(p);
  return E7.validateState(JSON.parse(JSON.stringify({ version: 1, selected: p.id, players: [p], rivals: [] })));
}
async function assertHistory(page, label) {
  await page.waitForSelector(".shell", { timeout: 15000 });
  assert.doesNotMatch(await page.locator(".content").innerText(), /Level 1\b/, `${label}: still Level 1`);
  await gotoTab(page, "progress");
  assert.match(await page.locator(".content").innerText(), /Workouts\s*3\b/, `${label}: Progress should show the 3 v7 workouts`);
  await page.screenshot({ path: SHOTS + `31-${label}-progress.png`, fullPage: true });
}

test("legacy local save with v7 workout history → history, XP and level carried over (390 + 1280)", async () => {
  for (const w of [390, 1280]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 844 } });
    await ctx.addInitScript(s => { if (!localStorage.getItem("endgamefitness.mac-port.v1")) localStorage.setItem("endgamefitness.local.v1", JSON.stringify(s)); }, v7HistoryState());
    const P = await newPage(ctx);
    await P.page.goto(BASE);
    await assertHistory(P.page, `legacy-history-${w}`);
    assert.deepEqual(P.errors, []);
    await ctx.close();
  }
});

test("store migrated by the first port build (no history) is backfilled on next load", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const s = v7HistoryState();
  await ctx.addInitScript(s => {
    if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("endgamefitness.local.v1", JSON.stringify(s));
    const id = "port-1", fresh = { xp: 0, level: 1, talentPoints: 0, streak: { lastDate: null, current: 0, longest: 0, freezes: 0 }, totalWorkouts: 0, totalVolume: 0, totalReps: 0,
      sessions: {}, records: {}, quests: {}, achievements: {}, talentRanks: {}, seasonXP: {}, seasonClaims: {}, titles: ["Initiate"], cosmetics: [], raidsWon: 0, units: "lb", onboarded: true, affinity: {} };
    localStorage.setItem("endgamefitness.mac-port.v1", JSON.stringify({ version: 1, players: [{ id, name: "Daniel", symbol: 0, colorIndex: 0, pinHash: null, createdAt: 1 }], currentPlayerId: id,
      games: { [id]: fresh }, training: { [id]: { profile: { name: "Daniel", age: 41, weight: 200, height: 70, experienceLevel: "Intermediate", primaryGoals: ["Get Stronger"], availableEquipment: "Full Gym", healthConditions: [], unitPreference: "lb" },
        sessions: [], schedule: [], settings: { restSeconds: 90, weeklyGoal: 5, autoRest: true, xpPopups: true, vibration: true, restSound: true } } },
      household: { guild: null, raids: {}, feed: [], challenges: [], blocked: [] }, rivals: [], membershipLinks: {}, legacyMigrated: true, deviceOnly: true }));
  }, s);
  const P = await newPage(ctx);
  await P.page.goto(BASE);
  await assertHistory(P.page, "backfill-390");
  await P.page.reload(); await P.page.waitForSelector(".shell .content", { timeout: 15000 }); await gotoTab(P.page, "progress");
  assert.match(await P.page.locator(".content").innerText(), /Workouts\s*3\b/, "no duplicates after reload");
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

test("signed in with a v7 cloud save holding history → history restored (mocked /api/endgame shapes)", async () => {
  for (const w of [390, 1280]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 844 } });
    const user = { id: "acct-7f3e", membership_user_id: "m-91", display_name: "Daniel Bates", friend_code: "EGF-7Q2K", expires_at: 9999999999 };
    const state = v7HistoryState(user.id);
    await ctx.route("**/api/endgame/**", route => {
      const path = new URL(route.request().url()).pathname.replace(/^\/api\/endgame\//, ""), m = route.request().method();
      const J = b => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
      if (path === "me") return J({ user });
      if (path === "state" && m === "GET") return J({ state, revision: 4 });
      if (path === "state") return J({ revision: 5 });
      return route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
    });
    const P = await newPage(ctx);
    await P.page.goto(BASE);
    await assertHistory(P.page, `cloud-history-${w}`);
    assert.deepEqual(P.errors, []);
    await ctx.close();
  }
});

// ---------- Second device (2026-12-02: "logged in via mobile and it makes me answer all the questions over again") ----------
// One in-memory account save shared by every context, PUTs checked by revision and the real server validator.
import { validateState as serverValidate } from "../../../../Server/functions/_lib/endgame-engine.mjs";
async function accountAPI(ctx, server, user, { failState = () => false } = {}) {
  await ctx.route("**/api/endgame/**", async route => {
    const req = route.request(), path = new URL(req.url()).pathname.replace(/^\/api\/endgame\//, "");
    const json = (b, st = 200) => route.fulfill({ status: st, contentType: "application/json", body: JSON.stringify(b) });
    if (path === "me") return json({ user });
    if (path === "social/profile") return json({ ok: true, bodyweightKg: 81.6, sex: "m" });
    if (path === "social/challenges") return json({ challenges: [] });
    if (path === "state" && failState()) return json({ error: "no such table: ef_raid_rewards" }, 500);
    if (path === "state" && req.method() === "GET") return json({ state: server.state, revision: server.revision });
    if (path === "state" && req.method() === "PUT") {
      const b = JSON.parse(req.postData());
      if (b.revision !== server.revision) return json({ error: "Another device saved changes." }, 409);
      server.state = serverValidate(b.state); server.revision++; server.puts++;
      return json({ revision: server.revision, raidRewards: [] });
    }
    return json({ error: "Not mocked" }, 404);
  });
}
const answersIn = page => page.evaluate(() => { const s = JSON.parse(localStorage.getItem("endgamefitness.mac-port.v1")); const t = s.training[s.currentPlayerId];
  return { priorities: t.programming.priorities.slice(0, 3), injuries: t.programming.injuries, days: t.customProgram.days.map(d => d.name) }; });
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 };

test("answers given on the computer restore on a new phone after Google sign-in: no questions, same program, bottom bar", async () => {
  const server = { state: null, revision: 0, puts: 0 }, user = { id: "uD", membership_user_id: "muD", display_name: "Dee Bee" };
  const mac = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  await accountAPI(mac, server, user);
  const A = await newPage(mac);
  await A.page.goto(BASE);
  await onboard(A.page, "Dee");
  await A.page.waitForSelector(".shell");
  await A.page.waitForFunction(() => /saved to your account/.test(document.querySelector(".sidebar").innerText), null, { timeout: 8000 });
  assert.ok(server.state?.players?.[0]?.port?.updatedAt > 0, "answers uploaded with their edit time");
  const macAnswers = await answersIn(A.page);

  const phone = await browser.newContext(PHONE);
  await accountAPI(phone, server, user);
  const B = await newPage(phone);
  await B.page.goto(BASE);
  await B.page.waitForSelector(".shell", { timeout: 15000 });
  assert.equal(await B.page.locator('[data-act="obNext"]').count(), 0, "phone does not ask the questions again");
  assert.deepEqual(await answersIn(B.page), macAnswers, "same answers and the same generated program");
  assert.ok(await B.page.locator(".tabbar").isVisible()); assert.ok(!(await B.page.locator(".sidebar").isVisible()));
  await B.page.locator('.tabbar [data-group="train"]').tap();
  await B.page.locator('.subtabs [data-tab="programs"]').tap();
  assert.match((await B.page.locator(".content .page-title").first().innerText()).trim(), /^Program$/);
  await B.page.screenshot({ path: SHOTS + "phone-restored-program-390.png" });

  // edit on the phone (Build Your Program → Rebuild) → the computer adopts it on its next load
  const putsBefore = server.puts;
  await B.page.locator('.content [data-act="pfEdit"]').first().tap();
  await B.page.locator('.sheet [data-act="pfInjury"][data-v="Shoulder"]').tap();
  await B.page.locator('.sheet [data-act="pfRebuild"][data-meso="continue"]').tap();
  await B.page.waitForSelector(".sheet", { state: "detached" });
  for (let i = 0; i < 40 && server.puts === putsBefore; i++) await B.page.waitForTimeout(100);
  assert.ok(server.puts > putsBefore, "phone edit uploaded");
  const phoneAnswers = await answersIn(B.page);
  assert.ok(phoneAnswers.injuries.includes("Shoulder"));
  await A.page.reload();
  await A.page.waitForSelector(".shell");
  await A.page.waitForFunction(() => { const s = JSON.parse(localStorage.getItem("endgamefitness.mac-port.v1")); return s.training[s.currentPlayerId].programming.injuries.includes("Shoulder"); }, null, { timeout: 8000 });
  assert.deepEqual((await answersIn(A.page)).injuries, phoneAnswers.injuries, "computer adopted the newer phone answers");
  // Program How-To guide + workout upload from computer → phone restores the workout too
  await gotoTab(A.page, "programs");
  await click(A.page, '[data-act="progHowTo"]');
  await A.page.locator(".sheet").getByText("Cue:").waitFor();
  await click(A.page, '.sheet [data-act="closeSheet"]');
  await click(A.page, '[data-act="startProgramDay"]'); await skipPre(A.page);
  const rowA = A.page.locator('.card.ex:not(.ramp) .setrow:has(input[aria-label="Weight"])').first();
  await rowA.locator('input[aria-label="Weight"]').fill("115"); await rowA.locator('input[aria-label="Weight"]').dispatchEvent("change");
  await rowA.locator('input[aria-label="Reps"]').fill("8"); await rowA.locator('input[aria-label="Reps"]').dispatchEvent("change");
  await rowA.locator('[data-act="rpe"][data-r="8"]').click();
  const putsBeforeWk = server.puts;
  await click(A.page, '[data-act="finishWorkout"]'); await skipPost(A.page);
  await A.page.getByText("Session Complete").waitFor();
  for (let i = 0; i < 40 && server.puts === putsBeforeWk; i++) await A.page.waitForTimeout(100);
  assert.ok(server.state?.players?.[0]?.sessions?.length >= 1, "workout uploaded to server state");
  await B.page.reload();
  await B.page.waitForSelector(".shell");
  await B.page.locator('.tabbar [data-group="progress"]').tap();
  await B.page.waitForFunction(() => /Workouts\s*1\b/.test(document.querySelector(".content").innerText), null, { timeout: 8000 });
  assert.deepEqual(A.errors, []); assert.deepEqual(B.errors, []);
  await mac.close(); await phone.close();
});

test("signed in on a new phone while the account save can't be read → Try again (not onboarding) → restored", async () => {
  const user = { id: "uR", membership_user_id: "muR", display_name: "Rae" };
  const seed = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const server = { state: null, revision: 0, puts: 0 };
  await accountAPI(seed, server, user);
  const S = await newPage(seed);
  await S.page.goto(BASE); await onboard(S.page, "Rae"); await S.page.waitForSelector(".shell");
  await S.page.waitForFunction(() => /saved to your account/.test(document.querySelector(".sidebar").innerText), null, { timeout: 8000 });
  await seed.close();
  let broken = true;
  const phone = await browser.newContext(PHONE);
  await accountAPI(phone, server, user, { failState: () => broken });
  const page = await phone.newPage();
  await page.goto(BASE);
  await page.waitForSelector('[data-act="retryRestore"]', { timeout: 15000 });
  assert.equal(await page.locator('[data-act="obNext"]').count(), 0);
  await page.screenshot({ path: SHOTS + "phone-restore-failed-390.png" });
  broken = false;
  await page.locator('[data-act="retryRestore"]').tap();
  await page.waitForSelector(".shell", { timeout: 15000 });
  assert.equal(await page.locator('[data-act="obNext"]').count(), 0);
  await phone.close();
});

// ---------- Goal first: an existing player picks a goal and is asked the follow-up ----------
test("existing player starts a goal at level 1 → the follow-up sheet opens pre-filled → Save rebuilds the program around it", async () => {
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await phone.addInitScript(() => {
    if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    const id = "p1", fresh = { xp: 0, level: 1, talentPoints: 0, streak: { lastDate: null, current: 0, longest: 0, freezes: 0 }, totalWorkouts: 0, totalVolume: 0, totalReps: 0, sessions: {}, records: {}, quests: {}, achievements: {}, talentRanks: {}, seasonXP: {}, seasonClaims: {}, titles: ["Initiate"], cosmetics: [], raidsWon: 0, units: "lb", onboarded: true, affinity: {} };
    localStorage.setItem("endgamefitness.mac-port.v1", JSON.stringify({ version: 1, players: [{ id, name: "Dana", symbol: 0, colorIndex: 0, pinHash: null, createdAt: 1 }], currentPlayerId: id, games: { [id]: fresh },
      training: { [id]: { profile: { name: "Dana", age: 34, weight: 180, height: 70, experienceLevel: "Intermediate", primaryGoals: ["Get Stronger"], availableEquipment: "Full Gym", healthConditions: [], unitPreference: "lb" }, sessions: [], schedule: [], settings: { restSeconds: 90, weeklyGoal: 5, autoRest: true, xpPopups: true, vibration: true, restSound: true } } },
      household: { guild: null, raids: {}, feed: [], challenges: [], blocked: [] }, rivals: [], membershipLinks: {}, legacyMigrated: true, deviceOnly: true }));
  });
  const { page: pg, errors: errs } = await newPage(phone);
  await pg.goto(BASE); await pg.waitForSelector(".shell", { timeout: 15000 });
  // The dashboard asks for a goal until one is picked.
  await pg.getByText("Pick your goal").first().waitFor();
  await pg.locator('.goal-prompt [data-act="tab"]').tap();
  await click(pg, '[data-act="goalOpen"][data-id="strength"]'); await click(pg, '[data-act="goalOpen"][data-id="general-strength"]');
  await click(pg, '[data-act="goalPick"]');
  await pg.waitForSelector(".sheet h2");
  assert.match(await pg.locator(".sheet h2").innerText(), /Set up for General strength/);
  const filled = await pg.locator(".sheet input").evaluateAll(els => Object.fromEntries(els.map(e => [e.dataset.k, e.value])));
  assert.deepEqual([filled.age, filled.weight, filled.ft, filled.inch], ["34", "180", "5", "10"], "what we already know is filled in");
  await pg.fill('.sheet [data-k="squat5RM"]', "315");
  assert.equal(await pg.locator('.sheet [data-act="gsRom"]').count(), 0, "no body-movements question on the confirm sheet");
  assert.match(await pg.locator(".sheet").innerText(), /Injuries/);
  await click(pg, '.sheet [data-act="gsInjury"][data-v="Shoulder"]');
  await click(pg, '.sheet [data-act="gsSave"]');
  await pg.waitForFunction(() => !document.querySelector(".sheet"));
  const st = await pg.evaluate(() => { const s = JSON.parse(localStorage.getItem("endgamefitness.mac-port.v1")), t = s.training[s.currentPlayerId];
    return { goal: t.programming.pursuitGoal, squat: t.profile.squat5RM, injuries: t.programming.injuries, exp: t.customProgram.experience }; });
  assert.deepEqual(st.goal, { id: "general-strength", level: "beginner" });
  assert.equal(st.squat, 315); assert.ok(st.injuries.includes("Shoulder"));
  assert.equal(st.exp, "Beginner", "a new goal starts at level 1, which sets the program's experience");
  // The three milestone lines say different things.
  const lines = await pg.locator("text=more to go").allInnerTexts();
  assert.equal(new Set(lines).size, lines.length, `milestone lines differ: ${lines.join(" | ")}`);
  await noOverflow(pg, "goals@390");
  // The goal card offers the review again, and the dashboard no longer asks for a goal.
  await pg.getByRole("button", { name: "Review my details" }).waitFor();
  assert.deepEqual(errs.filter(e => !/401|404/.test(e)), []);
  await phone.close();
});

test("signed in: launching shows no splash and no dragon at all (nothing to blink), straight to the app", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const wait = ms => new Promise(r => setTimeout(r, ms));
  await ctx.route("**/api/endgame/**", async route => {
    const req = route.request(), path = new URL(req.url()).pathname.replace(/^\/api\/endgame\//, "");
    const json = (b, s = 200) => route.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(b) });
    if (path === "me") return json({ user: { id: "uL", membership_user_id: "muL", display_name: "Logan Lee" } });
    if (path === "state" && req.method() === "GET") return json({ state: { version: 1, selected: "uL", players: [LEGACY_PLAYER], rivals: [] }, revision: 7 });
    if (path === "state" && req.method() === "PUT") return json({ revision: 8, raidRewards: [] });
    if (path.startsWith("social/")) { await wait(path.includes("xp") ? 450 : 250); return json(path.includes("xp") ? { xp: 0 } : {}); } // land while the app is still starting
    return json({ error: "Not mocked" }, 404);
  });
  await ctx.addInitScript(() => {
    window.__splash = 0;
    const logo = n => n.matches?.(".splash, img[src*='dragon'], .dragon") || n.querySelector?.(".splash, img[src*='dragon'], .dragon");
    new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && logo(n) && !document.querySelector(".shell")) window.__splash++; }).observe(document, { childList: true, subtree: true });
  });
  const P = await newPage(ctx);
  await P.page.goto(BASE);
  await P.page.waitForSelector(".shell", { timeout: 15000 });
  assert.equal(await P.page.evaluate(() => window.__splash), 0, "no splash or dragon logo is ever drawn while launching");
  await ctx.close();
});

test("hit every level-1 benchmark → level-up celebration; the program steps up when the next mesocycle starts", async () => {
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await phone.addInitScript(() => {
    if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    const id = "p1", fresh = { xp: 0, level: 1, talentPoints: 0, streak: { lastDate: null, current: 0, longest: 0, freezes: 0 }, totalWorkouts: 0, totalVolume: 0, totalReps: 0, sessions: {}, records: {}, quests: {}, achievements: {}, talentRanks: {}, seasonXP: {}, seasonClaims: {}, titles: ["Initiate"], cosmetics: [], raidsWon: 0, units: "lb", onboarded: true, isPublic: true, affinity: {} };
    localStorage.setItem("endgamefitness.mac-port.v1", JSON.stringify({ version: 1, players: [{ id, name: "Dana", symbol: 0, colorIndex: 0, pinHash: null, createdAt: 1 }], currentPlayerId: id, games: { [id]: fresh },
      training: { [id]: { profile: { name: "Dana", age: 34, weight: 180, height: 70, experienceLevel: "Intermediate", primaryGoals: ["Get Stronger"], availableEquipment: "Full Gym", healthConditions: [], unitPreference: "lb" }, sessions: [], schedule: [], settings: { restSeconds: 90, weeklyGoal: 5, autoRest: true, xpPopups: true, vibration: true, restSound: true } } },
      household: { guild: null, raids: {}, feed: [], challenges: [], blocked: [] }, rivals: [], membershipLinks: {}, legacyMigrated: true, deviceOnly: true }));
  });
  const { page: pg, errors: errs } = await newPage(phone);
  const K = "endgamefitness.mac-port.v1";
  const read = () => pg.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)), t = s.training[s.currentPlayerId]; return { goal: t.programming.pursuitGoal, exp: t.customProgram.experience }; }, K);
  await pg.goto(BASE); await pg.waitForSelector(".shell", { timeout: 15000 });
  await pg.locator('.goal-prompt [data-act="tab"]').tap();
  await click(pg, '[data-act="goalOpen"][data-id="strength"]'); await click(pg, '[data-act="goalOpen"][data-id="general-strength"]');
  await click(pg, '[data-act="goalPick"]'); await pg.waitForSelector(".sheet h2");
  assert.match(await pg.locator(".sheet").innerText(), /Check each answer and tap Confirm/);
  assert.equal(await pg.locator('.sheet [data-act="gsEquip"][data-v="Full Gym"]').getAttribute("aria-pressed"), "true", "equipment is pre-filled from the stored answers");
  assert.equal(await pg.locator('.sheet [data-input="gsVal"][data-k="age"]').inputValue(), "34", "age is pre-filled");
  await click(pg, '.sheet [data-act="closeSheet"]'); // Later: the goal is set but not yet confirmed
  await pg.locator(".goal-confirm").waitFor();
  assert.deepEqual(await read(), { goal: { id: "general-strength", level: "beginner" }, exp: "Beginner" });
  await click(pg, '.goal-confirm [data-act="goalSetupOpen"]'); await click(pg, '.sheet [data-act="gsSave"]');
  await pg.waitForFunction(() => !document.querySelector(".goal-confirm") && !document.querySelector(".sheet"));
  assert.equal(await pg.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)); return s.training[s.currentPlayerId].programming.goalConfirmed; }, K), "general-strength", "confirmation is saved with the answers");
  await pg.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)), t = s.training[s.currentPlayerId];
    const ex = (name, w) => ({ name, kind: "lift", sets: [{ weight: w, reps: 5, completed: true }] });
    t.sessions = [1, 2, 3, 4, 5].map(d => ({ id: "s" + d, date: new Date(Date.now() - d * 864e5).toISOString(), programName: "Test", exercises: [ex("Barbell Back Squats", 300), ex("Deadlifts", 350), ex("Barbell Bench Press", 250), ex("Overhead Press", 150), ex("Barbell Rows", 200)] }));
    localStorage.setItem(k, JSON.stringify(s)); }, K);
  await pg.reload(); await pg.waitForSelector(".alert.levelup", { timeout: 10000 });
  assert.match(await pg.locator(".alert.levelup").innerText(), /LEVEL UP[\s\S]*Intermediate[\s\S]*steps up to Intermediate when this mesocycle ends/);
  await noOverflow(pg, "level-up popup@390");
  assert.deepEqual(await read(), { goal: { id: "general-strength", level: "intermediate", programLevel: "beginner" }, exp: "Beginner" }, "targets move up now; the program waits for the next mesocycle");
  await click(pg, '[data-act="goalLevelUpDone"]');
  await pg.getByText("Level 2 of 4").first().waitFor();
  // Level status for every goal shows on the profile and, when public, on the shareable player card.
  await pg.evaluate(async () => (await import("./core.mjs")).actions.openAccount());
  await pg.waitForSelector("[data-goal-levels]");
  assert.match(await pg.locator("[data-goal-levels]").innerText(), /General strength[\s\S]*\(current\)[\s\S]*Level 2 of 4 · Intermediate[\s\S]*Shown on your public profile/);
  const card = async () => pg.evaluate(async () => { const { myCardCode } = await import("./views-community.mjs"), { decodeCard } = await import("./player-card.mjs"); return (await decodeCard(await myCardCode())).gl; });
  assert.deepEqual(await card(), [["general-strength", 2]]);
  await pg.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)); s.games[s.currentPlayerId].isPublic = false; localStorage.setItem(k, JSON.stringify(s)); }, K);
  await pg.reload(); await pg.waitForSelector(".shell");
  assert.equal(await card(), undefined, "a private profile leaves goal levels off the card");
  await pg.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)); s.games[s.currentPlayerId].isPublic = true; localStorage.setItem(k, JSON.stringify(s)); }, K);
  await pg.reload(); await pg.waitForSelector(".shell");
  // A new mesocycle begins.
  await pg.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)), t = s.training[s.currentPlayerId]; t.cycleStartDay -= t.customProgram.meso.weeks.length * 7 * 864e5; localStorage.setItem(k, JSON.stringify(s)); }, K);
  await pg.reload(); await pg.waitForSelector(".shell");
  await pg.waitForFunction(k => { const s = JSON.parse(localStorage.getItem(k)), t = s.training[s.currentPlayerId]; return t.customProgram.experience === "Intermediate"; }, K, { timeout: 8000 });
  assert.deepEqual((await read()).goal, { id: "general-strength", level: "intermediate" });
  assert.deepEqual(errs.filter(e => !/401|404/.test(e)), []);
  await phone.close();
});

test("the ⋯ exercise menus stay fully on screen on a phone (first row, last row, short screen)", async () => {
  for (const [w, h] of [[390, 844], [360, 640]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(() => {
      if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
      const id = "p1", fresh = { xp: 0, level: 1, talentPoints: 0, streak: { lastDate: null, current: 0, longest: 0, freezes: 0 }, totalWorkouts: 0, totalVolume: 0, totalReps: 0, sessions: {}, records: {}, quests: {}, achievements: {}, talentRanks: {}, seasonXP: {}, seasonClaims: {}, titles: ["Initiate"], cosmetics: [], raidsWon: 0, units: "lb", onboarded: true, isPublic: true, affinity: {} };
      localStorage.setItem("endgamefitness.mac-port.v1", JSON.stringify({ version: 1, players: [{ id, name: "Dana", symbol: 0, colorIndex: 0, pinHash: null, createdAt: 1 }], currentPlayerId: id, games: { [id]: fresh },
        training: { [id]: { profile: { name: "Dana", age: 34, weight: 180, height: 70, experienceLevel: "Intermediate", primaryGoals: ["Get Stronger"], availableEquipment: "Full Gym", healthConditions: [], unitPreference: "lb" }, sessions: [], schedule: [], settings: { restSeconds: 90, weeklyGoal: 5, autoRest: true, xpPopups: true, vibration: true, restSound: true } } },
        household: { guild: null, raids: {}, feed: [], challenges: [], blocked: [] }, rivals: [], membershipLinks: {}, legacyMigrated: true, deviceOnly: true }));
    });
    const { page: pg, errors: errs } = await newPage(ctx);
    await pg.goto(BASE); await pg.waitForSelector(".shell");
    await pg.evaluate(async () => { const c = await import("./core.mjs"); c.ui.tab = "workouts"; c.render(); });
    await pg.getByRole("button", { name: "Start This Workout" }).click(); await click(pg, '.sheet [data-act="ckPreSkip"]'); await pg.waitForSelector("section.ex .menu summary");
    const n = await pg.locator("section.ex .menu summary").count();
    for (const i of [0, 1, n - 1]) {
      const sum = pg.locator("section.ex .menu summary").nth(i); await sum.scrollIntoViewIfNeeded(); await sum.click(); await pg.waitForTimeout(150); // the browser fires `toggle` after opening
      const r = await pg.evaluate(i => { const p = document.querySelectorAll("section.ex .menu")[i].querySelector(":scope > div").getBoundingClientRect(); return { l: p.left, r: p.right, t: p.top, b: p.bottom, W: innerWidth, H: innerHeight }; }, i);
      assert.ok(r.l >= 0 && r.r <= r.W && r.t >= 0 && r.b <= r.H + 1, `menu ${i} @${w}x${h} on screen: ${JSON.stringify(r)}`);
      await sum.click();
    }
    assert.deepEqual(errs.filter(e => !/401|404/.test(e)), []);
    await ctx.close();
  }
});

// ---------- Quick check-ins before and after a workout (7.23.0) ----------
const seedPlayer = (ctx, settings = {}) => ctx.addInitScript(s => {
  if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
  const id = "p1", fresh = { xp: 0, level: 1, talentPoints: 0, streak: { lastDate: null, current: 0, longest: 0, freezes: 0 }, totalWorkouts: 0, totalVolume: 0, totalReps: 0, sessions: {}, records: {}, quests: {}, achievements: {}, talentRanks: {}, seasonXP: {}, seasonClaims: {}, titles: ["Initiate"], cosmetics: [], raidsWon: 0, units: "lb", onboarded: true, isPublic: true, affinity: {} };
  localStorage.setItem("endgamefitness.mac-port.v1", JSON.stringify({ version: 1, players: [{ id, name: "Dana", symbol: 0, colorIndex: 0, pinHash: null, createdAt: 1 }], currentPlayerId: id, games: { [id]: fresh },
    training: { [id]: { profile: { name: "Dana", age: 34, weight: 180, height: 70, experienceLevel: "Intermediate", primaryGoals: ["Get Stronger"], availableEquipment: "Full Gym", healthConditions: [], unitPreference: "lb" }, sessions: [], schedule: [], settings: { restSeconds: 90, weeklyGoal: 5, autoRest: true, xpPopups: true, vibration: true, restSound: true, ...s } } },
    household: { guild: null, raids: {}, feed: [], challenges: [], blocked: [] }, rivals: [], membershipLinks: {}, legacyMigrated: true, deviceOnly: true }));
}, settings);

test("check-ins: a tired start trims today's loads and asks for a rep in reserve; the after-workout answers show in the summary, the Progress card and the Program notes (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await seedPlayer(ctx);
  const P = await newPage(ctx), pg = P.page;
  await pg.goto(BASE); await pg.waitForSelector(".shell");
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.ui.tab = "workouts"; c.render(); });
  await pg.getByRole("button", { name: "Start This Workout" }).click();
  await pg.locator(".sheet").getByText("Quick check-in").waitFor();
  await noOverflow(pg, "pre check-in@390");
  // Plant known loads on the first lift so the trim is measurable.
  const before = await pg.evaluate(async () => { const c = await import("./core.mjs"), e = c.T().active.exercises.find(e => (!e.kind || e.kind === "lift") && e.sets.length); e.sets.forEach(s => { s.weight = 100; s.completed = false; }); e.targetRir = 2; return { name: e.name }; });
  for (const [k, v] of [["energy", "1"], ["sleep", "lt5"], ["sore", "joints"]]) await click(pg, `.sheet [data-act="ckPick"][data-k="${k}"][data-v="${v}"]`);
  await click(pg, '.sheet [data-act="ckArea"][data-v="Knee"]');
  await click(pg, '.sheet [data-act="ckPick"][data-k="stress"][data-v="high"]');
  assert.equal(await pg.locator('.sheet [data-act="ckPick"][data-k="energy"][data-v="1"]').getAttribute("aria-pressed"), "true");
  await click(pg, '.sheet [data-act="ckPreSave"]');
  await pg.waitForFunction(() => !document.querySelector(".sheet"));
  const after = await pg.evaluate(async n => { const c = await import("./core.mjs"), a = c.T().active, e = a.exercises.find(e => e.name === n); return { w: e.sets.map(s => s.weight), rir: e.targetRir, pre: a.pre }; }, before.name);
  assert.ok(after.w.every(w => w === 90), `loads trimmed 10%: ${after.w}`);
  assert.equal(after.rir, 3, "one more rep in reserve");
  assert.equal(after.pre.sleep, "lt5"); assert.deepEqual(after.pre.areas, ["Knee"]); assert.equal(after.pre.trim, 0.9);
  await pg.locator(".checkin-note").getByText(/Loads are trimmed 10%/).waitFor(); // stays on screen after the pop-up is gone
  await noOverflow(pg, "check-in note@390");
  await pg.screenshot({ path: SHOTS + "14-checkin-trim-390.png" });
  // Do one set, finish: the "How did that go?" sheet comes up.
  const row = pg.locator('.card.ex:not(.ramp) .setrow:has(input[aria-label="Weight"])').first();
  await row.locator('input[aria-label="Reps"]').fill("8"); await row.locator('input[aria-label="Reps"]').dispatchEvent("change");
  await row.locator('[data-act="rpe"][data-r="8"]').click();
  await click(pg, '[data-act="finishWorkout"]');
  await pg.locator(".sheet").getByText("How did that go?").waitFor();
  await noOverflow(pg, "post check-in@390");
  await click(pg, '.sheet [data-act="ckPick"][data-k="effort"][data-v="hard"]');
  await click(pg, '.sheet [data-act="ckPick"][data-k="pain"][data-v="sharp"]');
  await pg.locator(".sheet .safety-note").getByText("Sharp pain is a stop sign").waitFor();
  await click(pg, '.sheet [data-act="ckArea"][data-v="Knee"]');
  await click(pg, '.sheet [data-act="ckPick"][data-k="next"][data-v="easier"]');
  await pg.fill('.sheet input[name="ckNote"]', "left knee twinged");
  await pg.screenshot({ path: SHOTS + "15-checkin-after-390.png" });
  await click(pg, '.sheet [data-act="ckPostSave"]');
  await pg.getByText("Session Complete").waitFor();
  const block = await pg.locator(".learned", { hasText: "How you felt" }).innerText();
  assert.match(block, /Before: energy wiped, slept under 5 h, joints sore \(knee\), high stress\. Readiness \d+\/100\./);
  assert.match(block, /After: felt hard, sharp pain \(knee\)[\s\S]*next time: easier[\s\S]*left knee twinged/);
  await pg.getByRole("button", { name: "Done" }).click();
  await pg.evaluate(async () => (await import("./core.mjs")).closeSheet());
  // Saved on the session; Progress card and Program note read it back.
  const saved = await pg.evaluate(async () => (await import("./core.mjs")).T().sessions.at(-1).checkin);
  assert.equal(saved.post.pain, "sharp"); assert.equal(saved.pre.energy, 1);
  await gotoTab(pg, "progress");
  await pg.locator(".card", { hasText: "How you've been feeling" }).waitFor();
  await gotoTab(pg, "programs");
  await pg.locator(".checkin-flag").getByText(/sharp pain/i).waitFor();
  await noOverflow(pg, "program notes@390");
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

test("check-ins: asked once a day; the second workout today reuses the morning's answers with no questions (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await seedPlayer(ctx);
  const P = await newPage(ctx), pg = P.page;
  await pg.goto(BASE); await pg.waitForSelector(".shell");
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.ui.tab = "workouts"; c.render(); });
  await pg.getByRole("button", { name: "Start This Workout" }).click();
  await pg.locator(".sheet").getByText("Quick check-in").waitFor();
  await pg.locator(".sheet").getByText(/Asked once a day/).waitFor();
  for (const [k, v] of [["energy", "2"], ["sleep", "5-6"], ["stress", "medium"]]) await click(pg, `.sheet [data-act="ckPick"][data-k="${k}"][data-v="${v}"]`);
  await click(pg, '.sheet [data-act="ckPreSave"]');
  await pg.waitForFunction(() => !document.querySelector(".sheet"));
  const first = await pg.evaluate(async () => { const c = await import("./core.mjs"), t = c.T(); return { pre: t.active.pre, day: t.dayCheckin }; });
  assert.equal(first.pre.sleep, "5-6"); assert.equal(first.day.pre.sleep, "5-6"); assert.equal(first.day.pre.trim, undefined);
  // Second session of the day: plant known loads, start it, and no sheet comes up; the same answers trim it the same way.
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.T().active = null; c.persist(); c.ui.tab = "workouts"; c.render(); });
  await pg.getByRole("button", { name: "Start This Workout" }).click();
  await pg.waitForSelector(".setrow");
  assert.equal(await pg.locator(".sheet").count(), 0, "no check-in sheet for the second workout today");
  const second = await pg.evaluate(async () => (await import("./core.mjs")).T().active.pre);
  assert.equal(second.sleep, "5-6"); assert.equal(second.energy, 2); assert.equal(second.stress, "medium");
  assert.equal(second.trim, first.pre.trim, "trimmed the same as the first workout");
  await pg.locator(".checkin-note").getByText(/Loads are trimmed/).waitFor();
  // Tomorrow: asked again.
  await pg.evaluate(async () => { const c = await import("./core.mjs"), t = c.T(); t.active = null; t.dayCheckin.day = "2000-01-01"; c.persist(); c.ui.tab = "workouts"; c.render(); });
  await pg.getByRole("button", { name: "Start This Workout" }).click();
  await pg.locator(".sheet").getByText("Quick check-in").waitFor();
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

test("check-ins: Skip never blocks a workout, Back from the after sheet keeps it open, and the Settings switch turns both sheets off (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await seedPlayer(ctx);
  const P = await newPage(ctx), pg = P.page;
  await pg.goto(BASE); await pg.waitForSelector(".shell");
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.ui.tab = "workouts"; c.render(); });
  await pg.getByRole("button", { name: "Start This Workout" }).click();
  await skipPre(pg);
  assert.equal(await pg.evaluate(async () => (await import("./core.mjs")).T().active.pre ?? null), null, "skipped: nothing saved, nothing trimmed");
  const row = pg.locator('.card.ex:not(.ramp) .setrow:has(input[aria-label="Weight"])').first();
  await row.locator('input[aria-label="Weight"]').fill("100"); await row.locator('input[aria-label="Weight"]').dispatchEvent("change");
  await row.locator('input[aria-label="Reps"]').fill("8"); await row.locator('input[aria-label="Reps"]').dispatchEvent("change");
  await row.locator('[data-act="rpe"][data-r="8"]').click();
  await click(pg, '[data-act="finishWorkout"]');
  await pg.locator(".sheet").getByText("How did that go?").waitFor();
  await click(pg, '.sheet header [data-act="closeSheet"]'); // back to the workout, not finished
  assert.ok(await pg.evaluate(async () => !!(await import("./core.mjs")).T().active), "still in the workout");
  await click(pg, '[data-act="finishWorkout"]'); await skipPost(pg);
  await pg.getByText("Session Complete").waitFor();
  assert.equal(await pg.locator(".learned", { hasText: "How you felt" }).count(), 0, "nothing answered: no block");
  assert.equal(await pg.evaluate(async () => (await import("./core.mjs")).T().sessions.at(-1).checkin ?? null), null);
  await pg.evaluate(async () => (await import("./core.mjs")).closeSheet());
  // Settings → switch off → starting and finishing show no sheet.
  await gotoTab(pg, "settings");
  const sw = pg.locator('input[name="checkins"]').first();
  await sw.waitFor();
  assert.equal(await sw.isChecked(), true);
  await sw.uncheck();
  assert.equal(await pg.evaluate(async () => (await import("./core.mjs")).T().settings.checkins), false);
  await gotoTab(pg, "workouts");
  await pg.getByRole("button", { name: "Start This Workout" }).click();
  await pg.waitForSelector(".setrow");
  assert.equal(await pg.locator(".sheet").count(), 0, "no check-in sheet when it's off");
  const row2 = pg.locator('.card.ex:not(.ramp) .setrow:has(input[aria-label="Weight"])').first();
  await row2.locator('input[aria-label="Weight"]').fill("100"); await row2.locator('input[aria-label="Weight"]').dispatchEvent("change");
  await row2.locator('input[aria-label="Reps"]').fill("8"); await row2.locator('input[aria-label="Reps"]').dispatchEvent("change");
  await row2.locator('[data-act="rpe"][data-r="8"]').click();
  await click(pg, '[data-act="finishWorkout"]');
  await pg.getByText("Session Complete").waitFor();
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

// ---------- Rest timers: none for easy work, one beep between sets, three rising beeps between exercises (7.24.0) ----------
test("rest timers: no timer for warm-ups; a short beep ends a rest between sets; three rising beeps end the break before the next exercise; a superset rests after the pair; per-exercise Off (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await seedPlayer(ctx, { checkins: false });
  await ctx.addInitScript(() => { // record what would be heard and felt instead of making noise
    window.__alerts = [];
    navigator.vibrate = p => { window.__alerts.push({ vibrate: p }); return true; };
    window.AudioContext = class { constructor() { this.currentTime = 0; this.state = "running"; this.destination = {}; } resume() {}
      createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
      createOscillator() { const o = { type: "", frequency: { value: 0 }, connect() {}, start() { window.__alerts.push({ hz: o.frequency.value }); }, stop() {} }; return o; } };
  });
  const P = await newPage(ctx), pg = P.page;
  await pg.goto(BASE); await pg.waitForSelector(".shell");
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.ui.tab = "workouts"; c.render(); });
  await pg.getByRole("button", { name: "Start This Workout" }).click();
  await pg.waitForSelector(".setrow, .compact-warm-row");
  // A known shape: a warm-up, a 3-set lift, a 2-set lift, a superset pair, and a stretch.
  await pg.evaluate(async () => {
    const c = await import("./core.mjs"), a = c.T().active;
    const mk = (name, kind, n, more = {}) => ({ ...c.makeExercise({ name }), kind, sets: Array.from({ length: n }, () => ({ reps: 8, weight: 100, completed: false })), ...more });
    a.exercises = [mk("Warm-up: Leg Swings (10 each leg)", "warmup", 1), mk("Barbell Back Squats", "lift", 3, { restSec: 90 }), mk("Leg Curls", "lift", 2, { restSec: 75 }),
      mk("Dumbbell Bench Press", "lift", 2, { superset: true, restSec: 60 }), mk("Dumbbell Rows", "lift", 2, { superset: true, restSec: 60 }), mk("Cat-Cow", "mobility", 2)];
    c.persist(); c.render();
  });
  const tick = (ei, si) => pg.evaluate(async ([ei, si]) => { (await import("./core.mjs")).actions.toggleSet({ dataset: { ei: String(ei), si: String(si) } }); }, [ei, si]);
  const ring = () => pg.evaluate(async () => { (await import("./core.mjs")).ui.rest.endsAt = Date.now() + 600; });
  const heard = () => pg.evaluate(() => { const a = window.__alerts.filter(x => x.hz || (x.vibrate && x.vibrate !== 30)); window.__alerts.length = 0; return a; });
  const bar = pg.locator(".restbar"), notice = pg.locator("#notice");

  // 1) A warm-up drill used to start the 90 s default. Now it starts nothing.
  await tick(0, 0);
  assert.equal(await bar.count(), 0, "no timer after a warm-up set");

  // 2) First set of a lift: "Rest before set 2 of 3". It ends with one short beep and one buzz.
  await tick(1, 0);
  await bar.waitFor();
  assert.equal(await bar.evaluate(el => el.classList.contains("between")), false);
  assert.match(await bar.innerText(), /Rest before set 2 of 3/);
  assert.ok(Number(await pg.locator("#restLeft").innerText()) >= 88, "the exercise's own 90 s");
  await noOverflow(pg, "rest bar@390");
  // The bar stays on screen (under the sub-tab strip) however far the page is scrolled: it used to scroll away with the page.
  await pg.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const pos = await pg.evaluate(() => ({ bar: document.querySelector(".restbar").getBoundingClientRect(), sub: document.querySelector(".subtabs").getBoundingClientRect(), y: window.scrollY }));
  assert.ok(pos.y > 200, `the page scrolled (${pos.y})`);
  assert.ok(pos.bar.top >= pos.sub.bottom - 1 && pos.bar.top < 120 && pos.bar.height < 90, `rest bar pinned under the tabs: ${JSON.stringify({ bar: pos.bar.top, sub: pos.sub.bottom, h: pos.bar.height })}`);
  await pg.screenshot({ path: SHOTS + "16-rest-between-sets-390.png" });
  await heard();
  await ring(); await pg.waitForFunction(() => !document.querySelector(".restbar"), null, { timeout: 4000 });
  assert.deepEqual(await heard(), [{ vibrate: 200 }, { hz: 660 }], "between sets: one buzz, one beep");
  assert.match(await notice.innerText(), /Rest over: set 2 of 3/);

  // 3) The last set of that lift: a different bar, naming what is next; it ends with three rising beeps.
  await tick(1, 1); await bar.waitFor(); await tick(1, 2);
  await bar.waitFor();
  assert.equal(await bar.evaluate(el => el.classList.contains("between")), true, "a break between exercises looks different");
  assert.match(await bar.innerText(), /Next exercise: Leg Curls/);
  assert.ok(Number(await pg.locator("#restLeft").innerText()) >= 58, "the 60 s Rest Between Exercises setting (half of 90 s is only 45)");
  await pg.screenshot({ path: SHOTS + "17-rest-between-exercises-390.png" });
  await heard();
  await ring(); await pg.waitForFunction(() => !document.querySelector(".restbar"), null, { timeout: 4000 });
  assert.deepEqual(await heard(), [{ vibrate: [200, 100, 200, 100, 450] }, { hz: 523 }, { hz: 659 }, { hz: 784 }], "between exercises: a long buzz and three rising beeps");
  assert.match(await notice.innerText(), /Next up: Leg Curls/);

  // 4) Turn one exercise's timer Off from its ⋯ menu: its sets start nothing.
  await pg.locator("section.ex", { hasText: "Leg Curls" }).locator(".menu summary").click();
  await pg.locator("section.ex", { hasText: "Leg Curls" }).locator('select[data-change="exRest"]').selectOption("0");
  assert.match(await notice.innerText(), /Rest timer: off/);
  await tick(2, 0);
  assert.equal(await bar.count(), 0, "timer is off for this exercise");
  await tick(2, 1);
  assert.equal(await bar.count(), 0, "and no break after it either");

  // 5) A superset: nothing after the first exercise's set, just a hand-off; the rest comes after the second.
  await tick(3, 0);
  await bar.waitFor();
  assert.match(await bar.innerText(), /Superset: go straight to Dumbbell Rows/);
  assert.equal(await pg.locator("#restLeft").count(), 0, "no countdown on the hand-off");
  await tick(4, 0);
  assert.match(await bar.innerText(), /Rest before set 2 of 2/);
  assert.ok(Number(await pg.locator("#restLeft").innerText()) >= 58, "the pair's 60 s");

  // 6) The last exercises: a stretch needs no timer; the break after the final working set is not started when only an easy stretch follows.
  await tick(3, 1); await tick(4, 1);
  assert.equal(await bar.count(), 0, "straight on to the stretch");
  await tick(5, 0); await tick(5, 1);
  assert.equal(await bar.count(), 0, "no timer at the end of the workout");

  // 7) Settings has both rest fields and the explanation; 0 between exercises turns that break off.
  await gotoTab(pg, "settings");
  assert.equal(await pg.locator('input[name="restSeconds"]').inputValue(), "90");
  assert.equal(await pg.locator('input[name="exerciseRestSeconds"]').inputValue(), "60");
  await pg.getByText(/one short beep; between exercises, three rising beeps/).waitFor();
  await pg.fill('input[name="exerciseRestSeconds"]', "0"); await pg.dispatchEvent('input[name="exerciseRestSeconds"]', "change");
  assert.equal(await pg.evaluate(async () => (await import("./core.mjs")).T().settings.exerciseRestSeconds), 0);
  await noOverflow(pg, "settings@390");
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

// ---------- The effort boxes are obvious, and a tap that starts no timer says why (7.24.1, reworked 7.31.0: no ✓ box at all) ----------
test("the effort boxes: RIR first, the next one ringed with a pointer, a first-workouts hint, no ✓ box left; tapping a warm-up says no rest is needed; tapping a lift starts the rest bar (390, touch, real taps)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await seedPlayer(ctx, { checkins: false });
  const P = await newPage(ctx), pg = P.page;
  await pg.goto(BASE); await pg.waitForSelector(".shell");
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.ui.tab = "workouts"; c.render(); });
  await pg.getByRole("button", { name: "Start This Workout" }).click();
  await pg.waitForSelector(".setrow, .compact-warm-row");
  // Before anything is finished: the hint, the RIR label and one ringed row of boxes.
  const tip = pg.locator(".card.tip");
  await tip.waitFor();
  assert.match(await tip.innerText(), /how many reps you had left \(RIR\)/);
  assert.match(await tip.innerText(), /no tick box any more/i);
  assert.ok(await pg.locator(".sethead .done-col").count() >= 1, "the last column is labelled");
  assert.equal(await pg.locator(".rpe-strip.next").count(), 1, "exactly one row of boxes is ringed");
  assert.equal(await pg.locator(".rpe-strip.next .rpe-box").first().getAttribute("data-ei"), "0", "the first exercise's boxes");
  assert.equal(await pg.locator("button.check").count(), 0, "the ✓ box is gone from every normal set");
  await noOverflow(pg, "effort hint@390");
  await pg.evaluate(() => window.scrollTo(0, 0));
  await pg.screenshot({ path: SHOTS + "18-check-hint-390.png" });
  // Tap the ringed boxes on a warm-up (a real tap): no timer, but the app says why and what is next; the ring moves on; the hint goes.
  await pg.locator('.rpe-strip.next [data-r="8"]').click();
  await pg.locator("#notice").getByText(/Done\. No rest needed\. Next: /).waitFor();
  assert.equal(await pg.locator(".restbar").count(), 0, "a warm-up needs no timer");
  assert.equal(await pg.locator(".card.tip").count(), 0, "the hint goes once a set is finished");
  assert.equal(await pg.locator(".rpe-strip.next").count(), 1, "the ring moved on");
  await pg.screenshot({ path: SHOTS + "19-check-next-390.png" });
  // Real taps up to the first lift: the small warm-up rows come first; the lift's own row carries the pointer sentence.
  for (let i = 0; i < 30 && !(await pg.locator(".rpe-strip.next .rpe-lead").count()); i++) await pg.locator('.rpe-strip.next [data-r="8"]').click();
  // On the lift the ring is on the effort boxes: six of them, "Finished? Tap how many reps you had left (RIR)", and one tap finishes the set.
  assert.equal(await pg.locator(".rpe-strip.next").count(), 1, "exactly one row of effort boxes is ringed");
  assert.equal(await pg.locator(".rpe-strip.next .rpe-box").count(), 6);
  assert.match(await pg.locator(".rpe-strip.next .rpe-lead").innerText(), /Finished\? Tap how many reps you had left \(RIR\)/);
  assert.deepEqual(await pg.locator(".rpe-strip.next .rpe-box b").allInnerTexts(), ["5+", "4", "3", "2", "1", "0"], "reps in reserve are the big numbers, easiest first");
  assert.equal(await pg.locator(".rpe-strip.next .rpe-box small").first().innerText(), "RPE 5", "the RPE is the small print");
  assert.equal(await pg.locator("select[data-change=\"setRir\"]").count(), 0, "no reps-in-reserve menu: the effort box is the rating");
  await noOverflow(pg, "effort boxes@390");
  await pg.screenshot({ path: SHOTS + "36-effort-boxes-390.png" });
  await pg.locator('.rpe-strip.next [data-r="8"]').click(); // 2 reps left
  await pg.locator(".restbar").getByText(/Rest before set 2 of/).waitFor();
  assert.equal(await pg.locator(".rpe-done").first().innerText(), "2 RIR", "the box became a green pill");
  await pg.screenshot({ path: SHOTS + "37-effort-done-390.png" });
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

test("the hint can be dismissed for good ('Got it'), and finishing the last exercise starts the automatic finish (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await seedPlayer(ctx, { checkins: false });
  const P = await newPage(ctx), pg = P.page;
  await pg.goto(BASE); await pg.waitForSelector(".shell");
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.ui.tab = "workouts"; c.render(); });
  await pg.getByRole("button", { name: "Start This Workout" }).click();
  await pg.locator(".card.tip").waitFor();
  await click(pg, '[data-act="hideCheckHint"]');
  assert.equal(await pg.locator(".card.tip").count(), 0);
  assert.equal(await pg.evaluate(async () => (await import("./core.mjs")).T().settings.hintCheck), false);
  // Discard and start again: still hidden.
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.T().active = null; c.persist(); c.ui.tab = "workouts"; c.render(); });
  await pg.getByRole("button", { name: "Start This Workout" }).click();
  await pg.waitForSelector(".setrow, .compact-warm-row");
  assert.equal(await pg.locator(".card.tip").count(), 0, "stays dismissed");
  // One exercise left, one set: ticking it says it was the last.
  await pg.evaluate(async () => { const c = await import("./core.mjs"), a = c.T().active; a.exercises = [{ ...c.makeExercise({ name: "Barbell Back Squats" }), kind: "lift", restSec: 90, sets: [{ reps: 5, weight: 100, completed: false }] }]; c.persist(); c.render(); });
  await pg.locator('.rpe-strip.next [data-r="9"]').click();
  await pg.locator(".finish-bar").getByText(/Every exercise is done/).waitFor(); // since 7.32.0 the workout finishes itself (it used to say "Tap Finish")
  assert.equal(await pg.locator(".restbar").count(), 0, "nothing left to rest for");
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

// ---------- Logging: the last set folds the exercise, a new weight carries forward, reps in reserve ticks the set (7.25.0) ----------
test("logging: no Complete Exercise button; the last set folds the exercise; a new weight carries to the later sets of that exercise; an effort box finishes the set and a pill takes it back; rating a cardio block ticks it (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await seedPlayer(ctx, { checkins: false });
  const P = await newPage(ctx), pg = P.page;
  await pg.goto(BASE); await pg.waitForSelector(".shell");
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.ui.tab = "workouts"; c.render(); });
  await pg.getByRole("button", { name: "Start This Workout" }).click();
  await pg.waitForSelector(".setrow, .compact-warm-row");
  await pg.evaluate(async () => {
    const c = await import("./core.mjs"), a = c.T().active;
    const lift = (name, n, w) => ({ ...c.makeExercise({ name }), kind: "lift", restSec: 90, sets: Array.from({ length: n }, () => ({ reps: 8, weight: w, completed: false })) });
    a.exercises = [lift("Barbell Back Squats", 3, 100), lift("Leg Curls", 2, 50), { ...c.makeExercise({ name: "Zone 2 Cardio", seconds: 1800 }), kind: "cardio", sets: [{ durationSecs: 600, completed: false }] }];
    c.persist(); c.render();
  });
  const wt = (ei, si) => pg.locator(`input[data-change="setWeight"][data-ei="${ei}"][data-si="${si}"]`);
  const setW = async (ei, si, v) => { await wt(ei, si).fill(String(v)); await wt(ei, si).dispatchEvent("change"); };
  const tap = (ei, si, r = 8) => pg.locator(`[data-act="rpe"][data-ei="${ei}"][data-si="${si}"][data-r="${r}"]`).dispatchEvent("click"); // an effort box finishes the set
  const ex = i => pg.evaluate(async i => { const e = (await import("./core.mjs")).T().active.exercises[i]; return { closed: !!e.closed, sets: e.sets.map(s => ({ w: s.weight, done: !!s.completed, rir: s.rir })) }; }, i);

  // 1) The Complete Exercise button is gone.
  assert.equal(await pg.getByRole("button", { name: "Complete Exercise" }).count(), 0);
  assert.equal(await pg.locator('[data-act="completeEx"]').count(), 0);

  // 2) Going down: set 1 → 90 and the sets after it follow; another exercise is untouched.
  await setW(0, 0, 90);
  assert.deepEqual((await ex(0)).sets.map(s => s.w), [90, 90, 90]);
  assert.equal(await wt(0, 2).inputValue(), "90", "the box on screen shows it");
  assert.match(await pg.locator("#notice").innerText(), /The next sets now use 90 lb/);
  assert.deepEqual((await ex(1)).sets.map(s => s.w), [50, 50], "other exercises stay as they are");
  // Going up from the middle: set 2 → 95; set 3 follows; set 1 (before it) stays.
  await setW(0, 1, 95);
  assert.deepEqual((await ex(0)).sets.map(s => s.w), [90, 95, 95]);
  assert.match(await pg.locator("#notice").innerText(), /The next set now uses 95 lb/);
  // A set already ticked is never rewritten by a later edit.
  await tap(0, 0);
  assert.equal((await ex(0)).sets[0].done, true);
  await setW(0, 1, 80);
  assert.deepEqual((await ex(0)).sets.map(s => s.w), [90, 80, 80], "set 1 was ticked at 90 and stays at 90");

  // 3) An effort box finishes the set: logged, reps in reserve = 10 minus the RPE, rest timer started. The green pill takes it back.
  assert.equal((await ex(0)).sets[1].done, false);
  assert.equal(await pg.locator('select[data-change="setRir"]').count(), 0, "no reps-in-reserve menu any more");
  await tap(0, 1, 8);
  const s1 = (await ex(0)).sets[1];
  assert.deepEqual([s1.done, s1.rir], [true, 2]);
  await pg.locator(".restbar").getByText(/Rest before set 3 of 3/).waitFor();
  assert.equal(await pg.locator('.rpe-done[data-ei="0"][data-si="1"]').innerText(), "2 RIR");
  await pg.locator('.rpe-done[data-ei="0"][data-si="1"]').dispatchEvent("click");
  const back = (await ex(0)).sets[1];
  assert.deepEqual([back.done, back.rir], [false, 2], "the pill takes the set back and keeps the effort");
  await tap(0, 1, 8);
  assert.equal((await ex(0)).sets[1].done, true);
  // Finishing the last set while an earlier one is still open does not fold the exercise; finishing the other one does.
  await tap(1, 1, 5);
  assert.deepEqual([(await ex(1)).closed, (await ex(1)).sets.map(s => s.done), (await ex(1)).sets[1].rir], [false, [false, true], 5], "the easiest box is 5 in reserve");
  await tap(1, 0, 10);
  assert.equal((await ex(1)).sets[0].rir, 0, "RPE 10 is nothing left: 0 in reserve");
  assert.equal((await ex(1)).closed, true);

  // 4) The last set completes the exercise: the card folds into one line.
  assert.equal((await ex(0)).closed, false);
  await tap(0, 2);
  assert.equal((await ex(0)).closed, true);
  await pg.locator("section.ex.closed", { hasText: "Barbell Back Squats" }).getByText(/3 sets logged/).waitFor();
  await noOverflow(pg, "folded exercise@390");

  // 5) Rating a cardio block (RPE) means it is done.
  await pg.locator('select[data-change="exEffort"][data-ei="2"]').selectOption("6");
  const cardio = await pg.evaluate(async () => { const e = (await import("./core.mjs")).T().active.exercises[2]; return { done: !!e.sets[0].completed, effort: e.effort, closed: !!e.closed }; });
  assert.deepEqual(cardio, { done: true, effort: 6, closed: true });
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

// ---------- Pain: the plan is inside the app; no email anywhere (7.25.0) ----------
test("pain: the chip, the Log pain sheet and Settings open a built-in pain plan; nothing points to an email (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await seedPlayer(ctx, { checkins: false });
  const P = await newPage(ctx), pg = P.page;
  await pg.goto(BASE); await pg.waitForSelector(".shell");
  await pg.evaluate(async () => {
    const c = await import("./core.mjs"), L = await import("./local-game.mjs");
    L.logPain(c.store, c.cur().id, { id: "pain-e2e-0001", exercise: "Barbell Back Squats", severity: 8, timing: "during", area: "Knee", note: "" }); c.persist(); c.ui.tab = "workouts"; c.render();
  });
  await pg.getByRole("button", { name: "Start This Workout" }).click();
  await pg.waitForSelector(".setrow, .compact-warm-row");
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.T().active.exercises = [{ ...c.makeExercise({ name: "Barbell Back Squats" }), kind: "lift", restSec: 90, sets: [{ reps: 5, weight: 100, completed: false }] }]; c.persist(); c.render(); });
  // The chip on the exercise opens the plan.
  const chip = pg.locator(".chip.pain-stop");
  await chip.waitFor();
  assert.match(await chip.innerText(), /see your pain plan/); assert.doesNotMatch(await chip.innerText(), /@|coach/i);
  await chip.dispatchEvent("click");
  const sheet = pg.locator(".sheet");
  await sheet.getByText("Pain plan").first().waitFor();
  const txt = await sheet.innerText();
  assert.match(txt, /Barbell Back Squats: stopped for now/); assert.match(txt, /every lift that loads your knee/i);
  assert.match(txt, /What to do now[\s\S]*Avoid:[\s\S]*Still fine:[\s\S]*Gentle care:/); assert.match(txt, /Coming back/); assert.match(txt, /Stop and get medical care if[\s\S]*Numbness/);
  assert.match(txt, /brings it back on its own around/);
  assert.doesNotMatch(txt, /@|help@batesai|ask a coach/i); assert.equal(await sheet.locator('a[href^="mailto"]').count(), 0);
  assert.equal(await sheet.locator('.chip[aria-pressed="true"]').innerText(), "Knee");
  await noOverflow(pg, "pain plan@390");
  await pg.screenshot({ path: SHOTS + "20-pain-plan-390.png" });
  // Pick another area: the tips and status change with it.
  await sheet.locator('[data-act="painPlanArea"][data-v="Shoulder"]').dispatchEvent("click");
  await pg.locator(".sheet .pain-plan").getByText(/Barbell Back Squats: stopped for now/).waitFor(); // exercise status stays: it is this lift's plan
  assert.match(await pg.locator(".sheet").innerText(), /Skip overhead pressing/);
  // Log how it feels → the Log pain sheet; it offers the plan, not an email.
  await pg.locator('[data-act="painPlanLog"]').dispatchEvent("click");
  await pg.locator(".sheet").getByText("Pain: Barbell Back Squats").waitFor();
  const logTxt = await pg.locator(".sheet").innerText();
  assert.match(logTxt, /Open your pain plan/); assert.doesNotMatch(logTxt, /@|help@batesai|coach or clinician/i);
  assert.equal(await pg.locator('.sheet a[href^="mailto"]').count(), 0);
  await pg.evaluate(async () => (await import("./core.mjs")).closeSheet());
  // Settings: a general guide, no exercise needed.
  await gotoTab(pg, "settings");
  await pg.getByRole("button", { name: "Injury and pain guide" }).click();
  await pg.locator(".sheet").getByText("Pain plan").first().waitFor();
  assert.match(await pg.locator(".sheet").innerText(), /Knee: protected for now/, "opens on the area you logged most recently");
  assert.match(await pg.locator(".sheet").innerText(), /Skip deep squats, lunges and jumping/);
  await pg.locator('.sheet [data-act="painPlanArea"][data-v="Shoulder"]').click();
  assert.match(await pg.locator(".sheet").innerText(), /No pain restriction/);
  assert.match(await pg.locator(".sheet").innerText(), /Skip overhead pressing/);
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

// ---------- Loads: bodyweight rows never start with a barbell weight (7.25.1) ----------
test("loads: a suspension row, an inverted row and push-ups start with no weight and an added-weight column; a barbell row still gets a weight (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await seedPlayer(ctx, { checkins: false });
  const P = await newPage(ctx), pg = P.page;
  await pg.goto(BASE); await pg.waitForSelector(".shell");
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.ui.tab = "workouts"; c.render(); });
  await pg.getByRole("button", { name: "Start This Workout" }).click();
  await pg.waitForSelector(".setrow, .compact-warm-row");
  // Build each exercise the way the app does: makeExercise, then the app's own starting-sets rule.
  const tracking = await pg.evaluate(async () => {
    const c = await import("./core.mjs"), PM = await import("./program-model.mjs"), t = c.T(), a = t.active;
    const mk = name => {
      const ex = { ...c.makeExercise({ name, sets: 3, repMin: 10, repMax: 15 }), kind: "lift", baseName: name, restSec: 90 };
      const rx = PM.prescribeSets(ex, t.customProgram, PM.mesoPosition(t), { sessions: t.sessions, profile: t.profile, unit: "lb" });
      return Object.assign(ex, { sets: rx.sets, coachNote: rx.note });
    };
    a.exercises = [mk("Suspension Rows"), mk("Inverted Rows"), mk("Push-ups"), mk("Barbell Rows")];
    c.persist(); c.render();
    return a.exercises.map(e => e.tracking);
  });
  assert.deepEqual(tracking, ["bodyweight", "bodyweight", "bodyweight", "weighted"]);
  const cards = await pg.locator(".card.ex").evaluateAll(els => els.map(el => ({
    head: el.querySelector(".sethead")?.textContent || "",
    weights: [...el.querySelectorAll('input[data-change="setWeight"]')].map(i => i.value),
    note: el.querySelector("p.caption.coach")?.textContent || "" })));
  assert.equal(cards.length, 4);
  for (const i of [0, 1, 2]) {
    assert.match(cards[i].head, /\+(LB|KG)/, `card ${i} asks for added weight, not a lifted weight`);
    assert.ok(cards[i].weights.length === 3 && cards[i].weights.every(w => w === ""), `card ${i} starts with no weight: ${cards[i].weights}`);
    assert.match(cards[i].note, /No weight needed: your own bodyweight is the load/, `card ${i} says so in words`);
    assert.doesNotMatch(cards[i].note, /pick a weight|Estimated from your profile/);
  }
  assert.doesNotMatch(cards[3].head, /\+(LB|KG)/);
  assert.doesNotMatch(cards[3].note, /No weight needed/);
  assert.ok(cards[3].weights.every(w => Number(w) > 0), "a barbell row still starts with a weight");
  await pg.screenshot({ path: SHOTS + "21-bodyweight-rows-390.png" });
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

// ---------- Tabata: a built-in timer with a different beep for each part, and reps as a total (7.26.0) ----------
test("tabata: the timer runs a whole Tabata with its own beeps, pauses, logs every round, and reps are a total or a lowest and highest (390, touch)", async () => {
  const TT = await import("../../tabata-timer.mjs");
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  // A fake speaker that remembers every note it is asked to play.
  await ctx.addInitScript(() => {
    window.__tones = [];
    class FakeAudio {
      constructor() { this.currentTime = 0; this.state = "running"; this.destination = {}; }
      resume() {}
      createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
      createOscillator() { const o = { type: "", frequency: { value: 0 }, connect() {}, stop() {}, start() { window.__tones.push(Math.round(o.frequency.value)); } }; return o; }
    }
    window.AudioContext = FakeAudio; window.webkitAudioContext = FakeAudio;
  });
  await seedPlayer(ctx, { checkins: false });
  const P = await newPage(ctx), pg = P.page;
  await pg.goto(BASE); await pg.waitForSelector(".shell");
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.ui.tab = "workouts"; c.render(); });
  await pg.getByRole("button", { name: "Start This Workout" }).click();
  await pg.waitForSelector(".setrow, .compact-warm-row");
  // A Tabata, then a lift, built the way the app builds them.
  await pg.evaluate(async () => {
    const c = await import("./core.mjs"), PM = await import("./program-model.mjs"), PT = await import("./plan-text.mjs"), a = c.T().active;
    const mk = text => { const ex = { ...c.makeExercise(PT.parseTarget(text)), kind: "metcon" }; const rx = PM.prescribeSets(ex, null, null, {}); return Object.assign(ex, { sets: rx.sets, coachNote: rx.note }); };
    a.exercises = [mk("Tabata: Burpees, Air Squats"), mk("Tabata: Push-ups"), { ...c.makeExercise({ name: "Barbell Back Squats" }), kind: "lift", restSec: 90, sets: [{ reps: 5, weight: 100, completed: false }] }];
    c.persist(); c.render();
  });
  const card = i => pg.locator(".tabata-card").nth(i);
  const box = i => card(i).locator(".tabata");
  const word = i => card(i).locator(".tb-word"), clock = i => card(i).locator(".tb-clock");
  const click = (loc) => loc.dispatchEvent("click");
  const tones = () => pg.evaluate(() => window.__tones.slice());
  // The colour fades over 0.15 s of real time (the fake clock only moves the page's timers), so let the fade finish first.
  const bg = async i => { await new Promise(r => setTimeout(r, 400)); return box(i).evaluate(el => getComputedStyle(el).backgroundColor); };

  // 1) The card: a timer, three reps boxes, no row per round.
  assert.equal(await pg.locator(".tabata-card").count(), 2);
  assert.equal(await box(0).getAttribute("data-phase"), "idle");
  assert.equal((await word(0).textContent()).trim(), "READY?");
  assert.equal((await clock(0).textContent()).trim(), "4:00");
  assert.equal(await card(0).locator('input[data-change="setReps"]').count(), 0, "no reps box for each round");
  assert.equal(await card(0).locator('input[data-change="tabataReps"]').count(), 3, "total, lowest, highest");
  assert.deepEqual(await card(0).locator(".tb-reps-grid label").allTextContents().then(a => a.map(t => t.replace(/\s+/g, " ").trim())), ["Total reps", "Lowest round", "Highest round"]);
  assert.match(await card(0).locator(".chip.hint").first().textContent(), /^Burpees \+ Air Squats$/, "the chip names the moves, with no per-round reps");
  assert.match(await card(0).locator(".coach").first().textContent(), /Tap Start timer/);
  assert.equal(await pg.getByRole("button", { name: "Complete Exercise" }).count(), 0);
  await card(0).locator(".tb-sounds summary").click();
  assert.equal(await card(0).locator('[data-act="tabataHear"]').count(), 7, "every beep can be played from the list");
  await pg.screenshot({ path: SHOTS + "22-tabata-idle-390.png" });

  // 2) Hear a beep from the list (works before the timer starts).
  await click(card(0).locator('[data-act="tabataHear"][data-cue="work"]'));
  assert.deepEqual(await tones(), [784, 1319]);
  await pg.evaluate(() => { window.__tones.length = 0; });

  // 3) Start. From here the page clock is ours to move.
  await pg.clock.install();
  await click(card(0).locator('[data-act="tabataStart"]'));
  assert.equal(await box(0).getAttribute("data-phase"), "prep");
  assert.equal((await word(0).textContent()).trim(), "GET READY");
  assert.deepEqual(await tones(), [523], "one soft note as it starts");
  await pg.clock.runFor(10000);
  assert.equal(await box(0).getAttribute("data-phase"), "work");
  assert.equal((await word(0).textContent()).trim(), "WORK");
  assert.match(await card(0).locator(".tb-line").textContent(), /Round 1 of 8 · Burpees/);
  assert.equal(await bg(0), "rgb(229, 54, 44)", "work is red");
  assert.deepEqual((await tones()).slice(-2), [784, 1319], "two rising beeps for GO");
  await pg.screenshot({ path: SHOTS + "23-tabata-work-390.png" });
  await pg.clock.runFor(20000);
  assert.equal(await box(0).getAttribute("data-phase"), "rest");
  assert.equal((await word(0).textContent()).trim(), "REST");
  assert.equal(await bg(0), "rgb(43, 127, 208)", "rest is blue");
  assert.deepEqual((await tones()).slice(-2), [523, 330], "two falling beeps for REST");
  assert.match(await card(0).locator(".tb-line").textContent(), /Next: round 2 of 8 · Air Squats/, "two moves take turns");

  // 4) Pause holds the clock; resume carries on from the same second.
  await pg.clock.runFor(4000);
  const held = (await clock(0).textContent()).trim(), beepsBefore = (await tones()).length;
  await click(card(0).locator('[data-act="tabataPause"]'));
  assert.match(await word(0).textContent(), /PAUSED · REST/);
  await pg.clock.runFor(30000);
  assert.equal((await clock(0).textContent()).trim(), held, "paused: the clock does not move");
  assert.equal((await tones()).length, beepsBefore, "paused: no beeps");
  await click(card(0).locator('[data-act="tabataResume"]'));
  await pg.clock.runFor(1000);
  assert.ok(Number((await clock(0).textContent()).trim()) < Number(held), "resumed: counting down again");

  // 5) Run it out. Every beep, in order, exactly once.
  await pg.clock.runFor(205500); // 240 s in all; 35 s of it has run

  assert.equal(await box(0).getAttribute("data-phase"), "done");
  assert.equal((await word(0).textContent()).trim(), "DONE!");
  assert.equal(await bg(0), "rgb(30, 140, 105)", "done is green");
  const all = TT.cuesBetween(TT.buildPlan(), -1, 240000).flatMap(c => TT.CUES[c.cue].tones.map(t => Math.round(t.hz)));
  assert.deepEqual((await tones()), all, "the beeps played are exactly the plan's beeps, in order");
  assert.equal(all.length, 84, "84 notes in a whole Tabata");
  assert.deepEqual((await tones()).slice(-4), [523, 659, 784, 1047], "a rising run to finish");

  // 6) Every round is logged for them; the break before the next exercise starts; nothing asks for reps per round.
  const state = await pg.evaluate(async () => { const e = (await import("./core.mjs")).T().active.exercises[0]; return { sets: e.sets.length, done: e.sets.filter(s => s.completed).length, closed: !!e.closed }; });
  assert.deepEqual(state, { sets: 8, done: 8, closed: false });
  assert.match(await card(0).locator(".tb-logged").textContent(), /Logged · 8 of 8 rounds · add your reps above/);
  assert.equal(await pg.locator(".restbar").count(), 1, "the break before the next exercise is running");
  assert.match(await pg.locator(".restbar").textContent(), /Tabata: Push-ups|Push-ups/);

  // 7) Reps: a total...
  const reps = async () => pg.evaluate(async () => { const c = await import("./core.mjs"), a = c.T().active, e = a.exercises[0]; return { sets: e.sets.map(s => s.reps), sum: e.sets.reduce((n, s) => n + s.reps, 0), workoutReps: a.reps, xp: a.xp }; });
  const xp0 = (await reps()).xp;
  await card(0).locator('input[data-field="total"]').fill("96"); await card(0).locator('input[data-field="total"]').dispatchEvent("change");
  let r = await reps();
  assert.deepEqual(r.sets, [12, 12, 12, 12, 12, 12, 12, 12]); assert.equal(r.workoutReps, 96);
  assert.ok(r.xp > xp0, "the reps earn XP");
  assert.match(await card(0).locator(".tb-logged").textContent(), /8 of 8 rounds · 96 reps/);
  assert.match(await card(0).locator(".caption").last().textContent(), /96 reps in all/);
  // ...changed to a different total does not count the first one twice.
  await card(0).locator('input[data-field="total"]').fill("100"); await card(0).locator('input[data-field="total"]').dispatchEvent("change");
  r = await reps(); assert.equal(r.sum, 100); assert.equal(r.workoutReps, 100, "100, not 196");
  // ...or the lowest and highest round.
  await card(0).locator('input[data-field="total"]').fill(""); await card(0).locator('input[data-field="total"]').dispatchEvent("change");
  await card(0).locator('input[data-field="low"]').fill("8"); await card(0).locator('input[data-field="low"]').dispatchEvent("change");
  await card(0).locator('input[data-field="high"]').fill("14"); await card(0).locator('input[data-field="high"]').dispatchEvent("change");
  r = await reps(); assert.equal(r.sum, 88); assert.equal(r.workoutReps, 88);
  assert.match(await card(0).locator(".caption").last().textContent(), /≈ 88 reps: halfway between your lowest and highest round/);
  await pg.screenshot({ path: SHOTS + "24-tabata-done-390.png" });

  // 8) Done without the timer: one tap logs all the rounds.
  assert.equal(await box(1).getAttribute("data-phase"), "idle");
  await click(card(1).locator('[data-act="tabataLog"]'));
  assert.match(await card(1).locator(".tb-logged").textContent(), /Logged · 8 of 8 rounds/);

  // 9) Sound off: the clock still runs and logs, silently.
  await pg.evaluate(() => { window.__tones.length = 0; });
  const c2 = pg.locator(".tabata-card").nth(0);
  await click(c2.locator('[data-act="tabataSound"]'));
  assert.match(await c2.locator('[data-act="tabataSound"]').textContent(), /Sound off/);
  assert.equal(await pg.evaluate(async () => (await import("./core.mjs")).T().settings.restSound), false);
  await click(c2.locator('[data-act="tabataReset"]'));
  await click(c2.locator('[data-act="tabataStart"]'));
  await pg.clock.runFor(15000);
  assert.deepEqual(await tones(), [], "no beeps with the sound switched off");
  assert.equal(await box(0).getAttribute("data-phase"), "work", "the clock still runs");
  await click(c2.locator('[data-act="tabataReset"]'));
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

// ---------- Rewards: XP is joyful and fast (7.27.0) ----------
const fakeSpeaker = () => {
  window.__tones = [];
  class FakeAudio {
    constructor() { this.currentTime = 0; this.state = "running"; this.destination = {}; }
    resume() {}
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
    createOscillator() { const o = { type: "", frequency: { value: 0 }, connect() {}, stop() {}, start() { window.__tones.push(Math.round(o.frequency.value)); } }; return o; }
  }
  window.AudioContext = FakeAudio; window.webkitAudioContext = FakeAudio;
};
async function startRewardsWorkout(ctx) {
  await seedPlayer(ctx, { checkins: false });
  const P = await newPage(ctx), pg = P.page;
  await pg.goto(BASE); await pg.waitForSelector(".shell");
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.ui.tab = "workouts"; c.render(); });
  await pg.getByRole("button", { name: "Start This Workout" }).click();
  await pg.waitForSelector(".setrow, .compact-warm-row");
  await pg.evaluate(async () => {
    const c = await import("./core.mjs"), a = c.T().active;
    const lift = (name, n) => ({ ...c.makeExercise({ name }), kind: "lift", restSec: 90, sets: Array.from({ length: n }, () => ({ reps: 5, weight: 100, completed: false })) });
    a.exercises = [lift("Barbell Back Squats", 3), lift("Leg Curls", 2)];
    c.persist(); c.render();
  });
  return P;
}
test("rewards: every set pops a +XP bubble with sparkles and quick notes, combos and finished exercises get bigger ones, all gone in about a second and never in the way (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(fakeSpeaker);
  const P = await startRewardsWorkout(ctx), pg = P.page;
  const tap = (ei, si, r = 8) => pg.locator(`[data-act="rpe"][data-ei="${ei}"][data-si="${si}"][data-r="${r}"]`).dispatchEvent("click"); // an effort box finishes the set
  const joy = () => pg.evaluate(() => ({ bubbles: [...document.querySelectorAll("#joy .joy-xp")].map(b => ({ main: b.querySelector("b").textContent, sub: b.querySelector("small")?.textContent || "", cls: b.className })), sparks: document.querySelectorAll("#joy .joy-spark").length, stars: document.querySelectorAll("#joy .joy-spark.star").length, left: document.querySelectorAll("#joy > *").length }));
  const tones = () => pg.evaluate(() => window.__tones.slice());
  const state = () => pg.evaluate(async () => { const a = (await import("./core.mjs")).T().active; return { xp: a.xp, combo: a.combo }; });
  const LADDER = [523, 587, 659, 784, 880, 1047];

  // 1) A plain set: bubble, sparkles, two notes on the ladder, and the counter counts up to the true XP.
  const t0 = Date.now(); await tap(0, 0);
  await pg.waitForSelector("#joy .joy-xp");
  let j = await joy(), s = await state();
  assert.equal(j.bubbles.length, 1);
  assert.equal(j.bubbles[0].main, `+${s.xp} XP`, "the bubble shows the XP this set earned");
  assert.match(j.bubbles[0].cls, /joy-t1/);
  assert.ok(j.sparks >= 5 && j.sparks <= 8, `sparkles: ${j.sparks}`);
  let n = await tones(); assert.equal(n.length, 2); assert.ok(n.every(h => LADDER.includes(h)), `notes ${n}`);
  await pg.screenshot({ path: SHOTS + "25-xp-pop-390.png" });
  assert.equal(await pg.evaluate(() => getComputedStyle(document.getElementById("joy")).pointerEvents), "none", "the effects layer takes no taps");
  // The next ✓ box is still the thing under the finger while the bubble is in the air.
  const hit = await pg.evaluate(() => { const b = document.querySelector('[data-act="rpe"][data-ei="0"][data-si="1"][data-r="8"]').getBoundingClientRect(); return document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('[data-act="rpe"]')?.dataset.si; });
  assert.equal(hit, "1");
  await pg.waitForFunction(() => document.querySelectorAll("#joy > *").length === 0, null, { timeout: 1500 });
  assert.ok(Date.now() - t0 < 1700, `a set's whole effect is over in ${Date.now() - t0} ms`);
  assert.equal((await pg.locator("#xpChip .xpnum").textContent()).replace(/,/g, ""), String(s.xp), "the counter ends on the real number");
  assert.match(await pg.locator("#joy-live").textContent(), /^\+\d+ XP/, "screen readers are told");

  // 2) Second set in a row: a combo, warmer and bigger, notes climb a step.
  await pg.evaluate(() => { window.__tones.length = 0; });
  await tap(0, 1);
  await pg.waitForSelector("#joy .joy-xp");
  j = await joy(); assert.equal(j.bubbles[0].sub, "Combo x2"); assert.match(j.bubbles[0].cls, /joy-t2/);
  n = await tones(); assert.equal(n.length, 3, "a combo is three rising notes"); assert.ok(n[0] < n[1] && n[1] < n[2]);
  await pg.waitForFunction(() => document.querySelectorAll("#joy > *").length === 0, null, { timeout: 1500 });

  // 3) The last set finishes the exercise: gold bubble, stars, a quick run of four notes, and the card folds.
  await pg.evaluate(() => { window.__tones.length = 0; });
  await tap(0, 2);
  await pg.waitForSelector("#joy .joy-xp");
  j = await joy(); assert.match(j.bubbles[0].sub, /Exercise complete! · Combo x3/); assert.match(j.bubbles[0].cls, /joy-t3/);
  assert.ok(j.stars >= 1, "gold bursts have stars"); assert.ok(j.sparks >= 12);
  assert.deepEqual(await tones(), [784, 988, 1175, 1568]);
  // The widest bubble, at its biggest, must sit fully on the screen even when the ✓ box is at the right edge.
  await pg.waitForTimeout(260);
  const fit = await pg.evaluate(() => { const r = document.querySelector("#joy .joy-xp").getBoundingClientRect(); return { l: r.left, r: r.right, w: innerWidth }; });
  assert.ok(fit.l >= 0 && fit.r <= fit.w, `the gold bubble is on screen: ${fit.l} to ${fit.r} of ${fit.w}`);
  await pg.screenshot({ path: SHOTS + "26-xp-exercise-complete-390.png" });
  await pg.waitForFunction(() => document.querySelectorAll("#joy > *").length === 0, null, { timeout: 1500 });
  assert.equal(await pg.evaluate(async () => !!(await import("./core.mjs")).T().active.exercises[0].closed), true);

  // 4) Switch the sound off: still sparkles, no notes. Switch the pop-ups off: nothing at all.
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.T().settings.joySound = false; c.persist(); });
  await pg.evaluate(() => { window.__tones.length = 0; });
  await tap(1, 0);
  await pg.waitForSelector("#joy .joy-xp");
  assert.deepEqual(await tones(), [], "celebration sounds off: silent");
  await pg.waitForFunction(() => document.querySelectorAll("#joy > *").length === 0, null, { timeout: 1500 });
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.T().settings.xpPopups = false; c.persist(); });
  await tap(1, 1);
  await pg.waitForTimeout(250);
  assert.equal((await joy()).left, 0, "XP pop-ups off: nothing is drawn");
  assert.deepEqual(await tones(), []);
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

test("rewards: finishing the workout rains confetti, plays a fanfare and counts the XP up while Done works at once; levelling up has its own (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(fakeSpeaker);
  const P = await startRewardsWorkout(ctx), pg = P.page;
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.T().settings.xpPopups = false; c.persist(); }); // quiet per-set pops: only the finish is under test
  await pg.evaluate(async () => { const a = (await import("./core.mjs")).T().active; a.exercises.forEach(e => e.sets.forEach(s => { s.completed = true; s.completedAt = Date.now(); })); a.xp = 40; a.vol = 1500; a.reps = 25; const c = await import("./core.mjs"); c.persist(); c.render(); });
  await pg.evaluate(() => { window.__tones.length = 0; });
  await pg.locator('[data-act="finishWorkout"]').dispatchEvent("click");
  await pg.waitForSelector("#sumXP");
  assert.deepEqual(await pg.evaluate(() => [...new Set([...document.querySelectorAll(".sheet .joy-in")].map(t => getComputedStyle(t).opacity))]), ["1"], "the results are readable on the very first frame (tiles only move, they never start invisible)");
  // Confetti is in the air at once, and the buttons work from the first frame.
  await pg.waitForFunction(() => document.querySelectorAll("#joy .joy-conf").length >= 40, null, { timeout: 1000 });
  assert.deepEqual((await pg.evaluate(() => window.__tones.slice())), [523, 659, 784, 1047, 1047, 1319, 1568], "the fanfare");
  const target = await pg.evaluate(async () => (await import("./core.mjs")).ui.sheet.res.xpGained);
  await pg.waitForFunction(t => document.getElementById("sumXP").textContent === `+${t}`, target, { timeout: 1500 });
  assert.ok(target > 0, "the session earned XP");
  // Once the tiles have popped in they are fully there (nothing is left invisible), with confetti still falling.
  await pg.waitForTimeout(450);
  assert.deepEqual(await pg.evaluate(() => [...document.querySelectorAll(".sheet .joy-in")].map(t => getComputedStyle(t).opacity)).then(o => [...new Set(o)]), ["1"], "the summary tiles are all visible");
  assert.ok(await pg.evaluate(() => document.querySelectorAll("#joy .joy-conf").length) > 0, "still raining");
  await pg.screenshot({ path: SHOTS + "27-summary-confetti-390.png" });
  assert.equal(await pg.locator(".sheet .stat").count(), 3);
  // Everything is gone inside 2.5 s of the sheet opening.
  await pg.waitForFunction(() => document.querySelectorAll("#joy > *").length === 0, null, { timeout: 2800 });
  // A level-up has its own, bigger celebration.
  await pg.evaluate(() => { window.__tones.length = 0; });
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.openSheet("levelup", { level: 7 }); });
  await pg.waitForSelector(".alert.levelup");
  assert.match(await pg.locator(".alert.levelup small").first().textContent(), /LEVEL UP/);
  await pg.waitForFunction(() => document.querySelectorAll("#joy .joy-conf").length >= 60, null, { timeout: 1000 });
  assert.equal((await pg.evaluate(() => window.__tones.slice())).length, 9, "the level-up fanfare");
  await pg.waitForTimeout(650); // the alert has popped in; the picture is of the settled card with confetti around it
  assert.equal(await pg.evaluate(() => getComputedStyle(document.querySelector(".alert.levelup")).opacity), "1", "the level-up card is fully visible");
  await pg.screenshot({ path: SHOTS + "28-levelup-390.png" });
  await pg.locator('.alert.levelup [data-act="closeSheet"]').dispatchEvent("click");
  await pg.waitForFunction(() => !document.querySelector(".alert.levelup"));
  // It celebrates once: re-opening the same render does not repeat it.
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

test("rewards: with reduce-motion on, nothing flies; the plain +XP text shows as before (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  await ctx.addInitScript(fakeSpeaker);
  const P = await startRewardsWorkout(ctx), pg = P.page;
  await pg.locator('[data-act="rpe"][data-ei="0"][data-si="0"][data-r="8"]').dispatchEvent("click");
  await pg.locator("#notice.show").waitFor();
  assert.match(await pg.locator("#notice").textContent(), /^\+\d+ XP/);
  assert.equal(await pg.locator("#joy .joy-xp, #joy .joy-spark").count(), 0, "no bubbles or sparkles");
  const s = await pg.evaluate(async () => (await import("./core.mjs")).T().active.xp);
  assert.equal((await pg.locator("#xpChip .xpnum").textContent()).replace(/,/g, ""), String(s), "the counter just shows the number");
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

test("rewards: if a celebration breaks on someone's phone (no audio, no animation, a layout error), the set is still saved and ticked, and the results still show (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    const broken = () => { throw new Error("audio broke"); };
    window.AudioContext = window.webkitAudioContext = function () { return { state: "running", currentTime: 0, destination: {}, createOscillator: broken, createGain: broken }; };
    const animate = Element.prototype.animate;
    Element.prototype.animate = function () { if (this.closest?.("#joy")) throw new Error("no animation here"); return animate.apply(this, arguments); };
    const ow = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth");
    Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, get() { if (this.classList.contains("joy-xp")) throw new Error("layout failed"); return ow.get.call(this); } });
  });
  const P = await startRewardsWorkout(ctx), pg = P.page;
  const st = () => pg.evaluate(async () => { const a = (await import("./core.mjs")).T().active; return { done: a.exercises.map(e => e.sets.filter(x => x.completed).length), xp: a.xp }; });
  await pg.locator('[data-act="rpe"][data-ei="0"][data-si="0"][data-r="8"]').dispatchEvent("click");
  await pg.waitForTimeout(150);
  let s = await st(); assert.deepEqual(s.done, [1, 0], "the tick registered even though the celebration threw"); assert.ok(s.xp > 0, "and its XP counted");
  assert.equal(await pg.locator('.setrow.done [data-act="toggleSet"][data-ei="0"][data-si="0"]').count() > 0, true, "the effort box shows as done");
  await pg.reload(); await pg.waitForSelector(".shell");
  assert.deepEqual((await st()).done, [1, 0], "it was saved to the phone, not only held in memory");
  // The rest of the workout, then Finish: the summary has the real numbers and the workout is in the history.
  for (const [ei, si] of [[0, 1], [0, 2], [1, 0], [1, 1]]) { await pg.evaluate(async ([ei, si]) => { const c = await import("./core.mjs"); c.ui.tab = "workouts"; c.ui.workoutClosed = false; c.T().active.exercises.forEach(e => { e.closed = false; }); c.render(); }, [ei, si]); await pg.locator(`[data-act="rpe"][data-ei="${ei}"][data-si="${si}"][data-r="8"]`).dispatchEvent("click"); await pg.waitForTimeout(60); }
  assert.deepEqual((await st()).done, [3, 2]);
  await pg.locator('[data-act="finishWorkout"]').dispatchEvent("click");
  await pg.waitForSelector("#sumXP");
  const target = await pg.evaluate(async () => (await import("./core.mjs")).ui.sheet.res.xpGained);
  await pg.waitForFunction(t => document.getElementById("sumXP").textContent === `+${t}`, target, { timeout: 2500 });
  assert.match(await pg.locator(".sheet .stats3").innerText(), /Sets\s*5/);
  await pg.reload(); await pg.waitForSelector(".shell");
  assert.equal(await pg.evaluate(async () => (await import("./core.mjs")).T().sessions.length), 1, "the finished workout is in the history after a reload");
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

// ---------- Exercise timers and the purposeful cardio choice (7.28.0) ----------
/** A workout of timed things built the way the app builds them: a plank, a bike block, a drill, intervals, an AMRAP and an EMOM. */
async function startTimedWorkout(ctx) {
  await seedPlayer(ctx, { checkins: false });
  const P = await newPage(ctx), pg = P.page;
  await pg.goto(BASE); await pg.waitForSelector(".shell");
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.ui.tab = "workouts"; c.render(); });
  await pg.getByRole("button", { name: "Start This Workout" }).click();
  await pg.waitForSelector(".setrow, .compact-warm-row");
  await pg.evaluate(async () => {
    const c = await import("./core.mjs"), PM = await import("./program-model.mjs"), PT = await import("./plan-text.mjs"), a = c.T().active;
    const timed = (name, kind, n, secs) => ({ ...c.makeExercise({ name, kind, seconds: secs, sets: n }), kind, tracking: "timed", sets: Array.from({ length: n }, () => ({ reps: 0, weight: 0, durationSecs: secs, completed: false })) });
    const mk = text => { const ex = { ...c.makeExercise(PT.parseTarget(text)), kind: "metcon" }; const rx = PM.prescribeSets(ex, null, null, {}); return Object.assign(ex, { sets: rx.sets, coachNote: rx.note }); };
    a.exercises = [timed("Plank", null, 2, 20), timed("Zone 2 Cardio (Bike)", "cardio", 1, 600), timed("Warm-up: Leg Swings (10 each leg)", "warmup", 1, 60),
      timed("Finisher: 10 s hard / 5 s easy (Bike)", "intervals", 3, 10), mk("AMRAP 3: Burpees 10, Air Squats 10")];
    c.persist(); c.render();
  });
  return P;
}
test("exercise timers: a Start button on timed exercises, a bar with its own beeps, sets that tick themselves, pause, log early, and one timer at a time (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(fakeSpeaker);
  const P = await startTimedWorkout(ctx), pg = P.page;
  const click = loc => loc.dispatchEvent("click");
  const tones = () => pg.evaluate(() => window.__tones.slice());
  const bar = pg.locator(".workbar"), word = () => bar.locator(".wb-word").innerText(), clockText = () => bar.locator(".wb-clock").innerText();
  const done = (ei) => pg.evaluate(async ei => (await import("./core.mjs")).T().active.exercises[ei].sets.map(s => !!s.completed), ei);
  const startBtn = ei => pg.locator(`[data-act="workStart"][data-ei="${ei}"]`);

  // 1) Which exercises get a Start button, in plain words. A rep drill gets none.
  assert.match(await startBtn(0).innerText(), /Start set 1 · 20 s/);
  assert.match(await startBtn(1).innerText(), /Start 10 min timer/);
  assert.equal(await startBtn(2).count(), 0, "leg swings are done by reps, not by the clock");
  assert.match(await startBtn(3).innerText(), /Start intervals · 3 × 10 s/);
  assert.match(await startBtn(4).innerText(), /Start 3 min AMRAP clock/);
  assert.equal(await bar.count(), 0, "no bar until a timer starts");
  await pg.screenshot({ path: SHOTS + "29-work-timer-start-390.png" });

  // 2) A hold: get ready, hold, set ticks itself, the bar goes, the rest timer starts.
  await pg.clock.install();
  await click(startBtn(0));
  assert.equal(await bar.count(), 1);
  assert.equal(await bar.getAttribute("data-phase"), "prep");
  assert.equal(await word(), "GET READY");
  assert.deepEqual(await tones(), [523], "one soft note as it starts");
  await pg.clock.runFor(5000);
  assert.equal(await word(), "HOLD");
  assert.equal(await bar.getAttribute("data-phase"), "work");
  assert.deepEqual((await tones()).slice(-2), [784, 1319], "two rising beeps for GO");
  assert.match(await bar.locator(".wb-line").innerText(), /Plank · set 1/);
  await pg.clock.runFor(5000);
  assert.equal(await clockText(), "0:15", "20 s hold, 5 s in");
  await pg.screenshot({ path: SHOTS + "30-work-timer-running-390.png" });
  assert.equal(await pg.locator(".workbar").boundingBox().then(b => b.y >= 0 && b.y + b.height < 844), true, "the bar is in view when it starts");
  // Scrolled all the way down, the bar stays stuck under the tab row at the top.
  await pg.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await pg.waitForTimeout(100);
  assert.equal(await pg.locator(".workbar").boundingBox().then(b => b.y >= 0 && b.y < 120), true, "the bar stays at the top of the screen while the page scrolls");
  await pg.evaluate(() => window.scrollTo(0, 0));
  await noOverflow(pg, "work bar@390");
  await pg.clock.runFor(15500);
  assert.deepEqual(await done(0), [true, false], "the set ticked itself when the hold ended");
  assert.equal(await bar.count(), 0, "and the bar went");
  assert.deepEqual((await tones()).slice(-6, -2), [523, 659, 784, 1047], "a rising run for finished, then the set's own two notes (every finished set sounds, since 7.31.0)");
  assert.ok(await pg.locator(".restbar").count() >= 1, "the usual rest timer started after the set");
  assert.match(await startBtn(0).innerText(), /Start set 2 · 20 s/, "the next set has its own Start");

  // 3) Pause holds the clock; Resume carries on; Log early logs what was done.
  await click(startBtn(0));
  assert.equal(await pg.locator(".restbar").count(), 0, "starting a timer clears the rest timer");
  await pg.clock.runFor(5000 + 8000);
  await click(pg.locator('[data-act="workPause"]'));
  assert.match(await word(), /PAUSED · HOLD/);
  const held = await clockText();
  await pg.clock.runFor(30000);
  assert.equal(await clockText(), held, "paused: the clock does not move");
  await click(pg.locator('[data-act="workResume"]'));
  await pg.clock.runFor(1000);
  assert.notEqual(await clockText(), held, "resumed: counting down again");
  await click(pg.locator('[data-act="workPause"]'));
  assert.match(await pg.locator('[data-act="workLog"]').innerText(), /^Log 0:09$/);
  await click(pg.locator('[data-act="workLog"]'));
  assert.deepEqual(await done(0), [true, true]);
  assert.equal(await pg.evaluate(async () => (await import("./core.mjs")).T().active.exercises[0].sets[1].durationSecs), 9, "logged the nine seconds it ran");
  assert.equal(await bar.count(), 0);

  // 4) Long cardio: starts at once, tells you halfway and the last minute, ticks at the end. Sound off keeps it silent.
  await pg.evaluate(() => { window.__tones.length = 0; });
  await click(startBtn(1));
  assert.equal(await bar.getAttribute("data-phase"), "steady");
  assert.equal(await word(), "STEADY");
  assert.equal(await clockText(), "10:00");
  assert.deepEqual(await tones(), [784, 1319], "a GO to begin: no get-ready for a long block");
  await click(pg.locator('[data-act="workStart"][data-ei="3"]'));
  assert.match(await pg.locator("#notice").innerText(), /already on/, "one timer at a time");
  await pg.clock.runFor(300000);
  assert.deepEqual((await tones()).slice(-2), [587, 740], "halfway chime");
  await pg.clock.runFor(240000);
  assert.deepEqual((await tones()).slice(-3), [440, 440, 440], "a minute to go");
  await pg.clock.runFor(60500);
  assert.deepEqual(await done(1), [true]);
  assert.equal(await bar.count(), 0);

  // 5) Intervals: every hard part ticks its set; the last bar says last.
  await pg.evaluate(() => { window.__tones.length = 0; });
  await click(startBtn(3));
  await pg.clock.runFor(5000);
  assert.equal(await word(), "HARD");
  assert.match(await bar.locator(".wb-line").innerText(), /Hard 1 of 3 · 10 s/);
  await pg.clock.runFor(10000);
  assert.deepEqual(await done(3), [true, false, false], "the first hard part ticked its set");
  assert.equal(await word(), "EASY");
  assert.equal(await bar.getAttribute("data-phase"), "rest");
  await pg.clock.runFor(5000 + 10000 + 5000 + 100);
  assert.deepEqual(await done(3), [true, true, false]);
  await pg.clock.runFor(10000);
  assert.deepEqual(await done(3), [true, true, true]);
  assert.equal(await bar.count(), 0);

  // 6) An AMRAP only keeps time. The score stays yours; nothing is ticked for you.
  await pg.evaluate(() => { window.__tones.length = 0; });
  await click(startBtn(4));
  assert.equal(await word(), "GET READY");
  await pg.clock.runFor(10000);
  assert.match(await bar.locator(".wb-line").innerText(), /AMRAP 3 min · Burpees \+ Air Squats/, "the moves are on the bar");
  await pg.clock.runFor(180000 + 200);
  assert.equal(await bar.count(), 0);
  assert.match(await pg.locator("#notice").innerText(), /Time! Log your rounds/);
  assert.deepEqual(await done(4), [], "no sets were ticked for you");
  assert.deepEqual((await tones()).slice(-4), [523, 659, 784, 1047]);

  // 7) The sound switch: the clock still runs, silently.
  await pg.evaluate(() => { window.__tones.length = 0; });
  await click(startBtn(4));
  await click(pg.locator('[data-act="workSound"]'));
  assert.match(await pg.locator('[data-act="workSound"]').innerText(), /🔇/);
  await pg.clock.runFor(20000);
  assert.deepEqual(await tones(), [523], "only the start note, played before the switch");
  await click(pg.locator('[data-act="workPause"]')); await click(pg.locator('[data-act="workCancel"]'));
  assert.equal(await bar.count(), 0);
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

test("exercise timers: a timer survives a reload, and one that ended while the phone slept ticks its set when the app opens (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(fakeSpeaker);
  const P = await startTimedWorkout(ctx), pg = P.page;
  await pg.locator('[data-act="workStart"][data-ei="1"]').dispatchEvent("click");
  assert.equal(await pg.locator(".workbar").count(), 1);
  await pg.reload(); await pg.waitForSelector(".shell");
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.ui.tab = "workouts"; c.ui.workoutClosed = false; c.render(); });
  assert.equal(await pg.locator(".workbar").count(), 1, "the timer is still there after a reload");
  assert.match(await pg.locator(".wb-line").innerText(), /Zone 2 Cardio \(Bike\)/);
  // Pretend the phone slept for longer than the block, then open the app.
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.T().active.workTimer.startedAt -= 11 * 60 * 1000; c.persist(); });
  await pg.reload(); await pg.waitForSelector(".shell");
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.ui.tab = "workouts"; c.ui.workoutClosed = false; c.render(); });
  for (let i = 0; i < 50; i++) { // the first tick after opening finishes the block
    if (await pg.evaluate(async () => (await import("./core.mjs")).T().active.exercises[1].sets[0].completed === true)) break;
    await pg.waitForTimeout(100);
  }
  assert.equal(await pg.evaluate(async () => (await import("./core.mjs")).T().active.exercises[1].sets[0].completed), true, "the block ended while away, so its set is ticked");
  assert.equal(await pg.locator(".workbar").count(), 0, "the finished timer is gone");
  assert.equal(await pg.evaluate(async () => (await import("./core.mjs")).T().active.workTimer ?? null), null);
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

test("cardio is chosen for you: Zone 2 names one activity with the reason, and a ▶ Start timer, never a list to pick from (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await seedPlayer(ctx, { checkins: false });
  const P = await newPage(ctx), pg = P.page;
  await pg.goto(BASE); await pg.waitForSelector(".shell");
  const di = await pg.evaluate(async () => {
    const c = await import("./core.mjs"), PM = await import("./program-model.mjs"), GL = await import("./goals.mjs");
    PM.buildFromAnswers(c.T(), GL.applyGoalToAnswers({ daysPerWeek: 4, sessionsPerDay: 1, equipment: "Full Gym", injuries: ["Knee"] }, { id: "marathon", level: "intermediate", goalTimeSecs: 12600 }), Date.now());
    c.persist();
    const d = c.T().customProgram.days.findIndex(x => x.items.some(it => /^Zone 2 Cardio/.test(it.name)));
    c.ui.tab = "workouts"; c.actions.startProgramDay({ dataset: { di: String(d) } });
    return d;
  });
  assert.ok(di >= 0);
  await pg.waitForSelector(".setrow, .compact-warm-row");
  const text = await pg.evaluate(() => document.body.innerText);
  const m = text.match(/Zone 2 Cardio \(([^)]+)\)/);
  assert.ok(m, "a Zone 2 block is on the workout");
  assert.equal(m[1], "Bike", "a hurt knee rules running out, so the whole easy aerobic week is on the bike");
  assert.match(text, /Your knee rules out running/, "the reason is on the card");
  assert.ok(!/\bpick (a|any|an)\b|bike, rower or|bike or rower/i.test(text), "no list to pick from");
  assert.ok(await pg.locator('[data-act="workStart"]').count() >= 1, "and the cardio block has a timer to start");
  await pg.screenshot({ path: SHOTS + "31-zone2-chosen-390.png" });
  // The Program page says why too, under the cardio's name.
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.ui.tab = "programs"; c.render(); });
  await pg.waitForSelector("#meso");
  const why = pg.locator(".day-why", { hasText: "Your knee rules out running" }).first();
  assert.ok(await why.count() >= 1, "the Program page gives the reason under the cardio");
  await noOverflow(pg, "program why@390");
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

test("days on / days off: Day 1 and 2 done means Day 3 is next, even after a rebuild and a new setup; a missed day waits and can be skipped; the dragon is on Home; one-sided moves say each side; a break starts lighter (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await seedPlayer(ctx, { checkins: false });
  const P = await newPage(ctx), pg = P.page;
  await pg.goto(BASE); await pg.waitForSelector(".shell");
  const DAYS = 864e5;
  // Daniel's case: a 4 on / 1 off program, Day 1 and Day 2 already trained, then the launch rebuild a new release triggers.
  await pg.evaluate(async () => {
    const c = await import("./core.mjs"), PM = await import("./program-model.mjs"), PG = await import("./program-generator.mjs");
    const t = c.T(), day = 864e5, now = Date.now();
    PM.buildFromAnswers(t, { ...PG.defaultAnswers(), scheduleMode: "rolling", daysOn: 4, daysOff: 1, sessionsPerDay: 2 }, now - 6 * day);
    const mains = t.schedule.filter(w => /^Day \d+$/.test(w.dayOfWeek) && !t.customProgram.days[w.dayIndex].session);
    const done = (w, ago) => ({ id: "s" + ago, date: new Date(now - ago * day + 1000).toISOString(), programName: w.workoutType, dayIndex: w.dayIndex, rollDay: Number(w.dayOfWeek.slice(4)), exercises: [], duration: 3000, completed: true, clientRev: 1, updatedAt: new Date().toISOString() });
    t.sessions = [done(mains[0], 2), done(mains[1], 1)];
    t.programModel = 0; PM.ensureProgram(t, { onboarded: true }, now);
    c.persist(); c.ui.tab = "workouts"; c.ui.browseIdx = null; c.render();
  });
  await pg.waitForSelector(".wk-day-pill");
  const pill = n => pg.locator(".wk-day-pill", { hasText: new RegExp(`Day ${n}(?!\\d)`) }).first(); // one pill per day since 7.45.0 ("Day 3 ✓")
  assert.match(await pg.locator(".wk-day-pill.today").innerText(), /Day 3/, "today is Day 3, not Day 1 again");
  assert.match(await pill(1).innerText(), /✓/); assert.match(await pill(2).innerText(), /✓/);
  assert.doesNotMatch(await pill(3).innerText(), /✓/);
  assert.equal(await pg.locator(".wk-missed").count(), 0, "nothing is missed: Day 2 was yesterday");
  assert.match(await pg.locator(".wk-equip").innerText(), /Training with:/);
  await noOverflow(pg, "workouts rolling@390");
  await pg.screenshot({ path: SHOTS + "32-rolling-day3-390.png" });

  // The Program page ticks the same days.
  await gotoTab(pg, "programs"); await pg.waitForSelector("#meso");
  const dayCard = n => pg.locator("section.card.day", { hasText: `Day ${n}:` }).first();
  assert.equal(await dayCard(1).locator(".prog-session").first().locator(".tag.green").count(), 1, "Day 1 reads as done");
  assert.equal(await dayCard(2).locator(".prog-session").first().locator(".tag.green").count(), 1, "Day 2 reads as done");
  assert.equal(await dayCard(3).locator(".prog-session").first().locator(".tag.green").count(), 0, "Day 3 is not");

  // A new setup rebuilds the program (the days may be renamed) and keeps the place: still Day 3, same mesocycle week.
  const place = () => pg.evaluate(async () => { const c = await import("./core.mjs"), PM = await import("./program-model.mjs"), PT = await import("./plan-text.mjs"), t = c.T(); return { week: PM.mesoPosition(t).week, day: PT.todaysWorkout(t)?.dayOfWeek, equipment: t.programming.equipment, gear: t.programming.gear.length }; });
  const before = await place();
  await gotoTab(pg, "equipment"); await pg.waitForSelector(".equip-presets");
  assert.equal(await pg.locator(".equip-presets button").count(), 4, "four one-tap setups");
  await noOverflow(pg, "equipment presets@390");
  await click(pg, '[data-act="gearPreset"][data-p="Bodyweight"]');
  assert.match(await pg.locator(".equip-presets .goal.on").innerText(), /Bodyweight only/);
  assert.match(await pg.locator(".equip-quick").innerText(), /not saved yet/);
  assert.equal(await pg.locator('[data-act="gearSaveTop"]').isVisible(), true, "the save button sits right under the setups");
  await pg.screenshot({ path: SHOTS + "34-equipment-setups-390.png" });
  await click(pg, '[data-act="gearSaveTop"]');
  const after = await place();
  assert.equal(after.equipment, "Bodyweight"); assert.equal(after.gear, 0);
  assert.equal(after.week, before.week, "a new place is not a new training block");
  assert.equal(after.day, "Day 3", "and the cycle is where it was");
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.ui.tab = "workouts"; c.ui.browseIdx = null; c.render(); });
  assert.match(await pg.locator(".wk-equip").innerText(), /bodyweight only/);

  // A missed day waits and says so; Skip moves on, and a skipped day is not ticked.
  await pg.evaluate(async () => { const c = await import("./core.mjs"); for (const s of c.T().sessions) s.date = new Date(Date.parse(s.date) - 3 * 864e5).toISOString(); c.persist(); c.ui.browseIdx = null; c.render(); });
  const banner = pg.locator(".wk-missed");
  assert.equal(await banner.count(), 1);
  assert.match(await banner.innerText(), /Picking up at Day 3/); assert.match(await banner.innerText(), /nothing was dropped/);
  await noOverflow(pg, "missed banner@390");
  await pg.screenshot({ path: SHOTS + "33-missed-banner-390.png" });
  await click(pg, '[data-act="rollSkip"]');
  assert.match(await pg.locator(".wk-day-pill.today").innerText(), /Day 4/);
  assert.equal(await banner.count(), 0);
  assert.doesNotMatch(await pill(3).innerText(), /✓/, "a skipped day is not ticked");

  // The Home tab is the dragon, drawn, not a weightlifter.
  const home = pg.locator('.tabbar [data-group="home"]');
  assert.ok(!(await home.innerText()).includes("🏋"), "no weightlifter on the Home tab");
  const img = home.locator(".tab-dragon img");
  assert.equal(await img.count(), 1);
  assert.ok(await img.evaluate(i => i.complete && i.naturalWidth > 0), "the dragon image loaded");
  assert.equal(await img.evaluate(i => getComputedStyle(i).opacity), "1", "and is shown");
  assert.equal(await pg.locator("html.dragon-ready").count(), 1);

  // One-sided moves say each side; a long break starts the first workout lighter, with a note.
  await pg.evaluate(async () => { const c = await import("./core.mjs"); for (const s of c.T().sessions) s.date = new Date(Date.parse(s.date) - 17 * 864e5).toISOString(); c.T().rollSkips = []; c.persist(); c.ui.browseIdx = null; c.render(); });
  await pg.locator(".wk-sched-card").getByRole("button", { name: "Start This Workout" }).click();
  await pg.waitForSelector(".setrow, .compact-warm-row");
  const away = await pg.evaluate(async () => { const a = (await import("./core.mjs")).T().active; return a.away ? { days: a.away.days, factor: a.away.factor } : null; });
  assert.deepEqual(away, { days: 21, factor: 0.9 }, "21 days away: loads start 10% lighter");
  assert.match(await pg.locator(".checkin-note").first().innerText(), /Welcome back: 21 days/);
  await pg.evaluate(async () => {
    const c = await import("./core.mjs"), PT = await import("./plan-text.mjs"), a = c.T().active;
    a.exercises = [{ ...c.makeExercise(PT.parseTarget("Thoracic Rotations 2x10")), kind: "mobility" }, c.makeExercise(PT.parseTarget("Barbell Back Squats 3x8")), c.makeExercise(PT.parseTarget("Dumbbell Walking Lunges 2x10"))];
    c.render();
  });
  const hints = await pg.locator(".side-hint").allInnerTexts();
  assert.equal(hints.length, 2, "rotations and lunges say it; squats do not");
  assert.match(hints[0], /Each side: do the full count on the left, then on the right/);
  assert.match(hints[1], /Each leg/);
  await noOverflow(pg, "side hint@390");
  await pg.screenshot({ path: SHOTS + "35-side-hint-390.png" });
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

test("what you say after a workout changes the next one: 'easier' trims and adds a rep in reserve, 'harder' nudges up, each used once, with a note in the workout (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await seedPlayer(ctx, { checkins: false });
  const P = await newPage(ctx), pg = P.page;
  await pg.goto(BASE); await pg.waitForSelector(".shell");
  const answered = post => pg.evaluate(async post => {
    const c = await import("./core.mjs"), PM = await import("./program-model.mjs"), PG = await import("./program-generator.mjs"), t = c.T();
    if (!t.customProgram) PM.buildFromAnswers(t, { ...PG.defaultAnswers(), equipment: "Full Gym" }, Date.now() - 864e5);
    t.active = null; delete t.feedbackUsed;
    t.sessions = [{ id: "fb-" + post.next, date: new Date(Date.now() - 36e5).toISOString(), programName: "Something else", exercises: [], duration: 3000, completed: true, clientRev: 1, updatedAt: new Date().toISOString(), checkin: { post } }];
    c.persist(); c.ui.tab = "workouts"; c.ui.workoutClosed = false; c.render();
  }, post);
  const start = async () => {
    await pg.getByRole("button", { name: "Start This Workout" }).first().click();
    await pg.waitForSelector(".setrow, .compact-warm-row");
    return pg.evaluate(async () => { const c = await import("./core.mjs"), t = c.T(), a = t.active; return { rirs: a.exercises.filter(e => e.kind === "lift" && e.targetRir != null).map(e => e.targetRir), feedback: a.feedback ? { factor: a.feedback.factor, rirAdd: a.feedback.rirAdd } : null, used: t.feedbackUsed || null, note: [...document.querySelectorAll(".checkin-note")].map(n => n.innerText) }; });
  };
  const discard = () => pg.evaluate(async () => { const c = await import("./core.mjs"); c.T().active = null; c.persist(); c.ui.tab = "workouts"; c.ui.workoutClosed = false; c.render(); });

  await answered({ effort: "right", next: "easier" });
  const easier = await start();
  assert.deepEqual(easier.feedback, { factor: 0.95, rirAdd: 1 });
  assert.equal(easier.used, "fb-easier", "that answer is now used");
  assert.ok(easier.note.some(n => /easier one after last time/.test(n)), "the workout says why");
  await noOverflow(pg, "feedback note@390");
  await pg.screenshot({ path: SHOTS + "38-feedback-easier-390.png" });
  await discard();
  const plain = await start();
  assert.equal(plain.feedback, null, "used once: the next workout is not trimmed again");
  assert.ok(plain.rirs.length >= 1, "the day has lifts with a reps-in-reserve target");
  assert.deepEqual(easier.rirs, plain.rirs.map(r => r + 1), "every lift ends one rep further from failure");

  await answered({ effort: "easy", next: "harder" });
  await discard();
  const harder = await start();
  assert.deepEqual(harder.feedback, { factor: 1.025, rirAdd: -1 });
  assert.deepEqual(harder.rirs, plain.rirs.map(r => Math.max(1, r - 1)), "one rep closer to failure, never closer than 1");
  assert.ok(harder.note.some(n => /harder one after last time/.test(n)));

  await answered({ effort: "right", next: "same" });
  await discard();
  assert.equal((await start()).feedback, null, "'the same' changes nothing");
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

// ---------- 7.31.0: Progress charts and calendar, ramp-up sets, box height and assisted help, Skip, Log pain on every exercise ----------
test("progress: the volume chart has labelled axes, the calendar colours done / partly done / missed days with a legend, and the tab is called Achievements (1280 and 390)", async () => {
  for (const [w, h, phone] of [[1280, 860, false], [390, 844, true]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, ...(phone ? { isMobile: true, hasTouch: true } : {}) });
    await seedPlayer(ctx, { checkins: false });
    const P = await newPage(ctx), pg = P.page;
    await pg.goto(BASE); await pg.waitForSelector(".shell");
    await pg.evaluate(async () => {
      const c = await import("./core.mjs"), t = c.T(), day = n => new Date(Date.now() - n * 864e5).toISOString();
      const ex = (planned, done, w) => ({ name: "Barbell Back Squats", key: "barbell back squats", kind: "lift", plannedSets: planned, sets: Array.from({ length: done }, () => ({ reps: 8, weight: w, completed: true })) });
      t.cycleStartDay = t.rollingStartDay = Date.now() - 40 * 864e5;
      t.sessions = [[2, 6, 6], [4, 6, 3], [7, 6, 6], [9, 6, 6], [11, 6, 2], [14, 6, 6]].map(([d, planned, done], i) => ({ id: "cal" + i, date: day(d), programName: "Test", completed: true, duration: 3000, exercises: [ex(planned, done, 100 + i * 10)], plan: { sets: planned, done } }));
      c.persist(); c.ui.tab = "progress"; c.render();
    });
    await pg.locator("svg.chart").waitFor();
    const words = await pg.locator("svg.chart text").evaluateAll(els => els.map(e => e.textContent.trim())); // SVG text has no innerText
    assert.ok(words.some(x => /^Volume \(lb\)$/.test(x)), `Y axis title: ${words}`);
    assert.ok(words.some(x => /^Workout date/.test(x)), `X axis title: ${words}`);
    assert.ok((await pg.locator("svg.chart .ch-y").count()) >= 3, "numbers up the side");
    assert.ok((await pg.locator("svg.chart .ch-x").count()) >= 3, "dates along the bottom");
    assert.equal(await pg.locator("svg.chart .ch-dot").count(), 6);
    // Calendar colours and legend.
    assert.ok((await pg.locator(".cd.d-done").count()) >= 3, "done days are green");
    assert.ok((await pg.locator(".cd.d-partly").count()) >= 2, "partly done days have their own colour");
    assert.ok((await pg.locator(".cd.d-missed").count()) >= 1, "missed days are red");
    const legend = await pg.locator(".cal-legend").innerText();
    for (const word of ["Done", "Partly done", "Missed", "Rest"]) assert.ok(legend.includes(word), `legend says ${word}`);
    const colours = await pg.evaluate(() => ["d-done", "d-partly", "d-missed"].map(k => getComputedStyle(document.querySelector(".cd." + k)).backgroundImage + "|" + getComputedStyle(document.querySelector(".cd." + k)).backgroundColor));
    assert.equal(new Set(colours).size, 3, `three different looks: ${colours}`);
    await pg.locator(".cd.d-partly").first().click();
    await pg.locator(".cal-detail").getByText(/Partly done/).waitFor();
    await noOverflow(pg, `progress charts@${w}`);
    await pg.locator("svg.chart").scrollIntoViewIfNeeded();
    await pg.screenshot({ path: SHOTS + `52-volume-chart-axes-${w}.png` });
    await pg.locator(".cal-legend").scrollIntoViewIfNeeded();
    await pg.screenshot({ path: SHOTS + `53-calendar-legend-${w}.png` });
    // The tab is called Achievements, and "Awards" is nowhere in the navigation.
    assert.ok((await pg.getByText("Achievements", { exact: true }).count()) >= 1);
    assert.equal(await pg.getByText("Awards", { exact: true }).count(), 0);
    assert.deepEqual(P.errors, []);
    await ctx.close();
  }
});

/** A phone workout with a ramp-up line, a box lift, an assisted lift and a pain-prone press, built through the real set-up code. */
async function startSetupWorkout(ctx) {
  await seedPlayer(ctx, { checkins: false });
  const P = await newPage(ctx), pg = P.page;
  await pg.goto(BASE); await pg.waitForSelector(".shell");
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.ui.tab = "workouts"; c.render(); });
  await pg.getByRole("button", { name: "Start This Workout" }).click();
  await pg.waitForSelector(".setrow, .compact-warm-row");
  await pg.evaluate(async () => {
    const c = await import("./core.mjs"), SU = await import("./setup.mjs"), RP = await import("./ramp.mjs"), a = c.T().active, t = c.T();
    const lift = (name, n, w, reps = 8) => ({ ...c.makeExercise({ name }), kind: "lift", planned: true, sets0: n, restSec: 90, targetRepMin: reps, sets: Array.from({ length: n }, () => ({ reps, weight: w, completed: false })) });
    const ramp = { ...c.makeExercise({ name: "Warm-up: Ramp-up Sets for Barbell Bench Press (2-3 lighter sets building to your working weight)" }), kind: "warmup", planned: true, sets: [{ reps: 8, weight: 0, completed: false }] };
    const ex = [ramp, lift("Leg Curls", 3, 50), lift("Barbell Bench Press", 3, 135, 5), lift("Box Squats", 3, 95, 5), lift("Band-Assisted Pull-ups", 3, 0, 6)];
    for (const e of ex) SU.applySetup(e, t.setupMemory || {}, { unit: "lb", bodyweightLb: 180, answers: t.customProgram?.answers, lastSets: [] });
    RP.placeRamps(ex, { unit: "lb" });
    a.exercises = ex; c.persist(); c.render();
  });
  return P;
}
test("workout set-up (390, touch): ramp-up sets have weights and sit right above their lift; the box height is set, editable and remembered; assisted pull-ups show a minus help weight and a note; Skip is in the menu; every finished set pops and sounds", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(fakeSpeaker);
  const P = await startSetupWorkout(ctx), pg = P.page;
  const names = () => pg.evaluate(async () => (await import("./core.mjs")).T().active.exercises.map(e => e.name));
  const order = await names();
  assert.match(order[1], /Ramp-up Sets for Barbell Bench Press/, `the ramp-up sits right above its lift: ${order}`);
  assert.match(order[2], /Barbell Bench Press/);
  assert.match(order[0], /Leg Curls/);

  // 1) The ramp-up sets have weights, a weight box, a reps box and effort boxes, and a Start timer is not needed (a 45 s rest between them).
  const ramp = pg.locator("section.ex.ramp");
  await ramp.waitFor();
  const wts = await ramp.locator('input[aria-label="Weight"]').evaluateAll(els => els.map(e => Number(e.value)));
  assert.ok(wts.length >= 2 && wts.every(w => w >= 45 && w < 135) && wts.every((w, i) => !i || w > wts[i - 1]), `ramp weights build up to 135: ${wts}`);
  assert.ok((await ramp.locator('input[aria-label="Reps"]').count()) === wts.length);
  assert.ok((await ramp.locator(".rpe-strip .rpe-box").count()) >= 6, "RIR boxes on warm-up sets too");
  assert.equal(await ramp.locator("button.check").count(), 0, "no tick box");
  await ramp.scrollIntoViewIfNeeded();
  await noOverflow(pg, "ramp-up@390");
  await pg.screenshot({ path: SHOTS + "54-ramp-up-sets-390.png" });
  // A ramp set pops and sounds like every other set (it just earns no XP), and starts the 45 s rest.
  await pg.locator('.rpe-strip.mini [data-r="7"]').first().dispatchEvent("click");
  await pg.waitForSelector("#joy .joy-xp");
  assert.match(await pg.locator("#joy .joy-xp b").first().innerText(), /Set logged|\+\d+ XP/);
  assert.ok((await pg.evaluate(() => window.__tones.length)) >= 1, "a sound played");
  await pg.locator(".restbar").waitFor();
  const vol = await pg.evaluate(async () => (await import("./core.mjs")).T().active.vol);
  assert.equal(vol, 0, "a ramp-up set adds no volume");

  // 2) Box height: shown on the box lift, stepper changes it, the typed number sticks, and it is remembered for next time.
  const box = pg.locator('.setup-box input[data-change="setBox"]').first();
  await box.scrollIntoViewIfNeeded();
  const start = Number(await box.inputValue());
  assert.ok(start >= 8 && start <= 36, `a starting height is prescribed: ${start}`);
  await pg.locator('[data-act="boxStep"][data-d="1"]').first().click();
  assert.equal(Number(await pg.locator('.setup-box input[data-change="setBox"]').first().inputValue()), start + 2, "the + button raises the box by 2 in");
  await pg.locator('.setup-box input[data-change="setBox"]').first().fill("24"); await pg.locator('.setup-box input[data-change="setBox"]').first().dispatchEvent("change");
  assert.equal(await pg.locator('.setup-box input[data-change="setBox"]').first().inputValue(), "24");
  const mem = await pg.evaluate(async () => Object.values((await import("./core.mjs")).T().setupMemory || {}).map(m => m.boxIn));
  assert.ok(mem.includes(24), `24 in is remembered: ${mem}`);
  await noOverflow(pg, "box height@390");
  await pg.screenshot({ path: SHOTS + "55-box-height-390.png" });

  // 3) Assisted pull-ups: a minus sign, a suggested help weight to edit, a note box for the band.
  const pull = pg.locator("section.ex", { hasText: "Assisted Pull-ups" }).first();
  await pull.scrollIntoViewIfNeeded();
  assert.ok(!/^\s*-\s*assisted/i.test(await pull.locator("b").first().innerText()), "no stray dash before Assisted");
  assert.match(await pull.locator("b").first().innerText(), /Band-Assisted Pull-ups/);
  assert.ok((await pull.locator(".neg-wrap .neg").count()) >= 3, "a minus sign on every set");
  const help = Number(await pull.locator('input[data-change="setAssist"]').first().inputValue());
  assert.ok(help > 0, `a help weight is suggested: ${help}`);
  const inp = pull.locator('input[data-change="setAssist"]').first();
  await inp.fill("50"); await inp.dispatchEvent("change");
  assert.deepEqual(await pull.locator('input[data-change="setAssist"]').evaluateAll(els => els.map(e => e.value)), ["50", "50", "50"], "the later sets follow");
  const noteBox = pull.locator('input[data-change="setExNote"]');
  await noteBox.fill("Band at 200% length"); await noteBox.dispatchEvent("change");
  const saved = await pg.evaluate(async () => { const e = (await import("./core.mjs")).T().active.exercises.find(e => /Assisted Pull/.test(e.name)); return { note: e.note, assist: e.sets.map(s => s.assistLb), weight: e.sets.map(s => s.weight) }; });
  assert.equal(saved.note, "Band at 200% length");
  assert.deepEqual(saved.assist, [50, 50, 50]); assert.deepEqual(saved.weight, [0, 0, 0], "help is never stored as a negative load");
  await noOverflow(pg, "assisted@390");
  await pg.screenshot({ path: SHOTS + "56-assisted-pullups-390.png" });

  // 4) Skip is in each exercise's ⋯ menu; the card shows it was skipped and Undo brings it back.
  const legs = pg.locator("section.ex", { hasText: "Leg Curls" }).first();
  await legs.scrollIntoViewIfNeeded();
  await legs.locator(".menu summary").click();
  await legs.getByRole("button", { name: "Skip Exercise" }).click();
  await pg.locator("section.ex.closed.skipped", { hasText: "Leg Curls" }).waitFor();
  await pg.locator("section.ex.closed.skipped").getByRole("button", { name: "Undo skip" }).click();
  await pg.locator("section.ex:not(.closed)", { hasText: "Leg Curls" }).waitFor();
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

test("pain from the exercise (390, touch): a Log pain button on every card, 'During this exercise' is the default, and later exercises that load the same joint are swapped or skipped (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const P = await startSetupWorkout(ctx), pg = P.page;
  await pg.evaluate(async () => {
    const c = await import("./core.mjs"), a = c.T().active;
    const lift = (name, n, w) => ({ ...c.makeExercise({ name }), kind: "lift", planned: true, sets0: n, restSec: 90, sets: Array.from({ length: n }, () => ({ reps: 8, weight: w, completed: false })) });
    a.exercises = [lift("Overhead Press", 3, 65), lift("Leg Curls", 3, 50), lift("Lateral Raises", 3, 15), lift("Barbell Back Squats", 3, 100)];
    c.persist(); c.render();
  });
  assert.equal(await pg.locator(".pain-btn").count(), 4, "one Log pain button per exercise, not hidden in a menu");
  await pg.locator(".pain-btn").first().scrollIntoViewIfNeeded();
  await pg.screenshot({ path: SHOTS + "57-log-pain-button-390.png" });
  await pg.locator(".pain-btn").first().click();
  const sheet = pg.locator(".sheet");
  await sheet.getByText(/^Pain: /).waitFor();
  assert.equal(await sheet.locator('select[name="painTiming"]').count(), 0, "no 'When' question: pain after a set and during it do the same thing, and 'next day' told the app nothing");
  assert.ok(await sheet.locator('select[name="painArea"] option', { hasText: "Head" }).count() > 0, "head pain can be logged");
  assert.equal(await sheet.locator('select[name="painArea"]').inputValue(), "Shoulder", "the joint is guessed from the exercise");
  assert.equal(await sheet.locator('input[name="painSkip"]').isChecked(), true, "skip/swap is on by default");
  await noOverflow(pg, "pain sheet@390");
  await pg.screenshot({ path: SHOTS + "58-log-pain-during-390.png" });
  await click(pg, '[data-act="savePain"]');
  await pg.locator("#notice").getByText(/Pain logged/).waitFor();
  const after = await pg.evaluate(async () => (await import("./core.mjs")).T().active.exercises.map(e => ({ name: e.name, skipped: !!e.skipped, swapped: e.swappedFrom || null })));
  assert.equal(after[0].skipped || !!after[0].swapped, true, `the exercise that hurt is out: ${JSON.stringify(after)}`);
  const lateral = after.find((x, i) => i === 2);
  assert.ok(lateral.skipped || lateral.swapped, `the later shoulder exercise is skipped or swapped: ${JSON.stringify(after)}`);
  assert.equal(after[1].skipped || !!after[1].swapped, false, "leg curls are left alone");
  assert.equal(after[3].skipped || !!after[3].swapped, false, "squats are left alone");
  await pg.screenshot({ path: SHOTS + "59-pain-skip-result-390.png" });
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

test("head pain (390, touch): it can be logged from a workout; only heavy-strain and upside-down moves still to come are swapped or skipped, never the lift it was logged on", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const P = await startSetupWorkout(ctx), pg = P.page;
  await pg.evaluate(async () => {
    const c = await import("./core.mjs"), a = c.T().active;
    const lift = (name, n, w) => ({ ...c.makeExercise({ name }), kind: "lift", planned: true, sets0: n, restSec: 90, sets: Array.from({ length: n }, () => ({ reps: 8, weight: w, completed: false })) });
    a.exercises = [lift("Leg Curls", 3, 50), lift("Lateral Raises", 3, 15), lift("Barbell Back Squats", 3, 100), lift("Pike Push-ups", 3, 0)];
    c.persist(); c.render();
  });
  await pg.locator(".pain-btn").first().click();
  const sheet = pg.locator(".sheet");
  await sheet.getByText(/^Pain: /).waitFor();
  await sheet.locator('select[name="painArea"]').selectOption("Head");
  await sheet.locator('select[name="painSeverity"]').selectOption("6");
  await noOverflow(pg, "head pain sheet@390");
  await pg.screenshot({ path: SHOTS + "65-head-pain-390.png" });
  await click(pg, '[data-act="savePain"]');
  await pg.locator("#notice").getByText(/Pain logged/).waitFor();
  const after = await pg.evaluate(async () => (await import("./core.mjs")).T().active.exercises.map(e => !!e.skipped || !!e.swappedFrom));
  assert.deepEqual(after, [false, false, true, true], `leg curls and raises stay; squats and pike push-ups go: ${JSON.stringify(after)}`);
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

// ---------- 7.32.0: the Tabata always sounds (or says why not); the workout finishes itself when every exercise is done or skipped ----------
async function startTabataWorkout(ctx) {
  await seedPlayer(ctx, { checkins: false });
  const P = await newPage(ctx), pg = P.page;
  await pg.goto(BASE); await pg.waitForSelector(".shell");
  await pg.evaluate(async () => { const c = await import("./core.mjs"); c.ui.tab = "workouts"; c.render(); });
  await pg.getByRole("button", { name: "Start This Workout" }).click();
  await pg.waitForSelector(".setrow, .compact-warm-row");
  await pg.evaluate(async () => {
    const c = await import("./core.mjs"), PM = await import("./program-model.mjs"), PT = await import("./plan-text.mjs"), a = c.T().active;
    const mk = text => { const ex = { ...c.makeExercise(PT.parseTarget(text)), kind: "metcon" }; const rx = PM.prescribeSets(ex, null, null, {}); return Object.assign(ex, { sets: rx.sets, coachNote: rx.note }); };
    a.exercises = [mk("Tabata: Burpees, Air Squats")];
    c.persist(); c.render();
  });
  return P;
}
test("tabata sound: a saved profile with no sound setting still plays every beep, and the button says Sound on (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(fakeSpeaker);
  const P = await startTabataWorkout(ctx), pg = P.page;
  await pg.evaluate(async () => { const c = await import("./core.mjs"); delete c.T().settings.restSound; c.persist(); c.render(); }); // an older saved profile
  assert.match(await pg.locator('[data-act="tabataSound"]').innerText(), /Sound on/, "no value means on, and the button says so");
  assert.equal(await pg.locator('[data-act="tabataSound"]').getAttribute("aria-pressed"), "true");
  await pg.locator('[data-act="tabataStart"]').click();
  await pg.waitForFunction(() => window.__tones.length >= 1);
  assert.deepEqual((await pg.evaluate(() => window.__tones.slice(0, 1))), [523], "the get-ready note plays the moment it starts");
  assert.equal(await pg.locator("#notice").getByText(/can't play sound/).count(), 0, "no warning when sound works");
  // The switch still works: tap it off, and the next beeps are silent.
  await pg.locator('[data-act="tabataSound"]').click();
  assert.match(await pg.locator('[data-act="tabataSound"]').innerText(), /Sound off/);
  assert.equal(await pg.evaluate(async () => (await import("./core.mjs")).T().settings.restSound), false);
  assert.deepEqual(P.errors, []);
  await ctx.close();
});
test("tabata sound: when the phone will not play sound (silent mode, a blocked browser) the app says so instead of failing silently (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => { // a speaker that never starts: it stays "suspended" however often it is resumed
    window.__tones = [];
    class Muted { constructor() { this.currentTime = 0; this.state = "suspended"; this.destination = {}; } resume() {} createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; } createOscillator() { return { type: "", frequency: { value: 0 }, connect() {}, stop() {}, start() {} }; } }
    window.AudioContext = Muted; window.webkitAudioContext = Muted;
  });
  const P = await startTabataWorkout(ctx), pg = P.page;
  await pg.locator('[data-act="tabataStart"]').click();
  await pg.locator("#notice").getByText(/can't play sound/).waitFor({ timeout: 4000 });
  assert.match(await pg.locator("#notice").innerText(), /silent|blocking/);
  await pg.screenshot({ path: SHOTS + "60-sound-blocked-390.png" });
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

test("injury check-in: four weeks after an injury is ticked the app asks 'Is your elbow better?'; Still hurts waits, It's better brings the moves back (390, touch)", async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  const elbowMoves = () => page.evaluate(async () => { const t = (await import("./core.mjs")).T(), PG = await import("./program-generator.mjs");
    return [...new Set(t.customProgram.days.flatMap(d => d.items.map(i => i.name)).filter(n => PG.injuryFlags(n).includes("Elbow")))]; });
  const ageInjury = days => page.evaluate(async d => { const c = await import("./core.mjs"), t = c.T(); t.injurySince.Elbow = Date.now() - d * 86400000; delete t.injuryAsked.Elbow; c.persist(); c.render(); }, days);
  await rebuildFromProfile(page, () => click(page, '.sheet [data-act="pfInjury"][data-v="Elbow"]'));
  assert.deepEqual(await elbowMoves(), []);
  await gotoTab(page, "workouts");
  assert.equal(await page.locator(".injury-check").count(), 0, "not asked right after ticking it");
  await ageInjury(29);
  assert.match(await page.locator(".injury-check").first().innerText(), /Is your elbow better\?[\s\S]*4 weeks ago/);
  await noOverflow(page, "injury check-in card");
  await page.screenshot({ path: SHOTS + "64-injury-check-390.png" });
  await click(page, '[data-act="injuryStill"][data-v="Elbow"]');
  assert.equal(await page.locator(".injury-check").count(), 0, "Still hurts: the card goes away");
  assert.deepEqual(await elbowMoves(), [], "and nothing comes back");
  await ageInjury(29);
  await gotoTab(page, "programs");
  assert.equal(await page.locator(".injury-check").count(), 1, "the Program page asks too");
  await click(page, '[data-act="injuryBetter"][data-v="Elbow"]');
  assert.equal(await page.locator(".injury-check").count(), 0);
  assert.ok((await elbowMoves()).length > 0, "It's better: presses, rows and pull-ups are back");
  assert.equal(await page.evaluate(async () => (await import("./core.mjs")).T().programming.injuries.includes("Elbow")), false, "and the injury is no longer ticked");
  assert.deepEqual(errors, []);
});
test("Head / migraines can be ticked under Injuries: no heavy barbell, upside-down or jolting move is left, and the chip says Head / migraines (390, touch)", async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  const headMoves = () => page.evaluate(async () => { const t = (await import("./core.mjs")).T(), PG = await import("./program-generator.mjs");
    return [...new Set(t.customProgram.days.flatMap(d => d.items.map(i => i.name)).filter(n => PG.injuryFlags(n).includes("Head")))]; });
  await rebuildFromProfile(page, async () => {
    assert.ok(await page.locator('.sheet [data-act="pfInjury"][data-v="Head"]').innerText().then(x => /Head \/ migraines/.test(x)), "the chip is labelled for people with migraines");
    await click(page, '.sheet [data-act="pfInjury"][data-v="Head"]');
  });
  assert.deepEqual(await headMoves(), []);
  await rebuildFromProfile(page, () => click(page, '.sheet [data-act="pfInjury"][data-v="Head"]')); // untick
  assert.deepEqual(errors, []);
});
test("pain that has aged out lifts by itself when the app is opened: a lift stopped four weeks ago is back with no rebuild (390, touch)", async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  const r = await page.evaluate(async () => { const c = await import("./core.mjs"), PM = await import("./program-model.mjs"), t = c.T();
    const name = t.customProgram.days.flatMap(d => d.items.filter(i => i.kind === "lift").map(i => i.name))[0], at = Math.floor(Date.now() / 1000) - 40 * 86400;
    t.pain = [{ id: "e2e-old-1", exercise: name, key: name.toLowerCase(), area: null, severity: 8, timing: "during", note: "", at: at }];
    t.customProgram.avoid = [name.toLowerCase()]; // the program was built while the pain was recent
    const changed = PM.ensureProgram(t, c.G()); c.persist();
    return { name, changed, avoid: t.customProgram.avoid }; });
  assert.equal(r.changed, true, "opening the app rebuilt the program");
  assert.deepEqual(r.avoid, [], "nothing is being kept out any more");
  assert.deepEqual(errors, []);
});
test("music: a beep takes the phone's audio session only while it plays and hands it back so the music can resume (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => { // Safari's audio session, recorded: "playback" pauses the player's music, "auto" lets it carry on
    window.__session = [];
    Object.defineProperty(navigator, "audioSession", { configurable: true, value: { _t: "auto", get type() { return this._t; }, set type(v) { this._t = v; window.__session.push(v); } } });
  });
  await ctx.addInitScript(fakeSpeaker);
  const P = await startTabataWorkout(ctx), pg = P.page;
  assert.deepEqual(await pg.evaluate(() => window.__session), [], "opening the workout takes nothing, so the music keeps playing");
  await pg.locator(".tb-sounds summary").click();
  await pg.locator('[data-act="tabataHear"]').first().click();
  await pg.waitForFunction(() => window.__tones.length >= 1);
  assert.deepEqual(await pg.evaluate(() => window.__session), ["playback"], "held while the beep plays (so the silent switch cannot mute it)");
  await pg.waitForFunction(() => window.__session.length === 2, null, { timeout: 4000 });
  assert.deepEqual(await pg.evaluate(() => window.__session), ["playback", "auto"], "handed back a moment after the beep, so the music resumes");
  assert.match(await (async () => { await gotoTab(pg, "settings"); return pg.locator(".content").innerText(); })(), /pauses it only while the beep plays/);
  assert.deepEqual(P.errors, []);
  await ctx.close();
});

test("auto-finish: when the last exercise is done or skipped the workout saves itself, congratulates, and lines up the next workout; 'Not yet' keeps it open (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const P = await startRewardsWorkout(ctx), pg = P.page; // two lifts: 3 sets of squats, 2 of leg curls
  const tap = (ei, si, r = 8) => pg.locator(`[data-act="rpe"][data-ei="${ei}"][data-si="${si}"][data-r="${r}"]`).dispatchEvent("click");
  const bar = pg.locator(".finish-bar");
  for (let si = 0; si < 3; si++) await tap(0, si);
  assert.equal(await bar.count(), 0, "one exercise left: nothing happens yet");
  await tap(1, 0);
  assert.equal(await bar.count(), 0, "one set left");
  await tap(1, 1);
  await bar.waitFor();
  assert.match(await bar.innerText(), /Every exercise is done/);
  assert.ok(await bar.boundingBox().then(b => b.y >= 0 && b.y + b.height <= 844), "the bar is on screen wherever the page is scrolled");
  await noOverflow(pg, "finish bar@390");
  await pg.screenshot({ path: SHOTS + "61-finish-bar-390.png" });
  // Not yet: it stays open, and it does not come back for this workout.
  await bar.getByRole("button", { name: "Not yet" }).click();
  assert.equal(await bar.count(), 0);
  await new Promise(r => setTimeout(r, 4600));
  assert.equal(await pg.evaluate(async () => { const c = await import("./core.mjs"); return !!c.T().active && !!c.T().active.noAutoFinish; }), true, "still open, and opted out");
  await pg.locator('[data-act="reopenEx"][data-ei="1"]').dispatchEvent("click"); // open the folded card, take a set back, then redo it
  await pg.locator('.rpe-done[data-ei="1"][data-si="1"]').dispatchEvent("click");
  await tap(1, 1);
  await new Promise(r => setTimeout(r, 300));
  assert.equal(await bar.count(), 0, "it does not start the countdown again after Not yet");
  assert.deepEqual(P.errors, []);
  await ctx.close();
});
test("auto-finish: skipping the last open exercise finishes the workout by itself; the summary congratulates and the Workouts page shows the next workout (390, touch)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const P = await startRewardsWorkout(ctx), pg = P.page;
  const tap = (ei, si, r = 8) => pg.locator(`[data-act="rpe"][data-ei="${ei}"][data-si="${si}"][data-r="${r}"]`).dispatchEvent("click");
  const before = await pg.evaluate(async () => { const c = await import("./core.mjs"), t = c.T(); return { sessions: t.sessions.length, dayIndex: t.active.dayIndex, n: t.schedule.length }; });
  for (let si = 0; si < 3; si++) await tap(0, si);
  assert.equal(await pg.locator(".finish-bar").count(), 0);
  await pg.locator("section.ex", { hasText: "Leg Curls" }).locator(".menu summary").click();
  await pg.locator("section.ex", { hasText: "Leg Curls" }).getByRole("button", { name: "Skip Exercise" }).click();
  await pg.locator(".finish-bar").waitFor();
  await pg.locator(".sheet").getByText("Session Complete").waitFor({ timeout: 8000 }); // nobody pressed Finish
  const sheet = pg.locator(".sheet");
  assert.match(await sheet.locator(".congrats").innerText(), /Workout complete\. Great work!/);
  const saved = await pg.evaluate(async () => { const t = (await import("./core.mjs")).T(); const s = t.sessions.at(-1); return { n: t.sessions.length, active: !!t.active, skipped: s.skipped || [], plan: s.plan || null }; });
  assert.deepEqual([saved.n, saved.active], [before.sessions + 1, false], "saved, and no workout left open");
  assert.deepEqual(saved.skipped, ["Leg Curls"]);
  assert.ok(await sheet.locator(".next-up").count() === 1 || before.n < 2, "the summary says which workout is next");
  await noOverflow(pg, "summary congrats@390");
  await pg.screenshot({ path: SHOTS + "62-summary-congrats-390.png" });
  await sheet.getByRole("button", { name: "Done" }).click();
  // The Workouts page now shows the workout after the one just done.
  if (before.n >= 2) {
    const shown = await pg.evaluate(async () => { const c = await import("./core.mjs"); return { idx: c.ui.browseIdx, type: c.T().schedule[c.ui.browseIdx]?.workoutType, done: c.T().schedule.findIndex(w => w.dayIndex === c.T().sessions.at(-1).dayIndex) }; });
    assert.notEqual(shown.idx, shown.done, "not the workout that was just finished");
    await pg.locator(".wk-sched-card").getByText(shown.type, { exact: false }).first().waitFor();
    await pg.getByRole("button", { name: "Start This Workout" }).waitFor();
  }
  assert.deepEqual(P.errors, []);
  await ctx.close();
});
