import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_GAME_CONFIG } from "./farm-engine.js";
import { createMemoryGameConfigStore } from "./admin-game-config-store.js";

const admin = "0x1234567890abcdef1234567890abcdef12345678";

test("initializes default farm rules and records audited changes", async () => {
  const store = createMemoryGameConfigStore();
  const defaults = await store.initialize(DEFAULT_GAME_CONFIG);
  assert.equal(defaults.crops.length, 3);
  const changed = structuredClone(defaults);
  changed.crops[0].seedCost = 9;
  changed.actionCosts.water = 4;
  const result = await store.updateConfig(admin, changed);
  assert.equal(result.after.crops[0].seedCost, 9);
  assert.equal(result.after.actionCosts.water, 4);
  const audit = await store.getRecentAudit();
  assert.equal(audit.length, 1);
  assert.equal(audit[0].actorWallet, admin);
  assert.equal(audit[0].before.crops[0].seedCost, defaults.crops[0].seedCost);
});

test("rejects invalid crop settings and missing crop definitions", async () => {
  const store = createMemoryGameConfigStore();
  const config = await store.initialize(DEFAULT_GAME_CONFIG);
  const invalid = structuredClone(config);
  invalid.crops[0].growSeconds = 10;
  await assert.rejects(store.updateConfig(admin, invalid));
  const duplicate = structuredClone(config);
  duplicate.crops[1].id = duplicate.crops[0].id;
  await assert.rejects(store.updateConfig(admin, duplicate));
  const badCost = structuredClone(config);
  badCost.actionCosts.pesticide = -1;
  await assert.rejects(store.updateConfig(admin, badCost));
  assert.equal((await store.getRecentAudit()).length, 0);
});
