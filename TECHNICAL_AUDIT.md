# Baja Casino v2 — Technical Audit Report

**Date**: December 22, 2026  
**Project**: lucky-lounge-v2 (baja-casino-v2)  
**Repository**: alexismce/baja-casino-v2 (branch main, commit acc1b41)  
**Live Gateway**: https://web-gateway-production-897b7734.up.railway.app  
**Mode**: Virtual Credits Only (VC-only)

---

## 1. Executive Summary

**Overall Status**: ✅ Healthy codebase with strong security foundations. 121/121 tests passing. VC-only mode confirmed. Three service architecture (gateway → engine → worker) is well-partitioned.

**Critical Findings**: 2 high-priority items requiring attention before any real-money transition.

**Recommended Action**: Address nonce replay prevention and error message disclosure immediately; defer real-money features until Mexican regulatory compliance is complete.

---

## 2. Component-by-Component Audit

### 2.1 Web Gateway (`apps/web-gateway/`)

| File | Status | Key Findings |
|------|--------|--------------|
| `server.js` | ✅ Active (VC-only) | - Clean Express routes scaffolded<br>- Content-Security-Policy set<br>- `x-powered-by` disabled<br>- Rate limiter registered before static fallback<br>- **Issue**: Only `sun-stone` spin allowed via `ENABLE_SUN_STONE` flag<br>- **Issue**: No HSTS header<br>- **Issue**: Error codes leak API structure |
| `engine-client.js` | ✅ Active | - HMAC-SHA256 signature generation<br>- Nonce + timestamp + body message format<br>- **Issue**: No startup validation of `INTERNAL_ENGINE_SECRET` ≥ 32 chars<br>- **Issue**: `parseResponseBody` returns raw JSON preview on error |
| `middleware/rate-limit.js` | ✅ Active | - Redis Lua script INCR/EXPIRE (atomic)<br>- 30 actions per 10s per session+IP<br>- **Issue**: Falls back to `req.ip` without proxy validation |
| `routes-manifest.json` | ✅ Active | - 7 routes defined (/, /lobby, /catalog, /tables, /vip, /legal)<br>- `settlementMode: "vc-only"`<br>- **Issue**: 404 fallback returns `index.html` for all unmatched paths (including `/api/*`, `/games/*`) |

| File | Status | Key Findings |
|------|--------|--------------|
| `public/pages/*.html` | ⚠️ Partially Committed | - 5 pages: lobby, catalog, tables, vip, legal<br>- Safe DOM (replaceChildren, createElement, textContent — zero innerHTML)<br>- Nav links reference `/pages/*.html`; should normalize to clean URLs once routes active<br>- **Issue**: Catalog/search rendering duplicated between `main.js` and `suite-shell.js` |
| `engine-client.js` import from `verifySignature.js` | ✅ Tight coupling | - No cyclic dependency<br>- Uses `normalizePath` from engine security |

### 2.2 Game Engine (`services/game-engine/`)

| File | Status | Key Findings |
|------|--------|--------------|
| `server.js` | ✅ Active (internal API) | - `x-powered-by` disabled<br>- Signature verification middleware (`verifySignature`)<br>- Transaction route `/internal/actions` and `/internal/wallet`<br>- **Issue**: No security headers beyond `x-powered-by` disable<br>- **Issue**: Default transaction isolation (no SERIALIZABLE) |
| `security/verifySignature.js` | ✅ Active | - HMAC-SHA256 signature verification<br>- `timingSafeEqual` for constant-time compare<br>- Nonce tracking with `ON CONFLICT DO NOTHING`<br>- **Critical**: `ON CONFLICT DO NOTHING` allows nonce replay within 30s window<br>- **Issue**: `MAX_AGE = 30_000` (30s) — replay possible if nonce captured within window<br>- **Issue**: No unique constraint on `engine_nonces` table |
| `wallet/transaction.js` | ✅ Active | - Full ACID transaction with `BEGIN`/`COMMIT`/`ROLLBACK`<br>- Balance validation before spin<br>- Idempotency key conflict detection<br>- Audit event insertion on every round<br>- **Issue**: `normalizeIdempotencyKey` doesn't enforce UUID v4 format<br>- **Issue**: Balance fetched as `Number()` — floating-point precision risk<br>- **Issue**: No retry on serialization failures (exit code 40001) |
| `games/sun-stone/engine.js` | ✅ Active | - Validated bet amounts against `ALLOWED_BETS` [10, 25, 50, 100, 250]<br>- Grid-based payline evaluation (10 lines + scatter)<br>- Scatter prize for 3+ suns<br>- **Issue**: Only game currently gated behind `ENABLE_SUN_STONE` |
| `games/blackjack/`, `candy-cluster/`, `poker/` | ⚠️ Empty directories | - Games exist in repo but never served via gateway API<br>- Gate: `server.js:148` only allows `sun-stone` spin<br>- **Recommendation**: Either remove or implement proper game registry |

