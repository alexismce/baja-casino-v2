# Baja Casino v2 (lucky-lounge-v2)

## Project Overview

**lucky-lounge-v2** is a virtual social casino platform operating in **Virtual Credits Only (VC)** mode. The project implements a speakeasy-themed gaming lounge with a modular cartridge-based game runtime architecture.

- **Version**: 2.0.0
- **Type**: Node.js ESM project
- **License**: Proprietary / Internal
- **Operating Mode**: VC-only (real-money rails disabled, gated server-side)
- **Live Gateway**: https://web-gateway-production-897b7734.up.railway.app

## Architecture

The system is split into three main services:

| Service | Path | Port | Role |
|---------|------|------|------|
| **Web Gateway** | `apps/web-gateway/` | 3000 | Public-facing HTTP, routes, auth, CSP, static serving |
| **Game Engine** | `services/game-engine/` | 4000 | Internal API, transaction processing, wallet, signature verification |
| **Worker** | `services/worker/` | N/A | Background polling for audit events, nonce cleanup |

### Shared Packages

| Package | Path | Role |
|---------|------|------|
| `game-sdk` | `packages/game-sdk/` | CasinoGateway, EventBus for frontend integration |
| `shared-contracts` | `packages/shared-contracts/` | Event type constants, message validation |

### Core Cartridge Runtime

- `GameHost.js` — Stale-mount cancellation, single-unmount lifecycle
- `CartridgeAdapter.js` — Game manifest loading and lifecycle management
- `GameCatalog.js` — Game catalog with schema validation, VC-only enforcement
- `GameLoader.js` — Per-game entry point dispatch (`sun-stone`, `candy-cluster`, `poker`, `blackjack`)
- `GameRegistry.js` — Game registration and metadata
- `EventBus.js` — Pub/sub with 50-entry cap
- `keyboardGuard.js` — Keyboard guard for browser security
- `safeDom.js` — Safe DOM manipulation (zero unsafe sinks)
- `WalletStore.js` — Virtual balance state management

## Directory Structure

```
baja-casino-v2/
├── apps/web-gateway/     # Express gateway (public)
├── services/game-engine/ # Private engine (internal API)
├── services/worker/      # Background worker (audit/nonce)
├── packages/game-sdk/    # SDK for frontend integration
├── packages/shared-contracts/ # Event contracts
├── games/                # Game cartridges (sun-stone, blackjack, poker, candy-cluster)
├── games/sun-stone/      # Sun Stone cartridge (gated)
├── prototypes/           # Prototyping directory
├── database/             # DB schemas/migrations
├── tests/                # Test suite (121/121 passing)
├── .env                  # Runtime environment
├── .env.example          # Environment variable examples
├── package.json          # Dependencies and scripts
├── setup-vscode.sh       # VS Code configuration
└── docs/                 # (To be created) Documentation
```

## Express Routing & API Structure

### Gateway Routes (in `apps/web-gateway/server.js`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET` | `/health` | None | Redis health check |
| `GET` | `/api/wallet` | `authenticate` | Call engine `/internal/wallet` |
| `POST` | `/api/game/action` | `authenticate` + `actionLimiter` | Call engine `/internal/actions` (sun-stone spin only) |
| `GET` | `/games/*` | — | Static game assets |
| `GET` | `/game-sdk/*` | — | Static SDK files |
| `GET` | `/` | — | `public/index.html` |
| `GET` | `/lobby` | — | `public/pages/lobby.html` |
| `GET` | `/catalog` | — | `public/pages/catalog.html` |
| `GET` | `/tables` | — | `public/pages/tables.html` |
| `GET` | `/vip` | — | `public/pages/vip.html` |
| `GET` | `/legal` | — | `public/pages/legal.html` |

