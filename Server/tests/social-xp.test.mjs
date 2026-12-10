// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {socialXp} from "../functions/_lib/social-api.mjs";
import {ACHIEVEMENTS, CHALLENGE_REWARD_XP} from "../functions/_lib/social.mjs";

const EPOCH = 1_800_000_000;

function setup() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("CREATE TABLE ef_accounts(id TEXT PRIMARY KEY, display_name TEXT NOT NULL);"
    + "CREATE TABLE ef_state(user_id TEXT PRIMARY KEY, data TEXT, revision INTEGER NOT NULL DEFAULT 0);"
    + "INSERT INTO ef_accounts VALUES ('a','Ada'),('b','Bea'),('c','Cy'),('d','Dee');");
  sqlite.exec(readFileSync(new URL("../migrations/0005_social.sql", import.meta.url), "utf8"));
  function prepare(sql, args = []) {
    const stmt = sqlite.prepare(sql);
    return {
      bind: (...a) => prepare(sql, a),
      first: () => stmt.get(...args) ?? null,
      all: () => ({ results: stmt.all(...args) }),
      run: () => ({ meta: stmt.run(...args) }),
    };
  }
  const db = { prepare, batch: (stmts) => stmts.map((s) => s.run()) };
  const settle = (id, challenger, opponent, winner, week = EPOCH - 14 * 86400) =>
    sqlite.prepare("INSERT INTO ef_challenges(id,challenger,opponent,metric,week,status,winner,created_at) VALUES(?,?,?,'relVolume',?,'done',?,?)")
      .run(id, challenger, opponent, week, winner, week);
  const unlock = (user, achievement) =>
    sqlite.prepare("INSERT INTO ef_achievements(user_id,achievement,unlocked_at) VALUES(?,?,?)").run(user, achievement, EPOCH);
  return { db, settle, unlock };
}

test("settled duels pay win, tie and loss rewards to each participant", async () => {
  const { db, settle } = setup();
  settle("d1", "a", "b", "a");      // Ada beats Bea
  settle("d2", "c", "a", "tie");    // Ada ties Cy
  settle("d3", "a", "d", "d");      // Ada loses to Dee
  const ada = await socialXp(db, "a", EPOCH);
  assert.equal(ada.challengeXp, CHALLENGE_REWARD_XP.win + CHALLENGE_REWARD_XP.tie + CHALLENGE_REWARD_XP.loss);
  assert.equal(ada.achievementXp, 0);
  assert.equal(ada.xp, ada.challengeXp);
  assert.equal((await socialXp(db, "b", EPOCH)).xp, CHALLENGE_REWARD_XP.loss);
  assert.equal((await socialXp(db, "d", EPOCH)).xp, CHALLENGE_REWARD_XP.win);
});

test("unlocked social achievements add their listed XP; unknown ids add nothing", async () => {
  const { db, unlock } = setup();
  const [first, second] = ACHIEVEMENTS;
  unlock("a", first.id);
  unlock("a", second.id);
  unlock("a", "not-a-real-achievement");
  const out = await socialXp(db, "a", EPOCH);
  assert.equal(out.achievementXp, first.xp + second.xp);
  assert.equal(out.xp, out.achievementXp);
});

test("the total is stable across repeated calls and ignores other players' duels", async () => {
  const { db, settle } = setup();
  settle("d1", "a", "b", "b");
  const once = await socialXp(db, "a", EPOCH);
  const again = await socialXp(db, "a", EPOCH);
  assert.deepEqual(again, once);
  assert.equal((await socialXp(db, "c", EPOCH)).xp, 0);
});
