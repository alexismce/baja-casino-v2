import { createHmac, randomUUID } from 'node:crypto';
import { normalizePath } from '../../services/game-engine/security/verifySignature.js';

export async function callEngine(path, payload) {
  const secret = process.env.INTERNAL_ENGINE_SECRET;
  if (!secret || secret.length < 32) throw new Error('Missing engine secret');
  const cleanPath = normalizePath(path);
  const timestamp = String(Date.now());
  const nonce = randomUUID();
  const body = JSON.stringify(payload);
  const message = ['POST', cleanPath, timestamp, nonce, body].join('\n');
  const signature = createHmac('sha256', secret).update(message).digest('hex');

  const baseUrl = String(process.env.ENGINE_URL || '').replace(/\/+$/, '');
  const res = await fetch(`${baseUrl}${cleanPath}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-engine-time': timestamp,
      'x-engine-nonce': nonce,
      'x-engine-signature': signature
    },
    body,
    signal: AbortSignal.timeout(5000)
  });
  const result = await res.json().catch(() => ({}));
  return { status: res.status, result };
}
