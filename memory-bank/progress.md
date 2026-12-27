# Progress — Baja Casino v2 (`lucky-lounge-v2`)

## What Works
- `main` synced at `572d9c4` (`README.md` aligned with `83a71b0` and live DB state).
- Test suite baseline: `126/126` passing (`npm test`).
- Railway Postgres hardening applied and verified (`wallets_balance_nonneg_chk`, `game_rounds_idempotency_key_uuid_v4_chk`, `uq_game_rounds_idempotency_key`, `uq_engine_nonces_nonce`, `idx_engine_nonces_expires_at`).
- `apps/web-gateway/lib/socialRedis.js` and clean Express routes live on `main`.

## What's Left
- Authenticated live E2E check for `sun-stone` (`200`, replay, `422`).
- Resolve 1 evaluation issue reported in `AGENTS.md`.
- Deduplicate `#game-catalog` rendering and convert large PNG backgrounds (~13.77 MB) to WebP.
- Implement `@media (min-width: 1536px)` sticky promo rails and footer copyright (Alexis Felix).
- Optional security/ops polish: HSTS header, `audit_events` TTL/archival, proxy-aware IP validation.

## Discarded Branches
- `fix/responsive-grid-4x2` (UI/CSS regressions)
- `feat/ledger-hardening` (unwanted parallel diffs)
- `chore/rescue-social-redis` (deleted locally & remotely after merge to `main`)
