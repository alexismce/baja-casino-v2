Here is the cleaned-up, properly formatted `README.md` synced to your **126/126** test baseline, live `AGENTS.md` schema (`wallets.balance` as `BIGINT`), Railway services, and recent `main` / `feat/ledger-hardening` commits:

````markdown
# Baja Casino v2 (`lucky-lounge-v2`)

## Project Overview

`lucky-lounge-v2` is a virtual social casino platform operating in **Virtual Credits Only (VC)** mode. It implements a speakeasy-themed gaming lounge with a modular, cartridge-based game runtime architecture.

- **Version:** 2.0.0
- **Type:** Node.js ESM project
- **License:** Proprietary / Internal
- **Operating Mode:** VC-only (real-money rails disabled, gated server-side)
- **Live Gateway:** `https://web-gateway-production-897b7734.up.railway.app`
- **Agent & Repo Guardrails:** See [`AGENTS.md`](./AGENTS.md)

## Architecture

Deployed on **Railway** across three application services plus managed **Postgres** and **Redis**:

| Service         | Path                    | Port   | Role                                                                 |
| :-------------- | :---------------------- | :----- | :------------------------------------------------------------------- |
| **Web Gateway** | `apps/web-gateway/`     | `3000` | Public-facing HTTP, routes, auth, CSP, static serving                |
| **Game Engine** | `services/game-engine/` | `4000` | Internal API, transaction processing, wallet, signature verification |
| **Worker**      | `services/worker/`      | N/A    | Background polling for audit events, nonce cleanup                   |
| **Postgres**    | Managed (Railway)       | N/A    | Primary ledger & game state database                                 |
| **Redis**       | Managed (Railway)       | N/A    | Session store, lounge/social state, rate limiting                    |

### Shared Packages

| Package              | Path                         | Role                                                 |
| :------------------- | :--------------------------- | :--------------------------------------------------- |
| **game-sdk**         | `packages/game-sdk/`         | `CasinoGateway`, `EventBus` for frontend integration |
| **shared-contracts** | `packages/shared-contracts/` | Event type constants, message validation             |

## Core Cartridge Runtime

- `GameHost.js` — Stale-mount cancellation, single-unmount lifecycle
- `CartridgeAdapter.js` — Game manifest loading and lifecycle management
- `GameCatalog.js` — Game catalog with schema validation, VC-only enforcement
- `GameLoader.js` — Per-game entry point dispatch (`sun-stone`, `candy-cluster`, `poker`, `blackjack`)
- `GameRegistry.js` — Game registration and metadata
- `EventBus.js` — Pub/sub with 50-entry cap
- `keyboardGuard.js` — Keyboard guard for browser security
- `safeDom.js` — Safe DOM manipulation (zero unsafe sinks)
- `WalletStore.js` — Virtual balance state management
- `modern-ui.js` — UI mixins using `Object.getOwnPropertyNames()` / `Object.defineProperty()` (do **not** use `Object.assign()` on ES6 class prototypes)

## Directory Structure

```text
baja-casino-v2/
├── .github/agents/               # Copilot / agent definitions (my-agent.agent.md)
├── AGENTS.md                     # Repo guardrails, live DB schema, CSP & test rules
├── apps/web-gateway/             # Express gateway (public)
│   └── lib/socialRedis.js        # Lounge message sanitization, length/rate limits (feat/ledger-hardening)
├── services/game-engine/         # Private engine (internal API)
├── services/worker/              # Background worker (audit/nonce)
├── packages/game-sdk/            # SDK for frontend integration
├── packages/shared-contracts/    # Event contracts
├── games/                        # Game cartridges (sun-stone, blackjack, poker, candy-cluster)
├── games/sun-stone/              # Sun Stone cartridge (gated)
├── prototypes/                   # Prototyping directory
├── database/
│   └── migrations/
│       └── 001_phase1_ledger_nonces_hardening.sql
├── tests/                        # Test suite (126/126 passing)
├── .env                          # Runtime environment (never commit)
├── .env.example                  # Environment variable examples
├── package.json                  # Dependencies and scripts
├── setup-vscode.sh               # VS Code configuration
└── docs/                         # Documentation & brand assets
```
````

## Express Routing & API Structure

### Gateway Routes (`apps/web-gateway/server.js`)

