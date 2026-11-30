// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// End-to-end smoke test for the Endgame Fitness web app (headless Chromium).
//
//   cd Web/local-app && python3 -m http.server 4318 --bind 127.0.0.1 &
//   PLAYWRIGHT_MODULE=/path/to/node_modules/playwright/index.mjs node tests/e2e/smoke.e2e.mjs
//
// Not part of `npm test` (needs a browser). Screenshots go to Docs/screenshots/v7/.
// Scenario A: device (guest) play — onboarding, reload persistence, log a workout,
//             every tab at 390px and 1280px. /api/* answers 401 like production
//             does for a signed-out visitor.
// Scenario B: signed-in play against a mocked API — every Community view
//             (feed + kudos, leaderboard, rivals, raid, quests, party).
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const BASE = process.env.BASE || "http://127.0.0.1:4318/";
const SHOTS = fileURLToPath(new URL("../../../../Docs/screenshots/v7/", import.meta.url));
mkdirSync(SHOTS, { recursive: true });
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); console.log((ok ? "PASS " : "FAIL ") + msg); };
const TABS = ["home", "workout", "social", "lab", "progress", "program", "mesocycle", "library", "settings"];
// Chromium logs every non-2xx fetch as a console error. A 401 from /api/endgame/me is how
// production says "signed out", so that single resource message is expected, not a bug.
const expected = (t) => /Failed to load resource: the server responded with a status of 401/.test(t);

function watch(page, label) {
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error" && !expected(m.text())) errors.push(label + ": " + m.text()); });
  page.on("pageerror", (e) => errors.push(label + " pageerror: " + e.message));
  return errors;
}
async function nav(page, id) {
  const sel = `.sidebar nav button[data-tab="${id}"]`;
  await page.locator(sel).scrollIntoViewIfNeeded();
  await page.click(sel);
  await page.waitForTimeout(250);
}
async function noHScroll(page, label) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(over <= 1, `${label}: no horizontal page scroll (overflow ${over}px)`);
}

async function guestScenario(browser, width) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 500 ? 844 : 900 } });
  await ctx.route("**/api/**", (r) => r.fulfill({ status: 401, contentType: "application/json", body: '{"error":"Sign in"}' }));
  const page = await ctx.newPage();
  const errors = watch(page, `guest@${width}`);
  await page.goto(BASE);
  await page.waitForSelector("[data-action=guest]", { timeout: 8000 }).catch(async (e) => { console.log(page.url(), (await page.content()).slice(0, 600)); throw e; });
  await page.screenshot({ path: `${SHOTS}welcome-${width}.png`, fullPage: true });
  await page.click("[data-action=guest]");
  await page.waitForSelector('form[data-form="create"]');
  const f = 'form[data-form="create"]';
  await page.fill(`${f} [name=name]`, "Test Hero");
  await page.selectOption(`${f} [name=goal]`, "muscle");
  await page.selectOption(`${f} [name=equipment]`, "gym");
  await page.selectOption(`${f} [name=days]`, "4");
  await page.selectOption(`${f} [name=minutes]`, "60");
  await page.check(`${f} [name=injuries][value=knee]`);
  for (const [k, v] of Object.entries({ age: 34, weight: 180, height: 70, bench: 185, squat: 225, deadlift: 275 })) await page.fill(`${f} [name=${k}]`, String(v));
  await page.check(`${f} [name=accepted]`);
  await page.screenshot({ path: `${SHOTS}onboarding-${width}.png`, fullPage: true });
  await page.click(`${f} button[type=submit]`);
  await page.waitForSelector(".sidebar");
  check(await page.locator(".enginechip").count() === 1, `guest@${width}: Endgame Engine score chip on home`);
  // Reload: the device profile and onboarding answers must survive.
  await page.reload();
  await page.waitForSelector(".sidebar", { timeout: 5000 }).catch(() => {});
  check(await page.locator(".sidebar").count() === 1 && await page.locator('form[data-form="create"]').count() === 0, `guest@${width}: reload skips welcome and onboarding`);
  check((await page.textContent(".playerbox")).includes("Test Hero"), `guest@${width}: player name persisted`);
  await nav(page, "settings");
  check(await page.inputValue('form[data-form="preferences"] [name=bench]') === "185", `guest@${width}: onboarding answers persisted`);
  check(await page.isChecked('form[data-form="preferences"] [name=injuries][value=knee]'), `guest@${width}: injury answer persisted`);
  // Log a workout.
  await nav(page, "workout");
  await page.click("[data-action=start]");
  await page.waitForSelector("[data-action=set]");
  const firstWeight = await page.inputValue("input[data-field=weight]");
  check(Number(firstWeight) > 0, `guest@${width}: first load seeded from onboarding (${firstWeight})`);
  check(await page.locator("input[data-field=rir]").count() > 0, `guest@${width}: RIR inputs present`);
  await page.screenshot({ path: `${SHOTS}workout-active-${width}.png`, fullPage: true });
  const sets = await page.locator("[data-action=set]").count();
  for (let i = 0; i < Math.min(sets, 4); i++) {
    await page.locator("[data-action=set]:not(.checked)").first().click();
    await page.waitForTimeout(80);
  }
  check(await page.locator("[data-action=set].checked").count() >= 1, `guest@${width}: sets logged`);
  await page.reload();
  await page.waitForSelector("[data-action=set]");
  check(await page.locator("[data-action=set].checked").count() >= 1, `guest@${width}: active workout survives reload`);
  await page.click("[data-action=finish]");
  await page.waitForSelector(".celebrate");
  await page.screenshot({ path: `${SHOTS}celebrate-${width}.png` });
  await page.click("[data-action=closeCelebrate]");
  check((await page.textContent("#app")).includes("XP"), `guest@${width}: workout finished with XP`);
  for (const t of TABS) {
    await nav(page, t);
    await noHScroll(page, `guest@${width} ${t}`);
    await page.screenshot({ path: `${SHOTS}guest-${t}-${width}.png`, fullPage: true });
  }
  // Program Lab: score a bro split.
  await nav(page, "lab");
  await page.click('form[data-form="audit"] button[type=submit]');
  await page.waitForSelector(".labresult");
  const [theirs, ours] = await page.$$eval(".labresult .ring strong", (els) => els.map((e) => Number(e.textContent)));
  check(ours > theirs, `guest@${width}: engine (${ours}) beats sample bro split (${theirs})`);
  await page.selectOption("#labCatalog", "0");
  await page.click("[data-action=auditCatalog]");
  await page.waitForSelector(".labresult");
  await page.screenshot({ path: `${SHOTS}lab-result-${width}.png`, fullPage: true });
  await nav(page, "progress");
  check(await page.locator(".vrow").count() === 8, `guest@${width}: volume dashboard shows 8 muscles`);
  await page.reload();
  await page.waitForSelector(".sidebar");
  await nav(page, "progress");
  check((await page.textContent("#app")).includes("Your training journal") && await page.locator("details.listrow").count() >= 1, `guest@${width}: finished workout persisted after reload`);
  check(errors.length === 0, `guest@${width}: zero console errors${errors.length ? " — " + errors.join(" | ") : ""}`);
  await ctx.close();
}

