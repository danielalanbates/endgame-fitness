// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {listPain, logPain, deletePain} from "../functions/_lib/pain-api.mjs";

const NOW = 1_800_000_000, DAY = 86400;

function setup() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("CREATE TABLE ef_accounts(id TEXT PRIMARY KEY, display_name TEXT NOT NULL);"
    + "INSERT INTO ef_accounts VALUES ('a','Ada'),('b','Bea');");
  sqlite.exec(readFileSync(new URL("../migrations/0008_pain.sql", import.meta.url), "utf8"));
  sqlite.exec(readFileSync(new URL("../migrations/0012_pain_kind_and_set.sql", import.meta.url), "utf8"));
  sqlite.exec(readFileSync(new URL("../migrations/0016_pain_muscle.sql", import.meta.url), "utf8"));
  function prepare(sql, args = []) {
    const stmt = sqlite.prepare(sql);
    return {
      bind: (...a) => prepare(sql, a),
      first: () => stmt.get(...args) ?? null,
      all: () => ({ results: stmt.all(...args) }),
      run: () => ({ meta: stmt.run(...args) }),
    };
  }
  return { db: { prepare, batch: (stmts) => stmts.map((s) => s.run()) } };
}
let seq = 0;
const event = (over = {}) => ({ id: `pain-${++seq}-abcdef`, exercise: "Barbell Bench Press", severity: 3, timing: "after", area: "Shoulder", note: "", at: NOW - DAY, ...over });

test("a mild entry flags the lift as watch; a severe one stops it and asks for review", async () => {
  const { db } = setup();
  let out = await logPain(db, "a", { event: event({ severity: 3 }) }, NOW);
  assert.equal(out.restrictions["barbell bench press"].level, "watch");
  out = await logPain(db, "a", { event: event({ exercise: "Back Squat", severity: 8, at: NOW - 2 * DAY }) }, NOW);
  assert.equal(out.restrictions["back squat"].level, "stop");
  assert.equal(out.restrictions["back squat"].review, true);
  assert.equal(out.events.length, 2);
});

test("two moderate entries in four weeks stop the lift without asking for review", async () => {
  const { db } = setup();
  await logPain(db, "a", { event: event({ severity: 5, at: NOW - 3 * DAY }) }, NOW);
  const out = await logPain(db, "a", { event: event({ severity: 4, at: NOW - 10 * DAY }) }, NOW);
  assert.equal(out.restrictions["barbell bench press"].level, "stop");
  assert.equal(out.restrictions["barbell bench press"].review, false);
});

test("a repeated id is stored once, so a retried request cannot double-count", async () => {
  const { db } = setup();
  const ev = event({ id: "retry-same-id-001" });
  await logPain(db, "a", { event: ev }, NOW);
  const again = await logPain(db, "a", { event: ev }, NOW);
  assert.equal(again.events.length, 1);
});

test("invalid entries are rejected with a 400-style message", async () => {
  const { db } = setup();
  await assert.rejects(logPain(db, "a", { event: event({ severity: 11 }) }, NOW), /^Error: Invalid pain event/);
  await assert.rejects(logPain(db, "a", { event: event({ timing: "sometime" }) }, NOW), /Invalid pain event/);
  await assert.rejects(logPain(db, "a", { event: event({ area: "Ankle, probably" }) }, NOW), /Invalid pain event/);
  await assert.rejects(logPain(db, "a", { event: event({ at: NOW + 3 * DAY }) }, NOW), /Invalid pain event/);
});

test("histories are private per player, and one player cannot delete another's entry", async () => {
  const { db } = setup();
  const ev = event({ id: "ada-private-0001" });
  await logPain(db, "a", { event: ev }, NOW);
  assert.equal((await listPain(db, "b", NOW)).events.length, 0);
  const attempt = await deletePain(db, "b", { id: ev.id }, NOW);
  assert.equal(attempt.events.length, 0);
  assert.equal((await listPain(db, "a", NOW)).events.length, 1);
});