| Method | Path               | Auth                             | Description                                             |
| ------ | ------------------ | -------------------------------- | ------------------------------------------------------- |
| `GET`  | `/health`          | None                             | Redis health check                                      |
| `GET`  | `/api/wallet`      | `authenticate`                   | Call engine `/internal/wallet`                          |
| `POST` | `/api/game/action` | `authenticate` + `actionLimiter` | Call engine `/internal/actions` (`sun-stone` spin only) |
| `GET`  | `/games/*`         | —                                | Static game assets                                      |
| `GET`  | `/game-sdk/*`      | —                                | Static SDK files                                        |
| `GET`  | `/`                | —                                | `public/index.html`                                     |
| `GET`  | `/lobby`           | —                                | `public/pages/lobby.html`                               |
| `GET`  | `/catalog`         | —                                | `public/pages/catalog.html`                             |
| `GET`  | `/tables`          | —                                | `public/pages/tables.html`                              |
| `GET`  | `/vip`             | —                                | `public/pages/vip.html`                                 |
| `GET`  | `/legal`           | —                                | `public/pages/legal.html`                               |

### Security Headers (`server.js:28-34`)

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: same-origin`
- `Content-Security-Policy: default-src 'self'; object-src 'none'; frame-ancestors 'none'`

**Not yet set:**

- `Strict-Transport-Security` (HSTS)
- `X-XSS-Protection`

## Live Database Schema Summary (PostgreSQL)

All monetary/credit columns use **`BIGINT`**—never floats or legacy `balance_vc` aliases. See [`AGENTS.md`](https://www.google.com/search?q=./AGENTS.md) for the full column-by-column schema.

- `public.wallets` — `user_id` (uuid PK), `balance` (bigint NOT NULL default 0), `updated_at`
- `public.game_rounds` — `round_id`, `user_id`, `game_id`, `action`, `idempotency_key`, `request_hash`, `bet` (bigint), `payout` (bigint), `result` (jsonb), `created_at`
- `public.engine_nonces` — `nonce` (uuid PK), `created_at` (indexed)
- `public.wallet_transactions` — `id`, `user_id`, `round_id`, `amount` (bigint), `balance_before` (bigint), `balance_after` (bigint), `reason`, `created_at`

## Game Flow

1. Client fetches `/api/wallet` with `ll_session` cookie → Redis lookup → authoritative `wallets.balance` returned.
2. Client posts to `/api/game/action` with `authenticate` middleware.
3. Gateway validates session, rate-limits, then calls Engine `/internal/actions`.
4. Engine verifies HMAC signature (`x-engine-time`, `x-engine-nonce`, `x-engine-signature`).
5. Engine executes transaction: validate bet, check balance, spin, update wallet, insert audit event.
6. Worker polls `audit_events` every 5s, marks critical severity for negative bet/payout.
7. SDK (`CasinoGateway`) mediates frontend calls to `/api/game/action`.

## Gated Features

| Feature                   | Gate                                      | Status              |
| ------------------------- | ----------------------------------------- | ------------------- |
| `ENABLE_SUN_STONE`        | `process.env.ENABLE_SUN_STONE === 'true'` | Disabled by default |
| `ENABLE_REAL_MONEY_RAILS` | `process.env.ENABLE_REAL_MONEY_RAILS`     | Disabled (VC-only)  |
| `PUBLIC_ORIGIN`           | CORS origin validation                    | Configured          |
| `INTERNAL_ENGINE_SECRET`  | Must be ≥ 32 chars                        | Required            |

## Test Suite

```bash
npm test   # node --test