### 2.3 Worker (`services/worker/`)

| File | Status | Key Findings |
|------|--------|--------------|
| `worker.js` | ✅ Active (background) | - Polls `audit_events` every 5s with `FOR UPDATE SKIP LOCKED`<br>- Marks `severity = 'critical'` for negative bet/payout<br>- Cleans `engine_nonces` older than 5 minutes<br>- `SIGTERM`/`SIGINT` graceful shutdown<br>- **Issue**: Busy-wait `while (!stopping)` + `setTimeout(5000)` — consider `LISTEN/NOTIFY`<br>- **Issue**: No alerting on `severity = 'critical'` events<br>- **Issue**: `audit_events` have no TTL/archival policy |

### 2.4 Shared Packages

| File | Status | Key Findings |
|------|--------|--------------|
| `packages/game-sdk/CasinoGateway.js` | ✅ Active | - Mediates frontend calls to `/api/game/action`<br>- Emits `dock:action` via EventBus, then fetches API<br>- Updates wallet on result, emits `engine:state`<br>- **Issue**: No timeout/retry on API failure beyond 8s AbortSignal |
| `packages/game-sdk/EventBus.js` | ✅ Active | - Pub/sub with Map<event, Set<fn>><br>- 50-entry cap (no dynamic growth)<br>- Errors caught and logged per-subscriber |
| `packages/shared-contracts/events.js` | ✅ Active | - 20+ event type constants (EVENTS.freeze)<br>- `canSendPrivateMessage()` with round-id conflict check<br>- **Issue**: No export of `EVENTS` usage validation |

### 2.5 Browser / Frontend (`apps/web-gateway/public/`)

| File | Status | Key Findings |
|------|--------|--------------|
| `main.js` | ⚠️ Partial | - `window.BajaGameHost` bridge drafted but not committed<br>- `search` and `category chips` wired in `suite-shell.js`<br>- **Critical**: Duplicate `#game-catalog` renderers — both `renderCatalogCards()` in `main.js` and `initSuiteShell()` in `suite-shell.js` write to `#game-catalog` via `replaceChildren()`, causing flicker/overwrite<br>- **Recommendation**: Consolidate filtering into one canonical list |
| `suite-shell.js` | ⚠️ Partial | - Expects `window.BajaGameHost.mount(gameId, { dockEl })` — not yet committed<br>- Search/category chips wired<br>- **Issue**: Same `#game-catalog` duplicate render problem |
| `core/suite-router.js` | ✅ Active | - 5 routes: lobby, catalog, tables, vip, legal<br>- `vc-only` mode, `requiresAuth: false`<br>- Safe DOM mounting |
| `public/assets/lounge-kit/` | ✅ Pushed (e0ffdad) | - 26 files, ~16.2 MB<br>- 3 PNG backgrounds: `bg_lounge.png` (4.93 MB), `bg_blackjack_felt.png` (4.75 MB), `bg_sunstone.png` (4.09 MB)<br>- 10 sprites, 8 audio files, Spectral/SpaceMono fonts<br>- **Recommendation**: Convert PNGs to WebP/AVIF |
| `public/core/WalletStore.js` | ✅ Active | - VC-only balance enforcement<br>- Stale-mount cancellation via `mountToken`<br>- Single-unmount lifecycle |

### 2.6 Tests (`npm test`)

| Metric | Result |
|--------|--------|
| **Total tests** | 121 |
| **Passing** | 121 ✅ |
| **Failing** | 0 ✅ |
| **Runtime** | ~2.6–3.1 s |
| **Coverage guarantees**: | |
| - Transactions & idempotency | ✅ Atomic round settlement, rollback, cross-user isolation |
| - Authentication & authorization | ✅ Missing/malformed/expired ll_session, Redis outage, cross-user query isolation |
| - Browser security & DOM hygiene | ✅ Zero unsafe DOM sinks (innerHTML, outerHTML, insertAdjacentHTML, document.write) |
| - Catalog integrity | ✅ Duplicate IDs, path traversal, external manifest URLs, unapproved stylesheets, non-VC currencies, self-promoted demo games rejected |

---

## 3. Security Audit Details

### 3.1 ✅ Strengths (Well-Implemented)