function mockApi(ctx) {
  const me = { id: "u1", display_name: "Signed Hero", friend_code: "a1b2c3d4e5f60718", expires_at: Date.now() / 1000 + 86400 };
  let saved = null, revision = 0;
  const now = Date.now();
  const routes = {
    "GET me": () => ({ user: me }),
    "GET state": () => ({ revision, state: saved }),
    "PUT state": (body) => { saved = body.state; revision++; return { revision }; },
    "GET social": () => ({ friends: [{ id: "u2", name: "Rival Rae", level: 4, sessions: 12, weeklySets: 30, weeklyDays: 2 }], incoming: [], outgoing: [] }),
    "GET guild/status": () => ({ guild: { name: "Iron Wyrms", emblem: "🐉", motto: "Lift together", invite_code: "WYRM42", members: [{ name: "Signed Hero", role: "owner" }, { name: "Rival Rae", role: "member" }] } }),
    "GET raid/status": () => ({ boss: "Ashen Drake", group: "Guild", hp: 50000, damage: 21000, rewards: [] }),
    "GET social/profile": () => ({ bodyweightKg: null, sex: "m" }),
    "PUT social/profile": (b) => ({ ok: true, profile: b }),
    "GET social/feed": () => ({ events: [
      { id: "u2:s1", user: "u2", name: "Rival Rae", kind: "pr", title: "Session B", at: now - 3600e3, sets: 18, volumeKg: 5400, prs: [{ exercise: "bench", e1rm: 92.5 }], kudos: { "🔥": 2 }, myKudos: null, mine: false },
      { id: "u1:s0", user: "u1", name: "Signed Hero", kind: "workout", title: "Session A", at: now - 7200e3, sets: 16, volumeKg: 4800, prs: [], kudos: {}, myKudos: null, mine: true }] }),
    "POST social/kudos": () => ({ ok: true }),
    "GET social/leaderboard": () => ({ scope: "friends", metric: "relVolume", entries: [
      { id: "u2", name: "Rival Rae", me: false, rank: 1, value: 71.2, scores: { normalized: true } },
      { id: "u1", name: "Signed Hero", me: true, rank: 2, value: 60.5, scores: { normalized: false } }] }),
    "GET social/challenges": () => ({ challenges: [
      { id: "c1", metric: "days", week: 0, status: "active", incoming: false, rival: { id: "u2", name: "Rival Rae" }, myScore: 3, theirScore: 2, outcome: null, rewardXp: 0, endsAt: now / 1000 + 86400 * 3 },
      { id: "c2", metric: "dots", week: 0, status: "pending", incoming: true, rival: { id: "u2", name: "Rival Rae" }, myScore: null, theirScore: null, outcome: null, rewardXp: 0, endsAt: now / 1000 + 86400 * 3 }] }),
    "POST social/challenges": () => ({ ok: true, id: "c3" }),
    "POST social/challenges/respond": () => ({ ok: true }),
    "GET social/achievements": () => ({ achievements: [
      { id: "first-blood", name: "First Blood", desc: "Finish your first workout.", xp: 50, goal: 1, progress: 1, unlocked: true },
      { id: "regular", name: "Regular", desc: "Finish 25 workouts.", xp: 150, goal: 25, progress: 12, unlocked: false }],
      quests: [{ id: "q-days3@1", name: "Show Up", desc: "Train on 3 days this week.", xp: 100, goal: 3, progress: 2, done: false }], facts: {}, xp: 50 }),
    "GET raid/contributors": () => ({ week: 1, raid: { boss: "Ashen Drake", hp: 50000, damage: 21000 }, contributors: [
      { id: "u2", name: "Rival Rae", damage: 12000, hits: 3, me: false, share: 57.1 }, { id: "u1", name: "Signed Hero", damage: 9000, hits: 2, me: true, share: 42.9 }] }),
  };
  return ctx.route("**/api/endgame/**", async (r) => {
    const url = new URL(r.request().url()), path = url.pathname.replace(/^.*\/api\/endgame\//, "");
    const h = routes[r.request().method() + " " + path];
    const body = r.request().postData() ? JSON.parse(r.request().postData()) : null;
    if (!h) return r.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: "not mocked: " + path }) });
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(h(body)) });
  });
}

