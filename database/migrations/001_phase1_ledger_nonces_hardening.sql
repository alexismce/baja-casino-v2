BEGIN;
ALTER TABLE public.wallets
  ALTER COLUMN balance TYPE BIGINT USING ROUND(COALESCE(balance, 0))::BIGINT,
  ALTER COLUMN balance SET DEFAULT 0,
  ALTER COLUMN balance SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'wallets_balance_nonneg_chk') THEN
    ALTER TABLE public.wallets ADD CONSTRAINT wallets_balance_nonneg_chk CHECK (balance >= 0);
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='game_rounds' AND column_name='idempotency_key')
     AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'game_rounds_idempotency_key_uuid_v4_chk') THEN
    ALTER TABLE public.game_rounds ADD CONSTRAINT game_rounds_idempotency_key_uuid_v4_chk
      CHECK (idempotency_key IS NULL OR idempotency_key ~* '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$');
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_game_rounds_idempotency_key
  ON public.game_rounds (idempotency_key) WHERE idempotency_key IS NOT NULL;

ALTER TABLE public.engine_nonces
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '5 minutes');
CREATE UNIQUE INDEX IF NOT EXISTS uq_engine_nonces_nonce ON public.engine_nonces (nonce);
CREATE INDEX IF NOT EXISTS idx_engine_nonces_expires_at ON public.engine_nonces (expires_at);
COMMIT;