1. **HMAC signature verification** with `timingSafeEqual` and nonce tracking — prevents replay attacks (except within 30s window due to `ON CONFLICT DO NOTHING`).
2. **Idempotency key handling** with conflict detection and replay recovery on unique constraint violations.
3. **Parameterized SQL queries** throughout — SQL injection resistant.
4. **Session status checking** (`active` status) — accounts can be disabled.
5. **Rate limiting** with Redis Lua script — atomic and consistent.
6. **`FOR UPDATE SKIP LOCKED`** in worker — prevents concurrent worker processing of same events.
7. **Zero unsafe DOM sinks** in browser-facing code — validated by `safeDom`; HTML escaping preserves Unicode.
8. **Bet amount validation** against `ALLOWED_BETS` — prevents arbitrary bet sizes.
9. **Insufficient balance protection** — rejects `INSUFFICIENT_BALANCE` before game execution.
10. **Negative balance prevention** — `balanceAfter < 0` reject with `INVALID_RESULT_BALANCE`.

### 3.2 ⚠️ Medium-Priority Issues

| # | Issue | File | Impact | Recommendation |
|---|-------|------|--------|----------------|
| 1 | Nonce replay risk | `verifySignature.js:24-28` | Medium | Add unique constraint or TTL on `engine_nonces` table |
| 2 | Idempotency key format | `transaction.js:20-21` | Medium | Validate UUID v4 format (like `userId`) |
| 3 | Wallet balance precision | `transaction.js:53-54` | Medium | Use BIGINT (cents) or PostgreSQL `decimal` |
| 4 | Proxy-aware IP handling | `middleware/rate-limit.js:3` | Medium | Validate `X-Forwarded-For` through trusted proxy only |
| 5 | Missing HSTS header | `server.js:26-34` | Low | Add `Strict-Transport-Security` |
| 6 | Worker polling design | `worker.js:53-59` | Low | Consider `LISTEN/NOTIFY` instead of `setTimeout(5000)` |
| 7 | Error message disclosure | `server.js:71-87`, `transaction.js:4-8` | High | Generic errors in production; detailed only in dev |

### 3.3 ❌ High-Priority Issues (Must Fix)

| # | Issue | File | Impact | Recommendation |
|---|-------|------|--------|----------------|
| 1 | Error message sanitization | `server.js:82-86` | High | `LOGIN_REQUIRED`/`SESSION_EXPIRED`/`GAME_DISABLED` leak API structure; use generic messages in production |
| 2 | Nonce replay window | `verifySignature.js:24-28` | High | `ON CONFLICT DO NOTHING` allows replay; add unique constraint or TTL ≤ 60s |
| 3 | No audit event retention | `worker.js:42` | Medium | Add TTL/archival policy (e.g., 30-day retention, then move to cold storage) |
| 4 | No favicon | N/A | Low | Add `favicon.ico` to eliminate DevTools 404 |

### 3.4 🛡️ Low-Priority Issues

| # | Issue | File | Impact | Recommendation |
|---|-------|------|--------|----------------|
| 1 | PNG asset weight | `public/assets/lounge-kit/*` | Medium | Convert 3 backgrounds to WebP (~60% size reduction expected) |
| 2 | Duplicate #game-catalog renderers | `main.js`, `suite-shell.js` | Low | Consolidate into single canonical renderer |
| 3 | `window.BajaGameHost` not committed | `main.js`, `suite-shell.js` | Low | Splice bridge into `main.js` or remove dependency |
| 4 | No structured logger | throughout | Low | Add Winston/Pino structured logging |
| 5 | No CSRF protection documented | N/A | Low | If adding auth-sensitive POST routes, add CSRF tokens |

---

## 4. Compliance Readiness Summary

| Area | Status | Before Real-Money |
|------|--------|-------------------|
| **Mexican SEGOB/DGJS permit** | ❌ Not obtained | Required |
| **SAT registration (vulnerable activity)** | ❌ Not registered | Required |
| **IEPS 50% tax compliance** | ❌ Not configured | Required (effective Jan 1, 2026) |
| **AML/UIF monthly reporting** | ❌ Not implemented | Required (645 UMA by 17th of following month) |
| **Ledger separation (balance_vc vs balance_real)** | ❌ Not implemented | Required |
| **Age verification (18+)** | ❌ Not implemented | Required |
| **KYC/AML player identification** | ❌ Not implemented | Required (325 UMA per player) |
| **Self-exclusion controls** | ❌ Not implemented | Required |
| **Deposit-limit controls** | ❌ Not implemented | Required |
| **Geo-fencing** | ⚠️ CORS only | Required (MX only) |
| **Approved PSPs** | ❌ Not gated | Required |
| **Prize withholding (1% federal + state)** | ❌ Not implemented | Required |

**Conclusion**: Project must remain in VC-only mode until all above regulatory requirements are formally resolved. No real-money rails (`ENABLE_REAL_MONEY_RAILS`) should be enabled until Mexican corporate entity, SEGOB/DGJS permit, SAT registration, AML/UIF reporting, and IEPS tax obligations are met.

---

## 5. Prioritized Execution Roadmap

### 5.1 Immediate (1–2 days)

