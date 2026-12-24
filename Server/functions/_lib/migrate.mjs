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
  const isTrigger = () => words[0] === "CREATE" && words.slice(1, 3).includes("TRIGGER");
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
    if (/[A-Za-z0-9_$\u0080-￿]/.test(c)) {
      const word = /^[A-Za-z0-9_$\u0080-￿]+/.exec(sql.slice(i))[0], upper = word.toUpperCase();
      words.push(upper);
      if (isTrigger()) {
        if (upper === "BEGIN" && !began) { depth++; began = true; }
        else if (upper === "CASE") depth++;
        else if (upper === "END") depth--;
      }
      text += word; i += word.length - 1; continue;
    }
    if (c === ";" && (!isTrigger() || (began && depth === 0))) { flush(); continue; }
    text += c;
  }
  flush();
  return out;
}

const RULES = [
  ["table", /^CREATE TABLE (?:IF NOT EXISTS )?(ef_\w+) ?\(/i],
  ["index", /^CREATE (?:UNIQUE )?INDEX (?:IF NOT EXISTS )?(ef_\w+) ON ef_\w+ ?\(/i],
  ["trigger", /^CREATE TRIGGER (?:IF NOT EXISTS )?(ef_\w+) (?:(?:BEFORE|AFTER) )?(?:INSERT|DELETE|UPDATE(?: OF \w+(?: ?, ?\w+)*)?) ON ef_\w+ (?:FOR EACH ROW )?(?:WHEN [^;]+? )?BEGIN /i],
];
const ADD_COLUMN = /^ALTER TABLE (ef_\w+) ADD (?:COLUMN )?(?!CONSTRAINT\b)([A-Za-z_]\w*)/i;
// Renames move an ef_ object to another ef_ name (the 2026-12-21 guild→group rename). Drops always carry
// IF EXISTS so a re-run is a no-op. Both are guarded like every other statement: ef_ objects only.
const RENAME_TABLE = /^ALTER TABLE (ef_\w+) RENAME TO (ef_\w+)$/i;
const RENAME_COLUMN = /^ALTER TABLE (ef_\w+) RENAME COLUMN ([A-Za-z_]\w*) TO ([A-Za-z_]\w*)$/i;
const DROP_OBJECT = /^DROP (INDEX|TRIGGER) IF EXISTS (ef_\w+)$/i;

// True when the FROM clause starting here lists tables with a comma (an unchecked second table).
function commaJoin(code) {
  let depth = 0;
  for (const m of code.matchAll(/\(|\)|,|;|\b(?:WHERE|GROUP|ORDER|LIMIT|HAVING|UNION)\b/gi)) {
    if (m[0] === "(") depth++;
    else if (m[0] === ")") { if (--depth < 0) return false; }
    else if (depth === 0) return m[0] === ",";
  }
  return false;
}

/**
 * What a statement creates. Throws for anything that is not an additive change to an ef_ object.
 * This catches mistakes. It is not a security boundary: API code holds the database binding itself.
 */
export function classify(statement) {
  const flat = statement.replace(/\s+/g, " ").trim();
  const refuse = () => { throw new Error("Migration statement not allowed (additive ef_* changes only): " + flat.slice(0, 80)); };
  const code = flat.replace(/'(?:[^']|'')*'/g, "''");
  // Quoted names and the website's own tables are never needed here.
  if (/["`[\]]|\b(?:users|sessions|sqlite_\w*)\b/i.test(code)) refuse();
  for (const ref of code.matchAll(/\bREFERENCES\b ?([^ (,)]*)/gi)) if (!/^ef_\w+$/i.test(ref[1])) refuse();

  const trigger = RULES[2][1].exec(code);
  if (trigger) {
    if (!/; ?END$/i.test(code)) refuse();
    const body = code.slice(trigger[0].length, -3).split(";").map((part) => part.trim()).filter(Boolean);
    // One CREATE TRIGGER per statement: anything smuggled after it shows up as a body line with another verb.
    if (!body.every((part) => /^(?:SELECT|INSERT|UPDATE|DELETE|REPLACE|WITH)\b/i.test(part))) refuse();
    const after = code.slice(code.search(/ ON ef_\w+ /i) + 4).replace(/\bDO UPDATE SET\b/gi, "DO SET");
    for (const ref of after.matchAll(/\b(FROM|JOIN|INTO|UPDATE(?: OR \w+)?)\b ?([^ (),;]*)/gi)) {
      if (ref[2] && !/^ef_\w+$/i.test(ref[2])) refuse();
      if (/^(?:FROM|JOIN)$/i.test(ref[1]) && commaJoin(after.slice(ref.index + ref[1].length))) refuse();
    }
    return { kind: "trigger", name: trigger[1] };
  }
  if (code.includes(";")) refuse();
  const column = ADD_COLUMN.exec(code);
  if (column) return { kind: "column", table: column[1], name: column[2] };
  const renameTable = RENAME_TABLE.exec(code);
  if (renameTable) return { kind: "renameTable", from: renameTable[1], to: renameTable[2] };
  const renameColumn = RENAME_COLUMN.exec(code);
  if (renameColumn) return { kind: "renameColumn", table: renameColumn[1], from: renameColumn[2], to: renameColumn[3] };
  const drop = DROP_OBJECT.exec(code);
  if (drop) return { kind: "drop", what: drop[1].toLowerCase(), name: drop[2] };
  for (const [kind, rule] of RULES.slice(0, 2)) {
    const match = rule.exec(code);
    if (match) return { kind, name: match[1] };
  }
  return refuse();
}

// Comments and layout do not change a migration; its statements do.
async function fingerprint(statements) {
  const bytes = new TextEncoder().encode(statements.map((s) => s.replace(/\s+/g, " ")).join(";"));
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (b) => b.toString(16).padStart(2, "0")).join("");
}

// One query for every object name: the free plan allows only 50 D1 queries per request.
async function objectNames(db) {
  const { results } = await db.prepare("SELECT type,name FROM sqlite_master").all();
  return new Set(results.map((row) => row.type + ":" + row.name.toLowerCase()));
}

// `columns` remembers each table's columns for one run, so several new columns on one table cost one look, not one each.
async function exists(db, target, known, pending = new Map(), columns = new Map()) {
  // A statement later in the same file names the post-rename table; map it back to the name on disk right now.
  const currentName = (table) => {
    let t = String(table).toLowerCase();
    for (let guard = 0; guard < 10; guard++) {
      const hit = [...pending.entries()].find(([, to]) => to === t);
      if (!hit) return t;
      t = hit[0];
    }
    return t;
  };
  if (target.kind === "renameTable") {
    const from = target.from.toLowerCase(), to = target.to.toLowerCase();
    const fromWillExist = known.has("table:" + from) || [...pending.values()].includes(from);
    return !fromWillExist || known.has("table:" + to);
  }
  if (target.kind === "drop") return !known.has(target.what + ":" + target.name.toLowerCase());
  if (target.kind !== "column" && target.kind !== "renameColumn") return known.has(target.kind + ":" + target.name.toLowerCase());
  const table = currentName(target.table);
  if (!columns.has(table)) columns.set(table, (await db.prepare(`PRAGMA table_info(${table})`).all()).results.map((row) => row.name.toLowerCase()));
  const names = columns.get(table);
  if (target.kind === "renameColumn") return !names.includes(target.from.toLowerCase()) || names.includes(target.to.toLowerCase());
  return names.includes(target.name.toLowerCase());
}

async function appliedMigrations(db) {
  const read = async () => new Map((await db.prepare("SELECT name,hash FROM ef_schema_migrations").all()).results.map((row) => [row.name, row.hash]));
  try { return await read(); }
  catch (e) {
    if (!/no such table/i.test(e?.message || "")) throw e;
    await db.prepare("CREATE TABLE IF NOT EXISTS ef_schema_migrations(name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL, hash TEXT NOT NULL)").run();
    return read();
  }
}

// Statements whose object already exists are skipped, so a database migrated by hand (production was) is only
// recorded, and a half-migrated one is completed. The batch is one transaction.
async function applyOne(db, name, statements, hash, known, columns = new Map()) {
  const todo = [], created = [], pending = new Map();
  for (const statement of statements) {
    const target = classify(statement);
    if (await exists(db, target, known, pending, columns)) continue;
    todo.push(db.prepare(statement));
    if (target.kind === "renameTable") { pending.set(target.from.toLowerCase(), target.to.toLowerCase()); created.push(["table:" + target.to.toLowerCase(), "table:" + target.from.toLowerCase()]); }
    else if (target.kind === "drop") created.push([null, target.what + ":" + target.name.toLowerCase()]);
    else if (target.kind !== "column" && target.kind !== "renameColumn") created.push([target.kind + ":" + target.name.toLowerCase(), null]);
  }
  todo.push(db.prepare("INSERT OR IGNORE INTO ef_schema_migrations(name,applied_at,hash) VALUES(?,?,?)").bind(name, Math.floor(Date.now() / 1000), hash));
  if (todo.length > 1) columns.clear(); // something changed: what was remembered about any table may be out of date
  await db.batch(todo);
  for (const [add, del] of created) { if (add) known.add(add); if (del) known.delete(del); }
}

/**
 * Applies every unrecorded migration in order. Stops at the first one that fails (it is rolled back whole).
 * A recorded file whose statements have since changed was NOT re-run: that is reported as a failure too.
 */
export async function migrate(db, migrations = MIGRATIONS) {
  let latest = null, current = null, changed = null, known = null;
  const columns = new Map();
  try {
    const applied = await appliedMigrations(db);
    for (const migration of migrations) {
      current = migration.name;
      const statements = splitStatements(migration.sql), hash = await fingerprint(statements);
      if (applied.has(current)) {
        if (applied.get(current) !== hash) changed ??= current;
      } else {
        known ??= await objectNames(db);
        try { await applyOne(db, current, statements, hash, known, columns); }
        catch {
          // A parallel request may be applying the same file: look again once before giving up.
          known = await objectNames(db);
          columns.clear();
          await applyOne(db, current, statements, hash, known, columns);
        }
      }
      latest = current;
    }
    if (changed) return { ok: false, latest, failed: changed, reason: "changed after it was applied" };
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
