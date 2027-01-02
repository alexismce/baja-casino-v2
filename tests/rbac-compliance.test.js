import test from "node:test";
import assert from "node:assert/strict";
import {
  ASSIGNABLE_ROLES,
  ROLE_PERMISSIONS,
  adminMfaSatisfied,
} from "../apps/web-gateway/lib/rbac.js";

test("segregated compliance and finance roles are assignable", () => {
  for (const role of ["compliance", "finance", "fraud", "support"]) {
    assert.ok(ASSIGNABLE_ROLES.includes(role), role);
    assert.ok(ROLE_PERMISSIONS[role], role);
  }
});

test("compliance and finance powers remain segregated", () => {
  assert.equal(ROLE_PERMISSIONS.compliance["compliance:review"], true);
  assert.equal(ROLE_PERMISSIONS.compliance["finance:approve"], false);
  assert.equal(ROLE_PERMISSIONS.finance["finance:approve"], true);
  assert.equal(ROLE_PERMISSIONS.finance["compliance:review"], false);
  assert.equal(ROLE_PERMISSIONS.fraud["fraud:manage"], true);
});

test("production requires verified admin MFA while development remains compatible", () => {
  assert.equal(
    adminMfaSatisfied({ twoFactorEnabled: true }, { NODE_ENV: "production" }),
    true,
  );
  assert.equal(
    adminMfaSatisfied({ twoFactorEnabled: false }, { NODE_ENV: "production" }),
    false,
  );
  assert.equal(adminMfaSatisfied({}, { NODE_ENV: "production" }), false);
  assert.equal(adminMfaSatisfied({}, { NODE_ENV: "development" }), true);
});
