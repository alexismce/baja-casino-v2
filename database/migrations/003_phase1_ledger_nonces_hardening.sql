BEGIN;

-- 1. Enforce UUID v4 format safely on the UUID column
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'game_rounds_idempotency_key_uuid_v4_chk') THEN
    ALTER TABLE public.game_rounds
      ADD CONSTRAINT game_rounds_idempotency_key_uuid_v4_chk
      CHECK (idempotency_key::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$');
  END IF;
END $$;

-- 2. Add TTL expiration column & index on engine_nonces for cleanup jobs
ALTER TABLE public.engine_nonces
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '5 minutes');

CREATE INDEX IF NOT EXISTS idx_engine_nonces_expires_at
  ON public.engine_nonces (expires_at);

COMMIT;
