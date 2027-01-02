-- Fase 3: Juego responsable (límites, enfriamiento, autoexclusión y bitácora inmutable)
BEGIN;
CREATE TABLE IF NOT EXISTS rg_limits (
  id UUID PRIMARY KEY,
  player_uuid UUID NOT NULL,
  limit_type TEXT NOT NULL CHECK (limit_type IN ('deposit_minor', 'loss_minor', 'wager_minor', 'session_minutes')),
  period_scope TEXT NOT NULL CHECK (period_scope IN ('daily', 'weekly', 'monthly', 'session')),
  limit_value BIGINT NOT NULL CHECK (limit_value >= 0),
  effective_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  pending_increase_value BIGINT NULL,
  pending_increase_after TIMESTAMPTZ NULL
);
CREATE TABLE IF NOT EXISTS rg_exclusions (
  id UUID PRIMARY KEY,
  player_uuid UUID NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('cooldown', 'self_exclusion')),
  status TEXT NOT NULL CHECK (status IN ('active', 'expired', 'revoked_review')),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ends_at TIMESTAMPTZ NULL,
  reason_code TEXT NOT NULL
);
COMMIT;
