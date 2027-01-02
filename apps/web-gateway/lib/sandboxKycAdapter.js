import crypto from 'node:crypto';

const VALID_STATUSES = new Set([
  'unverified',
  'pending',
  'manual_review',
  'approved',
  'rejected',
  'expired',
]);

const VALID_TIERS = new Set(['tier_0', 'tier_1_basic', 'tier_2_enhanced']);

function sha256Hex(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function signPayload(rawBody, timestampSec, secret) {
  return crypto
    .createHmac('sha256', secret)
    .update(`${timestampSec}.${rawBody}`)
    .digest('hex');
}

export class SandboxKycAdapter {
  constructor({
    providerCode = 'sandbox_kyc',
    webhookSecret,
    maxSkewSeconds = 300,
    nowFn = () => Date.now(),
    casesStore = new Map(),
  } = {}) {
    if (!webhookSecret || typeof webhookSecret !== 'string') {
      throw new Error('SandboxKycAdapter requires a non-empty webhookSecret');
    }
    this.providerCode = providerCode;
    this.webhookSecret = webhookSecret;
    this.maxSkewSeconds = maxSkewSeconds;
    this.nowFn = nowFn;
    this.casesStore = casesStore;
  }

  async createVerificationSession(req) {
    const { playerUuid, jurisdiction, level = 'tier_1_basic', idempotencyKey } = req || {};
    if (!playerUuid || !jurisdiction || !idempotencyKey) {
      throw new Error('Missing required KYC session fields');
    }
    if (!VALID_TIERS.has(level)) {
      throw new Error(`Unsupported KYC tier: ${level}`);
    }

    const providerRef = `sbx_${sha256Hex(`${this.providerCode}:${playerUuid}:${idempotencyKey}`).slice(0, 24)}`;
    const expiresAt = new Date(this.nowFn() + 15 * 60 * 1000).toISOString();

    const record = {
      providerCode: this.providerCode,
      providerRef,
      playerUuid,
      jurisdiction,
      level,
      status: 'pending',
      expiresAt,
      riskFlags: [],
    };
    this.casesStore.set(providerRef, record);

    return {
      providerCode: this.providerCode,
      providerRef,
      sessionUrl: `https://sandbox.kyc.local/verify/${encodeURIComponent(providerRef)}`,
      expiresAt,
      rawDigest: sha256Hex(JSON.stringify({ providerRef, playerUuid, jurisdiction, level })),
    };
  }

  verifyWebhookSignature({ rawBody, headers = {}, secret = this.webhookSecret }) {
    if (typeof rawBody !== 'string' || rawBody.length === 0) {
      return { valid: false, reason: 'missing_raw_body' };
    }

    const sigHeader = headers['x-kyc-signature'] || headers['X-Kyc-Signature'];
    const tsHeader = headers['x-kyc-timestamp'] || headers['X-Kyc-Timestamp'];
    const eventId = headers['x-kyc-event-id'] || headers['X-Kyc-Event-Id'] || null;

    const timestampSec = Number(tsHeader);
    if (!Number.isFinite(timestampSec) || !sigHeader) {
      return { valid: false, eventId, reason: 'missing_signature_or_timestamp' };
    }

    const nowSec = Math.floor(this.nowFn() / 1000);
    if (Math.abs(nowSec - timestampSec) > this.maxSkewSeconds) {
      return { valid: false, eventId, reason: 'timestamp_outside_window' };
    }

    const expectedHex = signPayload(rawBody, timestampSec, secret);
    const providedHex = String(sigHeader).replace(/^sha256=/i, '').trim();

    const expectedBuf = Buffer.from(expectedHex, 'utf8');
    const providedBuf = Buffer.from(providedHex, 'utf8');
    if (expectedBuf.length !== providedBuf.length) {
      return { valid: false, eventId, reason: 'signature_length_mismatch' };
    }

    const valid = crypto.timingSafeEqual(expectedBuf, providedBuf);
    return {
      valid,
      eventId,
      reason: valid ? 'ok' : 'signature_mismatch',
    };
  }

  normalizeWebhookEvent(payload) {
    if (!payload || typeof payload !== 'object') {
      throw new Error('Invalid KYC webhook payload');
    }

    const { eventId, playerUuid, providerRef, status, riskFlags = [], expiresAt = null, occurredAt } = payload;
    if (!eventId || !playerUuid || !providerRef || !VALID_STATUSES.has(status)) {
      throw new Error('Malformed or unsupported KYC webhook fields');
    }

    const normalized = {
      eventId: String(eventId),
      playerUuid: String(playerUuid),
      providerRef: String(providerRef),
      status,
      riskFlags: Array.isArray(riskFlags) ? riskFlags.map(String) : [],
      expiresAt,
      occurredAt: occurredAt ? new Date(occurredAt).toISOString() : new Date(this.nowFn()).toISOString(),
      payloadSha256: sha256Hex(JSON.stringify(payload)),
    };

    const existing = this.casesStore.get(normalized.providerRef);
    if (existing) {
      this.casesStore.set(normalized.providerRef, {
        ...existing,
        status: normalized.status,
        expiresAt: normalized.expiresAt ?? existing.expiresAt,
        riskFlags: normalized.riskFlags,
      });
    }

    return normalized;
  }

  async fetchCaseStatus(providerRef) {
    const record = this.casesStore.get(providerRef);
    if (!record) {
      return { providerRef, status: 'unverified', found: false };
    }
    return {
      providerCode: record.providerCode,
      providerRef: record.providerRef,
      status: record.status,
      expiresAt: record.expiresAt,
      found: true,
    };
  }
}

export function createSandboxWebhookHeaders({ rawBody, eventId, secret, timestampSec }) {
  return {
    'x-kyc-event-id': eventId,
    'x-kyc-timestamp': String(timestampSec),
    'x-kyc-signature': `sha256=${signPayload(rawBody, timestampSec, secret)}`,
  };
}