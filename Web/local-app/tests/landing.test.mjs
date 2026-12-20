// The signed-out home page (views-landing.mjs, 7.87.0): what it promises has to stay true.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as L from "../views-landing.mjs";
import * as S from "../share.mjs";
import * as GL from "../goals.mjs";
import { GOAL_TREE, LEVELS } from "../goal-catalog.mjs";

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const NOW = Date.UTC(2026, 11, 21, 12);
const memory = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const page = () => L.landingPage({ google: "https://example.test/google", apple: "" });

test("the exercise count on the page is the library's", () => {
  const lib = JSON.parse(read("exercise_library.json"));
  assert.equal(L.EXERCISE_COUNT, (Array.isArray(lib) ? lib : lib.exercises).length);
});

test("every goal at every level builds a first week with real exercises and a training block", () => {
  for (const g of GL.PURSUIT_GOALS) for (const { id: level } of LEVELS) {
    const p = L.previewPlan({ goal: g.id, level, days: 4, minutes: 60, gear: "Full Gym" }, NOW);
    assert.ok(p.days.length, `${g.id} ${level}: no training days`);
    assert.ok(p.days.every(d => d.sessions.some(s => s.lifts.length)), `${g.id} ${level}: an empty day`);
    assert.ok(p.weeks.length > 1 && p.weeks.every(w => w.sets >= 0), `${g.id} ${level}: no block`);
  }
});

test("a day longer than the time picked is always explained", () => {
  for (const g of GL.PURSUIT_GOALS) for (const minutes of [30, 60]) {
    const p = L.previewPlan({ goal: g.id, level: "advanced", days: 4, minutes, gear: "Bodyweight" }, NOW);
    if (p.days.some(d => d.minutes > minutes)) assert.ok(p.overrides.length, `${g.id}: over ${minutes} min with no note`);
  }
});

test("a line of the plan splits into the exercise and its sets", () => {
  assert.deepEqual(L.splitLine("Back Squats 3x4-6"), ["Back Squats", "3 × 4-6"]);
  assert.deepEqual(L.splitLine("Zone 2 Cardio (Bike) 15 min"), ["Zone 2 Cardio (Bike)", "15 min"]);
  assert.deepEqual(L.splitLine("Easy Walk"), ["Easy Walk", ""]);
});

test("the page sells the goal, offers both ways in and keeps the small print", () => {
  const html = page();
  assert.match(html, /What's your <span>endgame\?<\/span>/);
  for (const act of ["lpGo", "lpStart", "lpShare", "deviceOnly", "lpCatGo"]) assert.ok(html.includes(`data-act="${act}"`), act);
  assert.ok(html.includes('href="https://example.test/google"'));
  assert.ok(!html.includes("Sign in with Apple"), "no Apple button where it cannot work");
  assert.ok(html.includes(`<dt>${GL.PURSUIT_GOALS.length}</dt>`));
  for (const c of GOAL_TREE) assert.ok(html.includes(`data-v="${c.id}"`), `area ${c.id}`);
  assert.match(html, /Daniel Bates \/ Bates LLC\. All rights reserved\./);
  assert.match(html, /help@batesai\.org/);
  assert.match(html, /not medical advice/);
});

test("answers from the preview carry into setup, and nothing else does", () => {
  assert.deepEqual(L.landingPlan(memory()), {});
  assert.deepEqual(L.landingPlan(memory({ [L.PLAN_KEY]: "not json" })), {});
  assert.deepEqual(L.landingPlan(memory({ [L.PLAN_KEY]: '{"pursuit":{"id":"nope"}}' })), {});
  const got = L.landingPlan(memory({ [L.PLAN_KEY]: JSON.stringify({ pursuit: { id: "run-5k", level: "beginner" }, daysPerWeek: 3, dailyMinutes: 45, equipment: "Home Gym", admin: true }) }));
  assert.deepEqual(got, { pursuit: { id: "run-5k", level: "beginner" }, daysPerWeek: 3, dailyMinutes: 45, equipment: "Home Gym", fromLanding: true });
});

test("shared links: a plan sets up the preview, an invite is kept, junk is ignored", () => {
  const picks = { goal: "run-5k", level: "advanced", days: 5, minutes: 90, gear: "Minimal" };
  const link = S.planLink(picks);
  assert.ok(link.startsWith(`${S.HOME}#plan=`), "details ride after #, so no server sees them");
  assert.deepEqual(S.readPlan(new URL(link).hash), picks);
  const cleaned = [], history = { state: null, replaceState: (...a) => cleaned.push(a[2]) };
  const before = { ...L.pick };
  assert.equal(L.takeLink({ hash: new URL(link).hash, pathname: "/", search: "" }, history, memory()), "plan");
  assert.equal(L.pick.goal, "run-5k"); assert.equal(L.pick.cat, "running"); assert.deepEqual(cleaned, ["/"]);
  Object.assign(L.pick, before);
  assert.equal(L.takeLink({ hash: "#plan=run-5k.advanced.9.90.2", pathname: "/", search: "" }, history, memory()), "plan");
  assert.equal(L.pick.days, before.days, "a value the page does not offer is not applied");
  const store = memory();
  assert.equal(L.takeLink({ hash: new URL(S.inviteLink("2D448B1C055E7213")).hash, pathname: "/", search: "" }, history, store), "invite");
  assert.equal(S.pendingInvite(store), "2D448B1C055E7213");
  S.clearInvite(store); assert.equal(S.pendingInvite(store), null);
  for (const bad of ["", "#invite=<script>", "#invite=abc", "#plan=x", "#other"]) assert.equal(L.takeLink({ hash: bad, pathname: "/", search: "" }, history, memory()), null, bad);
});

test("sharing uses the share sheet, falls back to the clipboard, and says when neither worked", async () => {
  const url = S.HOME;
  assert.equal(await S.share({ url }, { share: async () => {} }), "shared");
  assert.equal(await S.share({ url }, { share: async () => { throw Object.assign(new Error("no"), { name: "AbortError" }); } }), "cancelled");
  let copied = "";
  assert.equal(await S.share({ url }, { clipboard: { writeText: async v => { copied = v; } } }), "copied");
  assert.equal(copied, url);
  assert.equal(await S.share({ url }, {}), "failed");
  assert.equal(S.shareNote("failed", url), `Copy this link: ${url}`);
});

test("search engines and link previews get a title, description and picture that ship", () => {
  const html = read("index.html"), build = readFileSync(new URL("../../../scripts/build-web.mjs", import.meta.url), "utf8");
  for (const tag of ['property="og:title"', 'property="og:image" content="https://endgamefitness.app/og.jpg"', 'name="twitter:card"', 'rel="canonical"', "application/ld+json"]) assert.ok(html.includes(tag), tag);
  JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)[1]);
  for (const f of ["og.jpg", "robots.txt", "sitemap.xml", "landing.css", "views-landing.mjs", "share.mjs"]) { assert.ok(build.includes(`"${f}"`), f); assert.ok(read(f).length, f); }
});

test("no stylesheet holds a literal \\n, which silently drops the rule after it", () => {
  for (const f of ["style.css", "landing.css"]) assert.ok(!read(f).includes("\\n"), f);
});
