# Social design: a social game without our own accounts

Endgame Fitness runs entirely on the device with local players (see STATUS.md).
The social layer is built from four pieces that need no Endgame Fitness server
and no accounts of our own. It lives in the **Community** tab (tab 7) as the Rivals,
Gym Party, Game Center and Share sections; rival events show under Rivals >
Rival activity, and the general feed is Community > Feed. (The separate Social
tab, tab 8, was removed 2026-11-16.)

## 1. Game Center (GameKit) — optional, `GameCenterService.swift`

- Game Center is one Apple account per device. Each **local player** opts in
  ("Post this player's progress to Game Center"); only opted-in players submit.
  The opt-in list is `gc.enabledPlayers` in UserDefaults.
- Leaderboards (weekly, recurring): `egf.weekly_volume`, `egf.level`,
  `egf.streak`, `egf.raid_damage`.
- Achievements are mirrored from local ones as `egf.ach.<local achievement id>`.
- Friends list via `GKLocalPlayer.loadFriends()` (needs `NSGKFriendListUsageDescription`);
  boards show friends-only when the list is non-empty, else global.
- Duels: `GKTurnBasedMatch`, 2 players. Each side posts this week's volume as
  the match data; the second post ends the match with won/lost/tied.
- Not signed in / unavailable / boards missing: a status line, nothing else breaks.

**To make it live (manual, App Store Connect):** enable Game Center on the app
record, create the 4 leaderboards above (recurring weekly, integer, high wins)
and one achievement per local achievement id with the `egf.ach.` prefix.
The `com.apple.developer.game-center` entitlement is in `project.yml` for both
targets; the provisioning profiles must be regenerated to include it.

## 2. Friend codes / player cards — `SocialCore.swift`

- A `PlayerCard` = name, icon, level, XP, class, title, this week's volume and
  workouts, streak, top 5 lifts (e1RM), raid damage, issue time. Nothing else.
- Encoded as `EGF1.<base64url JSON>.<8-byte HMAC-SHA256>`; shared as text, as
  the deep link `endgamefitness://card/<code>`, or as a QR code (CoreImage).
- The HMAC key ships in the app, so this is **tamper-evident, not secure**:
  it rejects typos and casual edits. Rival boards are bragging rights.
- Import: paste, open the link, iOS camera scan (AVFoundation), or import an
  image/text file (macOS reads the QR out of a screenshot with CIDetector).
- Rivals are stored per local player in `Game/Players/<id>/rivals.json`.
  Re-importing a newer card updates the rival and logs feed events
  (level up, PR, streak, new session).

## 3. Gym Party (nearby) — `GymParty.swift`

- MultipeerConnectivity, service `egf-gymparty` (Bonjour `_egf-gymparty._tcp/_udp`,
  `NSLocalNetworkUsageDescription`). Encryption required. Runs only while the
  user has started a party; it auto-connects nearby peers (the lexically
  smaller peer name invites).
- Joining peers exchange player cards (they become rivals, source "nearby").
- Co-op boss: anyone summons this week's boss; HP = 8000 x party size. Every
  completed set on any device (hooked into `toggleSetCompleted`) deals
  weight x reps (bodyweight: reps x 25) and is broadcast. Hits have ids, so
  duplicates count once. A late joiner gets the full boss + hit list.
- Not persisted: a party boss lasts as long as the party.

## 4. Share cards — `ShareCards.swift`

- 540x540 images rendered with `ImageRenderer`: last session, level, top PR,
  raid kill, player card (with QR). Shared with `ShareLink`, so Messages,
  Instagram, Facebook, etc. appear in the system share sheet when installed.

### Why no Facebook SDK

- The Facebook SDK requires a Meta app registration, App Review for any
  permission beyond basic profile, a privacy-policy and data-deletion flow,
  and it adds tracking-related SDK code (App Tracking Transparency and the
  privacy manifest would need to declare it). It also brings accounts back,
  which the local-players design removed on purpose.
- The share sheet already reaches Facebook and Instagram (Stories / Feed) for
  images, with zero SDK code.

### Pathway to a future Facebook integration

1. Register a Meta app; add Facebook Login (limited login on iOS, which does
   not require ATT) as an *optional* link on a local player, like Game Center.
2. Use the Instagram Stories share URL scheme (`instagram-stories://share`,
   needs the Meta app id) for sticker-style story shares of the share cards.
3. Friend discovery via Graph `user_friends` (only friends who also use the
   app) would need App Review; map them to player cards exchanged via a small
   relay, or keep exchange peer-to-peer.
4. Update PrivacyInfo.xcprivacy, the privacy policy, and add data deletion.

## Verified vs not (2026-11-16)

- Verified: compiles (swiftc check + macOS Debug xcodebuild); self-test covers
  card encode/decode round trip, deep link in text, tamper rejection, QR render,
  rival-update events.
- Not verified: Game Center sign-in/boards/duels (needs App Store Connect setup
  and a signed build with the entitlement), Gym Party between two real devices,
  iOS camera scan, the share sheet targets, the iOS build (Simulator tools out
  of date on the build Mac).

