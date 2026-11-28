// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as S from "../social.mjs";
import { byId } from "../engine.mjs";
const patternOf = (id) => byId(id)?.pattern || "";
const DAY = 86400000, NOW = Date.UTC(2026, 10, 26, 12) / 1000; // Thu
const sess = (id, finishedMs, exercises) => ({ id, name: "W", day: new Date(finishedMs).toISOString().slice(0, 10), started: finishedMs - 3600000, finished: finishedMs, exercises });
const ex = (id, ...sets) => ({ id, sets: sets.map(([weight, reps]) => ({ weight, reps, rir: 2, done: true })) });

test("server copy of social.mjs is byte-identical", () => {
  assert.equal(readFileSync(new URL("../social.mjs", import.meta.url), "utf8"),
    readFileSync(new URL("../../../Server/functions/_lib/social.mjs", import.meta.url), "utf8"));
});
test("weekStart matches Monday 00:00 UTC", () => {
  assert.equal(new Date(S.weekStart(NOW) * 1000).toISOString(), "2026-11-23T00:00:00.000Z");
});
test("DOTS favours the lighter lifter for the same total", () => {
  assert.ok(S.dotsCoefficient(60) > S.dotsCoefficient(100));
  assert.ok(Math.abs(S.dotsCoefficient(100) * 700 - 430.9) < 0.5); // regression value of the DOTS polynomial
  assert.ok(S.dotsCoefficient(60, "f") > S.dotsCoefficient(60, "m"));
  assert.equal(S.dotsCoefficient(10), S.dotsCoefficient(40)); // clamped
});
test("sanity limits flag typos, absurd ratios, big jumps and rep spam", () => {
  assert.equal(S.sanityCheckSet({ pattern: "squat", weightKg: 140, reps: 5 }, 80, 150), null);
  assert.equal(S.sanityCheckSet({ pattern: "squat", weightKg: 1020, reps: 5 }), "absolute");
  assert.equal(S.sanityCheckSet({ pattern: "push", weightKg: 250, reps: 1 }, 60), "relative");
  assert.equal(S.sanityCheckSet({ pattern: "hinge", weightKg: 200, reps: 3 }, 90, 120), "jump");
  assert.equal(S.sanityCheckSet({ pattern: "core", weightKg: 0, reps: 101 }), "reps");
  assert.equal(S.sanityCheckSet({ pattern: "push", weightKg: 30, reps: 5 }, 80, 20), null); // below jump floor
});
test("flagged sets are excluded from scores and don't raise the PR baseline", () => {
  const t0 = NOW * 1000;
  const p = { unit: "kg", sessions: [
    sess("a", t0 - 2 * DAY, [ex("bsquat", [100, 5])]),
    sess("b", t0 - DAY, [ex("bsquat", [1000, 5])]), // typo
    sess("c", t0, [ex("bsquat", [105, 5])]),
  ] };
  const audit = S.auditSessions(p, { bodyweightKg: 80, patternOf });
  assert.equal(audit.flags.length, 1);
  assert.equal(audit.sessions[2].prs.length, 1); // 105 beats 100, the 1000 never counted
  const sc = S.weeklyScores(p, { bodyweightKg: 80 }, NOW, patternOf);
  assert.equal(sc.flagged, 1);
  assert.equal(sc.volumeKg, 1025);
  assert.equal(sc.days, 2);
  assert.equal(sc.normalized, true);
  assert.equal(S.weeklyScores(p, {}, NOW, patternOf).normalized, false);
});
test("relative volume makes a light lifter competitive", () => {
  const t = NOW * 1000;
  const small = { unit: "kg", sessions: [sess("s", t, [ex("bsquat", [80, 10], [80, 10])])] };
  const big = { unit: "lb", sessions: [sess("b", t, [ex("bsquat", [220, 10], [220, 10])])] };
  const a = S.weeklyScores(small, { bodyweightKg: 60 }, NOW, patternOf);
  const b = S.weeklyScores(big, { bodyweightKg: 120 }, NOW, patternOf);
  assert.ok(b.volumeKg > a.volumeKg && a.relVolume > b.relVolume);
  const board = S.rankBoard([{ id: "a", name: "A", scores: a }, { id: "b", name: "B", scores: b }], "relVolume");
  assert.deepEqual(board.map((e) => [e.id, e.rank]), [["a", 1], ["b", 2]]);
  assert.throws(() => S.rankBoard([], "xp"));
});
test("ties share a rank; challenges resolve", () => {
  const e = (id, v) => ({ id, name: id, scores: { days: v } });
  assert.deepEqual(S.rankBoard([e("x", 3), e("y", 3), e("z", 1)], "days").map((r) => r.rank), [1, 1, 3]);
  assert.equal(S.resolveChallenge({ days: 3 }, { days: 2 }, "days"), "challenger");
  assert.equal(S.resolveChallenge({ days: 2 }, { days: 2 }, "days"), "tie");
  assert.throws(() => S.resolveChallenge({}, {}, "bogus"));
});
test("feed events have stable ids and skip empty sessions", () => {
  const t = NOW * 1000;
  const p = { unit: "kg", sessions: [sess("1", t - DAY, [ex("bsquat", [100, 5])]), sess("2", t, [ex("bsquat", [110, 5])]), sess("3", t, [])] };
  const ev = S.feedEvents("u", "U", p, { patternOf });
  assert.deepEqual(ev.map((e) => [e.id, e.kind]), [["u:2", "pr"], ["u:1", "workout"]]);
});
test("achievements and weekly quests", () => {
  const list = S.achievementProgress({ sessions: 30, friends: 1 });
  assert.ok(list.find((a) => a.id === "regular").unlocked);
  assert.equal(list.find((a) => a.id === "centurion").progress, 30);
  const q1 = S.weeklyQuests(NOW), q2 = S.weeklyQuests(NOW + 3600);
  assert.equal(q1.length, 3);
  assert.equal(new Set(q1.map((q) => q.id)).size, 3);
  assert.deepEqual(q1.map((q) => q.id), q2.map((q) => q.id));
  assert.notDeepEqual(q1.map((q) => q.id), S.weeklyQuests(NOW + 7 * 86400).map((q) => q.id));
});
test("client degrades gracefully: signed out, offline cache, offline mutation", async () => {
  const store = new Map(), storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  let mode = "ok";
  const fetch = async (url, init) => {
    if (mode === "down") throw new TypeError("network");
    if (mode === "401") return new Response(JSON.stringify({ error: "x" }), { status: 401 });
    return new Response(JSON.stringify({ url, method: init.method }), { status: 200 });
  };
  const c = S.createSocialClient({ fetch, storage });
  const live = await c.leaderboard("guild", "dots");
  assert.equal(live.ok, true);
  assert.match(live.data.url, /scope=guild&metric=dots/);
  mode = "down";
  const off = await c.leaderboard("guild", "dots");
  assert.deepEqual([off.ok, off.stale], [true, true]);
  assert.deepEqual(await c.feed(), { ok: false, offline: true, error: "You are offline." });
  assert.equal((await c.kudos("a:b")).offline, true);
  mode = "401";
  assert.equal((await c.achievements()).signedOut, true);
  assert.equal((await S.createSocialClient({ fetch: null, storage }).feed()).ok, false);
});
