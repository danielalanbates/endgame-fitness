# Home page (signed out)

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org

Shown when a visitor has no signed-in session and no player on the device. Code: `Web/local-app/views-landing.mjs`,
styles `Web/local-app/landing.css`, links `Web/local-app/share.mjs`, tests `Web/local-app/tests/landing.test.mjs`.

## Job of the page

Give the app away to as many people as possible. The argument, in order: your goal runs the program; see your own
week now; the plan adapts as you train; it is a game; food and sleep are included; it is free for beta members.

## How the pieces work

| Piece | Behaviour |
| --- | --- |
| First-week preview | `previewPlan()` calls the same `buildFromAnswers` the app uses. Never replace it with mock data. |
| Time limit | Some goals (marathon, half) override the daily limit on a long day. The engine records it in `program.overrides`; the preview prints it. |
| "Start with this plan" | Saves the picks in `localStorage` `ef-landing-plan`, makes a placeholder player, opens setup (the intro step is skipped). Survives a Google sign-in round trip. Cleared when setup finishes. "Back" on the first step undoes it. |
| Share links | `#plan=goal.level.days.minutes.gear` and `#invite=FRIENDCODE`. After `#`, so no server receives them. The order of `PLAN_GEAR` is part of old links: append only. |
| Hero phone | An example, labelled as one for screen readers. The exercises come from the engine; the record, streak and XP are samples. |
| Social picture | `og.jpg`, 1200 x 630. Redraw it if the headline changes. |

## Claims to keep true

Change the copy whenever the app changes one of these.

| Claim | Where it comes from |
| --- | --- |
| Free for life for beta members | Daniel's offer. Do not remove or widen it without Daniel. |
| Number of goals, 876 exercises | `goals.mjs` (computed) and `exercise_library.json` (tested) |
| Pain: a set fewer and load held, or a substitute | `pain-rules.mjs` (`watch` and `stop`) |
| Quest, achievement and rank names | `game-rules.mjs` |
| Heart rate: Chrome, computer or Android | Web Bluetooth (`wearable.mjs`); iPhone Safari has none |
| Source code is public | It is source available (PolyForm Noncommercial + rider). Do not call it open source. |
| Not claimed | An AI chat coach: the server binding has not been verified end to end. |

## Possible next steps

| Idea | Why | Notes |
| --- | --- | --- |
| Testimonials | Strongest thing missing | Only real ones, with permission. None exist yet. |
| Real app screenshots | Shows more than drawings | `scripts/release-screenshots.mjs` needs Playwright |
| One static page per goal area | Search traffic ("firefighter test program") | Would need build-time HTML; the page is drawn by script today |
| Visit counting | Know whether the page works | Needs a privacy decision first; nothing is collected now |
| Demo mode | Try the whole app before setup | A seeded, throwaway player |
