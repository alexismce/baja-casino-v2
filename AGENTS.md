# AGENTS.md — baja-casino-v2 (Lucky Lounge / Baja Casino)

## 1. Architecture & Services

- **Repo root:** The directory containing this `AGENTS.md` file.
- **Stack:** Node.js, Express, Socket.IO, Phaser 4 / WebGL, PostgreSQL, Redis, SQLite (where applicable)
- **Railway Services (live):**
  - `web-gateway` — HTTP/Express API, Socket.IO, frontend static assets (`apps/web-gateway/`)
  - `game-engine` — game round execution, nonce/idempotency handling
  - `worker` — background jobs
  - `Postgres` — primary ledger & game state database
  - `Redis` — lounge/social state & rate limiting
- **Baseline:** Deployments across `worker`, `game-engine`, and `web-gateway` are green at commit `2af3ae5` (reverted `4467905`).
- **Git Branches:** `main`, `sino-V2.0`, `fix/antigravity-frontend`.

## 2. Branching & Deployment Safety

- **Protect `main`:** Do not push directly to `main`. Always work on a feature branch (e.g., `fix/antigravity-frontend`, `feat/ledger-hardening`).
- **Keep Antigravity / cloud edits isolated:** Pull and verify diffs (`git status`, `git diff`) from the repository root before merging.
- **Secrets:** Never commit `.env` files, GitHub tokens, or raw `DATABASE_URL` strings. Use Railway environment variables (`${{ Postgres.DATABASE_URL }}`).
- **Deploy gate:** Do not apply DB migrations, force-push, or deploy to Railway without explicit user approval and a clean `npm test` pass.

## 3. Live PostgreSQL Schema (Verified via `railway ssh`)

Always match these exact column names and types—do **NOT** use legacy aliases like `balance_vc`.

- `public.wallets`
  - `user_id` (`uuid`, PK, FK -> `users.id`)
  - `balance` (`bigint`, NOT NULL, default `0`, check: `0 <= balance <= 9007199254740991`)
  - `updated_at` (`timestamptz`, NOT NULL, default `now()`)
- `public.game_rounds`
  - `round_id` (`uuid`, PK)
  - `user_id` (`uuid`, FK -> `users.id`)
  - `game_id` (`varchar(60)`), `action` (`varchar(60)`)
  - `idempotency_key` (`uuid`, UNIQUE with `user_id`)
  - `request_hash` (`text`)
  - `bet` (`bigint`, default `0`), `payout` (`bigint`, default `0`)
  - `result` (`jsonb`, NOT NULL)
  - `created_at` (`timestamptz`, NOT NULL, default `now()`)
- `public.engine_nonces`
  - `nonce` (`uuid`, PK)
  - `created_at` (`timestamptz`, NOT NULL, default `now()`, indexed)
  - `expires_at` (`timestamptz`, NOT NULL, default `now() + interval '5 minutes'`, indexed)
- `public.wallet_transactions`
  - `id` (`uuid`, PK)
  - `user_id` (`uuid`, FK -> `users.id`)
  - `round_id` (`uuid`, FK -> `game_rounds.round_id`, UNIQUE)
  - `amount` (`bigint`, NOT NULL)
  - `balance_before` (`bigint`, NOT NULL)
  - `balance_after` (`bigint`, NOT NULL, check: `balance_after = balance_before + amount`)
  - `reason` (`varchar(100)`)
  - `created_at` (`timestamptz`, NOT NULL, default `now()`)

## 4. Active / Recent Files & Redis Guards

- `003_phase1_ledger_nonces_hardening.sql` — applied on Railway Postgres (UUID v4 check + `engine_nonces.expires_at` TTL index).
- `apps/web-gateway/lib/socialRedis.js` — implements `saveLoungeMessage` (input sanitization, length/rate limits, history trimming). Do not bypass or remove these guards.
- **No accidental drift:** Frontend-only PRs must never modify PostgreSQL schemas, `socialRedis.js`, or ledger/nonce logic.

## 5. Frontend, CSP & Static Security Rules

- **Content Security Policy:** Enforce `default-src 'self'; object-src 'none'; frame-ancestors 'none'`. No inline event handlers or inline scripts that violate CSP.
- **No unsafe DOM sinks:** Do **NOT** use `innerHTML`, `outerHTML`, `insertAdjacentHTML`, or `document.write`.
- **ES6 Class Mixins (`modern-ui.js`):** Do **NOT** use `Object.assign()` on ES6 class prototypes. Use `Object.getOwnPropertyNames()` / `Object.defineProperty()` so non-enumerable prototype methods are preserved.
- **Route health:** `/lobby`, `/catalog`, `/tables`, `/vip`, and `/legal` must load with zero console errors and zero 404s.

## 6. MCP Tooling & Verification Checklist

- **MCP Tooling:** `desktop-commander`, `context7`, `playwright`, `chrome-devtools`, and `ms-learn` are configured and connected in OpenCode. Use `context7` for up-to-date Phaser 4 / Socket.IO / Express / Redis docs.
- **Before opening/merging a PR:**
  1. Run `git status` — confirm no `.env`, tokens, or unintended backend files are staged.
  2. Run `npm test` — confirm **126/126** tests pass and syntax checks pass.
  3. For frontend changes, confirm no unsafe DOM sinks and zero 404s/console errors across `/lobby`, `/catalog`, `/tables`, `/vip`, and `/legal`.
  4. For SQL/ledger changes, verify column names against the live schema above (`wallets.balance`, `game_rounds`, `engine_nonces`, `wallet_transactions`).