---

# Web v7 social-game layer (server-backed, 2026-11-28)

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.

The web app (batesai.org/endgamefitness) has BatesAI accounts, so its social
layer runs on the Worker + D1. Everything is **recomputed from stored workout
logs**; clients never submit scores.

## Files

| File | Role |
|---|---|
| `Web/local-app/social.mjs` | Shared pure rules (DOTS, anti-cheat, scores, achievements, quests) + `createSocialClient()` API wrapper |
| `Server/functions/_lib/social.mjs` | Byte-identical copy (test enforces; copy after every edit) |
| `Server/functions/_lib/social-api.mjs` | D1 handlers |
| `Server/migrations/0005_social.sql` | `ef_social_profiles`, `ef_kudos`, `ef_challenges`, `ef_achievements` |
| `Web/local-app/tests/social.test.mjs`, `Server/tests/social.test.mjs` | Tests |

## Endpoints (`/api/endgame/…`, BatesAI session required)

| Method | Path | Notes |
|---|---|---|
| GET/PUT | `social/profile` | `{bodyweightKg (30–300 or null), sex: m/f}` — used for fair scoring |
| PUT | `social/name` | `{name}`: the name other players see (8.3.0); empty goes back to the first name. Every name sent to another player comes from `publicName` |
| GET | `social/feed` | Self + friends + groupmates, last 14 days, max 100 events, with kudos counts |
| POST | `social/kudos` | `{eventId:"<userId>:<sessionId>", emoji}`; toggle/switch; friends/groupmates only, never self, 200/day |
| GET | `social/leaderboard?scope=friends\|group&metric=relVolume\|dots\|days` | Weekly (Mon 00:00 UTC) |
| GET/POST | `social/challenges` | POST `{opponentId, metric}`; accepted friends only; one per pair per week |
| POST | `social/challenges/respond` | `{id, accept}`; opponent only, current week only |
| GET | `social/achievements` | Lifetime achievements (persisted once unlocked) + 3 weekly quests |
| GET | `raid/contributors` | Per-member damage + share of this week's group/solo boss |

## Summary rows (8.4.0)

The leaderboards, the feed, the kudos check and the friends list read `ef_summaries`: one row per account with the week's scores, lifetime totals, the public flag and up to 20 recent feed events (`Server/functions/_lib/summaries.mjs`). A row is worked out from the whole save the first time it is asked for after the save, the bodyweight or a pending workout changed, and is trusted until then. The scores are the same ones `weeklyScores` gives from the save; a test compares them.

## Fairness

- **relVolume** = clean tonnage (kg) / bodyweight. Bodyweight-only sets count 65% of bodyweight.
- **dots** = sum of the 3 best clean e1RMs (Epley, reps clamped to 12) from distinct exercises × DOTS coefficient (clamped 40–210 kg men, 40–150 kg women).
- **days** = distinct training days with at least one clean set.
- No bodyweight set → 80 kg default and `normalized:false` (UI should prompt).

## Anti-cheat (`sanityCheckSet`)

| Rule | Limit |
|---|---|
| Reps | ≤ 100 per set |
| Absolute e1RM | squat 500, hinge 510, push 360, pull 300, vertical 230, calf 600, core 200, other 510 kg |
| Relative e1RM | ratio × bodyweight (squat 4.0, hinge 4.5, push 3.0, pull 2.5, vertical 2.2) |
| Jump | > 25% over the lifter's prior clean best once that best ≥ 40 kg |
| Session | finished ≥ started and ≤ 6 h long |

Flagged sets are excluded from leaderboards, challenges, feed volume, PRs and
achievements; they never raise the PR baseline. They are **not** deleted from
the user's log. The weekly raid (`weekly-raids.mjs`) still uses its own older
session-level limits — see "Next steps".

## Challenges

`pending` → opponent accepts (`active`) or declines. Pending challenges from
past weeks become `declined`. Active challenges from past weeks resolve lazily on
the next `GET social/challenges`, scored on that week's logs, and are stored as
`done` with winner/scores. Reward XP values (`CHALLENGE_REWARD_XP` 150/75/25)
are reported in the response.

## Next steps / open pathways

1. **UI** (app.mjs, out of this change's scope): Community tab panels for feed+kudos,
   leaderboards (scope/metric toggles), challenges, achievements/quests, raid
   contributors; prompt for bodyweight when `normalized:false`.
2. **Build**: add `social.mjs` to the file list in `scripts/build-web.mjs` and the
   service-worker cache in `sw.js` once app.mjs imports it.
3. **XP**: achievement / challenge / quest XP is computed but not yet added to
   `engine.mjs` `xp()`. Mirror the `raidRewards` pattern (server-injected into state).
4. Apply `sanityCheckSet` to `weekly-raids.mjs` damage. The existing raid tests use
   1000 lb × 100 rep fixtures, which would need realistic data first.
5. Deploy: `wrangler d1 migrations apply` for `0005_social.sql` before the Worker.
