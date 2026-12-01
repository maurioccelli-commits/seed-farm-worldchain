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
