import { pool } from "./db.js";

class MemoryAdminTotpStore {
  #steps = new Map();
  async initialize() {}
  async consumeStep(walletAddress, step) {
    const key = walletAddress.toLowerCase();
    const previous = this.#steps.get(key) ?? -1;
    if (step <= previous) return false;
    this.#steps.set(key, step);
    return true;
  }
}

class PostgresAdminTotpStore {
  constructor(pool) { this.pool = pool; }
  async initialize() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS admin_totp_state (
        wallet_address VARCHAR(42) PRIMARY KEY,
        last_step BIGINT NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
  }
  async consumeStep(walletAddress, step) {
    const result = await this.pool.query(`
      INSERT INTO admin_totp_state (wallet_address, last_step)
      VALUES ($1, $2)
      ON CONFLICT (wallet_address) DO UPDATE
      SET last_step = EXCLUDED.last_step, updated_at = NOW()
      WHERE admin_totp_state.last_step < EXCLUDED.last_step
      RETURNING wallet_address
    `, [walletAddress.toLowerCase(), step]);
    return result.rowCount === 1;
  }
}

export const adminTotpStore = pool
  ? new PostgresAdminTotpStore(pool)
  : new MemoryAdminTotpStore();
