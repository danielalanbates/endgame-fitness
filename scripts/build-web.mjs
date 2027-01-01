// Copyright (c) 2026 Daniel Bates / Bates LLC. All rights reserved.
import { mkdir, readFile, copyFile, rm, writeFile } from "node:fs/promises";
const root = new URL("../", import.meta.url);
await import("./gen-schema.mjs"); // keep the API's schema bundle in step with Server/migrations
const engine = await readFile(
  new URL("Web/local-app/engine.mjs", root),
  "utf8",
);
if (
  engine !==
  (await readFile(
    new URL("Server/functions/_lib/endgame-engine.mjs", root),
    "utf8",
  ))
)
  throw Error(
    "Client/server engine drift: update the server copy and run tests.",
  );
for (const [web, server] of [["legacy-movement-ids.mjs", "legacy-movement-ids.mjs"], ["science.mjs", "science.mjs"], ["coach-summary.mjs", "coach-summary.mjs"]])
  if ((await readFile(new URL("Web/local-app/" + web, root), "utf8")) !== (await readFile(new URL("Server/functions/_lib/" + server, root), "utf8")))
    throw Error(`Client/server drift in ${web}: copy it to Server/functions/_lib/ and run tests.`);
// Start clean so files that left the app (e.g. the archived prebuilt programs) never linger in the artifact.
await rm(new URL("build/web/", root), { recursive: true, force: true });
await mkdir(new URL("build/web/", root), { recursive: true });
await mkdir(new URL("build/web/splash/", root), { recursive: true }); // iPhone launch screens (7.58.0)
await copyFile(new URL("Web/local-app/exercise_library.json", root), new URL("build/web/exercise_library.json", root));
const FILES = ["index.html", "app-icon-maskable-512.png", "theme-boot.js", "landing.css", "share.mjs", "thinking.mjs", "why.mjs", "tempo.mjs", "fatigue-limiters.mjs", "endgame-countdown.mjs", "athlete-percentiles.mjs", "diet.mjs", "diet-goals.mjs", "diet-dates.mjs", "diet-constants.mjs", "diet-units.mjs", "diet-targets.mjs", "diet-safety.mjs", "diet-phases.mjs", "diet-energy.mjs", "diet-trend.mjs", "diet-body.mjs", "diet-rules.mjs", "diet-week.mjs", "diet-food-search.mjs", "diet-adherence.mjs", "foods-simple.mjs", "food-junk.mjs", "foods-usda.json", "keys.mjs", "shot-program.jpg", "shot-workout.jpg", "shot-progress.jpg", "shot-nutrition.jpg", "views-landing.mjs", "og.jpg", "robots.txt", "app.mjs", "launch-guard.mjs", "core.mjs", "views-train.mjs", "views-community.mjs", "shadow-rivals.mjs", "local-game.mjs", "pain-rules.mjs", "micro-cycle.mjs", "account-sync.mjs", "game-rules.mjs", "plan-text.mjs", "tools.mjs", "avatar.mjs", "waiver.mjs", "test-mode.mjs", "friend-row.mjs", "day-swipe.mjs", "weight-chips.mjs", "chart-tip.mjs", "wk-outline.mjs", "engine.mjs", "legacy-movement-ids.mjs", "science.mjs", "social.mjs", "seasons.mjs", "streaks.mjs", "smart-coach.mjs", "smart-planner.mjs", "program-generator.mjs", "program-model.mjs", "views-programming.mjs", "views-game.mjs", "lifetime-quests.mjs", "safety-gear.mjs", "learning.mjs", "gymnastics.mjs", "joints.mjs", "exercise-guides.mjs", "coach-summary.mjs", "views-coach.mjs", "goal-catalog.mjs", "goals.mjs", "goal-plan.mjs", "strongman.mjs", "checkins.mjs", "rest-timer.mjs", "scroll-anchor.mjs", "pain-plan.mjs", "views-checkin.mjs", "views-pain.mjs", "views-rehab.mjs", "rehab.mjs", "tabata-timer.mjs", "sound.mjs", "views-tabata.mjs", "celebrate.mjs", "cardio-modality.mjs", "work-timer.mjs", "views-work.mjs", "rolling.mjs", "away.mjs", "sides.mjs", "effort.mjs", "auto-finish.mjs", "manual-credit.mjs", "workout-exit.mjs", "calendar.mjs", "charts.mjs", "progress.mjs", "views-progress.mjs", "setup.mjs", "bodyweight.mjs", "ramp.mjs", "pain-skip.mjs", "pain-hold.mjs", "coach-notes.mjs", "rest-day.mjs", "today-card.mjs", "move-swap.mjs", "ladders.mjs", "variants.mjs", "speed-guide.mjs", "body-angle.mjs", "skip-reasons.mjs", "skip-workout.mjs", "views-skip.mjs", "short-on-time.mjs", "limited-equipment.mjs", "update-bar.mjs", "joy.mjs", "views-goals.mjs", "views-goal-setup.mjs", "exercise-demos.mjs", "dragon-sprites.mjs", "nutrition-sync.mjs", "nutrition.mjs", "food-swaps.mjs", "progress-save.mjs", "views-nutrition.mjs", "wearable.mjs", "style.css", "sw.js", "manifest.webmanifest", "dragon-logo.webp", "dragon-train.webp", "dragon-plan.webp", "dragon-progress.webp", "dragon-nutrition.webp", "dragon-community.webp", "dragon-perfect.webp", "dragon-drift.webp", "dragon-dark.webp", "dragon-light.webp", "dragon-checkered.webp", "dragon-192.png", "dragon-512.png", "privacy.html", "terms.html", "icons.mjs", "theme.mjs", "cardio-log.mjs", "font-display-700.woff2", "font-display-800.woff2", "font-text-400.woff2", "font-text-500.woff2", "font-text-600.woff2", "font-text-700.woff2", "fonts-OFL.txt", "native.mjs", "app-icon-192.png", "app-icon-512.png", "app-icon-maskable-192.png", "app-icon-maskable-512.png", "apple-touch-icon.png", "splash/launch-1320x2868.png", "splash/launch-1206x2622.png", "splash/launch-1290x2796.png", "splash/launch-1179x2556.png", "splash/launch-1284x2778.png", "splash/launch-1170x2532.png", "splash/launch-1125x2436.png", "splash/launch-1242x2688.png", "splash/launch-828x1792.png", "splash/launch-750x1334.png"];
for (const name of FILES)
  await copyFile(
    new URL("Web/local-app/" + name, root),
    new URL("build/web/" + name, root),
  );
// Security headers for the static files (Cloudflare Pages reads _headers). Only this site's own scripts run, so text that slips into
// a page from a name, a note or an imported file can never run as code.
await writeFile(new URL("build/web/_headers", root), `/*
  Content-Security-Policy: script-src 'self' https://static.cloudflareinsights.com; object-src 'none'; base-uri 'self'
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
`);
// One page per goal, the goal index and the sitemap, rendered from the app's own catalog and generator.
await mkdir(new URL("build/web/goals/", root), { recursive: true });
const pages = await (await import("./goal-pages.mjs")).goalPages();
for (const [name, text] of Object.entries(pages)) await writeFile(new URL("build/web/" + name, root), text);
console.log(
  `Web artifact ready: build/web (${FILES.length + 1 + Object.keys(pages).length} public assets; tests and development files excluded).`,
);
