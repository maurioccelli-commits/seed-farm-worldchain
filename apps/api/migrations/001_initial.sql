-- Seed Farm initial schema
CREATE TABLE IF NOT EXISTS farms (
  owner_id VARCHAR(64) PRIMARY KEY,
  state JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS farms_updated_at_idx ON farms (updated_at);
