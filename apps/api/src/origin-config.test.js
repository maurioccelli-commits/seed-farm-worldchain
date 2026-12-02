import test from "node:test";
import assert from "node:assert/strict";
import { resolveAppOrigin } from "./origin-config.js";

test("normalizes a valid application origin", () => {
  assert.equal(resolveAppOrigin("https://farm.example/"), "https://farm.example");
  assert.equal(resolveAppOrigin("http://localhost:5173", { production: false }), "http://localhost:5173");
});

test("requires HTTPS in production", () => {
  assert.throws(() => resolveAppOrigin("http://farm.example", { production: true }), /HTTPS/);
  assert.equal(resolveAppOrigin("https://farm.example", { production: true }), "https://farm.example");
});

test("rejects APP_ORIGIN values containing paths, credentials, queries or fragments", () => {
  for (const value of [
    "not-a-url",
    "https://user:pass@farm.example",
    "https://farm.example/app",
    "https://farm.example?mode=mini",
    "https://farm.example#section"
  ]) assert.throws(() => resolveAppOrigin(value));
});

test("allows an unset origin only outside production startup policy", () => {
  assert.equal(resolveAppOrigin(""), "");
});
