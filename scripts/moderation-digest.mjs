// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Moderation digest: aggregate report counts from production D1 become a review list and
// suggested changes for help@batesai.org. Read-only. Sends nothing, changes nothing.
// Names and free-text report details are never queried, so they never reach the digest.
//
// Usage: node scripts/moderation-digest.mjs [--db batesai-db] [--days 30] [--out FILE]
import { execFile } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { pathToFileURL } from "node:url";
import { FLAG_DAYS, FLAG_REPORTERS, MIN_REPORTER_AGE_DAYS } from "../Server/functions/_lib/social-api.mjs";

const DAY = 86400;
const HIGH_REASONS = ["Harassment or bullying", "Hate or abuse"];
const REPORTER_SPAM_AT = 10; // reports from one account in 7 days before it is called out

/** SQL for the digest. Only integers from the clock are interpolated; reason strings come from the server's own list. */
export function digestQueries(nowSec, days = FLAG_DAYS) {
  const since = nowSec - days * DAY, week = nowSec - 7 * DAY, twoWeeks = nowSec - 14 * DAY;
  const eligibleBefore = nowSec - MIN_REPORTER_AGE_DAYS * DAY;
  return {
    totals: `SELECT COUNT(*) AS reports, COUNT(DISTINCT reporter) AS reporters, COUNT(DISTINCT target_id) AS accounts,
      SUM(event_id IS NOT NULL) AS on_posts, SUM(detail <> '') AS with_detail,
      SUM(created_at > ${week}) AS last_7d, SUM(created_at > ${twoWeeks} AND created_at <= ${week}) AS prior_7d
      FROM ef_reports WHERE created_at > ${since};`,
    reasons: `SELECT reason, COUNT(*) AS reports, COUNT(DISTINCT reporter) AS reporters,
      SUM(event_id IS NOT NULL) AS on_posts, SUM(detail <> '') AS with_detail
      FROM ef_reports WHERE created_at > ${since} GROUP BY reason ORDER BY reports DESC;`,
    accounts: `SELECT r.target_id AS account, COUNT(*) AS reports, COUNT(DISTINCT r.reporter) AS reporters,
      COUNT(DISTINCT CASE WHEN a.created_at <= ${eligibleBefore} THEN r.reporter END) AS eligible_reporters,
      GROUP_CONCAT(DISTINCT r.reason) AS reasons, MAX(r.created_at) AS last_report
      FROM ef_reports r LEFT JOIN ef_accounts a ON a.id = r.reporter
      WHERE r.target_id IS NOT NULL AND r.created_at > ${since}
      GROUP BY r.target_id ORDER BY eligible_reporters DESC, reports DESC LIMIT 50;`,
    reporters: `SELECT reporter AS account, COUNT(*) AS reports FROM ef_reports
      WHERE created_at > ${week} GROUP BY reporter HAVING COUNT(*) >= ${REPORTER_SPAM_AT} ORDER BY reports DESC LIMIT 20;`,
  };
}

const short = id => String(id || "").slice(0, 8);
const n = v => Number(v) || 0;
const plural = (k, one, many = one + "s") => `${k} ${k === 1 ? one : many}`;

/** Accounts at the quarantine threshold, and accounts still waiting on reporter age. */
export function classifyAccounts(rows) {
  const quarantined = [], waiting = [], watching = [];
  for (const r of rows) {
    const eligible = n(r.eligible_reporters), reporters = n(r.reporters);
    const row = { account: short(r.account), reports: n(r.reports), reporters, eligible, reasons: String(r.reasons || "").split(",").filter(Boolean) };
    if (eligible >= FLAG_REPORTERS) quarantined.push(row);
    else if (reporters >= FLAG_REPORTERS) waiting.push(row);
    else watching.push(row);
  }
  return { quarantined, waiting, watching };
}

/** Plain suggestions, most urgent first. Each one is a decision for a person, never an automatic action. */
export function suggestions({ totals, reasons, accounts, reporters }) {
  const out = [], byReason = Object.fromEntries(reasons.map(r => [r.reason, n(r.reports)]));
  const high = HIGH_REASONS.reduce((s, k) => s + (byReason[k] || 0), 0);
  if (high) out.push({ level: "high", text: `${plural(high, "harassment or hate report")} in ${FLAG_DAYS} days. Read the details the same day (Docs/MODERATION.md). Nothing is acted on automatically.` });
  for (const a of accounts.quarantined.slice(0, 10)) {
    out.push({ level: "decide", text: `Account \`${a.account}\` is quarantined (${plural(a.eligible, "eligible reporter")}; reasons: ${a.reasons.join(", ") || "none"}). Keep it, or clear it by deleting its reports. Clearing is irreversible: ask first.` });
  }
  if (accounts.waiting.length) out.push({ level: "watch", text: `${plural(accounts.waiting.length, "account")} ${accounts.waiting.length === 1 ? "has" : "have"} ${FLAG_REPORTERS}+ reports but fewer than ${FLAG_REPORTERS} from accounts ${MIN_REPORTER_AGE_DAYS}+ days old. No action; they resolve as reporters age.` });
  for (const r of reporters.slice(0, 5)) out.push({ level: "decide", text: `Reporter \`${short(r.account)}\` filed ${plural(n(r.reports), "report")} in 7 days. Possible report abuse. Consider ignoring their reports or lowering the daily cap (REPORTS_PER_DAY). Decide by hand.` });
  if (byReason["Inappropriate name or content"] >= 3) out.push({ level: "change", text: "Several name or content reports. Display names come from BatesAI membership and can't be changed in Endgame. Consider a name filter on the server or an in-app display name." });
  if (byReason["Cheating or fake workouts"] >= 3) out.push({ level: "change", text: "Several fake-workout reports. Check the workout audit in `social.mjs` (flagged sets leave boards; the player is not told). Consider showing that flag to the player and tightening impossible-volume rules." });
  const other = (reasons.find(r => r.reason === "Other") || {});
  if (n(other.with_detail) >= 5) out.push({ level: "change", text: `${plural(n(other.with_detail), "free-text 'Other' report")} with detail. Read them by hand. If a theme repeats, add a reason (the server and web sheet lists must match).` });
  if (!n(totals.reports)) out.push({ level: "ok", text: `No reports in ${FLAG_DAYS} days. Nothing to review.` });
  return out;
}

