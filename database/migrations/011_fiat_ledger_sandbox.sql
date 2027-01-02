-- Fase 4 (Sandbox): Ledger fiat separado en unidades menores (bloqueado hasta licencia + PSP)
BEGIN;
CREATE TABLE IF NOT EXISTS fiat_accounts (
  id UUID PRIMARY KEY,
  owner_type TEXT NOT NULL CHECK (owner_type IN ('player', 'psp_clearing', 'fees', 'reserve', 'bonus_pool')),
  owner_ref TEXT NOT NULL,
  currency TEXT NOT NULL CHECK (currency IN ('MXN')),
  status TEXT NOT NULL CHECK (status IN ('active', 'frozen', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS fiat_journal_entries (
  id UUID PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('deposit_intent', 'hold', 'release', 'settlement', 'withdrawal_request', 'payout', 'chargeback')),
  state TEXT NOT NULL CHECK (state IN ('pending', 'posted', 'reversed', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS fiat_postings (
  id UUID PRIMARY KEY,
  journal_entry_id UUID NOT NULL REFERENCES fiat_journal_entries (id) ON DELETE RESTRICT,
  account_id UUID NOT NULL REFERENCES fiat_accounts (id) ON DELETE RESTRICT,
  amount_minor BIGINT NOT NULL CHECK (amount_minor <> 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
COMMIT;
