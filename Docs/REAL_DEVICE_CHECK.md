# Real-device check for big releases

Unit tests and the Cloudflare build can't tell whether the app feels right on a real phone and a real Mac. Do this check after any big release (a new look like Forge, a new tab, a change to setup, workouts or timers). It takes about 10 minutes. Added in 7.62.0.

## When

| Release | Check |
| --- | --- |
| Big: new look, new tab or flow, onboarding, workout screen, timers or sound, sign-in, offline | Screenshots and the full hands-on list below |
| Small fix | None needed, unless it touched one of the areas above |

## 1. Screenshots (an AI or a person, about 2 minutes)

On any machine with Node and Playwright (it is not a repo dependency, so don't add it to `package.json`):

```
BASE=https://batesai.org/endgamefitness/ PLAYWRIGHT_DIR=/path/to/folder/with/node_modules node scripts/release-screenshots.mjs
```

It walks a brand-new, signed-out player (Dana) through sign-in, setup (waiver, welcome, goal), the skip to a starter plan, Home, Program, an exercise demo, Workouts, Progress and Settings, at phone size (390 × 844) and Mac size (1440 × 900). Pictures land in `release-shots/<version>/` (gitignored). Look for cut-off text, overlapping buttons, missing icons, wrong colours and empty screens. Set `BASE=http://127.0.0.1:4318/` to check a branch before merging (serve it with `node tests/e2e/serve.mjs .` from `Web/local-app`).

## 2. Hands-on (a person, about 8 minutes)

Use a real iPhone (Safari, and the Home Screen app if installed) and a real Mac (Safari or Chrome). Tick each line or note what was wrong.

| # | Phone | Mac | Check |
| --- | --- | --- | --- |
| 1 | ☐ | ☐ | The app loads at batesai.org/endgamefitness and Settings shows the new version number. |
| 2 | ☐ | ☐ | Your saved progress is still there: current day, history, streak and level. |
| 3 | ☐ | ☐ | Text is readable without zooming, and nothing runs off the side of the screen. |
| 4 | ☐ | ☐ | Every button is easy to tap or click. Bottom tabs on the phone, sidebar on the Mac. |
| 5 | ☐ | ☐ | Start today's workout, log one set, and the rest timer counts down. |
| 6 | ☐ | – | The timer beep plays at a modest volume, and music you were playing comes back after it. |
| 7 | ☐ | ☐ | The "?" on an exercise opens How To with its moving demo (or start and finish frames if Reduce Motion is on). |
| 8 | ☐ | ☐ | Dark, Light and Match device (Settings > Appearance) all look right. |
| 9 | ☐ | ☐ | Finish or end the workout, and it shows in history. |
| 10 | ☐ | ☐ | Turn on airplane mode (or turn off Wi-Fi), reload, and the app still opens. Turn it back on. |
| 11 | ☐ | ☐ | Signed-in players: sign out and back in with Google, and your data returns. |
| 12 | ☐ | ☐ | A new player on a fresh browser (or a private window) can get through setup, including "Skip setup". |

If anything fails: note the device, browser and screen, then either fix it as a normal PR, or roll back by reverting the merge on `main` (see HANDOFF_MUSE.md section 2).

## What an AI can and can't do here

- An AI can run the screenshot script and look at the pictures.
- It can't do the hands-on list: real sign-in, sound, haptics, airplane mode and the Home Screen app need a person with the device. Say so plainly in the release report.