```

- **126 / 126 tests passing** (0 failures)
- **Guarantees:** Transactions & idempotency, Authentication & authorization, Browser security & DOM hygiene (`safeDom`), Catalog integrity.

## Mexico Regulatory Compliance (VC-only Mode)

Strict VC-only isolation is required until formal licensing:

- **No online gambling license:** Remote betting requires SEGOB/DGJS permits tied to Mexican-incorporated companies.
- **Permit structure:** Capped at 15 years (non-extendable), administrative fees ~MXN 50,000, surety bonds ~MXN 5M–10M.
- **Federal tax (IEPS 2026):** Rate increased from 30% to 50% effective Jan 1, 2026; applies to non-resident digital operators serving Mexican users.
- **AML/UIF obligations:** Gambling classified as a vulnerable activity; SAT registration, player identification at 325 UMA (~MXN 38,126 in 2026), monthly reporting at 645 UMA by the 17th of the following month, 24-hour suspicious-activity reporting.
- **Pending legislation:** Federal government signaled plans to revisit online betting legislation (late November 2026).

**Required guardrails before real-money transition:**

- Strict ledger separation (current VC column `wallets.balance` vs. future `balance_real` ledger)
- Age verification (18+)
- KYC/AML gating
- Self-exclusion and deposit-limit controls
- Geo-fencing
- Approved payment service providers (PSPs)

## Remaining Work / Priorities

### Completed Recently

- Clean Express routes (`/lobby`, `/catalog`, `/tables`, `/vip`, `/legal`) and `favicon` support merged on `main` (`b98a0d1`, `74a2524`).
- `AGENTS.md` (73 lines) and `.github/agents/my-agent.agent.md` merged on `main` (`91204a6`).
- `apps/web-gateway/lib/socialRedis.js` and `database/migrations/001_phase1_ledger_nonces_hardening.sql` (fixed `balance_vc` → `balance`) pushed on `feat/ledger-hardening` (`e2ba832`).

### Immediate / Short-term

- Merge `feat/ledger-hardening` PR into `main` (and apply the SQL migration separately when ready).
- Deduplicate `#game-catalog` rendering so search/filter chips drive one canonical list.
- Remove or gitignore `apps/web-gateway/_audit/` if still present.
- Convert the 3 large PNG backgrounds (~13.77 MB total) to WebP to improve First Contentful Paint.
- Verify 200 responses for `/games/catalog.json`, `/assets/lounge-kit/*`, and loaded Spectral/SpaceMono fonts after deploys.

### Gated Milestones (Feature & Compliance)

- Flip `ENABLE_SUN_STONE=true` only after completing end-to-end authenticated round/idempotency QA with a valid `ll_session` cookie.
- Defer any real-money rails pending Mexican corporate/SEGOB/DGJS permit structuring, AML/UIF readiness, and IEPS/SAT tax sign-off.

## Environment Variables

| Variable                  | Required              | Description                                                                  |
| ------------------------- | --------------------- | ---------------------------------------------------------------------------- |
| `PORT`                    | Yes (default `3000`)  | Gateway HTTP port                                                            |
| `ENGINE_URL`              | Yes                   | Internal game engine base URL                                                |
| `INTERNAL_ENGINE_SECRET`  | Yes                   | Must be ≥ 32 chars (HMAC secret)                                             |
| `REDIS_URL`               | Yes                   | Redis connection URL                                                         |
| `PUBLIC_ORIGIN`           | Yes (comma-separated) | Allowed CORS origins                                                         |
| `ENABLE_SUN_STONE`        | No                    | Feature flag for `sun-stone` game                                            |
| `ENABLE_REAL_MONEY_RAILS` | No                    | Real-money rails gate                                                        |
| `DATABASE_URL`            | Yes                   | PostgreSQL connection string (use `${{ Postgres.DATABASE_URL }}` on Railway) |
| `PGSSLMODE`               | No                    | SSL mode for PostgreSQL                                                      |
| `NODE_ENV`                | No                    | Affects worker SSL config                                                    |

## Security Audit Highlights

### Strengths

- HMAC signature verification with `timingSafeEqual` and nonce tracking prevents replay attacks.
- Idempotency key handling with conflict detection and replay recovery.
- Parameterized SQL queries throughout — SQL injection resistant.
- Session status checking (`active` status) — accounts can be disabled.
- Rate limiting with Redis Lua script — atomic and consistent.
- `FOR UPDATE SKIP LOCKED` in worker — prevents concurrent event processing.
- Zero unsafe DOM sinks in browser-facing code (validated by `safeDom`).
- `BIGINT` wallet & round ledger columns already live in PostgreSQL.

### Known Issues

| Issue                      | Priority | Recommendation                                               |
| -------------------------- | -------- | ------------------------------------------------------------ |
| Nonce replay prevention    | High     | Add unique constraint + shorter TTL on `engine_nonces` table |
| Error message disclosure   | High     | Generic errors in production; detailed only in dev           |
| Idempotency key format     | Medium   | Validate UUID v4 format                                      |
| Audit event retention      | Medium   | Add TTL/archival policy                                      |
| Proxy-aware IP handling    | Medium   | Validate `X-Forwarded-For` through trusted proxy             |
| HSTS header                | Low      | Add `Strict-Transport-Security`                              |
| Worker event-driven design | Low      | Consider `LISTEN/NOTIFY` instead of polling                  |
| Feature flag gate          | Low      | Remove disabled games or implement registry                  |

## License

Proprietary — internal social casino platform. No real-money gambling operations until formal licensing and regulatory approval are secured.

```

Once you paste this into `README.md` in VS Code and save (`Ctrl+S`), you can commit and push it on a branch (`docs/sync-readme`) just like you did with `AGENTS.md`.

```
