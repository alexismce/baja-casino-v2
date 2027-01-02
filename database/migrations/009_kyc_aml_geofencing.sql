-- 009_kyc_aml_geofencing.sql
-- Borrador Fase 2 (Sandbox / Proveedor-Agnóstico): KYC, AML, Geofencing y Replay Guards.
-- No habilita fondos reales ni liquidación fiat.

BEGIN;

CREATE TABLE IF NOT EXISTS kyc_cases (
  id UUID PRIMARY KEY,
  player_uuid UUID NOT NULL,
  provider_code TEXT NOT NULL,
  provider_ref TEXT NOT NULL,
  tier TEXT NOT NULL CHECK (tier IN ('tier_0', 'tier_1_basic', 'tier_2_enhanced')),
  status TEXT NOT NULL CHECK (
    status IN ('unverified', 'pending', 'manual_review', 'approved', 'rejected', 'expired')
  ),
  expires_at TIMESTAMPTZ NULL,
  reviewed_by TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_kyc_provider_ref UNIQUE (provider_code, provider_ref)
);

CREATE INDEX IF NOT EXISTS idx_kyc_cases_player_status
  ON kyc_cases (player_uuid, status);

CREATE TABLE IF NOT EXISTS kyc_events (
  id UUID PRIMARY KEY,
  case_id UUID NOT NULL REFERENCES kyc_cases (id) ON DELETE RESTRICT,
  event_id TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('webhook', 'adapter', 'admin')),
  payload_sha256 TEXT NOT NULL,
  status_after TEXT NOT NULL CHECK (
    status_after IN ('unverified', 'pending', 'manual_review', 'approved', 'rejected', 'expired')
  ),
  occurred_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_kyc_event_id UNIQUE (event_id)
);

CREATE TABLE IF NOT EXISTS aml_screenings (
  id UUID PRIMARY KEY,
  player_uuid UUID NOT NULL,
  trigger_type TEXT NOT NULL CHECK (trigger_type IN ('onboarding', 'periodic', 'deposit_intent', 'withdrawal_intent', 'profile_update')),
  decision TEXT NOT NULL CHECK (decision IN ('clear', 'review', 'hit')),
  risk_score NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (risk_score >= 0 AND risk_score <= 100),
  matched_lists_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  context_sha256 TEXT NOT NULL,
  expires_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_aml_screenings_player_created
  ON aml_screenings (player_uuid, created_at DESC);

CREATE TABLE IF NOT EXISTS aml_alerts (
  id UUID PRIMARY KEY,
  player_uuid UUID NOT NULL,
  screening_id UUID NULL REFERENCES aml_screenings (id) ON DELETE SET NULL,
  severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  status TEXT NOT NULL CHECK (status IN ('open', 'escalated', 'closed')),
  reason_code TEXT NOT NULL,
  assigned_to TEXT NULL,
  resolution_note TEXT NULL,
  resolved_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_aml_alerts_open
  ON aml_alerts (status, severity, created_at DESC);

CREATE TABLE IF NOT EXISTS geo_policy_rules (
  id UUID PRIMARY KEY,
  jurisdiction_code TEXT NOT NULL,
  region_code TEXT NOT NULL DEFAULT '*',
  action_scope TEXT NOT NULL CHECK (action_scope IN ('session', 'kyc_submit', 'deposit', 'withdrawal')),
  effect TEXT NOT NULL CHECK (effect IN ('allow', 'review', 'deny')),
  active_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  active_to TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS geo_access_decisions (
  id UUID PRIMARY KEY,
  player_uuid UUID NOT NULL,
  action_scope TEXT NOT NULL CHECK (action_scope IN ('session', 'kyc_submit', 'deposit', 'withdrawal')),
  decision TEXT NOT NULL CHECK (decision IN ('allow', 'review', 'deny')),
  reason_code TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  asn_country TEXT NULL,
  rule_id UUID NULL REFERENCES geo_policy_rules (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS webhook_replay_guards (
  provider_code TEXT NOT NULL,
  event_id TEXT NOT NULL,
  signature_valid BOOLEAN NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ NULL,
  PRIMARY KEY (provider_code, event_id)
);

COMMIT;