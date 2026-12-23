import { createHmac, randomUUID } from 'node:crypto';
import { normalizePath } from '../../services/game-engine/security/verifySignature.js';

async function parseResponseBody(res) {
  const raw = await res.text();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {
      error: res.ok ? 'INVALID_ENGINE_JSON' : 'ENGINE_NON_JSON_RESPONSE',
      rawPreview: raw.slice(0, 200)
    };
  }
}

export async function callEngine(path, payload) {
  const secret = process.env.INTERNAL_ENGINE_SECRET;
  if (!secret || secret.length < 32) throw new Error('Missing engine secret');

  const baseUrl = String(process.env.ENGINE_URL || '').replace(/\/+$/, '');
  if (!baseUrl) throw new Error('Missing ENGINE_URL');

  const cleanPath = normalizePath(path);
  const timestamp = String(Date.now());
  const nonce = randomUUID();
  const body = JSON.stringify(payload ?? {});
  const message = ['POST', cleanPath, timestamp, nonce, body].join('\n');
  const signature = createHmac('sha256', secret).update(message).digest('hex');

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

  const result = await parseResponseBody(res);
  return { status: res.status, result };
}
