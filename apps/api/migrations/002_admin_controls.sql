-- Administrative settings and audit history.
CREATE TABLE IF NOT EXISTS game_settings (
  setting_key VARCHAR(80) PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by VARCHAR(42)
);

CREATE TABLE IF NOT EXISTS admin_audit_log (
  id BIGSERIAL PRIMARY KEY,
  actor_wallet VARCHAR(42) NOT NULL,
  action VARCHAR(100) NOT NULL,
  before_state JSONB NOT NULL,
  after_state JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_totp_state (
  wallet_address VARCHAR(42) PRIMARY KEY,
  last_step BIGINT NOT NULL,
  session_hash VARCHAR(64),
  verified_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE admin_totp_state ADD COLUMN IF NOT EXISTS session_hash VARCHAR(64);
ALTER TABLE admin_totp_state ADD COLUMN IF NOT EXISTS verified_until TIMESTAMPTZ;
