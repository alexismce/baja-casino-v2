import test from "node:test";
import assert from "node:assert/strict";
import {
  assertProductionConfig,
  validateProductionConfig,
} from "../apps/web-gateway/lib/productionConfig.js";

function productionEnv(overrides = {}) {
  return {
    NODE_ENV: "production",
    REDIS_URL: "redis://example.invalid:6379",
    DATABASE_URL: "postgresql://example.invalid/baja",
    ENGINE_URL: "https://engine.example.invalid",
    INTERNAL_ENGINE_SECRET: "a".repeat(32),
    PUBLIC_ORIGIN: "https://baja-casino.com",
    REAL_MONEY_MODE: "disabled",
    ENABLE_REAL_MONEY_RAILS: "false",
    ...overrides,
  };
}

test("production config accepts complete VC-only configuration", () => {
  assert.deepEqual(validateProductionConfig(productionEnv()), []);
  assert.doesNotThrow(() => assertProductionConfig(productionEnv()));
});

test("production config rejects missing external dependencies", () => {
  const errors = validateProductionConfig(
    productionEnv({
      REDIS_URL: "",
      DATABASE_URL: "",
      ENGINE_URL: "",
      INTERNAL_ENGINE_SECRET: "short",
      PUBLIC_ORIGIN: "",
    }),
  );
  for (const code of [
    "MISSING_REDIS_URL",
    "MISSING_DATABASE_URL",
    "MISSING_ENGINE_URL",
    "MISSING_PUBLIC_ORIGIN",
    "INTERNAL_ENGINE_SECRET_TOO_SHORT",
  ]) {
    assert.ok(errors.includes(code), code);
  }
});

test("production config cannot enable unimplemented real-money rails", () => {
  const errors = validateProductionConfig(
    productionEnv({
      ENABLE_REAL_MONEY_RAILS: "true",
      REAL_MONEY_MODE: "production",
    }),
  );
  assert.ok(errors.includes("REAL_MONEY_RAILS_NOT_IMPLEMENTED"));
  assert.ok(errors.includes("INVALID_REAL_MONEY_MODE"));
});

test("development retains local fallbacks", () => {
  assert.deepEqual(validateProductionConfig({ NODE_ENV: "development" }), []);
});
