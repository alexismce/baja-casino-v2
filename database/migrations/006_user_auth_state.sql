ALTER TABLE user_auth
  ADD COLUMN IF NOT EXISTS date_of_birth DATE,
  ADD COLUMN IF NOT EXISTS state_code TEXT;

CREATE INDEX IF NOT EXISTS idx_user_auth_dob ON user_auth (date_of_birth);
