import { createHash, randomBytes } from "node:crypto";
import { pool } from "./db.js";

const hashToken = value => createHash("sha256").update(value).digest("hex");
const makeToken = () => randomBytes(32).toString("hex");
const normalizeWalletAddress = value => {
  if (typeof value !== "string" || !/^0x[a-fA-F0-9]{40}$/.test(value)) throw new Error("Invalid wallet address");
  return value.toLowerCase();
};

class MemoryAuthStore {
  mode = "memory-development-only";
  #nonces = new Map();
  #sessions = new Map();
  constructor(now = () => Date.now()) { this.now = now; }
  async initialize() {}
  async issueNonce(ttlMs = 5 * 60 * 1000) {
    if (!Number.isFinite(ttlMs) || ttlMs <= 0 || ttlMs > 10 * 60 * 1000) throw new Error("Invalid nonce lifetime");
    const nonce = makeToken();
    this.#nonces.set(hashToken(nonce), this.now() + ttlMs);
    return nonce;
  }
  async consumeNonce(nonce) {
    const key = hashToken(nonce);
    const expiresAt = this.#nonces.get(key);
    this.#nonces.delete(key);
    return Number.isFinite(expiresAt) && expiresAt > this.now();
  }
  async createSession(walletAddress, ttlMs = 7 * 24 * 60 * 60 * 1000) {
    const normalizedAddress = normalizeWalletAddress(walletAddress);
    for (const [key, session] of this.#sessions) {
      if (session.expiresAt <= this.now()) this.#sessions.delete(key);
    }
    if (!Number.isFinite(ttlMs) || ttlMs <= 0 || ttlMs > 30 * 24 * 60 * 60 * 1000) throw new Error("Invalid session lifetime");
    const token = makeToken();
    this.#sessions.set(hashToken(token), {
      walletAddress: normalizedAddress,
      expiresAt: this.now() + ttlMs
    });
    return token;
  }
  async getSession(token) {
    const key = hashToken(token);
    const session = this.#sessions.get(key);
    if (!session || session.expiresAt <= this.now()) {
      this.#sessions.delete(key);
      return null;
    }
    return { walletAddress: session.walletAddress, expiresAt: session.expiresAt };
  }
  async deleteSession(token) { this.#sessions.delete(hashToken(token)); }
}

class PostgresAuthStore {
  mode = "postgresql";
  constructor(pool) { this.pool = pool; }
  async initialize() {
    await this.pool.query(`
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
    `);
  }
  async issueNonce(ttlMs = 5 * 60 * 1000) {
    const nonce = makeToken();
    await this.pool.query(
      "INSERT INTO auth_nonces (nonce_hash, expires_at) VALUES ($1, NOW() + ($2 * INTERVAL '1 millisecond'))",
      [hashToken(nonce), ttlMs]
    );
    await this.pool.query("DELETE FROM auth_nonces WHERE expires_at <= NOW()");
    return nonce;
  }
  async consumeNonce(nonce) {
    const result = await this.pool.query(
      "DELETE FROM auth_nonces WHERE nonce_hash = $1 AND expires_at > NOW() RETURNING nonce_hash",
      [hashToken(nonce)]
    );
    return result.rowCount === 1;
  }
  async createSession(walletAddress, ttlMs = 7 * 24 * 60 * 60 * 1000) {
    const normalizedAddress = normalizeWalletAddress(walletAddress);
    await this.pool.query("DELETE FROM auth_sessions WHERE expires_at <= NOW()");
    if (!Number.isFinite(ttlMs) || ttlMs <= 0 || ttlMs > 30 * 24 * 60 * 60 * 1000) throw new Error("Invalid session lifetime");
    const token = makeToken();
    await this.pool.query(
      "INSERT INTO auth_sessions (session_hash, wallet_address, expires_at) VALUES ($1, $2, NOW() + ($3 * INTERVAL '1 millisecond'))",
      [hashToken(token), normalizedAddress, ttlMs]
    );
    return token;
  }
  async getSession(token) {
    const result = await this.pool.query(
      "SELECT wallet_address, expires_at FROM auth_sessions WHERE session_hash = $1 AND expires_at > NOW()",
      [hashToken(token)]
    );
    if (!result.rows[0]) return null;
    return { walletAddress: result.rows[0].wallet_address, expiresAt: result.rows[0].expires_at };
  }
  async deleteSession(token) {
    await this.pool.query("DELETE FROM auth_sessions WHERE session_hash = $1", [hashToken(token)]);
  }
}

export function createAuthStore({ pool = null, now = () => Date.now() } = {}) {
  return pool ? new PostgresAuthStore(pool) : new MemoryAuthStore(now);
}

export const authStore = createAuthStore({ pool });
