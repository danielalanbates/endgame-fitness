import test from "node:test";
import assert from "node:assert/strict";
import * as E from "../engine.mjs";
import {seasonDefinition} from "../seasons.mjs";

test("season claims survive save, cannot be repeated and reset for the next season", () => {
  const p = E.newPlayer("Lifter");
  const season = seasonDefinition(1);
  const now = (season.starts_at + 3600) * 1000;
  const session = E.startWorkout(p);
  session.exercises[0].sets[0].done = true;
  E.finishWorkout(p);
  p.sessions[0].finished = now;
  p.sessions[0].earnedXP = 300;
  E.claimTier(p, 1, now);
  const restored = E.validateState(JSON.parse(JSON.stringify({version:1,selected:p.id,players:[p],rivals:[]}))).players[0];
  assert.equal(restored.freezes,1);
  assert.throws(() => E.claimTier(restored,1,now));
  assert.equal(E.seasonProgress(restored,season.ends_at * 1000).total,0);
  assert.equal(restored.ranks, undefined, "legacy talent ranks are stripped cleanly");
  assert.equal(E.spendTalent, undefined, "talent spending removed");
  for (let tier = 1; tier <= 30; tier++) {
    assert.notEqual(seasonDefinition(1).tiers[tier - 1].reward.type, "talent_point", `tier ${tier} awards no talent point`);
  }
});

test("legacy cloud saves with talent ranks or bonus/reward points still load and strip them cleanly", () => {
  const p = E.newPlayer("Lifter");
  p.ranks = { streak_shield: 1, momentum: 2 };
  p.rewardPoints = 3;
  p.bonusPoints = 2;
  const restored = E.validateState(JSON.parse(JSON.stringify({ version: 1, selected: p.id, players: [p], rivals: [] }))).players[0];
  assert.equal(restored.ranks, undefined);
  assert.equal(restored.rewardPoints, undefined);
  assert.equal(restored.bonusPoints, undefined);
});

test("banked freeze covers a missed day without any talent shield", () => {
  const p = E.newPlayer("Lifter");
  const previous = new Date();
  previous.setDate(previous.getDate() - 2);
  p.streak = { current: 5, longest: 5, lastDate: E.dayKey(previous) };
  p.freezes = 1;
  E.startWorkout(p).exercises[0].sets[0].done = true;
  E.finishWorkout(p);
  assert.equal(p.streak.current, 6);
  assert.equal(p.freezes, 0);
});
