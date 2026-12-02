import test from "node:test";
import assert from "node:assert/strict";
import { farmRepository } from "./farm-repository.js";

test("development repository persists a farm between requests", async () => {
  assert.equal(farmRepository.mode, "memory-development-only");
  const ownerId = "repository-test-player";
  const initial = await farmRepository.getFarm(ownerId);
  assert.equal(initial.balances.SEED, 100);
  assert.equal(initial.balances.GC, 100);

  const planted = await farmRepository.applyAction(ownerId, "plant", 1, Date.now(), "tomato");
  assert.equal(planted.balances.SEED, 95);
  assert.equal(planted.plots[0].cropId, "tomato");

  const reloaded = await farmRepository.getFarm(ownerId);
  assert.equal(reloaded.balances.SEED, 95);
  assert.equal(reloaded.plots[0].cropId, "tomato");
});

test("repository rejects invalid plot actions without changing balances", async () => {
  const ownerId = "repository-invalid-test";
  const initial = await farmRepository.getFarm(ownerId);
  await assert.rejects(
    farmRepository.applyAction(ownerId, "harvest", 1, Date.now(), "tomato"),
    /Plot is empty/
  );
  const after = await farmRepository.getFarm(ownerId);
  assert.deepEqual(after.balances, initial.balances);
});

import { createStakingConfig } from "./staking-engine.js";

test("development repository persists staking principal and claimed rewards", async () => {
  const ownerId = "repository-staking-player";
  const config = createStakingConfig({ enabled: true, rewardRateBps: 1000, lockSeconds: 0 });
  const start = Date.UTC(2026, 0, 1);
  const staked = await farmRepository.applyStakingAction(ownerId, "stake", 20, start, config);
  assert.equal(staked.principal, 20);
  assert.equal(staked.balances.SEED, 80);

  const claim = await farmRepository.applyStakingAction(
    ownerId, "claim", undefined, start + 365 * 24 * 60 * 60 * 1000, config
  );
  assert.equal(claim.balances.GC, 102);
  assert.equal(claim.principal, 20);

  const reloaded = await farmRepository.getFarm(ownerId);
  assert.equal(reloaded.balances.SEED, 80);
  assert.equal(reloaded.balances.GC, 102);
  assert.equal(reloaded.staking.principal, 20);
});


test("development repository persists inventory and market sales", async () => {
  const ownerId = "repository-market-player";
  const start = 1_000_000;
  await farmRepository.applyAction(ownerId, "plant", 1, start, "tomato");
  const harvested = await farmRepository.applyAction(ownerId, "harvest", 1, start + 3_600_000, "tomato");
  assert.equal(harvested.balances.FRUIT, 0);
  assert.equal(harvested.inventory[0].quantity, 1);
  assert.equal(harvested.transactions.at(-1).type, "harvest");
  const sale = await farmRepository.sellInventory(ownerId, "tomato", 1);
  assert.equal(sale.balances.FRUIT, 8);
  assert.equal(sale.inventory.length, 0);
  assert.equal(sale.transactions.at(-1).type, "sale");
  const reloaded = await farmRepository.getFarm(ownerId);
  assert.equal(reloaded.balances.FRUIT, 8);
  assert.equal(reloaded.inventory.length, 0);
});
