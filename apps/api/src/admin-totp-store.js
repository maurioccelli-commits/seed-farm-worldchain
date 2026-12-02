import { createHash } from "node:crypto";
import { pool } from "./db.js";

function hashSession(token) {
  return createHash("sha256").update(token).digest("hex");
}

class MemoryAdminTotpStore {
  #states = new Map();
  async initialize() {}
  async consumeStepAndGrant(walletAddress, step, sessionToken, now = Date.now()) {
    const key = walletAddress.toLowerCase();
    const previous = this.#states.get(key);
    if (previous && step <= previous.lastStep) return false;
    this.#states.set(key, {
      lastStep: step,
      sessionHash: hashSession(sessionToken),
      verifiedUntil: now + 5 * 60 * 1000
    });
    return true;
  }
  async isVerified(walletAddress, sessionToken, now = Date.now()) {
    const state = this.#states.get(walletAddress.toLowerCase());
    return Boolean(state && state.sessionHash === hashSession(sessionToken) && state.verifiedUntil > now);
  }
}

class PostgresAdminTotpStore {
  constructor(pool) { this.pool = pool; }
  async initialize() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS admin_totp_state (
        wallet_address VARCHAR(42) PRIMARY KEY,
        last_step BIGINT NOT NULL,
        session_hash VARCHAR(64),
        verified_until TIMESTAMPTZ,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await this.pool.query("ALTER TABLE admin_totp_state ADD COLUMN IF NOT EXISTS session_hash VARCHAR(64)");
    await this.pool.query("ALTER TABLE admin_totp_state ADD COLUMN IF NOT EXISTS verified_until TIMESTAMPTZ");
  }
  async consumeStepAndGrant(walletAddress, step, sessionToken, now = Date.now()) {
    const result = await this.pool.query(`
      INSERT INTO admin_totp_state (wallet_address, last_step, session_hash, verified_until)
      VALUES ($1, $2, $3, to_timestamp($4 / 1000.0))
      ON CONFLICT (wallet_address) DO UPDATE
      SET last_step = EXCLUDED.last_step,
          session_hash = EXCLUDED.session_hash,
          verified_until = EXCLUDED.verified_until,
          updated_at = NOW()
      WHERE admin_totp_state.last_step < EXCLUDED.last_step
      RETURNING wallet_address
    `, [walletAddress.toLowerCase(), step, hashSession(sessionToken), now + 5 * 60 * 1000]);
    return result.rowCount === 1;
  }
  async isVerified(walletAddress, sessionToken, now = Date.now()) {
    const result = await this.pool.query(`
      SELECT 1 FROM admin_totp_state
      WHERE wallet_address = $1 AND session_hash = $2 AND verified_until > to_timestamp($3 / 1000.0)
    `, [walletAddress.toLowerCase(), hashSession(sessionToken), now]);
    return result.rowCount === 1;
  }
}

export function createMemoryAdminTotpStore() { return new MemoryAdminTotpStore(); }

export const adminTotpStore = pool
  ? new PostgresAdminTotpStore(pool)
  : new MemoryAdminTotpStore();
