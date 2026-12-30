import crypto from 'node:crypto';

const VERIFY_TTL_SECONDS = 60 * 60 * 24; // 24 hours
const OTP_TTL_SECONDS = 60 * 10;         // 10 minutes

function hashSecret(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function generateEmailVerifyToken() {
  return crypto.randomBytes(32).toString('base64url');
}

export function generateLoginOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

export async function storeEmailVerifyToken(redis, userId, token) {
  const key = `auth:verify:${hashSecret(token)}`;
  await redis.set(key, String(userId), { EX: VERIFY_TTL_SECONDS });
  return key;
}

export async function consumeEmailVerifyToken(redis, token) {
  if (!token || typeof token !== 'string') return null;
  const key = `auth:verify:${hashSecret(token)}`;
  const userId = await redis.get(key);
  if (!userId) return null;
  await redis.del(key);
  return userId;
}

export async function storeLoginOtp(redis, userId, code) {
  const key = `auth:otp:${userId}`;
  await redis.set(key, hashSecret(code), { EX: OTP_TTL_SECONDS });
  return key;
}

export async function verifyAndConsumeLoginOtp(redis, userId, code) {
  if (!code || !/^\d{6}$/.test(String(code).trim())) return false;
  const key = `auth:otp:${userId}`;
  const storedHash = await redis.get(key);
  if (!storedHash) return false;

  const candidateHash = hashSecret(String(code).trim());
  const a = Buffer.from(storedHash, 'hex');
  const b = Buffer.from(candidateHash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return false;
  }

  await redis.del(key);
  return true;
}