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
  const token = await store.createSession("0xAbCd000000000000000000000000000000000000", 500);
  assert.equal((await store.getSession(token)).walletAddress, "0xabcd000000000000000000000000000000000000");
  await store.deleteSession(token);
  assert.equal(await store.getSession(token), null);

  const expiring = await store.createSession("0x1234000000000000000000000000000000000000", 100);
  now += 101;
  assert.equal(await store.getSession(expiring), null);
});


test("sessions reject malformed wallet addresses and unsafe lifetimes", async () => {
  const store = createAuthStore();
  await assert.rejects(store.createSession("0x1234"), /Invalid wallet address/);
  const address = "0x" + "1".repeat(40);
  await assert.rejects(store.createSession(address, 0), /Invalid session lifetime/);
  await assert.rejects(store.createSession(address, 31 * 24 * 60 * 60 * 1000), /Invalid session lifetime/);
});

test("nonce lifetime must be positive and bounded", async () => {
  const store = createAuthStore();
  await assert.rejects(store.issueNonce(0), /Invalid nonce lifetime/);
  await assert.rejects(store.issueNonce(-1), /Invalid nonce lifetime/);
  await assert.rejects(store.issueNonce(11 * 60 * 1000), /Invalid nonce lifetime/);
});

test("PostgreSQL auth storage persists only hashes of nonce and session tokens", async () => {
  const { createHash } = await import("node:crypto");
  const calls = [];
  const fakePool = {
    async query(sql, params = []) {
      calls.push({ sql, params });
      if (sql.includes("RETURNING nonce_hash")) return { rowCount: 1, rows: [{ nonce_hash: params[0] }] };
      return { rowCount: 1, rows: [] };
    }
  };
  const store = createAuthStore({ pool: fakePool });
  const nonce = await store.issueNonce();
  const nonceHash = createHash("sha256").update(nonce).digest("hex");
  assert.ok(calls.some(call => call.sql.includes("INSERT INTO auth_nonces") && call.params[0] === nonceHash));
  assert.ok(calls.every(call => !call.params.includes(nonce)));

  const consumed = await store.consumeNonce(nonce);
  assert.equal(consumed, true);
  assert.ok(calls.some(call => call.sql.includes("DELETE FROM auth_nonces") && call.params[0] === nonceHash));

  const wallet = "0x" + "a".repeat(40);
  const session = await store.createSession(wallet);
  const sessionHash = createHash("sha256").update(session).digest("hex");
  assert.ok(calls.some(call => call.sql.includes("INSERT INTO auth_sessions") && call.params[0] === sessionHash));
  assert.ok(calls.every(call => !call.params.includes(session)));
});
