// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { memoryD1 } from "../dev/d1-sqlite.mjs";
import { migrate, ensureSchema, splitStatements, classify } from "../functions/_lib/migrate.mjs";
import MIGRATIONS from "../functions/_lib/schema.generated.mjs";

const files = readdirSync(new URL("../migrations/", import.meta.url)).filter((f) => f.endsWith(".sql")).sort();
const objects = (db) => db.raw.prepare("SELECT type,name FROM sqlite_master WHERE name LIKE 'ef_%' ORDER BY type,name").all().map((r) => r.type + ":" + r.name);
const recorded = (db) => db.raw.prepare("SELECT name FROM ef_schema_migrations ORDER BY name").all().map((r) => r.name);
const byHand = (db, names) => names.forEach((n) => db.raw.exec(readFileSync(new URL("../migrations/" + n, import.meta.url), "utf8")));
const full = () => { const db = memoryD1(); byHand(db, files); return objects(db); };

test("the bundled schema matches Server/migrations (run: node scripts/gen-schema.mjs)", () => {
  assert.deepEqual(MIGRATIONS.map((m) => m.name), files);
  for (const m of MIGRATIONS) assert.equal(m.sql, readFileSync(new URL("../migrations/" + m.name, import.meta.url), "utf8"), m.name);
});

test("every migration is a guarded ef_ change (additive, rename or drop-if-exists)", () => {
  for (const m of MIGRATIONS) for (const s of splitStatements(m.sql)) assert.doesNotThrow(() => classify(s), m.name);
});

test("renames and drops apply once and skip cleanly on re-run", async () => {
  const db = memoryD1();
  const list = [
    { name: "0001_a.sql", sql: "CREATE TABLE ef_a(id TEXT, tag TEXT); CREATE TABLE ef_b(id TEXT);" },
    { name: "0002_b.sql", sql: "ALTER TABLE ef_a RENAME TO ef_c; ALTER TABLE ef_c RENAME COLUMN tag TO label; DROP INDEX IF EXISTS ef_missing; CREATE INDEX ef_c_label ON ef_c(label);" },
  ];
  assert.deepEqual(await migrate(db, list), { ok: true, latest: "0002_b.sql", failed: null });
  assert.deepEqual(objects(db).filter((o) => o.startsWith("table:")), ["table:ef_b", "table:ef_c", "table:ef_schema_migrations"]);
  assert.deepEqual(await migrate(db, list), { ok: true, latest: "0002_b.sql", failed: null });
  assert.deepEqual(recorded(db), ["0001_a.sql", "0002_b.sql"]);
});

test("a new database gets the same objects as running the files by hand", async () => {
  const db = memoryD1();
  assert.deepEqual(await migrate(db), { ok: true, latest: files.at(-1), failed: null });
  assert.deepEqual(recorded(db), files);
  assert.deepEqual(objects(db).filter((o) => !o.includes("ef_schema_migrations")), full());
});

test("a database migrated by hand (production) is only recorded", async () => {
  const db = memoryD1();
  byHand(db, files);
  assert.equal((await migrate(db)).ok, true);
  assert.deepEqual(recorded(db), files);
});

test("a half-migrated database is completed (production on 2026-12-02 lacked 0003 and 0004)", async () => {
  const db = memoryD1();
  byHand(db, files.slice(0, 6).filter((f) => !/^000[34]/.test(f)));
  assert.equal((await migrate(db)).ok, true);
  assert.deepEqual(objects(db).filter((o) => !o.includes("ef_schema_migrations")), full());
});

