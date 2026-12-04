// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { partyAction } from "../functions/_lib/party.mjs";
import { encodeCard } from "../functions/_lib/player-card.mjs";

function setup(n = 14) {
  const raw = new DatabaseSync(":memory:");
  raw.exec("PRAGMA foreign_keys=ON; CREATE TABLE ef_accounts(id TEXT PRIMARY KEY, display_name TEXT);");
  for (let i = 0; i < n; i++) raw.prepare("INSERT INTO ef_accounts(id,display_name) VALUES(?,?)").run("u" + i, "Player " + i);
  raw.exec(readFileSync(new URL("../migrations/0006_gym_party.sql", import.meta.url), "utf8"));
  const prepare = sql => ({
    bind: (...args) => ({
      first: async () => raw.prepare(sql).get(...args) || null,
      all: async () => ({ results: raw.prepare(sql).all(...args) }),
      run: async () => ({ meta: { changes: Number(raw.prepare(sql).run(...args).changes) } }),
    }),
  });
  const db = { prepare, async batch(list) { raw.exec("BEGIN"); try { for (const s of list) await s.run(); raw.exec("COMMIT"); } catch (e) { raw.exec("ROLLBACK"); throw e; } } };
  return { db, raw };
}
const user = i => ({ id: "u" + i, display_name: "Player " + i });
const T = 1794830400;

test("create, join by lower-case code, HP scales with members", async () => {
  const { db } = setup();
  const { party } = await partyAction(db, user(0), "create", {}, T);
  assert.match(party.code, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
  await partyAction(db, user(1), "join", { code: party.code.toLowerCase() }, T);
  const s = await partyAction(db, user(0), "summon", { code: party.code }, T);
  assert.equal(s.party.members.length, 2);
  assert.equal(s.party.boss.hp, 16000);
  assert.equal(s.party.boss.bossId, "rest_day_hydra");
});

test("unknown code 404, full party 409", async () => {
  const { db } = setup();
  await assert.rejects(partyAction(db, user(1), "join", { code: "ZZZZZZ" }, T), e => e.status === 404 && e.message === "No party with that code.");
  const { party } = await partyAction(db, user(0), "create", {}, T);
  for (let i = 1; i < 12; i++) await partyAction(db, user(i), "join", { code: party.code }, T);
  await assert.rejects(partyAction(db, user(12), "join", { code: party.code }, T), e => e.status === 409 && e.message === "That party is full.");
});

test("hits use the Mac damage formula, duplicates count once, defeat set once", async () => {
  const { db } = setup();
  const { party } = await partyAction(db, user(0), "create", {}, T);
  await partyAction(db, user(0), "summon", { code: party.code }, T);
  const id = crypto.randomUUID();
  let r = await partyAction(db, user(0), "hit", { code: party.code, id, exercise: "Bench", weight: 200, reps: 10 }, T + 1);
  r = await partyAction(db, user(0), "hit", { code: party.code, id, exercise: "Bench", weight: 200, reps: 10 }, T + 2);
  assert.equal(r.party.boss.damage, 2000);
  assert.equal(r.party.hits.length, 1);
  r = await partyAction(db, user(0), "hit", { code: party.code, id: crypto.randomUUID(), exercise: "Push-ups", weight: 0, reps: 20 }, T + 3);
  assert.equal(r.party.boss.damage, 2500);
  r = await partyAction(db, user(0), "hit", { code: party.code, id: crypto.randomUUID(), exercise: "Deadlift", weight: 600, reps: 10 }, T + 4);
  assert.equal(r.party.boss.defeatedAt, T + 4);
  r = await partyAction(db, user(0), "hit", { code: party.code, id: crypto.randomUUID(), exercise: "Deadlift", weight: 600, reps: 10 }, T + 5);
  assert.equal(r.party.boss.defeatedAt, T + 4);
  const since = await partyAction(db, user(0), "state", { code: party.code, since: 2 }, T + 6);
  assert.equal(since.party.hits.length, 1);
  await assert.rejects(partyAction(db, user(0), "hit", { code: party.code, id: crypto.randomUUID(), weight: 2000, reps: 1 }, T + 9));
});

test("non-members cannot read; last member leaving closes the party", async () => {
  const { db } = setup();
  const { party } = await partyAction(db, user(0), "create", {}, T);
  await assert.rejects(partyAction(db, user(1), "state", { code: party.code }, T), e => e.status === 403);
  await partyAction(db, user(0), "leave", { code: party.code }, T);
  await assert.rejects(partyAction(db, user(1), "join", { code: party.code }, T), e => e.status === 404);
});

test("player card must verify and match the member name", async () => {
  const { db } = setup();
  const good = await encodeCard({ v: 1, id: "x", n: "Player 0", sy: "🔥", ci: 0, l: 3, xp: 400, wk: "2026-W47", wv: 0, ww: 0, s: 0, ls: 0, tw: 0, rd: 0, pr: [], t: T });
  const { party } = await partyAction(db, user(0), "create", { card: good }, T);
  assert.equal(party.members[0].card, good);
  await assert.rejects(partyAction(db, user(1), "join", { code: party.code, card: good }, T));
  await assert.rejects(partyAction(db, user(1), "join", { code: party.code, card: good.slice(0, -3) + "AAA" }, T));
});
