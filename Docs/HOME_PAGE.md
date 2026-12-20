# Home page (signed out)

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org

Shown when a visitor has no signed-in session and no player on the device. Code: `Web/local-app/views-landing.mjs`,
styles `Web/local-app/landing.css`, links `Web/local-app/share.mjs`, tests `Web/local-app/tests/landing.test.mjs`.

## Job of the page

Give the app away to as many people as possible. A visitor names a goal and the app starts programming it; there is no
separate demo. Below that: the week it would build, app screenshots, how it adapts, the game, food and sleep, free for
beta members.

## How the pieces work

| Piece | Behaviour |
| --- | --- |
| Goal picker | Eight one-tap goals (`QUICK_GOALS`), a search over every goal (`searchGoals`; add everyday words to `SYNONYMS`), and the goal areas further down. A tap runs `start()`. |
| Start | Saves the picks in `localStorage` `ef-landing-plan`, shows the building animation, makes a placeholder player and opens setup with the goal chosen. A returning player goes to Goals with that goal open. Survives a Google sign-in round trip. |
| Level | Always 1 (`beginner`), as in the app. Old shared plan links that name a higher level are read as level 1. |
| Building animation | `thinking.mjs`, one second (`THINK_MS`). Used wherever a goal is chosen or a program or meal plan is built. It is a curtain over the page; the work underneath is already done. |
| First-week preview | `previewPlan()` calls the same `buildFromAnswers` the app uses. Never replace it with mock data. |
| Time limit | Some goals (marathon, half) override the daily limit on a long day. The engine records it in `program.overrides`; the preview prints it. |
| Goal pages | `scripts/goal-pages.mjs` writes `goals/<id>.html`, `goals/index.html` and `sitemap.xml` into `build/web` at build time. They are static, so search engines can read them, and the service worker leaves them to the server. The CTA is `/#goal=<id>`. |
| Share links | `#goal=<id>`, `#plan=goal.level.days.minutes.gear` and `#invite=FRIENDCODE`. After `#`, so no server receives them. The order of `PLAN_GEAR` is part of old links: append only. |
| Screenshots | `shot-<id>.jpg`, 520 x 1013, real app screens with demo data only. Retake them when those screens change. |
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
| Testimonials | Strongest thing missing | Only real ones, with permission. None exist yet. Daniel left these out of 7.88.0. |
| Submit the sitemap to search engines | Gets the goal pages indexed sooner | Needs Daniel's search console account |
| Visit counting | Know whether the page works | Needs a privacy decision first; nothing is collected now |
| Device check | Nothing here has been seen on a real iPhone or Android phone | Checked in macOS WebKit at phone, landscape and desktop sizes |
