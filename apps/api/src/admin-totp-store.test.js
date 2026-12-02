import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryAdminTotpStore } from "./admin-totp-store.js";

test("MFA grant is bound to the exact login session and expires", async () => {
  const store = createMemoryAdminTotpStore();
  await store.initialize();
  const wallet = "0x1234567890abcdef1234567890abcdef12345678";
  assert.equal(await store.consumeStepAndGrant(wallet, 100, "session-A", 1_000), true);
  assert.equal(await store.isVerified(wallet, "session-A", 2_000), true);
  assert.equal(await store.isVerified(wallet, "session-B", 2_000), false);
  assert.equal(await store.isVerified(wallet, "session-A", 301_001), false);
});

test("a TOTP time-step cannot be replayed", async () => {
  const store = createMemoryAdminTotpStore();
  await store.initialize();
  const wallet = "0x1234567890abcdef1234567890abcdef12345678";
  assert.equal(await store.consumeStepAndGrant(wallet, 100, "session-A", 1_000), true);
  assert.equal(await store.consumeStepAndGrant(wallet, 100, "session-B", 1_000), false);
  assert.equal(await store.consumeStepAndGrant(wallet, 99, "session-B", 1_000), false);
  assert.equal(await store.consumeStepAndGrant(wallet, 101, "session-B", 2_000), true);
});
