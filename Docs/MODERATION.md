# Endgame Fitness: moderation (blocks, reports, quarantine)

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
Support: help@batesai.org

## What the app does (7.9.2)

| Control | Where | Limit / rule |
|---|---|---|
| Block a player | feed, friends, guilds, duels, boards (`social/block`) | Both directions hidden: feed, kudos, duels, boards. Unblock in Community. |
| Report a player or post | `social/report` (`ef_reports`, migration 0007) | 6 reasons; 20 reports per account per day; detail ≤ 500 chars. |
| Quarantine | `flaggedIds()` in `social-api.mjs` | 3 distinct reporters within 30 days, each reporter's account ≥ 7 days old. Hides the account from feeds and leaderboards. Duels are not hidden by quarantine (blocks still apply). |
| Kudos limit | `social/kudos` | 200 per account per day. |
| Duel limit | `social/challenges` | 10 new duels per account per week. |

Reports are **kept, not acted on automatically**. Nothing emails anyone and no admin screen exists.
The API holds only the `DB` binding (invariant 10), so review happens in D1 by Daniel.

## Reviewing reports (Daniel, with Cloudflare login)

Reports contain personal text. Do not paste them into commits, issues, PRs or this public repository.

```sh
npx wrangler d1 execute batesai-db --remote --command "<SQL below>"
```

Open reports, last 30 days, grouped by the reported account:

```sql
SELECT r.target_id, a.display_name, COUNT(*) AS reports,
       COUNT(DISTINCT r.reporter) AS reporters,
       GROUP_CONCAT(DISTINCT r.reason) AS reasons,
       MAX(r.created_at) AS last_at
FROM ef_reports r LEFT JOIN ef_accounts a ON a.id = r.target_id
WHERE r.target_id IS NOT NULL AND r.created_at > strftime('%s','now') - 30*86400
GROUP BY r.target_id
ORDER BY reporters DESC, last_at DESC;
```

Reports on posts (no target account):

```sql
SELECT event_id, reason, COUNT(*) AS n
FROM ef_reports WHERE event_id IS NOT NULL
GROUP BY event_id, reason ORDER BY n DESC;
```

Detail for one account (replace the id):

```sql
SELECT created_at, reason, detail, event_id
FROM ef_reports WHERE target_id = '<target_id>' ORDER BY created_at;
```

Accounts currently quarantined (the same rule the app uses):

```sql
SELECT r.target_id, COUNT(DISTINCT r.reporter) AS eligible_reporters
FROM ef_reports r JOIN ef_accounts a ON a.id = r.reporter
WHERE r.target_id IS NOT NULL
  AND r.created_at > strftime('%s','now') - 30*86400
  AND a.created_at <= strftime('%s','now') - 7*86400
GROUP BY r.target_id HAVING eligible_reporters >= 3;
```

## Decisions that need Daniel

- **Clearing a false positive** means deleting that account's rows from `ef_reports`. It is irreversible: ask first.
- **Banning or deleting an account** is not implemented and is not a code change. Decide it by hand.
- **Appeals** do not exist. The help address is the only route.
- Changing the 7-day age rule or the 3-reporter threshold is a one-line change in `social-api.mjs`
  (`MIN_REPORTER_AGE_DAYS`, `FLAG_REPORTERS`) plus its test. Bump the version when you do.

## Known gaps

- Reports are write-only until someone runs the queries above.
- Sign-in is the only sybil barrier. The 7-day rule raises the cost of brigading; it does not stop a determined person.
- A quarantined player is told only by the leaderboard's `quarantined` flag, not by a notice.