const LEVEL = { high: "HIGH", decide: "DECIDE", watch: "WATCH", change: "CHANGE", ok: "OK" };

/** Markdown digest. Pure: the same rows always give the same text. */
export function buildDigest({ now, days = FLAG_DAYS, totals, reasons, accounts, reporters }) {
  const t = totals || {}, classified = classifyAccounts(accounts || []);
  const list = suggestions({ totals: t, reasons: reasons || [], accounts: classified, reporters: reporters || [] });
  const date = new Date(now * 1000).toISOString().slice(0, 10);
  const lines = [
    `# Endgame Fitness moderation digest, ${date}`, "",
    `Window: last ${days} days, production D1. Aggregates only: no names, no report text, no emails. Nothing was changed or sent.`, "",
    "## Summary", "",
    "| Measure | Last 30 days | Last 7 days | Prior 7 days |", "|---|---|---|---|",
    `| Reports | ${n(t.reports)} | ${n(t.last_7d)} | ${n(t.prior_7d)} |`,
    `| Reporting accounts | ${n(t.reporters)} | | |`,
    `| Accounts reported | ${n(t.accounts)} | | |`,
    `| Reports on posts | ${n(t.on_posts)} | | |`,
    `| Reports with a note (not shown) | ${n(t.with_detail)} | | |`,
    `| Quarantined now | ${classified.quarantined.length} | | |`, "",
  ];
  lines.push("## Suggested changes and decisions", "");
  lines.push(...(list.length ? list.map((s, i) => `${i + 1}. **${LEVEL[s.level]}.** ${s.text}`) : ["None."]), "");
  if (classified.quarantined.length || classified.waiting.length) {
    lines.push("## Accounts", "", "| Account (first 8 chars) | Reports | Reporters | Eligible | Status | Reasons |", "|---|---|---|---|---|---|");
    for (const a of [...classified.quarantined, ...classified.waiting].slice(0, 25)) {
      lines.push(`| \`${a.account}\` | ${a.reports} | ${a.reporters} | ${a.eligible} | ${a.eligible >= FLAG_REPORTERS ? "quarantined" : "waiting on reporter age"} | ${a.reasons.join(", ")} |`);
    }
    lines.push("");
  }
  if ((reasons || []).length) {
    lines.push("## Reasons", "", "| Reason | Reports | Reporters | On posts |", "|---|---|---|---|");
    for (const r of reasons) lines.push(`| ${r.reason} | ${n(r.reports)} | ${n(r.reporters)} | ${n(r.on_posts)} |`);
    lines.push("");
  }
  lines.push("---", "To read one account's reports, use the detail query in `Docs/MODERATION.md`.");
  return lines.join("\n") + "\n";
}

// ---------- CLI ----------
const run = promisify(execFile);

/** Runs one read-only query on production D1 through the signed-in wrangler and returns its rows. */
export async function queryD1(db, sql) {
  const { stdout } = await run("wrangler", ["d1", "execute", db, "--remote", "--json", "--command", sql.replace(/\s+/g, " ").trim()], { maxBuffer: 16 * 1024 * 1024 });
  const start = stdout.search(/\[\s*\{/);
  if (start < 0) throw new Error("wrangler returned no JSON");
  const parsed = JSON.parse(stdout.slice(start));
  return parsed[0]?.results || [];
}

export async function main(argv) {
  const opt = { db: "batesai-db", days: FLAG_DAYS, out: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--db") opt.db = argv[++i];
    else if (argv[i] === "--days") opt.days = Number(argv[++i]);
    else if (argv[i] === "--out") opt.out = argv[++i];
    else throw new Error("unknown option " + argv[i]);
  }
  const now = Math.floor(Date.now() / 1000), q = digestQueries(now, opt.days);
  const [totals, reasons, accounts, reporters] = [
    (await queryD1(opt.db, q.totals))[0] || {}, await queryD1(opt.db, q.reasons),
    await queryD1(opt.db, q.accounts), await queryD1(opt.db, q.reporters),
  ];
  const text = buildDigest({ now, days: opt.days, totals, reasons, accounts, reporters });
  if (opt.out) await writeFile(opt.out, text);
  process.stdout.write(text);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(e => { console.error("moderation-digest: " + e.message); process.exit(1); });
}
