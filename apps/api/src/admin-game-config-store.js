import { pool } from "./db.js";
import { DEFAULT_GAME_CONFIG } from "./farm-engine.js";

const KEY = "farm-game";
const IDS = DEFAULT_GAME_CONFIG.crops.map(c => c.id);
const ACTIONS = ["water", "weed", "pesticide"];

function validate(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || !Array.isArray(value.crops) || value.crops.length !== IDS.length) throw new Error("Configuración de cultivos inválida");
  const crops = value.crops.map(c => {
    if (!c || !IDS.includes(c.id) || typeof c.enabled !== "boolean") throw new Error("Cultivo inválido");
    if (typeof c.name !== "string" || c.name.trim().length < 2 || c.name.trim().length > 32) throw new Error("El nombre debe tener entre 2 y 32 caracteres");
    for (const key of ["seedCost", "growSeconds", "fruitReward"]) {
      if (!Number.isSafeInteger(c[key]) || c[key] < (key === "growSeconds" ? 60 : 0) || c[key] > 1000000) throw new Error("Valor de cultivo fuera de límites: " + key);
    }
    return { id:c.id, name:c.name.trim(), seedCost:c.seedCost, growSeconds:c.growSeconds, fruitReward:c.fruitReward, enabled:c.enabled };
  });
  if (new Set(crops.map(c => c.id)).size !== IDS.length) throw new Error("Cada cultivo debe aparecer una sola vez");
  if (!value.actionCosts || typeof value.actionCosts !== "object" || Array.isArray(value.actionCosts)) throw new Error("Faltan costos de mantenimiento");
  const actionCosts = {};
  for (const action of ACTIONS) {
    const n = value.actionCosts[action];
    if (!Number.isSafeInteger(n) || n < 0 || n > 1000000) throw new Error("Costo inválido: " + action);
    actionCosts[action] = n;
  }
  return { crops, actionCosts };
}

class MemoryStore {
  config = null;
  audit = [];
  async initialize(defaults) { if (!this.config) this.config = validate(defaults); return this.config; }
  async getConfig() { return structuredClone(this.config); }
  async updateConfig(actor, value) {
    const before = this.config, after = validate(value);
    this.config = after;
    this.audit.push({ actorWallet:actor.toLowerCase(), action:"farm.game-config.updated", before, after, createdAt:new Date().toISOString() });
    return { before, after };
  }
  async getRecentAudit(limit=25) { return this.audit.slice(-limit).reverse(); }
}

class PgStore {
  constructor(db) { this.db = db; }
  async initialize(defaults) {
    await this.db.query("CREATE TABLE IF NOT EXISTS game_settings (setting_key VARCHAR(80) PRIMARY KEY, value JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_by VARCHAR(42))");
    await this.db.query("CREATE TABLE IF NOT EXISTS admin_audit_log (id BIGSERIAL PRIMARY KEY, actor_wallet VARCHAR(42) NOT NULL, action VARCHAR(100) NOT NULL, before_state JSONB NOT NULL, after_state JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())");
    await this.db.query("INSERT INTO game_settings (setting_key,value) VALUES ($1,$2::jsonb) ON CONFLICT (setting_key) DO NOTHING", [KEY,JSON.stringify(defaults)]);
    const r = await this.db.query("SELECT value FROM game_settings WHERE setting_key=$1",[KEY]);
    return validate(r.rows[0].value);
  }
  async getConfig() {
    const r = await this.db.query("SELECT value FROM game_settings WHERE setting_key=$1",[KEY]);
    if (!r.rowCount) throw new Error("Game configuration is not initialized");
    return validate(r.rows[0].value);
  }
  async updateConfig(actor,value) {
    const after=validate(value), client=await this.db.connect();
    try {
      await client.query("BEGIN");
      const r=await client.query("SELECT value FROM game_settings WHERE setting_key=$1 FOR UPDATE",[KEY]);
      if (!r.rowCount) throw new Error("Game configuration is not initialized");
      const before=validate(r.rows[0].value);
      await client.query("UPDATE game_settings SET value=$2::jsonb,updated_at=NOW(),updated_by=$3 WHERE setting_key=$1",[KEY,JSON.stringify(after),actor.toLowerCase()]);
      await client.query("INSERT INTO admin_audit_log (actor_wallet,action,before_state,after_state) VALUES ($1,$2,$3::jsonb,$4::jsonb)",[actor.toLowerCase(),"farm.game-config.updated",JSON.stringify(before),JSON.stringify(after)]);
      await client.query("COMMIT");
      return {before,after};
    } catch(e) { await client.query("ROLLBACK"); throw e; } finally { client.release(); }
  }
  async getRecentAudit(limit=25) {
    const n=Math.min(100,Math.max(1,Math.floor(limit)));
    const r=await this.db.query('SELECT actor_wallet AS "actorWallet",action,before_state AS "before",after_state AS "after",created_at AS "createdAt" FROM admin_audit_log WHERE action=$2 ORDER BY id DESC LIMIT $1',[n,"farm.game-config.updated"]);
    return r.rows;
  }
}
export function createMemoryGameConfigStore() { return new MemoryStore(); }
export const adminGameConfigStore = pool ? new PgStore(pool) : new MemoryStore();