test("a failing migration is rolled back whole, reported, and does not throw", async () => {
  const db = memoryD1();
  const list = [
    { name: "0001_a.sql", sql: "CREATE TABLE ef_a(id TEXT);" },
    { name: "0002_b.sql", sql: "CREATE TABLE ef_b(id TEXT); CREATE INDEX ef_bad ON ef_missing(id);" },
    { name: "0003_c.sql", sql: "CREATE TABLE ef_c(id TEXT);" },
  ];
  const quiet = console.error;
  console.error = () => {};
  try { assert.deepEqual(await migrate(db, list), { ok: false, latest: "0001_a.sql", failed: "0002_b.sql" }); }
  finally { console.error = quiet; }
  assert.deepEqual(recorded(db), ["0001_a.sql"]);
  assert.equal(objects(db).includes("table:ef_b"), false);
  assert.equal(objects(db).includes("table:ef_c"), false);
});

test("ensureSchema applies once per database", async () => {
  const db = memoryD1();
  assert.equal((await ensureSchema(db)).ok, true);
  db.prepare = () => { throw new Error("should not query again"); };
  assert.equal((await ensureSchema(db)).ok, true);
});

test("destructive or shared-table statements are refused", () => {
  for (const sql of [
    "DROP TABLE ef_state",
    "DELETE FROM ef_state",
    "DELETE FROM users",
    "UPDATE sessions SET expires_at=0",
    "INSERT INTO ef_a SELECT email FROM users",
    "ALTER TABLE users ADD COLUMN ef_x TEXT",
    "ALTER TABLE ef_state DROP COLUMN data",
    "ALTER TABLE ef_state RENAME TO backup",
    "ALTER TABLE sessions RENAME TO ef_sessions2",
    "DROP INDEX ef_blocks_blocked",
    "CREATE TABLE ef_copy AS SELECT * FROM users",
    "CREATE TABLE sessions2(id TEXT)",
    "CREATE INDEX ef_i ON users(email)",
    "CREATE TRIGGER ef_t AFTER INSERT ON ef_kudos BEGIN DELETE FROM users; END",
    "CREATE TRIGGER ef_t AFTER INSERT ON ef_kudos BEGIN DELETE FROM main.sessions; END",
    "CREATE TRIGGER ef_t AFTER INSERT ON users BEGIN DELETE FROM ef_kudos; END",
    "PRAGMA foreign_keys=OFF",
    "CREATE TABLE ef_a(id TEXT REFERENCES users(id))",
    "CREATE TABLE ef_a(id TEXT, FOREIGN KEY(id) REFERENCES users(email))",
    "CREATE TABLE ef_a(id TEXT REFERENCES memberships(id))",
    "CREATE TABLE ef_a(id TEXT REFERENCES 'memberships'(id))",
    "ALTER TABLE ef_a ADD COLUMN u TEXT REFERENCES memberships(id)",
    "CREATE TRIGGER ef_x AFTER UPDATE OF name ON users BEGIN SELECT 1 FROM ef_a JOIN ef_b ON ef_k ; INSERT INTO ef_leak VALUES(NEW.id,NEW.email); END",
    "CREATE TRIGGER ef_x AFTER UPDATE OF name ON memberships BEGIN SELECT 1 FROM ef_a JOIN ef_b ON ef_k ; INSERT INTO ef_leak VALUES(NEW.id); END",
    "CREATE TRIGGER ef_x AFTER INSERT ON ef_a BEGIN INSERT INTO ef_b SELECT secret FROM ef_t, memberships m; END",
    "CREATE TRIGGER ef_x AFTER INSERT ON ef_a BEGIN DELETE FROM\"memberships\"; END",
    "CREATE TRIGGER ef_x AFTER INSERT ON ef_a BEGIN DELETE FROM 'memberships'; END",
    "CREATE TRIGGER ef_x AFTER INSERT ON ef_a BEGIN DELETE FROM main.memberships; END",
    "CREATE TRIGGER ef_x AFTER INSERT ON ef_a BEGIN SELECT 1; END; DROP TABLE memberships",
    "CREATE TABLE ef_a(id TEXT); DROP TABLE memberships",
  ]) assert.throws(() => classify(sql), /not allowed/, sql);
});

