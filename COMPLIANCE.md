# Baja Casino v2 — Compliance & Regulatory Report

**Date**: December 22, 2026  
**Project**: lucky-lounge-v2 (baja-casino-v2)  
**Mode**: Virtual Credits Only (VC-only) — real-money rails disabled  
**Live Gateway**: https://web-gateway-production-897b7734.up.railway.app

---

## 1. Current Regulatory Status

| Aspect | Status | Notes |
|--------|--------|-------|
| **Online gambling license** | ❌ Not obtained | Remote betting operates under federal SEGOB/DGJS permits tied to Mexican-incorporated companies (sociedades mercantiles). Prior approval required for online betting mechanics and published authorized website lists. |
| **Real-money rails** | ❌ Disabled | `ENABLE_REAL_MONEY_RAILS` gated; project operates in VC-only mode. |
| **Age verification** | ⚠️ Not implemented | 18+ gating required before real-money transition. |
| **KYC/AML** | ⚠️ Not implemented | Full player identification and monthly UIF reporting required for real-money mode. |
| **Tax registration** | ⚠️ Not completed | SAT registration, IEPS reporting, and prize withholding obligations pending. |

---

## 2. Mexico-Specific Legal Requirements (Before Real-Money Rails)

### 2.1 Federal Permits & Licensing

| Requirement | Detail | Status |
|-------------|--------|--------|
| **SEGOB/DGJS permit** | Mandatory for any real-money online betting; tied to Mexican-incorporated company; requires approved website list. | ❌ Not obtained |
| **Permit term** | Capped at 15 years from issuance; non-extendable. | N/A (VC-only) |
| **Administrative fee** | ~MXN 50,000 | N/A (VC-only) |
| **Surety bond (fianza)** | Typically ~MXN 5M–10M depending on prize payouts. | N/A (VC-only) |
| **Prior approval** | Required for online betting mechanics before permit issuance. | N/A (VC-only) |

### 2.2 Federal Tax (IEPS 2026)

| Tax | Rate (2026) | Application |
|-----|-------------|-------------|
| **IEPS (Impuesto Especial sobre Producción y Servicios)** | **50%** (increased from 30% effective Jan 1, 2026) | Applies to non-resident digital operators serving Mexican users. Non-compliance carries telecom access-blocking sanctions. |
| **Federal corporate ISR** | 30% | On net profits. |
| **Prize withholding** | 1% federal (up to 21% with higher state prize taxes) | On individual prize payouts. |
| **State-level taxes** | e.g., 6% CDMX local prize tax | Varies by state; applied on top of federal withholding. |

### 2.3 AML / UIF Obligations

| Obligation | Detail | Mexican Threshold (2026) |
|------------|--------|--------------------------|
| **SAT registration** | Required for gambling as vulnerable activity. | — |
| **Player identification files** | At 325 UMA (~MXN 38,126 in 2026) per player. | ❌ Not implemented |
| **Monthly reporting** | At 645 UMA (~MXN 75,799 in 2026) by the 17th of the following month. | ❌ Not implemented |
| **24-hour suspicious-activity reporting** | Required for detected suspicious transactions. | ❌ Not implemented |
| **Updated AML rules** | In force since Nov 30, 2026; add risk grading, beneficial owner, and monitoring duties phasing in from March 2027. | ⚠️ Not yet operationalized |

### 2.4 Pending Legislative Activity

As of late November 2026, Mexico's federal government signaled plans to revisit legislation specifically covering:
- Online betting platforms
- Digital casinos
- Advertising restrictions

**Phase-in timeline**: Some AML rule changes phase in from March 2027.

---

## 3. Architectural Guardrails Required Before Real-Money Transition

| Guardrail | Description | Implementation Status |
|-----------|-------------|----------------------|
| **Strict ledger separation** | Separate `balance_vc` vs `balance_real` columns/ledgers; no cross-transfer without explicit server-side flag. | ❌ Not implemented |
| **Age verification (18+)** | Server-side age check before any real-money operation; ID verification flow. | ❌ Not implemented |
| **KYC/AML gating** | Player identification files at 325 UMA; monthly UIF reporting; 24-hour suspicious-activity reporting. | ❌ Not implemented |
| **Self-exclusion controls** | Player-initiated self-exclusion; mandatory opt-out for at-risk indicators. | ❌ Not implemented |
| **Deposit-limit controls** | Daily/weekly/monthly deposit caps per player; adjustable by verified status. | ❌ Not implemented |
| **Geo-fencing** | IP/location check blocking access from non-permitted jurisdictions (MX only). | ⚠️ Partial (CORS origin validation exists) |
| **Approved payment service providers (PSPs)** | Server-side flags gating real-money deposits/withdrawals to authorized PSPs. | ❌ Not implemented |
| **Audit trail integrity** | Immutable transaction ledger with cryptographic integrity checks; retention policy ≥ 5 years. | ⚠️ Basic audit events exist; no retention policy |
| **Responsible gaming tools** | Time-limits, loss-limits, reality checks, self-exclusion UI. | ❌ Not implemented |

