import test from "node:test";
import assert from "node:assert/strict";
import {
  complianceIsEligible,
  createComplianceGate,
} from "../apps/web-gateway/lib/complianceGate.js";

function approvedSnapshot(overrides = {}) {
  return {
    ageStatus: "verified",
    kycStatus: "verified",
    sanctionsStatus: "clear",
    jurisdictionStatus: "allowed",
    riskStatus: "low",
    ...overrides,
  };
}

function responseRecorder() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test("compliance eligibility requires approved age, KYC, sanctions, jurisdiction and risk", () => {
  const strict = {
    requireKyc: true,
    requireSanctionsClear: true,
    requireJurisdiction: true,
  };
  assert.equal(complianceIsEligible(approvedSnapshot(), strict), true);
  assert.equal(
    complianceIsEligible(
      approvedSnapshot({ ageStatus: "self_declared" }),
      strict,
    ),
    true,
  );
  assert.equal(
    complianceIsEligible(approvedSnapshot({ kycStatus: "pending" }), strict),
    false,
  );
  assert.equal(
    complianceIsEligible(
      approvedSnapshot({ sanctionsStatus: "review" }),
      strict,
    ),
    false,
  );
  assert.equal(
    complianceIsEligible(
      approvedSnapshot({ jurisdictionStatus: "needs_review" }),
      strict,
    ),
    false,
  );
  assert.equal(
    complianceIsEligible(approvedSnapshot({ riskStatus: "blocked" }), strict),
    false,
  );
});

test("compliance gate fails closed when PostgreSQL is unavailable", async () => {
  const gate = createComplianceGate({
    pgPool: {
      query: async () => {
        throw new Error("db offline");
      },
    },
    requirements: { requireKyc: true },
  });
  const res = responseRecorder();
  let nextCalled = false;
  await gate({ user: { id: "player-1" } }, res, () => {
    nextCalled = true;
  });
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.error, "COMPLIANCE_UNAVAILABLE");
  assert.equal(nextCalled, false);
});

test("compliance gate attaches the latest database snapshot", async () => {
  const gate = createComplianceGate({
    pgPool: {
      query: async () => ({
        rows: [
          {
            age_status: "verified",
            kyc_status: "verified",
            sanctions_status: "clear",
            jurisdiction_status: "allowed",
            risk_status: "low",
          },
        ],
      }),
    },
    requirements: {
      requireKyc: true,
      requireSanctionsClear: true,
      requireJurisdiction: true,
    },
  });
  const req = { user: { id: "player-1" } };
  const res = responseRecorder();
  let nextCalled = false;
  await gate(req, res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
  assert.equal(req.compliance.kycStatus, "verified");
  assert.equal(req.compliance.jurisdictionStatus, "allowed");
});
