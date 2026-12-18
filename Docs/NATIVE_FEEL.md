# Feels native on phones (7.58.0)

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
Website: https://batesai.org/endgamefitness/ · Support: help@batesai.org

Daniel (2026-12-18) picked "Feels native: installable to the home screen, works offline at the gym, haptics, lock-screen timers" from the world-class list.

## What the player gets

| Piece | Android (Chrome, Edge, Samsung) | iPhone / iPad (Safari) | Where |
|---|---|---|---|
| Install | Settings > Phone App shows an **Install** button (`beforeinstallprompt`) | No install API: the card says Share, then Add to Home Screen | `native.mjs` `installAdvice`, `app.mjs` `phoneAppCard` |
| App icon | Forge icon, maskable versions for round/squircle masks | `apple-touch-icon.png` (180 px) | `scripts/make-app-icons.py` |
| Launch screen | Built by Chrome from the manifest (icon on graphite) | `splash/launch-WxH.png`, one per current iPhone size | `index.html` `apple-touch-startup-image` |
| Offline at the gym | Everything precached on first open; slow network (4 s) falls back to the saved app | Same | `sw.js` |
| Logs made offline | Saved on the device at once; the account copy syncs when back online, on app show, on sign-in | Same | `core.mjs` `markSyncPending`, `retryPendingSync` |
| Offline bar | "Offline. Everything still works ..." under the tabs | Same | `app.mjs` `offlineBar` |
| Haptics | `navigator.vibrate` patterns (set tick 30 ms, timer rings, Tabata cues) | No vibrate in Safari. iOS 17.4+: one light tick from a hidden `<input switch>`, only right after a tap (ticking a set) | `native.mjs` `haptic` |
| Screen on during a workout | Screen Wake Lock while a workout is open (Settings switch, on by default) | Safari 16.4+; in a home-screen app since iOS 18.4 | `native.mjs` `keepScreenOn` |
| Timer alerts when you leave the app | Rest, timed blocks (EMOM/AMRAP/holds/intervals) and Tabata: a quiet "Rest ends at 7:32:15 PM" note, then a loud "Rest over: set 3 of 4" at the end | Home-screen app only (16.4+). The "ends at" note shows; the end alert **can't** fire because iOS pauses hidden web apps | `native.mjs` `scheduleAlert`; callers in `views-train.mjs`, `views-work.mjs`, `views-tabata.mjs` |

Timer alerts are off until the player switches them on; the phone's permission prompt comes from that switch, never on launch.

## Rules the service worker keeps

- Saved data lives in `localStorage`, never in the caches. Clearing caches ("Load the newest version" in `launch-guard.mjs`) never loses a workout. A test checks the worker never touches storage.
- Network first, so an update is never missed. Only when a page load takes longer than `SLOW_MS` (4 s) does the saved app open, and then the rest of that load (60 s window) uses saved files only, so old and new modules never mix.
- New caches replace old ones on activate (`endgame-local-*`), `skipWaiting` + `clients.claim`, and the update bar still works.
- The CSS hash rule from `tests/cache-busting.test.mjs` still applies: change `style.css`, update `css-<hash>` in `index.html` and `sw.js`.
- Splash screens are not precached (iOS reads them at install time); `cloud-build.mjs` now lists files in subfolders so `splash/` is hashed in `version.json`.

## Not tested on a device

Install prompt, notifications, wake lock and the iPhone switch tick were not checked on a real phone; only unit tests (and the code paths' feature checks) cover them. First things to try on a phone:

1. Android Chrome: Settings > Phone App > Install; open from the home screen; airplane mode; log a set; back online and check the account line.
2. Android: switch on Timer alerts, start a rest, lock the phone, wait for the alert.
3. iPhone: Share > Add to Home Screen; check the icon and launch screen; tick a set and feel for the tick; check the screen stays on through a rest.

## Next pathways

- **iPhone end-of-rest alert:** server Web Push at the end time. Needs VAPID keys (Cloudflare secret), a `push_subscriptions` D1 table, a scheduler (Durable Object alarm or a Cron Trigger polling due rests), and a `push` handler in `sw.js`. Sign-in required, so it's account-only.
- **EMOM per-minute alerts in the background:** schedule one alert per minute boundary (Android only without push).
- **Manifest shortcuts:** "Start today's workout", "Log weight" (long-press the icon).
- **Badging API:** a badge on the icon when a workout is due today.
- **Background Sync API** (Chrome only) as a second trigger for `retryPendingSync`.
- **Redraw icons:** run `python3 scripts/make-app-icons.py` (needs Pillow) after changing `dragon-logo.webp`.
