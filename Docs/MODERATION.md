# Endgame Fitness: moderation (blocks, reports, quarantine)

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
Support: help@batesai.org

## What the app does (7.12.0)

| Control | Where | Limit / rule |
|---|---|---|
| Block a player | feed, friends, groups, duels, boards (`social/block`) | Both directions hidden: feed, kudos, duels, boards. Unblock in Community. |
| Report a player or post | `social/report` (`ef_reports`, migration 0007) | 6 reasons; 20 reports per account per day; detail ≤ 500 chars. |
| Quarantine | `flaggedIds()` in `social-api.mjs` | 3 distinct reporters within 30 days, each reporter's account ≥ 7 days old. |
| What quarantine does | feed, leaderboards, kudos, duels | Hidden from other players' feeds and boards. Kudos on its workouts refused. No new duels to or from it; a pending duel can't be accepted. |
| What the account holder sees | Community banner, `social/profile` `quarantined: true` | Only its own holder sees the flag. Other players never learn it. Its own workouts still show to it. |
| Kudos limit | `social/kudos` | 200 per account per day. Only workouts the feed shows can be reacted to. |
| Report an open group | `social/report` with `eventId: "group:<id>"` | Same limits as any report. Open groups are listed by name and motto, which nobody reviews first. |
| Group owner controls | `group/kick`, `group/rotate` | The owner removes a member and replaces the invite code. A removed member can rejoin with a code they still hold, so rotate it. |
| Open group list | `group/status` | Groups whose owner is quarantined, or in a block with the viewer, are left out. A quarantined account cannot create an open group. |
| Feed share | `feedEvents` in `social.mjs` | 20 posts per person; workouts dated ahead of the clock are left out. |
| Board scores | `auditSessions` in `social.mjs` | A week counts 7 days, 3 workouts a day, 80 sets and 60,000 kg a workout. Beyond that is flagged and not scored. |
| AI calls | `aiLimit`, table `ef_ai_usage` | Coach 20 and log import 10 per account per hour; 1,500 a day across all accounts. |
| Other writes | `limits.mjs`, table `ef_rate` | Name 10 a day; friend requests 40 a day; groups started 5 a day; other group actions 60 a day; blocks 100 a day; saves 1,200 an hour. |
| Words | `word-filter.mjs` | A chosen name, a group name and a motto are refused when they hold a listed word. A listed first name shows as "Player XXXX". |
| A person's decision | table `ef_moderation`, `npm run moderate` | Pause an account, set its reports aside, or reset and hold its name. |
| Duel limit | `social/challenges` | 10 new duels per account per week. |

Reports are **kept, not acted on automatically** beyond the quarantine rule. Nothing emails anyone and no admin screen exists.
The API holds only the `DB` binding (invariant 10), so review happens in D1 by Daniel.

A quarantined account's kudos and duel refusals use the same generic wording as blocks, so the other
player can't tell that the account is under review.

## Digest for help@batesai.org (7.12.0)

One command reads aggregate counts from production D1 and writes a digest with decisions and suggested changes:

```sh
npm run moderation:digest                      # prints the digest
node scripts/moderation-digest.mjs --out FILE  # also saves it
```

- Needs the signed-in `wrangler` (Daniel's Cloudflare login). Read-only: it runs SELECTs only.
- Contains counts, reasons, 8-character account ids and suggested actions. It never selects names, emails,
  or report text. Free text is only counted.
- Rules: a harassment or hate report is HIGH; an account at the threshold is DECIDE; a reporter with 10+
  reports in 7 days is DECIDE (possible report abuse); name, fake-workout and "Other" themes become CHANGE
  suggestions. Nothing is applied. Each line is a question for a person.
- It is run on demand. It is not scheduled: a daily job needs Daniel's approval (the Mac runs no
  background daemons by default), and Cloudflare Pages has no cron.
- Sending the digest is a person's job. Create a draft, read it, then send it from Gmail.

## Reviewing one account (Daniel, with Cloudflare login)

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

## Acting on a report (8.4.0)

```sh
npm run moderate -- list   <account id or its first 8 characters>
npm run moderate -- pause  <id> [--days 30]    # hidden from other players' feeds, boards and open groups
npm run moderate -- rename <id> [--days 30]    # other players see "Player XXXX"; the player cannot choose a name
npm run moderate -- clear  <id>                # sets aside every report, pause and hold made up to now
npm run moderate -- pause  <id> --dry          # print the statements, run nothing
```

- Needs the signed-in `wrangler` (Daniel's Cloudflare login). It writes one row to `ef_moderation`, and for `rename` the account's `public_name`. No deploy: the API reads the table on every request.
- Nothing is deleted. `clear` does not remove reports; it stops those made before it from counting. A new report after it counts again.
- A pause with no `--days` holds until a `clear`. A pause follows a member who deletes the account and signs in again.
- Each report row has `seen`: the name the reporter was looking at, or the group's name and motto. It is emptied when the reported account is deleted.

## The word list

- `Server/functions/_lib/word-filter.mjs` holds numbers, not words, so the public repository prints no slur. `INSIDE` entries are refused anywhere in a word; `WHOLE` entries only as a whole word, because they are also parts of real names and everyday words.
- To add a word: `node -e 'import("./Server/functions/_lib/word-filter.mjs").then(m => console.log(m.wordHash("theword")))'` and put the result in the right list. Lower case, letters only.
- Before adding to `INSIDE`, think of names and words that contain it. The tests list names that must keep passing (`Server/tests/server-care.test.mjs`).
- The list is short on purpose. Spelling tricks beyond look-alike digits and spaced letters are left to Report.

## Decisions that need Daniel

- **Clearing a false positive** is `npm run moderate -- clear <id>`. It deletes nothing and can be followed by a new pause.
- **Banning or deleting an account** is not implemented. A pause with no end is the nearest thing: the player keeps the app and their own data, and other players do not see them.
- **Appeals** do not exist as a feature. The notice gives help@batesai.org as the route; replies are manual.
- Changing the 7-day age rule or the 3-reporter threshold is a constant change in `social-api.mjs`
  (`MIN_REPORTER_AGE_DAYS`, `FLAG_REPORTERS`) plus its test. Bump the version when you do.

## Names and returning members (8.3.0)

- Other players see `publicName`: a chosen name, else the first name. `chosenName` in `names.mjs` refuses links, odd characters and staff-sounding words. Since 8.4.0 `word-filter.mjs` also refuses listed words; what the list misses is reported with "Inappropriate name or content".
- Deleting an account does not clear what others did about it. Blocks move to `ef_carried_blocks` and reports keep `target_member` (a salted hash of the member id); the next account that member makes takes them back. A quarantine therefore survives delete and return.

## Known gaps
- Old names are kept only where a report was made (`ef_reports.seen`).
- A hand edit of `ef_state.data` must also raise `revision`, or boards and feeds keep showing the old numbers (`ef_summaries`).
- Since 8.13.0 a save's finished workouts are rows in `ef_workouts`, used while `ef_state.rows_write` equals `ef_state.write_id`. A hand edit of a workout goes in its `ef_workouts.v` (and raises `ef_state.revision`). A hand edit that writes a whole save into `ef_state.data` instead must also set `write_id` to a new value, so that save is read whole and the rows are tidied at the next save.

- Sign-in is the only sybil barrier. The 7-day rule raises the cost of brigading; it does not stop a determined person.
- The quarantine notice is shown on the Community tab only, not as a push or email.
- Duels already active when an account is quarantined keep running until they end.
