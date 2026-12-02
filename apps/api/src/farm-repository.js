import { pool } from "./db.js";
import { createFarm, applyFarmAction, snapshotFarm, sellInventory } from "./farm-engine.js";
import { applyStakingAction } from "./staking-engine.js";

class MemoryFarmRepository {
  mode = "memory-development-only";
  #farms = new Map();

  async initialize() {}
  async ping() {}
  async getFarm(ownerId) {
    if (!this.#farms.has(ownerId)) this.#farms.set(ownerId, createFarm(ownerId));
    return snapshotFarm(structuredClone(this.#farms.get(ownerId)));
  }
  async applyAction(ownerId, action, plotId, now, cropId, gameConfig) {
    if (!this.#farms.has(ownerId)) this.#farms.set(ownerId, createFarm(ownerId));
    const farm = structuredClone(this.#farms.get(ownerId));
    const updated = applyFarmAction(farm, action, plotId, now, cropId, gameConfig);
    this.#farms.set(ownerId, farm);
    return updated;
  }

  async sellInventory(ownerId, cropId, quantity, now) {
    if (!this.#farms.has(ownerId)) this.#farms.set(ownerId, createFarm(ownerId));
    const farm = structuredClone(this.#farms.get(ownerId));
    const result = sellInventory(farm, cropId, quantity, now);
    this.#farms.set(ownerId, farm);
    return result;
  }

  async applyStakingAction(ownerId, action, amount, now, config) {
    if (!this.#farms.has(ownerId)) this.#farms.set(ownerId, createFarm(ownerId));
    const farm = structuredClone(this.#farms.get(ownerId));
    const updated = applyStakingAction(farm, action, amount, now, config);
    this.#farms.set(ownerId, farm);
    return updated;
  }
}

class PostgresFarmRepository {
  mode = "postgresql";
  constructor(pool) { this.pool = pool; }
  createNewFarm(ownerId) {
    // Production accounts must never receive the development/demo balances.
    return createFarm(ownerId, { SEED: 0, GC: 0, FRUIT: 0 });
  }

  async initialize() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS farms (
        owner_id VARCHAR(64) PRIMARY KEY,
        state JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
  }

  async ping() { await this.pool.query("SELECT 1"); }

  async getFarm(ownerId) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        "INSERT INTO farms (owner_id, state) VALUES ($1, $2::jsonb) ON CONFLICT (owner_id) DO NOTHING",
        [ownerId, JSON.stringify(this.createNewFarm(ownerId))]
      );
      const result = await client.query("SELECT state FROM farms WHERE owner_id = $1", [ownerId]);
      await client.query("COMMIT");
      return snapshotFarm(result.rows[0].state);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally { client.release(); }
  }

  async sellInventory(ownerId, cropId, quantity, now) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("INSERT INTO farms (owner_id, state) VALUES ($1, $2::jsonb) ON CONFLICT (owner_id) DO NOTHING", [ownerId, JSON.stringify(this.createNewFarm(ownerId))]);
      const result = await client.query("SELECT state FROM farms WHERE owner_id = $1 FOR UPDATE", [ownerId]);
      const farm = result.rows[0].state;
      const sale = sellInventory(farm, cropId, quantity, now);
      await client.query("UPDATE farms SET state = $2::jsonb, updated_at = NOW() WHERE owner_id = $1", [ownerId, JSON.stringify(farm)]);
      await client.query("COMMIT");
      return sale;
    } catch (error) { await client.query("ROLLBACK"); throw error; }
    finally { client.release(); }
  }

  async applyStakingAction(ownerId, action, amount, now, config) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        "INSERT INTO farms (owner_id, state) VALUES ($1, $2::jsonb) ON CONFLICT (owner_id) DO NOTHING",
        [ownerId, JSON.stringify(this.createNewFarm(ownerId))]
      );
      const result = await client.query("SELECT state FROM farms WHERE owner_id = $1 FOR UPDATE", [ownerId]);
      const farm = result.rows[0].state;
      const updated = applyStakingAction(farm, action, amount, now, config);
      await client.query(
        "UPDATE farms SET state = $2::jsonb, updated_at = NOW() WHERE owner_id = $1",
        [ownerId, JSON.stringify(farm)]
      );
      await client.query("COMMIT");
      return updated;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally { client.release(); }
  }

  async applyAction(ownerId, action, plotId, now, cropId, gameConfig) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        "INSERT INTO farms (owner_id, state) VALUES ($1, $2::jsonb) ON CONFLICT (owner_id) DO NOTHING",
        [ownerId, JSON.stringify(this.createNewFarm(ownerId))]
      );
      const result = await client.query("SELECT state FROM farms WHERE owner_id = $1 FOR UPDATE", [ownerId]);
      const farm = result.rows[0].state;
      const updated = applyFarmAction(farm, action, plotId, now, cropId, gameConfig);
      await client.query(
        "UPDATE farms SET state = $2::jsonb, updated_at = NOW() WHERE owner_id = $1",
        [ownerId, JSON.stringify(farm)]
      );
      await client.query("COMMIT");
      return updated;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally { client.release(); }
  }
}

function createRepository() {
  if (process.env.DATABASE_URL) {
    return new PostgresFarmRepository(pool);
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("DATABASE_URL is required in production; refusing volatile in-memory storage");
  }
  return new MemoryFarmRepository();
}

export const farmRepository = createRepository();