- [ ] **Fix nonce replay**: Add unique constraint or TTL on `engine_nonces` table
- [ ] **Sanitize error messages**: Use generic messages in production; keep detailed only in dev via `NODE_ENV`
- [ ] **Add HSTS header**: `Strict-Transport-Security: max-age=31536000; includeSubDomains`
- [ ] **Consolidate #game-catalog renderer**: Choose one canonical renderer (main.js or suite-shell.js)
- [ ] **Add favicon.ico**: Eliminate DevTools 404

### 5.2 Short-term (1 week)

- [ ] **Convert PNGs to WebP**: 3 backgrounds (~13.77 MB → ~4–5 MB WebP)
- [ ] **Add structured logger**: Winston or Pino
- [ ] **Proxy-aware rate limit**: Validate `X-Forwarded-For` through trusted proxy only
- [ ] **Validate idempotency key format**: UUID v4 enforcement
- [ ] **Remove or gitignore `apps/web-gateway/_audit/`**: Local audit file not for release

### 5.3 Pre-Real-Money (before any real-money transition)

- [ ] **Obtain SEGOB/DGJS permit**: Mexican-incorporated company required
- [ ] **Register with SAT**: Vulnerable activity registration
- [ ] **Implement ledger separation**: `balance_vc` vs `balance_real`
- [ ] **Implement age verification**: 18+ gating
- [ ] **Implement KYC/AML**: Player IDs at 325 UMA; monthly UIF reporting
- [ ] **Implement self-exclusion**: Player-initiated
- [ ] **Implement deposit-limit controls**: Daily/weekly/monthly caps
- [ ] **Implement geo-fencing**: Block non-Mexico IPs from real-money
- [ ] **Integrate approved PSPs**: Server-side gating
- [ ] **Configure IEPS 50% tax reporting**: And prize withholding (1% federal + state)
- [ ] **External security audit**: Penetration testing

### 5.4 Gated Milestones

- [ ] Flip `ENABLE_SUN_STONE=true` only after end-to-end authenticated round/idempotency QA with valid `ll_session` cookie
- [ ] Flip `ENABLE_REAL_MONEY_RAILS=true` only after all above guardrails validated

---

## 6. Known Issues Matrix

| ID | Category | File | Issue | Priority | Fix Status |
|----|----------|------|-------|----------|------------|
| A1 | Security | `verifySignature.js:24-28` | Nonce replay via `ON CONFLICT DO NOTHING` | High | ⬜ Not fixed |
| A2 | Security | `server.js:82-86` | Error codes leak API structure | High | ⬜ Not fixed |
| A3 | Precision | `transaction.js:53-54` | `Number()` float balance | Medium | ⬜ Not fixed |
| A4 | Performance | `worker.js:53-59` | Busy-wait polling every 5s | Low | ⬜ Not fixed |
| A5 | Observability | `worker.js:42` | No audit event retention policy | Medium | ⬜ Not fixed |
| A6 | UI | `main.js`, `suite-shell.js` | Duplicate `#game-catalog` renderers | Low | ⬜ Not fixed |
| A7 | Assets | `public/assets/lounge-kit/*` | 3 PNG backgrounds ~13.77 MB | Low | ⬜ Not fixed |
| A8 | Polish | N/A | No favicon.ico | Low | ⬜ Not fixed |
| A9 | Polish | `middleware/rate-limit.js:3` | Falls back to `req.ip` without proxy validation | Medium | ⬜ Not fixed |
| A10 | Compliance | — | Missing Mexican regulatory guardrails | Critical | ⬜ Not started |

---

## 7. Appendix: Environment Variable Reference

| Variable | Required | Min Length | Default | Description |
|----------|----------|------------|---------|-------------|
| `PORT` | Yes | — | `3000` | Gateway HTTP port |
| `ENGINE_URL` | Yes | — | — | Internal game engine base URL |
| `INTERNAL_ENGINE_SECRET` | Yes | 32 | — | HMAC-SHA256 secret |
| `REDIS_URL` | Yes | — | — | Redis connection URL |
| `PUBLIC_ORIGIN` | Yes | — | — | Comma-separated allowed CORS origins |
| `ENABLE_SUN_STONE` | No | — | `false` | Feature gate for sun-stone game |
| `ENABLE_REAL_MONEY_RAILS` | No | — | `false` | Real-money rails gate (VC-only by default) |
| `DATABASE_URL` | Yes | — | — | PostgreSQL connection string |
| `PGSSLMODE` | No | — | `disable` | SSL mode for PostgreSQL |
| `NODE_ENV` | No | — | `development` | Affects worker SSL config, error formatting |
| `SESSION_TTL` | No | — | — | Session expiration (not currently used) |

---

*Audit performed: December 22, 2026*  
*Mode: Virtual Credits Only (VC-only — real-money rails disabled and gated server-side)*  
*Tests: 121/121 passing*  
*See also: README.md, COMPLIANCE.md, package.json*