// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { buildDigest, classifyAccounts, digestQueries } from "../../scripts/moderation-digest.mjs";

const NOW = 1_800_000_000;
const ACC = {
  quarantined: { account: "11111111-aaaa-4bbb-8ccc-000000000001", reports: 4, reporters: 3, eligible_reporters: 3, reasons: "Spam,Harassment or bullying" },
  waiting: { account: "22222222-aaaa-4bbb-8ccc-000000000002", reports: 3, reporters: 3, eligible_reporters: 1, reasons: "Spam" },
  watching: { account: "33333333-aaaa-4bbb-8ccc-000000000003", reports: 1, reporters: 1, eligible_reporters: 1, reasons: "Other" },
};
const sample = () => ({
  now: NOW,
  totals: { reports: 8, reporters: 4, accounts: 3, on_posts: 0, with_detail: 2, last_7d: 5, prior_7d: 3 },
  reasons: [
    { reason: "Harassment or bullying", reports: 1, reporters: 1, on_posts: 0, with_detail: 1 },
    { reason: "Spam", reports: 6, reporters: 3, on_posts: 0, with_detail: 0 },
  ],
  accounts: [ACC.quarantined, ACC.waiting, ACC.watching],
  reporters: [{ account: "99999999-aaaa-4bbb-8ccc-000000000009", reports: 12 }],
});

test("accounts are quarantined only at the server's threshold of eligible reporters", () => {
  const c = classifyAccounts([ACC.quarantined, ACC.waiting, ACC.watching]);
  assert.deepEqual(c.quarantined.map(a => a.account), ["11111111"]);
  assert.deepEqual(c.waiting.map(a => a.account), ["22222222"]);
  assert.deepEqual(c.watching.map(a => a.account), ["33333333"]);
});

test("digest lists decisions, one per line, with 8-character ids and no full ids", () => {
  const text = buildDigest(sample());
  assert.match(text, /\*\*HIGH\.\*\* 1 harassment or hate report/);
  assert.match(text, /\*\*DECIDE\.\*\* Account `11111111` is quarantined \(3 eligible reporters/);
  assert.match(text, /\*\*WATCH\.\*\* 1 account has/);
  assert.match(text, /Reporter `99999999` filed 12 reports in 7 days/);
  assert.match(text, /\| `22222222` \| 3 \| 3 \| 1 \| waiting on reporter age \|/);
  assert.ok(!text.includes("-aaaa-"), "full account ids never appear");
});

test("digest is aggregates only: no names, emails or report text", () => {
  const rows = sample();
  rows.accounts[0].display_name = "Secret Person";
  rows.accounts[0].detail = "private words";
  const text = buildDigest(rows);
  assert.ok(!text.includes("Secret Person") && !text.includes("private words"));
  assert.match(text, /Aggregates only: no names, no report text, no emails/);
});

test("queries never select names, emails or report text", () => {
  const q = digestQueries(NOW);
  const all = Object.values(q).join("\n");
  assert.ok(!/display_name|email|facebook_id/.test(all), "no identity columns");
  assert.ok(!/\bdetail\b/.test(all.replace(/detail <> ''/g, "")), "detail is only ever counted, never selected");
});

test("query windows match the server: 30 days, 7-day reporter age, 7-day recent window", () => {
  const q = digestQueries(NOW);
  assert.ok(q.totals.includes(String(NOW - 30 * 86400)));
  assert.ok(q.accounts.includes(String(NOW - 7 * 86400)), "eligible reporters are a week old");
  assert.ok(q.totals.includes(String(NOW - 7 * 86400)));
});

test("a quiet period says so and suggests nothing else", () => {
  const text = buildDigest({ now: NOW, totals: { reports: 0 }, reasons: [], accounts: [], reporters: [] });
  assert.match(text, /No reports in 30 days\. Nothing to review\./);
  assert.match(text, /^1\. \*\*OK\.\*\*/m);
  assert.equal((text.match(/^\d+\. /gm) || []).length, 1);
});

test("suggested changes are proposals, never actions", () => {
  const rows = sample();
  rows.reasons.push({ reason: "Cheating or fake workouts", reports: 3, reporters: 2, on_posts: 3, with_detail: 0 });
  const text = buildDigest(rows);
  assert.match(text, /\*\*CHANGE\.\*\* Several fake-workout reports/);
  assert.match(text, /Nothing is acted on automatically/);
  assert.match(text, /Clearing is irreversible: ask first/);
});