async function signedInScenario(browser, width) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 500 ? 844 : 900 } });
  await mockApi(ctx);
  const page = await ctx.newPage();
  const errors = watch(page, `signed@${width}`);
  await page.goto(BASE);
  const f = 'form[data-form="create"]';
  await page.waitForSelector(f);
  for (const [k, v] of Object.entries({ age: 30, weight: 170, height: 68, bench: 155, squat: 205, deadlift: 245 })) await page.fill(`${f} [name=${k}]`, String(v));
  await page.check(`${f} [name=accepted]`);
  await page.click(`${f} button[type=submit]`);
  await page.waitForSelector(".sidebar");
  await page.waitForTimeout(1600); // debounced cloud save
  await page.reload();
  await page.waitForSelector(".sidebar");
  check(await page.locator(f).count() === 0, `signed@${width}: cloud profile restored after reload`);
  await nav(page, "social");
  await page.waitForSelector(".feeditem");
  for (const v of ["feed", "board", "rivals", "raid", "quests", "party"]) {
    await page.click(`.seg button[data-view="${v}"]`);
    await page.waitForTimeout(250);
    await noHScroll(page, `signed@${width} community/${v}`);
    await page.screenshot({ path: `${SHOTS}community-${v}-${width}.png`, fullPage: true });
  }
  await page.click('.seg button[data-view="feed"]');
  await page.locator(".kudo:not([disabled])").first().click();
  await page.waitForTimeout(200);
  check(await page.locator(".board li, .feeditem").count() >= 2, `signed@${width}: feed renders events and kudos`);
  await page.click('.seg button[data-view="board"]');
  check(await page.locator(".board li").count() === 2 && await page.locator('form[data-form="bodyweight"]').count() === 1, `signed@${width}: leaderboard + bodyweight prompt`);
  await page.selectOption("#boardMetric", "dots");
  await page.waitForTimeout(200);
  await page.click('.seg button[data-view="rivals"]');
  check(await page.locator(".duel").count() === 2, `signed@${width}: rival challenges listed`);
  await page.click('[data-action=challengeRespond][data-accept="true"]');
  await page.waitForTimeout(200);
  await page.click('.seg button[data-view="raid"]');
  check(await page.locator(".dmg").count() === 2, `signed@${width}: raid damage meter`);
  check(errors.length === 0, `signed@${width}: zero console errors${errors.length ? " — " + errors.join(" | ") : ""}`);
  await ctx.close();
}

const browser = await chromium.launch({ headless: true });
try {
  for (const w of [390, 1280]) {
    await guestScenario(browser, w);
    await signedInScenario(browser, w);
  }
} finally {
  await browser.close();
}
console.log(failures.length ? `\n${failures.length} FAILED` : "\nALL PASSED");
process.exit(failures.length ? 1 : 0);
