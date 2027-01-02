import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SandboxKycAdapter,
  createSandboxWebhookHeaders,
} from '../apps/web-gateway/lib/sandboxKycAdapter.js';

const SECRET = 'sandbox-test-secret-key';

test('createVerificationSession generates deterministic providerRef per idempotencyKey', async () => {
  const now = Date.UTC(2027, 0, 1, 12, 0, 0);
  const adapter = new SandboxKycAdapter({ webhookSecret: SECRET, nowFn: () => now });

  const req = {
    playerUuid: '11111111-1111-4111-8111-111111111111',
    jurisdiction: 'MX',
    level: 'tier_1_basic',
    idempotencyKey: 'idem-001',
  };

  const s1 = await adapter.createVerificationSession(req);
  const s2 = await adapter.createVerificationSession(req);

  assert.equal(s1.providerRef, s2.providerRef);
  assert.equal(s1.rawDigest, s2.rawDigest);
  assert.equal((await adapter.fetchCaseStatus(s1.providerRef)).status, 'pending');
});

test('verifyWebhookSignature accepts valid HMAC within skew window and rejects replay/tamper', () => {
  const nowMs = Date.UTC(2027, 0, 1, 12, 0, 0);
  const nowSec = Math.floor(nowMs / 1000);
  const adapter = new SandboxKycAdapter({
    webhookSecret: SECRET,
    maxSkewSeconds: 300,
    nowFn: () => nowMs,
  });

  const payload = JSON.stringify({
    eventId: 'evt-100',
    playerUuid: '11111111-1111-4111-8111-111111111111',
    providerRef: 'sbx_abc',
    status: 'approved',
  });

  const validHeaders = createSandboxWebhookHeaders({
    rawBody: payload,
    eventId: 'evt-100',
    secret: SECRET,
    timestampSec: nowSec - 30,
  });

  const ok = adapter.verifyWebhookSignature({ rawBody: payload, headers: validHeaders });
  assert.equal(ok.valid, true);
  assert.equal(ok.eventId, 'evt-100');

  const expiredHeaders = createSandboxWebhookHeaders({
    rawBody: payload,
    eventId: 'evt-101',
    secret: SECRET,
    timestampSec: nowSec - 600,
  });
  const stale = adapter.verifyWebhookSignature({ rawBody: payload, headers: expiredHeaders });
  assert.equal(stale.valid, false);
  assert.equal(stale.reason, 'timestamp_outside_window');

  const forgedHeaders = { ...validHeaders, 'x-kyc-signature': 'sha256=deadbeef' };
  const forged = adapter.verifyWebhookSignature({ rawBody: payload, headers: forgedHeaders });
  assert.equal(forged.valid, false);
});

test('normalizeWebhookEvent updates sandbox case state and rejects unknown statuses', async () => {
  const adapter = new SandboxKycAdapter({ webhookSecret: SECRET });
  const session = await adapter.createVerificationSession({
    playerUuid: '11111111-1111-4111-8111-111111111111',
    jurisdiction: 'MX',
    level: 'tier_1_basic',
    idempotencyKey: 'idem-002',
  });

  const normalized = adapter.normalizeWebhookEvent({
    eventId: 'evt-200',
    playerUuid: '11111111-1111-4111-8111-111111111111',
    providerRef: session.providerRef,
    status: 'manual_review',
    riskFlags: ['name_mismatch'],
  });

  assert.equal(normalized.status, 'manual_review');
  assert.ok(normalized.payloadSha256.length === 64);
  assert.equal((await adapter.fetchCaseStatus(session.providerRef)).status, 'manual_review');

  assert.throws(() => {
    adapter.normalizeWebhookEvent({
      eventId: 'evt-201',
      playerUuid: '11111111-1111-4111-8111-111111111111',
      providerRef: session.providerRef,
      status: 'auto_approved_bypass',
    });
  });
});