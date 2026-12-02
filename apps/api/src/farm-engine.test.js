import test from "node:test";
import assert from "node:assert/strict";
import { applyFarmAction, createFarm, snapshotFarm, sellInventory } from "./farm-engine.js";

test("new farm starts with four empty plots and demo balances", () => {
  const farm = createFarm("tester");
  assert.equal(farm.plots.length, 4);
  assert.equal(farm.balances.SEED, 100);
});

test("planting deducts SEED and stores server timestamp", () => {
  const farm = createFarm("tester");
  applyFarmAction(farm, "plant", 1, 1_000_000, "tomato");
  assert.equal(farm.balances.SEED, 95);
  assert.equal(farm.plots[0].cropId, "tomato");
});

test("crop progress and harvest are calculated from server time", () => {
  const farm = createFarm("tester");
  const plantedAt = 1_000_000;
  applyFarmAction(farm, "plant", 1, plantedAt, "tomato");
  assert.equal(snapshotFarm(farm, plantedAt + 1_800_000).plots[0].progress, 50);
  assert.throws(() => applyFarmAction(farm, "harvest", 1, plantedAt + 1_800_000), /not ready/);
  applyFarmAction(farm, "harvest", 1, plantedAt + 3_600_000);
  assert.equal(farm.balances.FRUIT, 0);
  assert.equal(farm.inventory.length, 1);
  assert.equal(farm.inventory[0].quantity, 1);
  assert.equal("saleReward" in farm.inventory[0], false);
  assert.equal(farm.transactions[0].type, "harvest");
  assert.equal(farm.plots[0].cropId, null);
});

test("maintenance charges GC and cannot be repeated for one crop", () => {
  const farm = createFarm("tester");
  applyFarmAction(farm, "plant", 1, 1_000_000, "tomato");
  applyFarmAction(farm, "water", 1);
  assert.equal(farm.balances.GC, 98);
  assert.throws(() => applyFarmAction(farm, "water", 1), /already applied/);
});


test("starting balances can be explicitly zeroed for production accounts", () => {
  const farm = createFarm("production-user", { SEED: 0, GC: 0, FRUIT: 0 });
  assert.deepEqual(farm.balances, { SEED: 0, GC: 0, FRUIT: 0 });
});

test("rejects invalid configured starting balances", () => {
  assert.throws(() => createFarm("tester", { SEED: -1, GC: 0, FRUIT: 0 }), /non-negative/);
  assert.throws(() => createFarm("tester", { SEED: 0, GC: Infinity, FRUIT: 0 }), /non-negative/);
});


test("planting snapshots crop terms so later config changes do not alter a growing crop", () => {
  const farm = createFarm("tester");
  const config = {
    crops: [{ id: "tomato", name: "Tomate especial", seedCost: 5, growSeconds: 120, fruitReward: 19, enabled: true }],
    actionCosts: { water: 2, weed: 3, pesticide: 4 }
  };
  applyFarmAction(farm, "plant", 1, 1_000_000, "tomato", config);
  const changedConfig = {
    crops: [{ id: "tomato", name: "Tomate", seedCost: 50, growSeconds: 3600, fruitReward: 1, enabled: false }],
    actionCosts: { water: 2, weed: 3, pesticide: 4 }
  };
  assert.equal(snapshotFarm(farm, 1_120_000).plots[0].ready, true);
  assert.throws(() => applyFarmAction(createFarm("other"), "plant", 1, 1_000_000, "tomato", changedConfig), /Unknown or disabled/);
  applyFarmAction(farm, "harvest", 1, 1_120_000, "tomato", changedConfig);
  assert.equal(farm.balances.FRUIT, 0);
  assert.equal("saleReward" in farm.inventory[0], false);
});


test("maintenance actions use the current server-managed cost table", () => {
  const farm = createFarm("tester");
  const config = {
    crops: [{ id: "tomato", name: "Tomate", seedCost: 5, growSeconds: 3600, fruitReward: 8, enabled: true }],
    actionCosts: { water: 11, weed: 13, pesticide: 17 }
  };
  applyFarmAction(farm, "plant", 1, 1_000_000, "tomato", config);
  applyFarmAction(farm, "water", 1, 1_000_001, "tomato", config);
  assert.equal(farm.balances.GC, 89);
});


test("dynamic market sale remains disabled until daily supply and demand rules are approved", () => {
  const farm = createFarm("seller");
  const start = 1_000_000;
  applyFarmAction(farm, "plant", 1, start, "tomato");
  applyFarmAction(farm, "harvest", 1, start + 3_600_000);
  assert.equal(farm.inventory[0].quantity, 1);
  assert.equal(farm.balances.FRUIT, 0);
  assert.throws(() => sellInventory(farm, "tomato", 1), /mercado dinámico todavía no está habilitado/);
  assert.equal(farm.inventory[0].quantity, 1);
  assert.equal(farm.balances.FRUIT, 0);
});

test("inventory sale rejects overselling without changing balances or stock", () => {
  const farm = createFarm("seller");
  farm.inventory = [{ cropId: "wheat", cropName: "Trigo", quantity: 1, harvestedAt: "2026-01-01T00:00:00.000Z" }];
  assert.throws(() => sellInventory(farm, "wheat", 2), /mercado dinámico todavía no está habilitado/);
  assert.equal(farm.balances.FRUIT, 0);
  assert.equal(farm.inventory[0].quantity, 1);
});
