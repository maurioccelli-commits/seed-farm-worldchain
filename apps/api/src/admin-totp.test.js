import test from "node:test";
import assert from "node:assert/strict";
import { generateTotp, verifyTotp, totpStepAt } from "./admin-totp.js";

const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

test("generates RFC 6238 SHA-1 test vector", () => {
  assert.equal(generateTotp(secret, 1), "287082");
});

test("verifies a six-digit code within the configured clock window", () => {
  const now = 59_000;
  assert.equal(totpStepAt(now), 1);
  assert.equal(verifyTotp("287082", secret, now), 1);
  assert.equal(verifyTotp("287082", secret, now, 0), 1);
});

test("rejects malformed, wrong, and expired-window codes", () => {
  assert.equal(verifyTotp("12345", secret, 59_000), null);
  assert.equal(verifyTotp("abcdef", secret, 59_000), null);
  assert.equal(verifyTotp("000000", secret, 59_000), null);
});

test("rejects invalid secrets", () => {
  assert.throws(() => generateTotp("not a secret", 1));
  assert.throws(() => generateTotp("ABC", 1));
});
