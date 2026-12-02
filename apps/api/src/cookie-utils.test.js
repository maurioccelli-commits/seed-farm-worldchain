import test from "node:test";
import assert from "node:assert/strict";
import { readCookie } from "./cookie-utils.js";

test("reads a named cookie without decoding untrusted input", () => {
  const req = { headers: { cookie: "other=value; seed_farm_nonce=abc123; seed_farm_session=xyz" } };
  assert.equal(readCookie(req, "seed_farm_nonce"), "abc123");
  assert.equal(readCookie(req, "seed_farm_session"), "xyz");
});

test("returns empty for missing, malformed, or encoded-looking cookie values", () => {
  assert.equal(readCookie({ headers: {} }, "seed_farm_session"), "");
  assert.equal(readCookie({ headers: { cookie: "seed_farm_session" } }, "seed_farm_session"), "");
  assert.equal(readCookie({ headers: { cookie: "seed_farm_session=%E0%A4%A" } }, "seed_farm_session"), "%E0%A4%A");
});
