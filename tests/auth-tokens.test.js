import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateEmailVerifyToken,
  generateLoginOtp,
  storeEmailVerifyToken,
  consumeEmailVerifyToken,
  storeLoginOtp,
  verifyAndConsumeLoginOtp,
} from '../apps/web-gateway/lib/auth-tokens.js';

function createMockRedis() {
  const store = new Map();
  return {
    lastOptions: new Map(),
    async set(key, val, opts) {
      store.set(key, val);
      this.lastOptions.set(key, opts);
    },
    async get(key) {
      return store.get(key) ?? null;
    },
    async del(key) {
      store.delete(key);
    },
  };
}

test('email verification token is stored hashed and consumed once', async () => {
  const redis = createMockRedis();
  const token = generateEmailVerifyToken();
  const key = await storeEmailVerifyToken(redis, 'user-123', token);

  assert.ok(!key.includes(token), 'raw token must not appear in Redis key');
  assert.equal(redis.lastOptions.get(key)?.EX, 86400);

  const first = await consumeEmailVerifyToken(redis, token);
  const second = await consumeEmailVerifyToken(redis, token);
  assert.equal(first, 'user-123');
  assert.equal(second, null);
});

test('login OTP generates 6 digits, rejects wrong code, and consumes on match', async () => {
  const redis = createMockRedis();
  const otp = generateLoginOtp();
  assert.match(otp, /^\d{6}$/);

  const key = await storeLoginOtp(redis, 'user-456', otp);
  assert.equal(redis.lastOptions.get(key)?.EX, 600);

  assert.equal(await verifyAndConsumeLoginOtp(redis, 'user-456', '000000'), false);
  assert.equal(await verifyAndConsumeLoginOtp(redis, 'user-456', 'bad'), false);
  assert.equal(await verifyAndConsumeLoginOtp(redis, 'user-456', otp), true);
  assert.equal(await verifyAndConsumeLoginOtp(redis, 'user-456', otp), false);
});