test("deleting an entry clears its restriction", async () => {
  const { db } = setup();
  const ev = event({ id: "delete-me-0001", severity: 9 });
  await logPain(db, "a", { event: ev }, NOW);
  const out = await deletePain(db, "a", { id: ev.id }, NOW);
  assert.equal(out.events.length, 0);
  assert.equal(Object.keys(out.restrictions).length, 0);
});

test("entries older than the 60-day window no longer restrict", async () => {
  const { db } = setup();
  const out = await logPain(db, "a", { event: event({ severity: 9, at: NOW - 90 * DAY }) }, NOW);
  assert.equal(out.restrictions["barbell bench press"], undefined);
});

test("a player is limited to 100 entries a day", async () => {
  const { db } = setup();
  for (let i = 0; i < 100; i++) await logPain(db, "a", { event: event({ id: `bulk-${String(i).padStart(4, "0")}-xyz` }) }, NOW);
  await assert.rejects(logPain(db, "a", { event: event({ id: "bulk-over-limit-1" }) }, NOW), /Invalid pain event: too many/);
});

test("the server copy of the shared pain rules is byte-identical to the web copy", () => {
  const web = readFileSync(new URL("../../Web/local-app/pain-rules.mjs", import.meta.url), "utf8");
  const server = readFileSync(new URL("../functions/_lib/pain-rules.mjs", import.meta.url), "utf8");
  assert.equal(server, web);
});

test("head pain with no 'when' answer is accepted and stored as during (7.36.0: the app no longer asks)", async () => {
  const { db } = setup();
  const { timing, ...noTiming } = event({ exercise: "Back Squat", area: "Head", severity: 6 });
  const out = await logPain(db, "a", { event: noTiming }, NOW);
  assert.equal(out.events.at(-1)?.timing ?? out.events[0].timing, "during");
  assert.equal(out.events.some(e => e.area === "Head"), true);
  assert.equal(out.restrictions["back squat"], undefined, "head pain never stops the lift it was logged on");
});

test("the kind of pain and the set it came on are stored and listed; entries without them still work", async () => {
  const { db } = setup();
  await logPain(db, "a", { event: { id: "pain-kind-0001", exercise: "Dumbbell Bench Press", severity: 3, area: "Ribs", kind: "bone", set: 2, at: NOW } }, NOW);
  await logPain(db, "a", { event: { id: "pain-kind-0002", exercise: "Dumbbell Bench Press", severity: 2, at: NOW } }, NOW);
  const { events } = await listPain(db, "a", NOW);
  const first = events.find(e => e.id === "pain-kind-0001"), second = events.find(e => e.id === "pain-kind-0002");
  assert.equal(first.area, "Ribs"); assert.equal(first.kind, "bone"); assert.equal(first.set, 2);
  assert.equal(second.kind, null); assert.equal(second.set, null);
  await assert.rejects(logPain(db, "a", { event: { id: "pain-kind-0003", exercise: "Row", severity: 2, kind: "ghost", at: NOW } }, NOW), /Invalid pain event: kind/);
});

test("muscle pain keeps the muscle it was in; entries without one still work", async () => {
  const { db } = setup();
  await logPain(db, "a", { event: { id: "pain-musc-0001", exercise: "Leg Curls", severity: 5, kind: "muscle", muscle: "Hamstrings", at: NOW } }, NOW);
  await logPain(db, "a", { event: { id: "pain-musc-0002", exercise: "Leg Curls", severity: 2, area: "Knee", kind: "joint", at: NOW } }, NOW);
  const { events } = await listPain(db, "a", NOW);
  const first = events.find(e => e.id === "pain-musc-0001"), second = events.find(e => e.id === "pain-musc-0002");
  assert.deepEqual([first.kind, first.muscle, first.area], ["muscle", "Hamstrings", null]);
  assert.deepEqual([second.kind, second.muscle, second.area], ["joint", null, "Knee"]);
  await assert.rejects(logPain(db, "a", { event: { id: "pain-musc-0003", exercise: "Row", severity: 2, muscle: "Knee", at: NOW } }, NOW), /Invalid pain event: muscle/);
});
