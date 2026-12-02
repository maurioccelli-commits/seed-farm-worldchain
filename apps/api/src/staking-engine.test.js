import test from "node:test";
import assert from "node:assert/strict";
import { createFarm } from "./farm-engine.js";
import { applyStakingAction, createStakingConfig, snapshotStaking } from "./staking-engine.js";

const enabledConfig = createStakingConfig({ enabled: true, rewardRateBps: 1200, lockSeconds: 0 });

test("staking is disabled unless explicitly configured", () => {
  const farm = createFarm("staking-disabled");
  assert.equal(snapshotStaking(farm).enabled, false);
  assert.throws(() => applyStakingAction(farm, "stake", 10), /not enabled/);
});

test("stake transfers Currency 1 into a position and calculates server-time rewards", () => {
  const farm = createFarm("staking-player");
  const startedAt = Date.UTC(2026, 0, 1);
  const position = applyStakingAction(farm, "stake", 50, startedAt, enabledConfig);
  assert.equal(position.principal, 50);
  assert.equal(farm.balances.SEED, 50);
  const afterYear = snapshotStaking(farm, startedAt + 365 * 24 * 60 * 60 * 1000, enabledConfig);
  assert.equal(afterYear.accruedRewards, 6);
});

test("locked principal cannot be withdrawn before the configured unlock time", () => {
  const farm = createFarm("staking-lock");
  const startedAt = Date.UTC(2026, 0, 1);
  const config = createStakingConfig({ enabled: true, rewardRateBps: 0, lockSeconds: 3600 });
  applyStakingAction(farm, "stake", 25, startedAt, config);
  assert.throws(() => applyStakingAction(farm, "unstake", undefined, startedAt + 3599_000, config), /lock period/);
  const result = applyStakingAction(farm, "unstake", undefined, startedAt + 3600_000, config);
  assert.equal(result.principal, 0);
  assert.equal(farm.balances.SEED, 100);
});

test("claim credits accrued rewards to Currency 2 without withdrawing principal", () => {
  const farm = createFarm("staking-claim");
  const startedAt = Date.UTC(2026, 0, 1);
  applyStakingAction(farm, "stake", 100, startedAt, enabledConfig);
  const result = applyStakingAction(farm, "claim", undefined, startedAt + 365 * 24 * 60 * 60 * 1000, enabledConfig);
  assert.equal(result.principal, 100);
  assert.equal(result.accruedRewards, 0);
  assert.equal(farm.balances.GC, 112);
  assert.equal(farm.balances.SEED, 0);
});

test("invalid amounts and overlapping positions are rejected", () => {
  const farm = createFarm("staking-invalid");
  assert.throws(() => applyStakingAction(farm, "stake", 0, Date.now(), enabledConfig), /Invalid staking amount/);
  applyStakingAction(farm, "stake", 10, Date.now(), enabledConfig);
  assert.throws(() => applyStakingAction(farm, "stake", 10, Date.now(), enabledConfig), /already exists/);
});

test("staking configuration rejects invalid rate and lock values", () => {
  assert.throws(() => createStakingConfig({ enabled: true, rewardRateBps: -1 }), /non-negative/);
  assert.throws(() => createStakingConfig({ enabled: true, lockSeconds: 1.5 }), /non-negative integer/);
});
