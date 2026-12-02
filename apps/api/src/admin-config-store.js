import { pool } from "./db.js";
import { createStakingConfig } from "./staking-engine.js";

const SETTINGS_KEY = "staking";

function normalizeConfig(value) {
  if (!value || typeof value !== "object") throw new Error("Invalid persisted staking configuration");
  const config = createStakingConfig({
    enabled: value.enabled,
    rewardRateBps: value.rewardRateBps,
    lockSeconds: value.lockSeconds
  });
  if (config.rewardRateBps > 10_000) {
    throw new Error("The technical safety ceiling is 10000 basis points (100% annualized)");
  }
  if (config.lockSeconds > 31_536_000) {
    throw new Error("The technical lock ceiling is one year");
  }
  return config;
}

function validatePatch(current, patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
    throw new Error("A settings object is required");
  }
  const allowed = new Set(["enabled", "rewardRateBps", "lockSeconds"]);
  for (const key of Object.keys(patch)) {
    if (!allowed.has(key)) throw new Error(`Unsupported staking setting: ${key}`);
  }
  const next = normalizeConfig({ ...current, ...patch });
  if (next.rewardRateBps > 10_000) {
    throw new Error("The technical safety ceiling is 10000 basis points (100% annualized)");
  }
  if (next.lockSeconds > 31_536_000) {
    throw new Error("The technical lock ceiling is one year");
  }
  return next;
}

class MemoryAdminConfigStore {
  #config = null;
  #audit = [];
  async initialize(defaultConfig) {
    if (!this.#config) this.#config = normalizeConfig(defaultConfig);
    return this.#config;
  }
  async getStakingConfig() { return this.#config; }
  async updateStakingConfig(actorWallet, patch) {
    const before = this.#config;
    const after = validatePatch(before, patch);
    this.#config = after;
    this.#audit.push({
      actorWallet: actorWallet.toLowerCase(),
      setting: SETTINGS_KEY,
      before,
      after,
      createdAt: new Date().toISOString()
    });
    return { before, after };
  }
  async getRecentAudit(limit = 25) { return this.#audit.slice(-limit).reverse(); }
}

class PostgresAdminConfigStore {
  constructor(pool) { this.pool = pool; }
  async initialize(defaultConfig) {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS game_settings (
        setting_key VARCHAR(80) PRIMARY KEY,
        value JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_by VARCHAR(42)
      )
    `);
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS admin_audit_log (
        id BIGSERIAL PRIMARY KEY,
        actor_wallet VARCHAR(42) NOT NULL,
        action VARCHAR(100) NOT NULL,
        before_state JSONB NOT NULL,
        after_state JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await this.pool.query(
      "INSERT INTO game_settings (setting_key, value) VALUES ($1, $2::jsonb) ON CONFLICT (setting_key) DO NOTHING",
      [SETTINGS_KEY, JSON.stringify(defaultConfig)]
    );
    const result = await this.pool.query(
      "SELECT value FROM game_settings WHERE setting_key = $1",
      [SETTINGS_KEY]
    );
    return normalizeConfig(result.rows[0].value);
  }
  async getStakingConfig() {
    const result = await this.pool.query(
      "SELECT value FROM game_settings WHERE setting_key = $1",
      [SETTINGS_KEY]
    );
    if (!result.rowCount) throw new Error("Staking settings are not initialized");
    return normalizeConfig(result.rows[0].value);
  }
  async updateStakingConfig(actorWallet, patch) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query(
        "SELECT value FROM game_settings WHERE setting_key = $1 FOR UPDATE",
        [SETTINGS_KEY]
      );
      if (!result.rowCount) throw new Error("Staking settings are not initialized");
      const before = normalizeConfig(result.rows[0].value);
      const after = validatePatch(before, patch);
      await client.query(
        "UPDATE game_settings SET value = $2::jsonb, updated_at = NOW(), updated_by = $3 WHERE setting_key = $1",
        [SETTINGS_KEY, JSON.stringify(after), actorWallet.toLowerCase()]
      );
      await client.query(
        "INSERT INTO admin_audit_log (actor_wallet, action, before_state, after_state) VALUES ($1, $2, $3::jsonb, $4::jsonb)",
        [actorWallet.toLowerCase(), "staking.settings.updated", JSON.stringify(before), JSON.stringify(after)]
      );
      await client.query("COMMIT");
      return { before, after };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  async getRecentAudit(limit = 25) {
    const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)));
    const result = await this.pool.query(
      "SELECT actor_wallet AS \"actorWallet\", action, before_state AS \"before\", after_state AS \"after\", created_at AS \"createdAt\" FROM admin_audit_log ORDER BY id DESC LIMIT $1",
      [safeLimit]
    );
    return result.rows;
  }
}

export function createMemoryAdminConfigStore() { return new MemoryAdminConfigStore(); }

export const adminConfigStore = pool
  ? new PostgresAdminConfigStore(pool)
  : new MemoryAdminConfigStore();
