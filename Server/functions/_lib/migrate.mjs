// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// batesai.org · help@batesai.org · See ../../../LICENSE.
// Applies Server/migrations/*.sql from inside the API, so shipping a schema change needs no Cloudflare login.
// The database is shared with the whole of batesai.org (accounts and sessions), so only additive changes to
// Endgame's own ef_* objects are accepted. Anything else is refused here and by the tests.
import MIGRATIONS from "./schema.generated.mjs";

const RETRY_MS = 60_000;

/** Splits a migration into statements. Understands comments, quoted text and trigger BEGIN…END bodies. */
export function splitStatements(sql) {
  const out = [];
  let text = "", words = [], depth = 0, began = false;
  const flush = () => {
    if (text.trim()) out.push(text.trim());
    text = ""; words = []; depth = 0; began = false;
  };
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i], two = sql.slice(i, i + 2);
    if (two === "--") { while (i < sql.length && sql[i] !== "\n") i++; text += "\n"; continue; }
    if (two === "/*") { const end = sql.indexOf("*/", i + 2); i = end < 0 ? sql.length : end + 1; text += " "; continue; }
    if (c === "'" || c === '"' || c === "`" || c === "[") {
      const close = c === "[" ? "]" : c;
      let j = i + 1;
      for (; j < sql.length; j++) {
        if (sql[j] !== close) continue;
        if (close !== "]" && sql[j + 1] === close) { j++; continue; }
        break;
      }
      text += sql.slice(i, j + 1); i = j; continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const word = /^[A-Za-z0-9_]+/.exec(sql.slice(i))[0], upper = word.toUpperCase();
      words.push(upper);
      if (words[0] === "CREATE" && words.slice(1, 3).includes("TRIGGER")) {
        if (upper === "BEGIN") { depth++; began = true; }
        else if (upper === "CASE") depth++;
        else if (upper === "END") depth--;
      }
      text += word; i += word.length - 1; continue;
    }
    if (c === ";") {
      const trigger = words[0] === "CREATE" && words.slice(1, 3).includes("TRIGGER");
      if (!trigger || (began && depth === 0)) { flush(); continue; }
    }
    text += c;
  }
  flush();
  return out;
}

const NAME = "(ef_[A-Za-z0-9_]+)";
const RULES = [
  ["table", new RegExp(`^CREATE TABLE (?:IF NOT EXISTS )?${NAME} ?\\(`, "i")],
  ["index", new RegExp(`^CREATE (?:UNIQUE )?INDEX (?:IF NOT EXISTS )?${NAME} ON ef_[A-Za-z0-9_]+ ?\\(`, "i")],
  ["trigger", new RegExp(`^CREATE TRIGGER (?:IF NOT EXISTS )?${NAME} (?:(?:BEFORE|AFTER) )?(?:INSERT|DELETE|UPDATE(?: OF [A-Za-z0-9_, ]+?)?) ON ef_[A-Za-z0-9_]+ `, "i")],
];
const ADD_COLUMN = new RegExp(`^ALTER TABLE ${NAME} ADD (?:COLUMN )?(?!CONSTRAINT\\b)([A-Za-z_][A-Za-z0-9_]*)`, "i");

/** What a statement creates. Throws for anything that is not an additive change to an ef_ object. */
export function classify(statement) {
  const flat = statement.replace(/\s+/g, " ").trim();
  const refuse = () => { throw new Error("Migration statement not allowed (additive ef_* changes only): " + flat.slice(0, 80)); };
  const column = ADD_COLUMN.exec(flat);
  if (column) return { kind: "column", table: column[1], name: column[2] };
  for (const [kind, rule] of RULES) {
    const match = rule.exec(flat);
    if (!match) continue;
    if (kind === "trigger") {
      const body = flat.slice(flat.search(/\bBEGIN\b/i));
      if (/\b(users|sessions|sqlite_\w*)\b/i.test(body)) refuse();
      for (const ref of body.matchAll(/\b(?:FROM|JOIN|INTO|UPDATE(?: OR \w+)?) +["`[]?(\w+)/gi))
        if (!ref[1].startsWith("ef_")) refuse();
    }
    return { kind, name: match[1] };
  }
  return refuse();
}

async function exists(db, target) {
  if (target.kind === "column") {
    const { results } = await db.prepare(`PRAGMA table_info(${target.table})`).all();
    return results.some((row) => row.name.toLowerCase() === target.name.toLowerCase());
  }
  return Boolean(await db.prepare("SELECT 1 AS found FROM sqlite_master WHERE type=? AND name=?").bind(target.kind, target.name).first());
}

async function appliedNames(db) {
  const read = async () => new Set((await db.prepare("SELECT name FROM ef_schema_migrations").all()).results.map((row) => row.name));
  try { return await read(); }
  catch (e) {
    if (!/no such table/i.test(e?.message || "")) throw e;
    await db.prepare("CREATE TABLE IF NOT EXISTS ef_schema_migrations(name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)").run();
    return read();
  }
}

// Statements whose object already exists are skipped, so a database migrated by hand (production was) is only
// recorded, and a half-migrated one is completed. The batch is one transaction.
async function applyOne(db, migration) {
  const todo = [];
  for (const statement of splitStatements(migration.sql))
    if (!(await exists(db, classify(statement)))) todo.push(db.prepare(statement));
  todo.push(db.prepare("INSERT OR IGNORE INTO ef_schema_migrations(name,applied_at) VALUES(?,?)").bind(migration.name, Math.floor(Date.now() / 1000)));
  await db.batch(todo);
}

/** Applies every unrecorded migration in order. Stops at the first one that fails. */
export async function migrate(db, migrations = MIGRATIONS) {
  let latest = null, current = null;
  try {
    const applied = await appliedNames(db);
    for (const migration of migrations) {
      current = migration.name;
      if (!applied.has(migration.name)) {
        // A parallel request may be applying the same file: look again once before giving up.
        try { await applyOne(db, migration); } catch { await applyOne(db, migration); }
      }
      latest = migration.name;
    }
    return { ok: true, latest, failed: null };
  } catch (e) {
    console.error("schema migration failed", current, e?.message || e);
    return { ok: false, latest, failed: current };
  }
}

// Only finished results are cached: a Worker request must not wait on another request's I/O.
const results = new WeakMap();
/** Cheap per-request gate. Never throws, so a bad migration cannot take down endpoints that do not need it. */
export async function ensureSchema(db) {
  const cached = results.get(db);
  if (cached && (cached.result.ok || Date.now() - cached.at < RETRY_MS)) return cached.result;
  const result = await migrate(db);
  results.set(db, { result, at: Date.now() });
  return result;
}
