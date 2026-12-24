// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Records a person's decision about one account after reading its reports (Docs/MODERATION.md). The API honours it on
// the next request: nothing else has to be deployed. Writes only to ef_moderation, and for `rename` to the account's
// chosen name. Needs the signed-in wrangler (the owner's Cloudflare login).
//
// Usage: node scripts/moderate.mjs <pause|clear|rename|list> <account id, or its first 8 characters> [--days N] [--db batesai-db] [--dry]
//   pause   hide the account from other players' feeds, boards and open groups (for N days, or until cleared)
//   clear   set aside every report and pause made up to now: the account shows again
//   rename  replace the name other players see with the neutral one and hold it (for N days, or until cleared)
//   list    show the decisions recorded for the account
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { queryD1 } from "./moderation-digest.mjs";
import { neutralName } from "../Server/functions/_lib/names.mjs";

const ACTIONS = ["pause", "clear", "rename"];
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The query that turns what was typed (a whole id or its first 8 or more characters) into account ids. Hex and dashes only. */
export function findAccountSql(typed) {
  const t = String(typed || "").toLowerCase();
  if (!/^[0-9a-f-]{8,36}$/.test(t)) throw new Error("give the account id, or at least its first 8 characters");
  return `SELECT id FROM ef_accounts WHERE id LIKE '${t}%' LIMIT 2;`;
}
/** The statements for one decision. Only a checked account id, a known action and whole numbers are put into them. */
export function decisionSql(action, accountId, { now = Math.floor(Date.now() / 1000), days = null, id = randomUUID() } = {}) {
  if (!ACTIONS.includes(action)) throw new Error("unknown action " + action);
  if (!ID.test(accountId) || !ID.test(id)) throw new Error("not an account id");
  if (days !== null && !(Number.isInteger(days) && days >= 1 && days <= 3650)) throw new Error("--days must be a whole number from 1 to 3650");
  if (!Number.isSafeInteger(now) || now <= 0) throw new Error("bad clock");
  const until = action === "clear" || days === null ? "NULL" : String(now + days * 86400);
  const out = [`INSERT INTO ef_moderation(id,user_id,action,until,created_at) VALUES('${id}','${accountId}','${action}',${until},${now});`];
  // The neutral name is letters, numbers and one space, made from the id checked above.
  if (action === "rename") out.unshift(`UPDATE ef_accounts SET public_name='${neutralName(accountId)}' WHERE id='${accountId}';`);
  return out;
}
export const listSql = (accountId) => {
  if (!ID.test(accountId)) throw new Error("not an account id");
  return `SELECT action,until,created_at FROM ef_moderation WHERE user_id='${accountId}' ORDER BY created_at;`;
};

export async function main(argv, { query = queryD1, print = (s) => process.stdout.write(s + "\n") } = {}) {
  const opt = { db: "batesai-db", days: null, dry: false }, words = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--db") opt.db = argv[++i];
    else if (argv[i] === "--days") opt.days = Number(argv[++i]);
    else if (argv[i] === "--dry") opt.dry = true;
    else if (argv[i].startsWith("--")) throw new Error("unknown option " + argv[i]);
    else words.push(argv[i]);
  }
  const [action, typed] = words;
  if (![...ACTIONS, "list"].includes(action) || !typed) throw new Error("usage: moderate <pause|clear|rename|list> <account id> [--days N] [--dry]");
  const found = await query(opt.db, findAccountSql(typed));
  if (found.length !== 1) throw new Error(found.length ? "more than one account starts with that: type more of the id" : "no account starts with that");
  const account = found[0].id;
  if (action === "list") {
    const rows = await query(opt.db, listSql(account));
    print(rows.length ? rows.map((r) => `${new Date(r.created_at * 1000).toISOString().slice(0, 16)}Z  ${r.action}${r.until ? "  until " + new Date(r.until * 1000).toISOString().slice(0, 10) : ""}`).join("\n") : "no decisions recorded");
    return rows;
  }
  const statements = decisionSql(action, account, { days: opt.days });
  if (opt.dry) { print(statements.join("\n")); return statements; }
  for (const sql of statements) await query(opt.db, sql);
  print(`${action} recorded for account ${account.slice(0, 8)}${action !== "clear" && opt.days ? ` for ${opt.days} days` : ""}`);
  return statements;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e) => { console.error("moderate: " + e.message); process.exit(1); });
}
