# Endgame Fitness server and deployment

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.

Website: https://batesai.org/endgamefitness/ · Support: help@batesai.org

## Architecture

- Cloudflare Pages project `endgame-fitness-app` builds this repository: static app at
  `/endgamefitness/`, API at `/api/endgame/*` (`../functions/` imports `functions/` here).
- `proxy/worker.mjs` routes those two batesai.org paths to that project. The rest of batesai.org,
  including Google/Apple sign-in, belongs to the website.
- The API has one binding, `DB`: `batesai-db` in production, an empty separate database on previews.
- BatesAI Membership is the identity system. The API validates the opaque `batesai_session` against the
  `sessions` table in `batesai-db`.
- `ef_membership_links` maps a BatesAI user ID to one stable Endgame profile. `ef_accounts` still has a
  legacy `facebook_id` column; new rows store the synthetic key `batesai:<user-id>` there.
- Deleting Endgame data removes its profile, state and friend edges and revokes the current session.
- `GET /api/endgame/version` is public: released version, commit and schema state.

## Migrations

`functions/_lib/migrate.mjs` applies `migrations/*.sql` on first use and records them in
`ef_schema_migrations`. Objects that already exist are skipped, so a database migrated by hand is only
recorded. Only additive `ef_*` statements are accepted. See [`../HANDOFF_MUSE.md`](../HANDOFF_MUSE.md).

## Local verification

```sh
npm test
npm run dev      # real API on an in-memory database, seeded test players, 127.0.0.1 only
```

Real Google and Apple callback completion must still be checked on production by a person.

## Security behavior

- Only the website verifies Google/Apple provider responses. Provider tokens
  and client secrets never enter Endgame.
- Browser writes require exact `https://batesai.org` origin and JSON content.
  Native requests use an Authorization bearer token.
- Cloud saves are account-owned, structurally validated and use optimistic
  revisions. Stale writes return `409`.
- Friends must mutually accept before aggregate stats are shared. The social
  API does not return workout details, credentials, or internal account keys.
- Keep OAuth credentials in Cloudflare secret storage. Keep training exports
  in ignored local storage; do not commit them or place them in documentation.

## Future work

- Run a real Google and Apple sign-in check before claiming provider-level
  end-to-end validation.
- Add a scheduled cleanup for expired shared session and handoff rows after
  reviewing the database's existing retention jobs.
- Validate a versioned bridge before syncing native and web training histories.
- Consider rebuilding `ef_accounts` with a provider-neutral identity schema
  after checking live counts and preserving an encrypted backup.
