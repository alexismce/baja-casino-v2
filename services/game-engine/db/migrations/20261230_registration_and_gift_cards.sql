ALTER TABLE user_auth
  ADD COLUMN IF NOT EXISTS full_name TEXT,
  ADD COLUMN IF NOT EXISTS date_of_birth DATE,
  ADD COLUMN IF NOT EXISTS country_code TEXT,
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS source_of_funds TEXT,
  ADD COLUMN IF NOT EXISTS preferred_currency TEXT NOT NULL DEFAULT 'MXN',
  ADD COLUMN IF NOT EXISTS promo_code TEXT;

CREATE TABLE IF NOT EXISTS gift_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code_hash TEXT UNIQUE NOT NULL,
  amount_mxn NUMERIC(10,2) NOT NULL CHECK (amount_mxn > 0),
  card_type TEXT NOT NULL CHECK (card_type IN ('prepaid', 'promo_free', 'deposit_match')),
  min_deposit_mxn NUMERIC(10,2) NOT NULL DEFAULT 0,
  bonus_mxn NUMERIC(10,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'redeemed', 'expired', 'void')),
  redeemed_by_user_id TEXT REFERENCES user_auth(user_id),
  redeemed_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payment_vouchers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES user_auth(user_id),
  provider TEXT NOT NULL CHECK (provider IN ('oxxo_pay', 'card', 'gift_card')),
  reference_pin TEXT UNIQUE,
  amount_mxn NUMERIC(10,2) NOT NULL CHECK (amount_mxn > 0),
  bonus_mxn NUMERIC(10,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'expired', 'failed')),
  external_id TEXT,
  expires_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
