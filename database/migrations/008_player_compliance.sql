-- Phase 1 compliance foundation for VC-only operation.
-- No real-money balances, PSP events, or payment authorization is introduced here.
BEGIN;
ALTER TABLE user_auth
ADD COLUMN IF NOT EXISTS canonical_player_id UUID,
  ADD COLUMN IF NOT EXISTS state_code TEXT,
  ADD COLUMN IF NOT EXISTS terms_version TEXT,
  ADD COLUMN IF NOT EXISTS privacy_version TEXT,
  ADD COLUMN IF NOT EXISTS compliance_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_auth_canonical_player_id ON user_auth(canonical_player_id)
WHERE canonical_player_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS player_compliance (
  user_id TEXT PRIMARY KEY REFERENCES user_auth(user_id) ON DELETE CASCADE,
  canonical_player_id UUID UNIQUE,
  age_status TEXT NOT NULL DEFAULT 'unknown' CHECK (
    age_status IN (
      'unknown',
      'self_declared',
      'verified',
      'rejected',
      'expired'
    )
  ),
  kyc_status TEXT NOT NULL DEFAULT 'not_started' CHECK (
    kyc_status IN (
      'not_started',
      'pending',
      'verified',
      'rejected',
      'expired'
    )
  ),
  sanctions_status TEXT NOT NULL DEFAULT 'not_screened' CHECK (
    sanctions_status IN ('not_screened', 'clear', 'review', 'blocked')
  ),
  jurisdiction_status TEXT NOT NULL DEFAULT 'not_reviewed' CHECK (
    jurisdiction_status IN (
      'not_reviewed',
      'allowed',
      'needs_review',
      'not_eligible',
      'blocked'
    )
  ),
  risk_status TEXT NOT NULL DEFAULT 'unassessed' CHECK (
    risk_status IN ('unassessed', 'low', 'medium', 'high', 'blocked')
  ),
  terms_version TEXT,
  privacy_version TEXT,
  compliance_reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_player_compliance_status ON player_compliance (
  age_status,
  kyc_status,
  sanctions_status,
  jurisdiction_status,
  risk_status
);
CREATE TABLE IF NOT EXISTS user_consent_events (
  id UUID PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES user_auth(user_id) ON DELETE CASCADE,
  consent_type TEXT NOT NULL CHECK (consent_type IN ('terms', 'privacy')),
  version TEXT NOT NULL,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ip_hash TEXT,
  user_agent_hash TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS idx_user_consent_events_user ON user_consent_events (user_id, accepted_at DESC);
COMMIT;