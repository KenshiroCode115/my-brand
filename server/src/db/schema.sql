-- QuizRush PostgreSQL Schema

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enum types
DO $$ BEGIN
  CREATE TYPE friend_status AS ENUM ('pending', 'accepted', 'blocked');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE question_type AS ENUM ('multiple_choice', 'image_id', 'typed');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Users table
CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username      VARCHAR(32) UNIQUE NOT NULL,
  email         VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  display_name  VARCHAR(64),
  avatar_url    TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS users_email_idx ON users (email);
CREATE INDEX IF NOT EXISTS users_username_idx ON users (username);

-- User stats table
CREATE TABLE IF NOT EXISTS user_stats (
  user_id        UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  games_played   INTEGER NOT NULL DEFAULT 0,
  wins           INTEGER NOT NULL DEFAULT 0,
  total_score    BIGINT NOT NULL DEFAULT 0,
  best_streak    INTEGER NOT NULL DEFAULT 0,
  current_streak INTEGER NOT NULL DEFAULT 0,
  ranked_rating  INTEGER NOT NULL DEFAULT 1000
);

-- Friends table
CREATE TABLE IF NOT EXISTS friends (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  addressee_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status       friend_status NOT NULL DEFAULT 'pending',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT friends_unique UNIQUE (requester_id, addressee_id),
  CONSTRAINT friends_no_self CHECK (requester_id <> addressee_id)
);

CREATE INDEX IF NOT EXISTS friends_requester_idx ON friends (requester_id);
CREATE INDEX IF NOT EXISTS friends_addressee_idx ON friends (addressee_id);

-- Question pool table
CREATE TABLE IF NOT EXISTS question_pool (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type              question_type NOT NULL,
  prompt            TEXT NOT NULL,
  options           JSONB,
  answer            TEXT NOT NULL,
  accepted          JSONB,
  difficulty        VARCHAR(8) NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
  category          VARCHAR(128),
  image_url         TEXT,
  image_attribution TEXT,
  subject           TEXT,
  reported_count    INTEGER NOT NULL DEFAULT 0,
  quarantined       BOOLEAN NOT NULL DEFAULT FALSE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS question_pool_type_idx ON question_pool (type);
CREATE INDEX IF NOT EXISTS question_pool_difficulty_idx ON question_pool (difficulty);
CREATE INDEX IF NOT EXISTS question_pool_quarantined_idx ON question_pool (quarantined);

-- Game sessions table
CREATE TABLE IF NOT EXISTS game_sessions (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code    VARCHAR(8) NOT NULL,
  mode         VARCHAR(32) NOT NULL,
  player_count INTEGER NOT NULL DEFAULT 0,
  started_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at  TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS game_sessions_room_code_idx ON game_sessions (room_code);

-- Game results table
CREATE TABLE IF NOT EXISTS game_results (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id        UUID NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE,
  user_id           UUID REFERENCES users(id) ON DELETE SET NULL,
  score             INTEGER NOT NULL DEFAULT 0,
  rank              INTEGER NOT NULL DEFAULT 0,
  questions_correct INTEGER NOT NULL DEFAULT 0,
  questions_total   INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS game_results_session_idx ON game_results (session_id);
CREATE INDEX IF NOT EXISTS game_results_user_idx ON game_results (user_id);

-- Trigger to update users.updated_at
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$ BEGIN
  CREATE TRIGGER users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
