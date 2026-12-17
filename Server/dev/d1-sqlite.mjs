// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// The part of the Cloudflare D1 interface the API uses, on node:sqlite. For tests and the local dev server only.
import { DatabaseSync } from "node:sqlite";

export function memoryD1(path = ":memory:") {
  const raw = new DatabaseSync(path);
  raw.exec("PRAGMA foreign_keys=ON");
  // Stand-ins for the two batesai.org membership tables the API reads. The website owns the real ones.
  raw.exec(
    "CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT NOT NULL,name TEXT,avatar_url TEXT);" +
      "CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,token_hash TEXT NOT NULL,expires_at INTEGER NOT NULL)",
  );
  const statement = (sql, args) => ({
    bind: (...next) => statement(sql, next),
    first: async () => raw.prepare(sql).get(...args) || null,
    all: async () => ({ results: raw.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: Number(raw.prepare(sql).run(...args).changes) } }),
  });
  return {
    raw,
    prepare: (sql) => statement(sql, []),
    async batch(statements) {
      raw.exec("BEGIN");
      try {
        const out = [];
        for (const s of statements) out.push(await s.run());
        raw.exec("COMMIT");
        return out;
      } catch (e) {
        raw.exec("ROLLBACK");
        throw e;
      }
    },
  };
}
