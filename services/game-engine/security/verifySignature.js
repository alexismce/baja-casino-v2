import { createHmac, timingSafeEqual } from 'node:crypto';

const MAX_AGE = 30_000;
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function normalizePath(urlOrPath) {
  const i = urlOrPath.indexOf('?');
  return i === -1 ? urlOrPath : urlOrPath.slice(0, i);
}

export async function verifySignature(req, pool) {
  const secret = process.env.INTERNAL_ENGINE_SECRET;
  if (!secret || secret.length < 32) throw new Error('Engine secret not configured');
  const timestamp = req.get('x-engine-time');
  const nonce = req.get('x-engine-nonce');
  const signature = req.get('x-engine-signature');
  if (!timestamp || !nonce || !signature) return false;
  if (!/^\d{13}$/.test(timestamp) || !UUID_V4.test(nonce) || !/^[0-9a-f]{64}$/i.test(signature)) return false;
  if (Math.abs(Date.now() - Number(timestamp)) > MAX_AGE) return false;
  const message = [req.method, normalizePath(req.originalUrl || req.url), timestamp, nonce, req.rawBody ?? ''].join('\n');
  const expected = createHmac('sha256', secret).update(message).digest();
  const received = Buffer.from(signature, 'hex');
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return false;
  // Replay prevention: INSERT ON CONFLICT (nonce is PRIMARY KEY). First use inserts
  // and returns 1 row; replay (conflict) returns 0 rows and is rejected.
  const res = await pool.query(
    'INSERT INTO engine_nonces (nonce) VALUES ($1) ON CONFLICT DO NOTHING RETURNING nonce',
    [nonce]
  );
  return res.rowCount === 1;
}