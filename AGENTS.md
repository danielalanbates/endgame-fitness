# Endgame Fitness: agent instructions

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org

Read [`HANDOFF_MUSE.md`](HANDOFF_MUSE.md) before changing anything. In short:

- `main` is the source of truth. Merging here releases nothing.
- Release by setting the commit SHA in `endgame.lock.json` in the private `website` repository.
- Run `npm test` (Node 22.13+). No `npm install`, no GitHub Actions.
- Database changes: new additive `ef_*` migration files only.
- Signed-in testing: `npm run dev`, then `/dev`.
- Verify a release with `node scripts/check-live.mjs <sha>` before saying it is live.
- Say plainly what was not tested. Real sign-in and real-phone checks need a person.
