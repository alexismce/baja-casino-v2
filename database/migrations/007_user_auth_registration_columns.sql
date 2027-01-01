-- 007_user_auth_registration_columns.sql
-- The registration and login routes (apps/web-gateway/routes/profile-auth.js) read and write
-- these columns on user_auth. Earlier migrations added them to the legacy `users` table
-- (20261229_auth_email_2fa.sql) but not to user_auth, so both routes failed with
-- "column ... does not exist". Idempotent.

ALTER TABLE user_auth
  ADD COLUMN IF NOT EXISTS email             TEXT,
  ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS two_factor_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS accepted_terms_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS city              TEXT,
  ADD COLUMN IF NOT EXISTS whatsapp          TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_auth_email_lower
  ON user_auth (LOWER(email)) WHERE email IS NOT NULL;
