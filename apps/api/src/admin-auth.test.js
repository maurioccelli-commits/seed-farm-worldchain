import test from "node:test";
import assert from "node:assert/strict";
import { isAdminWallet } from "./admin-auth.js";

const owner = "0x1234567890abcdef1234567890abcdef12345678";

test("recognizes the configured admin wallet case-insensitively", () => {
  assert.equal(isAdminWallet(owner, owner.toUpperCase().replace("0X", "0x")), true);
});

test("does not grant admin access when no wallet is configured", () => {
  assert.equal(isAdminWallet(owner, undefined), false);
  assert.equal(isAdminWallet(owner, ""), false);
});

test("rejects a different wallet and malformed addresses", () => {
  assert.equal(isAdminWallet("0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", owner), false);
  assert.equal(isAdminWallet("demo-player", owner), false);
  assert.equal(isAdminWallet("0x1234", owner), false);
  assert.equal(isAdminWallet(owner, "not-an-address"), false);
});
