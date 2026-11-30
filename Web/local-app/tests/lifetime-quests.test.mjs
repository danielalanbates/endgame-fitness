// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import * as LQ from "../lifetime-quests.mjs";

test("every lifetime quest has 10 strictly rising ranks; volume goes 100 → 1k → 10k", () => {
  for (const q of LQ.LIFETIME_QUESTS) { assert.equal(q.ranks.length, 10, q.key); for (let i = 1; i < 10; i++) assert.ok(q.ranks[i] > q.ranks[i - 1], q.key); }
  assert.deepEqual(LQ.LIFETIME_QUESTS.find(q => q.key === "volume").ranks.slice(0, 3), [100, 1000, 10000]);
});
test("rank 10 is about ten years at 4 sessions/week (15k lb, 25 sets, 400 reps a session)", () => {
  const per = { volume: 15000, workouts: 1, sets: 25, reps: 400 }, sessions = 4 * 52 * 10;
  for (const [k, v] of Object.entries(per)) { const top = LQ.LIFETIME_QUESTS.find(q => q.key === k).ranks[9], years = top / (v * 4 * 52); assert.ok(years > 7 && years < 13, `${k}: ${years.toFixed(1)} years`); }
  assert.ok(sessions > 0);
});
test("questRank and newRanks: existing players are seeded without XP, new ranks after that pay", () => {
  const q = LQ.LIFETIME_QUESTS[0];
  assert.deepEqual(LQ.questRank(q, 0).rank, 0); assert.equal(LQ.questRank(q, 1000).rank, 2); assert.equal(LQ.questRank(q, 3e7).next, null);
  const g = { totalVolume: 5000, totalWorkouts: 3, streak: { longest: 2 } };
  assert.deepEqual(LQ.newRanks(g, LQ.lifetimeStats(g)), []);
  g.totalVolume = 20000;
  assert.deepEqual(LQ.newRanks(g, LQ.lifetimeStats(g)).map(r => [r.quest.key, r.rank, r.xp]), [["volume", 3, 150]]);
  const fresh = { lifetimeRanks: {}, totalWorkouts: 1 };
  assert.ok(LQ.newRanks(fresh, LQ.lifetimeStats(fresh)).some(r => r.quest.key === "workouts" && r.rank === 1));
});