### Security Headers (set in `server.js:28-34`)

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: same-origin`
- `Content-Security-Policy: default-src 'self'; object-src 'none'; frame-ancestors 'none'`

### Missing Security Headers

- `Strict-Transport-Security` (HSTS) — not yet set
- `X-XSS-Protection` — not set

## Game Flow

1. **Client** fetches `/api/wallet` with `ll_session` cookie → Redis lookup → balance returned
2. **Client** posts to `/api/game/action` with `authenticate` middleware
3. **Gateway** validates session, rate-limits, then calls **Engine** `/internal/actions`
4. **Engine** verifies HMAC signature (`x-engine-time`, `x-engine-nonce`, `x-engine-signature`)
5. **Engine** executes transaction: validate bet, check balance, spin, update wallet, insert audit event
6. **Worker** polls `audit_events` every 5s, marks critical severity for negative bet/payout
7. **SDK** (`CasinoGateway`) mediates frontend calls to `/api/game/action`

## Gated Features

| Feature | Gate | Status |
|---------|------|--------|
| `ENABLE_SUN_STONE` | `process.env.ENABLE_SUN_STONE === 'true'` | ❌ Disabled by default |
| `ENABLE_REAL_MONEY_RAILS` | `process.env.ENABLE_REAL_MONEY_RAILS` | ❌ Disabled (VC-only) |
| `PUBLIC_ORIGIN` | CORS origin validation | ✅ Configured |
| `INTERNAL_ENGINE_SECRET` | Must be ≥ 32 chars | ✅ Required |

## Test Suite

```
npm test  (node --test)
```

- **121 / 121 tests passing** (0 failures)
- **Guarantees**: Transactions & idempotency, Authentication & authorization, Browser security & DOM hygiene, Catalog integrity

## Mexico Regulatory Compliance (VC-only Mode)

⚠️ **Strict VC-only isolation required until formal licensing:**

- **No online gambling license**: Remote betting requires SEGOB/DGJS permits tied to Mexican-incorporated companies
- **Permit structure**: Capped at 15 years (non-extendable), administrative fees ~MXN 50,000, surety bonds ~MXN 5M–10M
- **Federal tax (IEPS 2026)**: Rate increased from 30% to 50% effective Jan 1, 2026; applies to non-resident digital operators serving Mexican users
- **AML/UIF obligations**: Gambling classified as vulnerable activity; SAT registration, player identification at 325 UMA (~MXN 38,126 in 2026), monthly reporting at 645 UMA by the 17th of following month, 24-hour suspicious-activity reporting
- **Pending legislation**: Federal government signaled plans to revisit online betting legislation (late November 2026)

**Required guardrails before real-money transition:**
- Strict ledger separation (`balance_vc` vs `balance_real`)
- Age verification (18+)
- KYC/AML gating
- Self-exclusion and deposit-limit controls
- Geo-fencing
- Approved payment service providers (PSPs)

## Remaining Work / Priorities

### Immediate (Gateway wiring & bug fixes)

- [ ] Splice `window.BajaGameHost` and `baja:select-game` listener into `apps/web-gateway/public/main.js`
- [ ] Deduplicate `#game-catalog` rendering so search/filter chips drive one canonical list
- [ ] Add clean Express routes (`/lobby`, `/catalog`, `/tables`, `/vip`, `/legal`) and scoped 404 fallback in `apps/web-gateway/server.js`
- [ ] Switch `public/pages/*.html` nav links to clean URLs
- [ ] Remove or gitignore `apps/web-gateway/_audit/`
- [ ] Add `favicon.ico` to eliminate DevTools 404

### Short-term (Deploy, audit & polish)

- [ ] Run `node --check` on all edited scripts; verify `npm test` remains 121/121
- [ ] Push to main, confirm Railway deployment, verify 200 responses for `/games/catalog.json`, `/assets/lounge-kit/*`, and loaded Spectral/SpaceMono fonts
- [ ] Convert the 3 large PNG backgrounds (~13.77 MB total) to WebP to improve First Contentful Paint

### Gated milestones (Feature & compliance)

- [ ] Flip `ENABLE_SUN_STONE=true` only after completing end-to-end authenticated round/idempotency QA with valid `ll_session` cookie
- [ ] Defer any real-money rails pending Mexican corporate/SEGOB/DGJS permit structuring, AML/UIF readiness, and IEPS/SAT tax sign-off

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `PORT` | Yes (default 3000) | Gateway HTTP port |
| `ENGINE_URL` | Yes | Internal game engine base URL |
| `INTERNAL_ENGINE_SECRET` | Yes | Must be ≥ 32 chars (HMAC secret) |
| `REDIS_URL` | Yes | Redis connection URL |
| `PUBLIC_ORIGIN` | Yes (comma-separated) | Allowed CORS origins |
| `ENABLE_SUN_STONE` | No | Feature flag for sun-stone game |
| `ENABLE_REAL_MONEY_RAILS` | No | Real-money rails gate |
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `PGSSLMODE` | No | SSL mode for PostgreSQL |
| `NODE_ENV` | No | Affects worker SSL config |

## Security Audit Highlights

### Strengths

- HMAC signature verification with `timingSafeEqual` and nonce tracking prevents replay attacks
- Idempotency key handling with conflict detection and replay recovery
- Parameterized SQL queries throughout — SQL injection resistant
- Session status checking (`active` status) — accounts can be disabled
- Rate limiting with Redis Lua script — atomic and consistent
- `FOR UPDATE SKIP LOCKED` in worker — prevents concurrent event processing
- Zero unsafe DOM sinks in browser-facing code (validated by `safeDom`)

### Known Issues

| Issue | Priority | Recommendation |
|-------|----------|----------------|
| Nonce replay prevention | High | Add unique constraint + shorter TTL on `engine_nonces` table |
| Idempotency key format | Medium | Validate UUID v4 format |
| Wallet balance precision | Medium | Use BIGINT/decimal cents instead of float |
| Error message disclosure | High | Generic errors in production; detailed only in dev |
| HSTS header | Low | Add `Strict-Transport-Security` |
| Worker event-driven design | Low | Consider `LISTEN/NOTIFY` instead of polling |
| Audit event retention | Medium | Add TTL/archival policy |
| Feature flag gate | Low | Remove disabled games or implement registry |
| Proxy-aware IP handling | Medium | Validate `X-Forwarded-For` through trusted proxy |

## License

Proprietary — internal social casino platform. No real-money gambling operations until formal licensing and regulatory approval are secured.

---

*Generated: December 22, 2026*