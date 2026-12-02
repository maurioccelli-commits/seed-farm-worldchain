import test from "node:test";
import assert from "node:assert/strict";
import { validateSiwePayload } from "./siwe-guard.js";

const now = Date.parse("2026-12-02T01:00:00.000Z");
const address = "0x1234567890123456789012345678901234567890";
const nonce = "a".repeat(64);
function payload(overrides = {}) {
  const values = {
    domain: "farm.example",
    uri: "https://farm.example",
    address,
    statement: "Sign in to World Chain Farm",
    version: "1",
    chainId: "480",
    nonce,
    issuedAt: "2026-12-02T00:59:00.000Z",
    expirationTime: "2026-12-02T01:05:00.000Z",
    notBefore: null
  };
  Object.assign(values, overrides);
  const message = `${values.domain} wants you to sign in with your Ethereum account:
${values.address}

${values.statement}

URI: ${values.uri}
Version: ${values.version}
Chain ID: ${values.chainId}
Nonce: ${values.nonce}
Issued At: ${values.issuedAt}
Expiration Time: ${values.expirationTime}${values.notBefore ? `\nNot Before: ${values.notBefore}` : ""}`;
  return { address: values.address, message, signature: "0x" + "1".repeat(130) };
}

test("accepts a correctly scoped World Chain SIWE payload", () => {
  const input = payload();
  const parsed = validateSiwePayload(input, nonce, "https://farm.example", now);
  assert.equal(parsed.chain_id, "480");
  assert.equal(parsed.domain, "farm.example");
});

for (const [name, overrides, expectedNonce] of [
  ["wrong domain", { domain: "attacker.example" }, nonce],
  ["wrong URI", { uri: "https://attacker.example" }, nonce],
  ["wrong chain", { chainId: "1" }, nonce],
  ["wrong nonce", { nonce: "b".repeat(64) }, nonce],
  ["wrong statement", { statement: "Sign in somewhere else" }, nonce],
  ["expired message", { expirationTime: "2026-12-02T00:59:59.000Z" }, nonce],
  ["stale issued-at", { issuedAt: "2026-12-02T00:40:00.000Z" }, nonce],
  ["future issued-at", { issuedAt: "2026-12-02T01:02:00.000Z" }, nonce]
]) {
  test(`rejects SIWE with ${name}`, () => {
    assert.throws(() => validateSiwePayload(payload(overrides), expectedNonce, "https://farm.example", now));
  });
}

test("rejects malformed wallet addresses and non-alphanumeric nonces", () => {
  assert.throws(() => validateSiwePayload(payload({ address: "0x1234" }), nonce, "https://farm.example", now));
  assert.throws(() => validateSiwePayload(payload(), "bad-nonce", "https://farm.example", now));
});

test("accepts a SIWE message whose not-before time has passed", () => {
  assert.doesNotThrow(() => validateSiwePayload(
    payload({ notBefore: "2026-12-02T00:59:30.000Z" }), nonce, "https://farm.example", now
  ));
});

test("rejects a SIWE message whose not-before time is in the future", () => {
  assert.throws(() => validateSiwePayload(
    payload({ notBefore: "2026-12-02T01:01:00.000Z" }), nonce, "https://farm.example", now
  ));
});

test("rejects a malformed SIWE not-before time", () => {
  assert.throws(() => validateSiwePayload(
    payload({ notBefore: "not-a-date" }), nonce, "https://farm.example", now
  ));
});
