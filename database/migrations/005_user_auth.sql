-- 005_user_auth.sql
-- Safe, idempotent migration for password-based authentication.

CREATE TABLE IF NOT EXISTS user_auth (
  user_id        TEXT PRIMARY KEY,
  username       TEXT UNIQUE NOT NULL,
  password_hash  TEXT NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_auth_username ON user_auth (LOWER(username));