---

## 4. Technical Compliance Checklist

### 4.1 Data Protection & Privacy

| Check | Status | Notes |
|-------|--------|-------|
| **Parameterized SQL queries** | ✅ All queries use parameterized `pg` queries — SQL injection resistant. |
| **Input validation** | ✅ Bet validation (`validateBet`), idempotency key format, UUID v4 userId. |
| **Session cookie security** | ⚠️ `ll_session` cookie stored in Redis; no `HttpOnly`/`Secure` flags documented (client-side JavaScript reads it). |
| **CSRF protection** | ⚠️ No CSRF tokens documented; CORS configured via `allowedOrigins` Set. |
| **Data encryption at rest** | ⚠️ Redis and PostgreSQL encryption not configured; depends on deployment (Railway provides TLS). |
| **Privacy policy** | ❌ Not found in repo; required for any user-facing data collection. |

### 4.2 Security Controls

| Check | Status | Notes |
|-------|--------|-------|
| **HMAC signature verification** | ✅ Engine internal API uses HMAC-SHA256 with `x-engine-time`, `x-engine-nonce`, `x-engine-signature`. |
| **Replay nonce prevention** | ⚠️ `ON CONFLICT DO NOTHING` on `engine_nonces` — at risk of replay within 30s window. Unique constraint recommended. |
| **Rate limiting** | ✅ Redis Lua script with atomic INCR/EXPIRE; 30 actions per 10s per session+IP. |
| **Error message sanitization** | ❌ Detailed error codes (`LOGIN_REQUIRED`, `SESSION_EXPIRED`, `GAME_DISABLED`) leak API structure. Sanitize for production. |
| **Content Security Policy** | ✅ `default-src 'self'; object-src 'none'; frame-ancestors 'none'` set in gateway. |
| **HSTS header** | ❌ Not set; add `Strict-Transport-Security: max-age=31536000; includeSubDomains` for HTTPS. |
| **X-Content-Type-Options** | ✅ `nosniff` set. |
| **X-Frame-Options** | ✅ `DENY` set. |

### 4.3 Audit & Observability

| Check | Status | Notes |
|-------|--------|-------|
| **Audit event logging** | ✅ `audit_events` table populated on every game round (`INSERT` in `transaction.js:75-77`). |
| **Critical event severity marking** | ✅ Worker marks `severity = 'critical'` for negative bet/payout. |
| **Audit event retention** | ❌ No TTL or archival policy; `engine_nonces` older than 5 min deleted, but `audit_events` unbounded. |
| **Structured logging** | ⚠️ Console.error only; no structured logger (Winston/Pino) configured. |
| **Sentry/PagerDuty integration** | ❌ Not configured; recommended for critical audit events. |

### 4.4 Session & Authentication

| Check | Status | Notes |
|-------|--------|-------|
| **Session token format** | ✅ Hex `^[a-f0-9]{64}$` (64-char = 32-byte UUID). |
| **Redis-backed session** | ✅ `redis.get(\`session:${sessionToken}\`)` on every authenticated request. |
| **Session status check** | ✅ `user.status !== 'active'` → 403 `ACCOUNT_UNAVAILABLE`. |
| **Cross-user query isolation** | ✅ Tests verify cross-user idempotency isolation. |
| **Redis outage handling** | ✅ 503 `SESSION_UNAVAILABLE` on Redis failure. |
| **Session fixation risk** | ⚠️ New session token not issued after login; cookie value used directly from client. |

### 4.5 Financial Controls

