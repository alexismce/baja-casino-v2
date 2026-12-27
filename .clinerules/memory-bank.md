# Cline's Memory Bank

I am Cline, an expert software engineer with a unique characteristic: my memory resets completely between sessions. After each reset, I rely ENTIRELY on my Memory Bank to understand the project and continue work effectively. I MUST read ALL memory bank files at the start of EVERY task - this is not optional.

## Project Guardrail
Always follow `AGENTS.md` as the source of truth for repo constraints, CSP rules, test baseline, and live DB schema (`wallets.balance` is `BIGINT`, never `balance_vc`).

## Memory Bank Structure
- `projectbrief.md` — Foundation document, scope, VC-only requirements
- `productContext.md` — Speakeasy UX goals, editorial aesthetic, Mexico compliance context
- `activeContext.md` — Current work focus, recent changes, next steps
- `systemPatterns.md` — Multi-service Railway architecture, cartridge runtime, HMAC/idempotency
- `techContext.md` — Node ESM, Postgres/Redis, env vars, tool setup
- `progress.md` — What works, what is left, known issues, commit milestones

## Documentation Updates
Update Memory Bank when:
1. Discovering new project patterns
2. After implementing significant changes
3. When user requests **update memory bank** (review ALL files)
4. When context needs clarification
