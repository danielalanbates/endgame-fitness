// Community is friends first (7.60.0). Daniel, 2026-12-17: "the whole card thing and share qr code isn't built out
// and it's a little too much. i think friends are great. i think the party and boss idea need to go. challenges need to go".
// Server-side saves with old rivals and raid rewards are covered in Server/tests/auth.test.mjs.
// These tests keep old saved data loading after the player card, QR share, Gym Party, raid bosses and challenges were removed.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. Questions: help@batesai.org · https://batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import * as L from "../local-game.mjs";
import * as R from "../game-rules.mjs";
import * as S from "../social.mjs";

const here = new URL("..", import.meta.url);
const src = name => readFileSync(new URL(name, here), "utf8");
const code = name => src(name).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, ""); // without comments
const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const t = 1794830400; // 2026-11-16T12:00:00Z Monday

function oldSave() {
  const store = L.freshStore();
  const p = L.addPlayer(store, { name: "Ada" });
  store.currentPlayerId = p.id;
  store.rivals = [{ id: "r1", name: "Old rival", cardCode: "EGF1.abc" }];
  store.household.raids = { "2026-W46": { boss: "ironjaw", hp: 5000, damage: { [p.id]: 1200 }, defeated: false } };
  store.household.challenges = [{ id: "c1", metric: "days", status: "active", from: p.id, to: "r1" }];
  store.games[p.id].achievements = { ...store.games[p.id].achievements, raid_slayer: t };
  store.pendingParty = "ABC234"; store.pendingCard = "EGF1.zz"; // fields older builds could leave behind
  return { store, p };
}

test("an old save with rivals, raids and challenges still loads and a workout still counts", () => {
  const { store, p } = oldSave();
  const storage = mem();
  assert.ok(L.save(storage, store));
  const back = L.load(storage);
  assert.equal(back.players.length, 1);
  assert.equal(back.rivals.length, 1, "old rival entries stay in the save, unused");
  const session = { id: "s1", date: new Date((t - 3600) * 1000).toISOString(), programName: "Push", duration: 2400,
    exercises: [{ key: "bench", name: "Bench Press", category: "strength", sets: Array.from({ length: 3 }, () => ({ reps: 5, weight: 135, completed: true })) }] };
  const res = L.applySession(back, p.id, session, { now: t, tzOffsetMin: 0 });
  assert.ok(res.xpGained > 0);
  assert.deepEqual(Object.keys(back.household.raids), ["2026-W46"], "a workout no longer touches raid data");
});

test("Community opens on Friends and the removed sections are gone", () => {
  const v = code("views-community.mjs");
  assert.match(v, /\["friends", ?"Friends", ?"people"\]/);
  assert.match(v, /panes\[ui\.community\] \? ui\.community : "friends"/, "an old saved tab such as party or rivals falls back to Friends");
  for (const gone of ["Gym Party", "partyPane", "rivalsPane", "challengesPane", "sharePane", "myCard", "raidCard", "qrcode", "player-card", "gym-party"]) {
    assert.ok(!v.includes(gone), `${gone} should be gone from Community`);
  }
  for (const f of ["player-card.mjs", "gym-party.mjs", "qrcode.mjs"]) assert.ok(!existsSync(new URL(f, here)), `${f} was removed`);
  assert.match(src("core.mjs"), /community: "friends"/);
  const sw = src("sw.js");
  for (const f of ["player-card.mjs", "gym-party.mjs", "qrcode.mjs"]) assert.ok(!sw.includes(f), `sw.js no longer caches ${f}`);
});

test("old ?party and #card links are cleaned up and do nothing else", () => {
  const v = src("views-community.mjs");
  const fn = v.slice(v.indexOf("export function handleDeepLinks"));
  assert.match(fn, /replaceState/);
  assert.ok(!/api\(|ui\.sheet/.test(fn), "deep links no longer open a party or card sheet");
});

test("retired achievements stay hidden unless already earned, and keep their XP", () => {
  assert.ok(R.ACHIEVEMENTS.find(a => a.id === "raid_slayer")?.retired);
  assert.ok(!R.visibleAchievements({}).some(a => a.id === "raid_slayer"));
  assert.ok(R.visibleAchievements({ raid_slayer: t }).some(a => a.id === "raid_slayer"));
  const online = S.achievementProgress({});
  for (const id of ["duelist", "nemesis", "slayer"]) assert.ok(online.find(a => a.id === id)?.retired, `${id} is retired`);
});

test("weekly quests no longer ask for raids or duels, and still change week to week", () => {
  const ids = new Set();
  for (let w = 0; w < 10; w++) for (const q of S.weeklyQuests(t + w * S.WEEK_SECS)) ids.add(q.id.split("@")[0]);
  assert.ok(!ids.has("q-raid") && !ids.has("q-duel"));
  assert.ok(ids.size >= 4);
  const a = S.weeklyQuests(t).map(q => q.id.split("@")[0]).join(), b = S.weeklyQuests(t + S.WEEK_SECS).map(q => q.id.split("@")[0]).join();
  assert.notEqual(a, b);
  assert.equal(S.weeklyQuests(t).length, 3);
});

test("the social client no longer offers challenge or raid calls", () => {
  const c = S.createSocialClient({ fetch: async () => ({ ok: true, json: async () => ({}) }), storage: mem() });
  for (const m of ["challenges", "challenge", "respondChallenge", "raidContributors"]) assert.equal(c[m], undefined, `${m} was removed`);
});
