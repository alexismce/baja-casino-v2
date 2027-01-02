import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createProfileAuthRouter } from "../apps/web-gateway/routes/profile-auth.js";
import {
  CURRENT_PRIVACY_VERSION,
  CURRENT_TERMS_VERSION,
} from "../apps/web-gateway/lib/playerCompliance.js";

function makeRedis() {
  const values = new Map();
  return {
    async set(key, value) {
      values.set(key, value);
    },
    async get(key) {
      return values.get(key) ?? null;
    },
    async del(key) {
      values.delete(key);
    },
  };
}

async function withServer(run, { pgPool = null } = {}) {
  const app = express();
  app.use(express.json());
  app.use(
    "/api",
    createProfileAuthRouter({
      redis: makeRedis(),
      authenticate: (_req, _res, next) => next(),
      pgPool,
    }),
  );
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
  });
  const address = server.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

function validBody(overrides = {}) {
  return {
    username: "compliance_player",
    displayName: "Compliance Player",
    email: "compliance@example.com",
    password: "correct-horse-battery-staple",
    dateOfBirth: "2000-01-01",
    acceptedTerms: true,
    termsVersion: CURRENT_TERMS_VERSION,
    acceptedPrivacy: true,
    privacyVersion: CURRENT_PRIVACY_VERSION,
    countryCode: "MX",
    stateCode: "BC",
    sourceOfFunds: "salary",
    phone: "+526640000000",
    city: "Tijuana",
    ...overrides,
  };
}

test("registration rejects underage users before opening a database transaction", async () => {
  let connectCalls = 0;
  const pgPool = {
    async connect() {
      connectCalls += 1;
      throw new Error("database should not be reached");
    },
  };

  await withServer(
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody({ dateOfBirth: "2015-01-01" })),
      });
      const payload = await response.json();
      assert.equal(response.status, 400);
      assert.equal(payload.error, "AGE_RESTRICTED");
    },
    { pgPool },
  );

  assert.equal(connectCalls, 0);
});

test("registration creates a UUID canonical player identity in dev mode", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validBody()),
    });
    const payload = await response.json();
    assert.equal(response.status, 201);
    assert.equal(payload.ok, true);
    assert.match(
      payload.user.id,
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    assert.equal(payload.user.compliance.ageStatus, "self_declared");
    assert.equal(payload.user.compliance.jurisdictionStatus, "needs_review");
  });
});

test("registration persists identity, VC wallet, compliance and consent atomically", async () => {
  const queries = [];
  const client = {
    async query(sql, params = []) {
      queries.push({ sql: String(sql), params });
      if (String(sql).includes("SELECT 1 FROM user_auth")) {
        return { rowCount: 0, rows: [] };
      }
      return { rowCount: 1, rows: [] };
    },
    release() {},
  };
  const pgPool = {
    async connect() {
      return client;
    },
  };

  await withServer(
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody()),
      });
      const payload = await response.json();
      assert.equal(response.status, 201, JSON.stringify(payload));
      assert.match(payload.user.id, /^[0-9a-f-]{36}$/i);
    },
    { pgPool },
  );

  const sql = queries.map(({ sql: statement }) => statement).join("\n");
  assert.match(sql, /INSERT INTO users/);
  assert.match(sql, /INSERT INTO wallets/);
  assert.match(sql, /INSERT INTO player_compliance/);
  assert.match(sql, /INSERT INTO user_consent_events/);
  const consent = queries.find((entry) =>
    entry.sql.includes("INSERT INTO user_consent_events"),
  );
  assert.equal(consent.params.length, 7);
  assert.notEqual(consent.params[0], consent.params[1]);
  assert.ok(queries.some((entry) => entry.sql === "COMMIT"));
});
