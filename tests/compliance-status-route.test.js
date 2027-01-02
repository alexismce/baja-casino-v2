import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createComplianceRouter } from "../apps/web-gateway/routes/compliance.js";

async function withServer(pgPool, run) {
  const app = express();
  app.use(
    "/api",
    createComplianceRouter({
      pgPool,
      authenticate: (req, _res, next) => {
        req.user = { id: "550e8400-e29b-41d4-a716-446655440000" };
        next();
      },
    }),
  );
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
  });
  try {
    const address = server.address();
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("compliance status returns normalized statuses without personal data", async () => {
  await withServer(
    {
      query: async () => ({
        rows: [
          {
            age_status: "self_declared",
            kyc_status: "not_started",
            sanctions_status: "not_screened",
            jurisdiction_status: "needs_review",
            risk_status: "unassessed",
            terms_version: "mx-vc-2027-01-01",
            privacy_version: "mx-privacy-2027-01-01",
          },
        ],
      }),
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/compliance/status`);
      const body = await response.json();
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.equal(body.compliance.ageStatus, "self_declared");
      assert.equal(body.compliance.kycStatus, "not_started");
      assert.equal("dateOfBirth" in body.compliance, false);
      assert.equal("email" in body.compliance, false);
    },
  );
});

test("compliance status fails closed when its database lookup fails", async () => {
  await withServer(
    {
      query: async () => {
        throw new Error("database unavailable");
      },
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/compliance/status`);
      const body = await response.json();
      assert.equal(response.status, 503);
      assert.equal(body.error, "COMPLIANCE_UNAVAILABLE");
    },
  );
});
