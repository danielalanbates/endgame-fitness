# 7.98.0 in progress: redesign, algorithm fixes, injury rehab

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org

Branch `claude/world-class-redesign`. **Work in progress. Do not merge: merging to `main` is the release.** Paused 2026-12-21.

## In this branch
- Forge second-edition design, streak card, Achievements page, one-line set rows on a Mac.
- Plain-language rewrite of screen text; Nutrition settings are six rows that open sheets.
- Progression rewrite (no more collapsing loads), injury safety across drills, events and intervals, 23 session fixes.
- `rehab.mjs`: a four-stage plan for eight joints, wired into program building, loads and stage changes. No screens yet.

## Left to do, in order
1. Rehab screens: intake with the red-flag check, a rehab card with "Do today's rehab" and a 0 to 10 score, a third choice on the setup goal step. `startRehab`, `scoreRehab` and `refreshRehab` in `program-model.mjs` are ready to call. Then `Docs/REHAB.md` with sources, and tests.
2. `terms.html` with the "Built by AI" clause, plain waiver text, a short no-liability line near rehab, coach and program screens.
3. Add `rehab.mjs` and `terms.html` to FILES in `scripts/build-web.mjs` and `sw.js`.
4. `views-programming.mjs` uses `plural` without importing it: the Program page would crash when there are updates.
5. Nutrition audit, 28 findings. Fixed: conditions not saved, time off, sodium limit (7.97.2). Worst still open: calories, BMI and weigh-ins shown in eating-disorder-safe mode and to under-18s; low-intake and rapid-loss monitors never run; an older device can erase health answers; allergen filters pass foods such as white bread; a weekly review can cut 450 kcal at once.
6. Programming audit still open: gear needs (bench, rack), days-on/off weekly targets, session length choices, accessory split, deload in low-set plans.
7. Server and social audit was not finished.
8. About 37 tests still expect the old wording. Then `MODEL_VERSION` 22 and its fingerprint, set last.
9. Rebase on `origin/main` (keep the 7.97.1 and 7.97.2 changelog entries), full suite, design check on phone, tablet and Mac, version 7.98.0.
