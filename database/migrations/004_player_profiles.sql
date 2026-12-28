-- 004_player_profiles.sql
-- Safe, idempotent migration for player profiles, avatars, and lifetime casino stats.

CREATE TABLE IF NOT EXISTS user_profiles (
  user_id       TEXT PRIMARY KEY,
  username      TEXT UNIQUE NOT NULL,
  display_name  TEXT NOT NULL,
  avatar_url    TEXT NOT NULL DEFAULT '/assets/images_webp/lounge_hero_artwork_1796376654223.webp',
  bio           TEXT NOT NULL DEFAULT '',
  vip_tier      TEXT NOT NULL DEFAULT 'bronze',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_stats (
  user_id         TEXT PRIMARY KEY,
  total_rounds    INTEGER NOT NULL DEFAULT 0,
  total_wagered   BIGINT  NOT NULL DEFAULT 0,
  total_won       BIGINT  NOT NULL DEFAULT 0,
  biggest_win     BIGINT  NOT NULL DEFAULT 0,
  favorite_game   TEXT    NOT NULL DEFAULT 'sun-stone',
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_profiles_username ON user_profiles (LOWER(username));