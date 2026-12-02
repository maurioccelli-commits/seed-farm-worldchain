-- Authentication primitives. Only hashes of nonces and session tokens are stored.
CREATE TABLE IF NOT EXISTS auth_nonces (
  nonce_hash CHAR(64) PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS auth_nonces_expiry_idx ON auth_nonces (expires_at);

CREATE TABLE IF NOT EXISTS auth_sessions (
  session_hash CHAR(64) PRIMARY KEY,
  wallet_address VARCHAR(42) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS auth_sessions_expiry_idx ON auth_sessions (expires_at);
CREATE INDEX IF NOT EXISTS auth_sessions_wallet_idx ON auth_sessions (wallet_address);
