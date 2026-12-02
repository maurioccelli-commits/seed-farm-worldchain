import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryAdminConfigStore } from "./admin-config-store.js";

const defaults = { enabled: false, rewardRateBps: 0, lockSeconds: 0 };
const admin = "0x1234567890abcdef1234567890abcdef12345678";

test("initializes safe disabled defaults and records every authorized change", async () => {
  const store = createMemoryAdminConfigStore();
  assert.deepEqual(await store.initialize(defaults), defaults);
  const result = await store.updateStakingConfig(admin, { enabled: true, rewardRateBps: 500 });
  assert.deepEqual(result.before, defaults);
  assert.deepEqual(result.after, { enabled: true, rewardRateBps: 500, lockSeconds: 0 });
  const audit = await store.getRecentAudit();
  assert.equal(audit.length, 1);
  assert.equal(audit[0].actorWallet, admin);
  assert.deepEqual(audit[0].before, defaults);
  assert.deepEqual(audit[0].after, result.after);
});

test("rejects unknown settings, invalid values, and rates above the safety ceiling", async () => {
  const store = createMemoryAdminConfigStore();
  await store.initialize(defaults);
  await assert.rejects(store.updateStakingConfig(admin, { arbitrary: true }));
  await assert.rejects(store.updateStakingConfig(admin, { rewardRateBps: -1 }));
  await assert.rejects(store.updateStakingConfig(admin, { rewardRateBps: 10_001 }));
  await assert.rejects(store.updateStakingConfig(admin, { lockSeconds: 31_536_001 }));
  assert.equal((await store.getRecentAudit()).length, 0);
});

test("refuses unsafe staking defaults at initialization", async () => {
  const store = createMemoryAdminConfigStore();
  await assert.rejects(store.initialize({ enabled: false, rewardRateBps: 10_001, lockSeconds: 0 }));
  await assert.rejects(store.initialize({ enabled: false, rewardRateBps: 0, lockSeconds: 31_536_001 }));
});