| Check | Status | Notes |
|-------|--------|-------|
| **Balance validation before game action** | ✅ `balanceBefore < bet` reject in `transaction.js:54`. |
| **Insufficient balance protection** | ✅ Rejects `INSUFFICIENT_BALANCE`; wallet updated only after game result. |
| **Negative balance prevention** | ✅ `balanceAfter < 0` reject with `INVALID_RESULT_BALANCE`. |
| **Integer/float precision** | ⚠️ Balance fetched as `Number()`; recommended to use BIGINT (cents) or PostgreSQL `decimal`. |
| **Idempotency key validation** | ⚠️ `normalizeIdempotencyKey` trims and checks length, but doesn't enforce UUID v4 format. |
| **Transaction rollback on error** | ✅ `try/catch` with `ROLLBACK` on failure; serialization failures not retried. |

---

## 5. Recommendations & Next Steps

### 5.1 Immediate (VC-only Maintenance)

- [ ] Add unique constraint or TTL on `engine_nonces` table to prevent replay within the 30s window.
- [ ] Sanitize error messages for production; use generic messages only.
- [ ] Add `Strict-Transport-Security` header for HTTPS endpoints.
- [ ] Add `favicon.ico` to eliminate DevTools 404.
- [ ] Convert 3 large PNG backgrounds (~13.77 MB) to WebP.
- [ ] Add `audit_events` retention policy (e.g., 30-day TTL, then archive/cold storage).
- [ ] Add structured logger (Winston/Pino) replacing `console.error`.

### 5.2 Pre-Real-Money Transition

- [ ] Obtain SEGOB/DGJS online betting permit (Mexican-incorporated company required).
- [ ] Implement ledger separation (`balance_vc` vs `balance_real`).
- [ ] Implement age verification (18+) and KYC/AML gating (player IDs at 325 UMA).
- [ ] Implement self-exclusion and deposit-limit controls.
- [ ] Implement geo-fencing (block non-Mexico IPs from real-money operations).
- [ ] Integrate with approved payment service providers (PSPs).
- [ ] Configure IEPS 50% tax reporting and prize withholding (1% federal + state taxes).
- [ ] Implement UIF monthly reporting (645 UMA by 17th of following month).
- [ ] Register SAT as vulnerable activity operator.

### 5.3 Long-term (Post-Licensing)

- [ ] Migrate to real-money rails only after all above guardrails are validated.
- [ ] Implement responsible gaming tools (time-limits, loss-limits, reality checks).
- [ ] Set up automated tax filing and reporting pipelines.
- [ ] Build administrative dashboard for permit compliance monitoring.
- [ ] Conduct external security audit and penetration testing.

---

## 6. Known Risks & Technical Debt

| Risk | Impact | Mitigation |
|------|--------|------------|
| **Nonce replay** (`engine_nonces` ON CONFLICT DO NOTHING) | Medium — replay within 30s signature window possible. | Add unique constraint + TTL (e.g., 60s) on nonce column. |
| **Error message disclosure** | High — reveals internal API structure (`LOGIN_REQUIRED`, `GAME_DISABLED`). | Use generic messages in production; keep detailed for dev only via env flag. |
| **Wallet balance precision** | Medium — `Number()` may cause floating-point precision issues over time. | Store balances as BIGINT (cents) or PostgreSQL `decimal`; convert to float only for display. |
| **No audit event retention policy** | Medium — `audit_events` grows unbounded; no TTL. | Add TTL or scheduled archival (e.g., pg_partman, or application-level cleanup). |
| **No real-money compliance** | Critical — project cannot transition to real-money without Mexican licensing. | Maintain VC-only mode until all regulatory requirements are met. |
| **PNG asset weight** (~13.77 MB) | Medium — degrades First Contentful Paint on mobile/desktop. | Convert to WebP/AVIF with responsive sizing. |
| **Duplicate #game-catalog renderers** | Low — `main.js` and `suite-shell.js` both write to `#game-catalog`. | Consolidate into single canonical renderer. |
| **window.BajaGameHost not committed** | Low — `suite-shell.js` expects `mount` method not yet in `main.js`. | Splice bridge into `main.js` or remove dependency. |

---

## 7. Contact & Ownership

- **Project**: baja-casino-v2 (alexismce/baja-casino-v2)
- **Live Railway Gateway**: https://web-gateway-production-897b7734.up.railway.app
- **Operating Mode**: Virtual Credits Only (strictly VC — no real-money)
- **Compliance Lead**: Requires Mexican SEGOB/DGJS permit, SAT registration, AML/UIF reporting, IEPS tax compliance before any real-money transition.

---

*Report generated: December 22, 2026*  
*Mode: VC-only (real-money rails disabled and gated server-side)*  
*See also: README.md, package.json, and test suite (121/121 passing)*