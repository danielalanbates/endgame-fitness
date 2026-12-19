# Endgame Fitness: agent instructions

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org

Read [`HANDOFF_MUSE.md`](HANDOFF_MUSE.md) before changing anything. In short:

- `main` is the source of truth and **is what users get**: merging releases.
- Open a PR first and wait for the Cloudflare Pages check; it runs the tests and builds a preview.
- Run `npm test` (Node 22.13+). No `npm install`, no GitHub Actions.
- Database changes: new additive `ef_*` migration files only.
- If you change what the program generator builds, bump `MODEL_VERSION` in `Web/local-app/program-model.mjs`, or players keep their old saved program (`tests/model-version.test.mjs` fails until you do).
- Signed-in testing: `npm run dev`, then `/dev`.
- Verify a release with `node scripts/check-live.mjs <sha>` before saying it is live.
- Say plainly what was not tested. Real sign-in and real-phone checks need a person.
- AI coach (2026-12-04): chat-only, read-only, recommendations only — `POST /api/endgame/coach`, IBM Granite 4.0 H Micro on Workers AI. The `AI` binding is a dashboard step for Daniel (Cloudflare, `endgame-fitness-app`, Settings → Functions → AI binding, name `AI`); code treats `env.AI` as optional (503 when absent). Llama 3.2 1B/3B are deprecated — do not use them.
- AI log import (2026-12-19): `POST /api/endgame/log-import` parses a pasted log into reviewable rows with the same model and binding (never writes; the player confirms into the log via `AS.mapImportSessions` + `importSessions`, which mint no XP). Rate limit 10/hour; validate with `validateImportRows` (exported for tests).
