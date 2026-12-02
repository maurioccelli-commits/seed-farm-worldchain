import test from "node:test";
import assert from "node:assert/strict";
import { createAuthStore } from "./auth-store.js";

test("nonce is random, single-use, and expires", async () => {
  let now = 1_000;
  const store = createAuthStore({ now: () => now });
  const nonce = await store.issueNonce(500);
  assert.equal(typeof nonce, "string");
  assert.equal(await store.consumeNonce(nonce), true);
  assert.equal(await store.consumeNonce(nonce), false);

  const expired = await store.issueNonce(100);
  now += 101;
  assert.equal(await store.consumeNonce(expired), false);
});

test("sessions store wallet identity, expire, and can be revoked", async () => {
  let now = 2_000;
  const store = createAuthStore({ now: () => now });
  const token = await store.createSession("0xAbCd", 500);
  assert.equal((await store.getSession(token)).walletAddress, "0xabcd");
  await store.deleteSession(token);
  assert.equal(await store.getSession(token), null);

  const expiring = await store.createSession("0x1234", 100);
  now += 101;
  assert.equal(await store.getSession(expiring), null);
});
