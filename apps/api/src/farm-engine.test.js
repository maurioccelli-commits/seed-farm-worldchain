import test from "node:test";
import assert from "node:assert/strict";
import { applyFarmAction, createFarm, snapshotFarm } from "./farm-engine.js";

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
  assert.equal(farm.balances.FRUIT, 8);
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
