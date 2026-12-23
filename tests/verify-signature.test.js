import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { verifySignature } from '../services/game-engine/security/verifySignature.js';

// Set required env var before tests
process.env.INTERNAL_ENGINE_SECRET = 'a'.repeat(32);

const SECRET = process.env.INTERNAL_ENGINE_SECRET;

// ---------------------------------------------------------------------------
// Mock pg Pool — never touches real PostgreSQL, never accesses production data.
// ---------------------------------------------------------------------------

// Each test gets a fresh pool with its own seenNonce tracking
function createMockPool() {
  let seenNonce = null;
  return {
    async query(sql, params = []) {
      const upper = String(sql).trim().toUpperCase();

      // INSERT INTO engine_nonces ... ON CONFLICT DO NOTHING RETURNING nonce
      if (
        upper.startsWith('INSERT INTO ENGINE_NONCES') &&
        upper.includes('ON CONFLICT DO NOTHING') &&
        upper.includes('RETURNING NONCE')
      ) {
        const nonce = params?.[0];

        // First use: insert succeeds, rowCount = 1
        if (seenNonce === null) {
          seenNonce = nonce;
          return { rows: [], rowCount: 1 };
        }

        // Replay: nonce already seen → conflict → ON CONFLICT DO NOTHING → rowCount = 0
        if (seenNonce === nonce) {
          return { rows: [], rowCount: 0 };
        }

        // Different nonce: insert succeeds
        seenNonce = nonce;
        return { rows: [], rowCount: 1 };
      }

      // Anything else: default success
      return { rows: [], rowCount: 1 };
    }
  };
}

// ---------------------------------------------------------------------------
// Helper: build a valid signed request for verifySignature
// ---------------------------------------------------------------------------

function makeSignedRequest({ method = 'POST', originalUrl = '/internal/actions', timestamp = String(Date.now()), nonce = 'a1b2c3d4-e5f6-4789-abcd-ef1234567890', rawBody = '' } = {}) {
  const message = [method, normalizePath(originalUrl), timestamp, nonce, rawBody].join('\n');
  const signature = createHmac('sha256', SECRET).update(message).digest('hex');
  return {
    get: (header) => {
      if (header === 'x-engine-time') return timestamp;
      if (header === 'x-engine-nonce') return nonce;
      if (header === 'x-engine-signature') return signature;
      return null;
    },
    method,
    originalUrl,
    rawBody
  };
}

function normalizePath(urlOrPath) {
  const i = urlOrPath.indexOf('?');
  return i === -1 ? urlOrPath : urlOrPath.slice(0, i);
}

// ---------------------------------------------------------------------------
// Test: Nonce replay prevention
// ---------------------------------------------------------------------------

test('first use of nonce accepts the signature (rowCount === 1)', async () => {
  const pool = createMockPool();
  const req = makeSignedRequest({ timestamp: String(Date.now()) });
  const result = await verifySignature(req, pool);
  assert.strictEqual(result, true, 'first use should accept');
});

test('replay of same nonce within window is rejected (rowCount === 0)', async () => {
  const pool = createMockPool();
  const ts = String(Date.now());
  // First use establishes the nonce as "seen"
  await verifySignature(makeSignedRequest({ timestamp: ts }), pool);
  // Replay the same nonce + same timestamp
  const result = await verifySignature(makeSignedRequest({ timestamp: ts }), pool);
  assert.strictEqual(result, false, 'replay of same nonce should be rejected');
});

test('different nonce after first use accepts the signature', async () => {
  const pool = createMockPool();
  // First use with nonce A
  await verifySignature(makeSignedRequest({ nonce: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' }), pool);
  // Different nonce B should succeed
  const result = await verifySignature(
    makeSignedRequest({ nonce: 'b2c3d4e5-f6a7-4890-abcd-ef1234567890' }),
    pool
  );
  assert.strictEqual(result, true, 'different nonce should accept');
});

test('stale timestamp (>30s) is rejected before nonce check', async () => {
  const pool = createMockPool();
  const staleTs = String(Date.now() - 60_000); // 60 seconds ago
  const result = await verifySignature(makeSignedRequest({ timestamp: staleTs }), pool);
  assert.strictEqual(result, false, 'stale timestamp should be rejected');
});

test('invalid signature format is rejected', async () => {
  const pool = createMockPool();
  const result = await verifySignature(
    {
      get: (header) => {
        if (header === 'x-engine-time') return String(Date.now());
        if (header === 'x-engine-nonce') return 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';
        if (header === 'x-engine-signature') return 'not-hex';
        return null;
      }
    },
    pool
  );
  assert.strictEqual(result, false, 'invalid signature format should be rejected');
});