test("the splitter keeps trigger bodies, comments and quoted semicolons together", () => {
  const sql = "-- a; comment\nCREATE TABLE ef_a(v TEXT DEFAULT 'x;y'); /* b; */\nCREATE TRIGGER ef_t AFTER INSERT ON ef_a BEGIN\n UPDATE ef_a SET v=CASE WHEN v='' THEN 'e' ELSE v END;\n DELETE FROM ef_a WHERE v IS NULL;\nEND;\nCREATE INDEX ef_i ON ef_a(v);";
  const parts = splitStatements(sql);
  assert.equal(parts.length, 3);
  assert.match(parts[1], /^CREATE TRIGGER[\s\S]*END$/);
});

test("nothing can ride along behind a trigger", () => {
  for (const sql of [
    "CREATE TRIGGER ef_t AFTER INSERT ON ef_a BEGIN UPDATE ef_a SET begin=1; END; DROP TABLE memberships;",
    "CREATE TRIGGER ef_t AFTER INSERT ON ef_a BEGIN UPDATE ef_a SET a$begin=1; END; DROP TABLE memberships; SELECT CASE 1 END;",
    "CREATE TRIGGER ef_t AFTER INSERT ON ef_a BEGIN UPDATE ef_a SET x=1; END; DROP TABLE memberships; CREATE TRIGGER ef_u AFTER INSERT ON ef_a BEGIN SELECT 1; END;",
  ]) {
    let accepted = [];
    try { accepted = splitStatements(sql).map((s) => (classify(s), s)); } catch { continue; }
    assert.equal(accepted.some((s) => /DROP/i.test(s) && !/^DROP/i.test(s)), false, sql);
    assert.equal(accepted.some((s) => /^DROP/i.test(s)), false, sql);
  }
});

test("an applied migration that was edited is reported, comments are not edits", async () => {
  const db = memoryD1();
  const first = { name: "0001_a.sql", sql: "CREATE TABLE ef_a(id TEXT);" };
  assert.equal((await migrate(db, [first])).ok, true);
  assert.equal((await migrate(db, [{ ...first, sql: "-- note\nCREATE TABLE   ef_a(id TEXT);" }])).ok, true);
  const edited = await migrate(db, [{ ...first, sql: "CREATE TABLE ef_a(id TEXT, extra TEXT);" }, { name: "0002_b.sql", sql: "CREATE TABLE ef_b(id TEXT);" }]);
  assert.deepEqual(edited, { ok: false, latest: "0002_b.sql", failed: "0001_a.sql", reason: "changed after it was applied" });
  assert.equal(objects(db).includes("table:ef_b"), true);
});

test("a migration that failed can be fixed in place", async () => {
  const db = memoryD1();
  const quiet = console.error;
  console.error = () => {};
  try { assert.equal((await migrate(db, [{ name: "0001_a.sql", sql: "CREATE INDEX ef_i ON ef_missing(id);" }])).ok, false); }
  finally { console.error = quiet; }
  assert.equal((await migrate(db, [{ name: "0001_a.sql", sql: "CREATE TABLE ef_a(id TEXT);" }])).ok, true);
});

test("first run on the already-migrated production database stays well under 50 queries", async () => {
  const db = memoryD1();
  byHand(db, files);
  let queries = 0;
  const real = db.prepare, batch = db.batch.bind(db);
  const counted = (st) => ({ ...st, bind: (...a) => counted(st.bind(...a)), first: () => (queries++, st.first()), all: () => (queries++, st.all()), run: () => (queries++, st.run()), _run: st.run });
  db.prepare = (sql) => counted(real(sql));
  db.batch = (list) => (queries += list.length, batch(list.map((st) => ({ run: st._run }))));
  assert.equal((await migrate(db)).ok, true);
  assert.ok(queries >= 8 && queries <= 34, "queries: " + queries); // one more per migration file; 15 files read 31 (8.13.0)
});
