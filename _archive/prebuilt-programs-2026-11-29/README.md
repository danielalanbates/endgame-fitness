# Prebuilt programs, archived 2026-11-29

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.

Daniel's decision (2026-11-29): "archive all the prebuilt programs" and "i still want the programs tab page
basically all archived except the build your program option". The web app now has ONE Program section: the
player's single program generated from their Build Your Program answers, plus its mesocycle.

Everything here is preserved for history only. It is not imported by any shipped module, not copied into
`build/web` by `scripts/build-web.mjs`, not precached by `sw.js`, and a unit test
(`Web/local-app/tests/program-model.test.mjs`, "guard") fails if any of it comes back.

| File | What it was |
|---|---|
| `web/programs.mjs` | The 16 prebuilt programs (ProgramCatalog port), the Quick Program Builder pools, the old Mac wizard generator (splits, progression styles, swaps), Classic 12-week and template mesocycle phases. Its generic text helpers moved to `Web/local-app/plan-text.mjs`. |
| `web/native-programs.mjs`, `server/native-programs.mjs` | The v7 program catalog and phase recipes. The engine kept only the frozen list of exercise names v7 users logged as `catalog:<name>` (`legacy-movement-ids.mjs`) so old cloud saves still validate. |
| `web/views-train.mjs` | Pre-archive copy: the "Choose Your Program" page, pre-built program cards, wizard, quick builder, custom editor, Drop/quit sheets, template and phase editor on the Mesocycle tab. |
| `web/views-programming.mjs` | Pre-archive copy: the Program Combiner sheet. |
| `web/program-generator.mjs` | Pre-archive copy: `combinePrograms`, `catalogSessions`, `editProgram`, `classifyLift`. |

Existing users who were on any of these programs get a program generated from their saved answers on next load
(`program-model.mjs` `ensureProgram`); workout history, XP, records and streaks are untouched.
