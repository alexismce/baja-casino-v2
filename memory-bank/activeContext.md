# Active Context — Baja Casino v2 (`lucky-lounge-v2`)

- **Current Branch / HEAD:** `main` at `572d9c4` (synced with `origin/main`).
- **Database State:** Migration `001_phase1_ledger_nonces_hardening.sql` is applied and verified in Railway Postgres (`wallets.balance` BIGINT NOT NULL DEFAULT 0, non-negative check, UUID v4 idempotency check/index on `game_rounds`, `engine_nonces.expires_at` + indexes).
- **Immediate Focus:**
  1. Complete live `sun-stone` QA on `https://web-gateway-production-897b7734.up.railway.app` using a real `ll_session` cookie (baseline `/api/wallet`, spin `200`, idempotent replay, `422 IDEMPOTENCY_CONFLICT`). Confirm `ENABLE_SUN_STONE` flag in Railway.
  2. Clean up any stray untracked files if present (`baja-casino-v2`, `olve-Path .README.md).Path`, `tem.IO.File*`).
  3. UI/Assets: editorial sticky side rails gated to `@media (min-width: 1536px)` (hidden on tablet/mobile), creator/copyright credit for Alexis Felix in footer, and WebP conversion for heavy PNG backgrounds.
- **Guardrails:** Never commit secrets or `ll_session` cookies. Do not reintroduce discarded branches (`fix/responsive-grid-4x2`, `feat/ledger-hardening`).
