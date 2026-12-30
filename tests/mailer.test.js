import test from 'node:test';
import assert from 'node:assert/strict';
import { sendVerificationEmail, sendLoginOtpEmail } from '../apps/web-gateway/lib/mailer.js';

test('mailer falls back to console when RESEND_API_KEY is unset', async () => {
  const res = await sendVerificationEmail('solo@example.com', 'https://baja-casino.com/api/auth/verify-email?token=abc', { apiKey: '' });
  assert.equal(res.delivered, true);
  assert.equal(res.provider, 'console');
});

test('mailer sends HTTPS POST to Resend API with Authorization header', async () => {
  let captured = null;
  const mockFetch = async (url, init) => {
    captured = { url, init };
    return {
      ok: true,
      async json() { return { id: 're_test_123' }; }
    };
  };

  const res = await sendLoginOtpEmail('solo@example.com', '482910', {
    apiKey: 're_fake_key',
    from: 'Baja Casino <noreply@baja-casino.com>',
    fetch: mockFetch
  });

  assert.equal(res.delivered, true);
  assert.equal(res.provider, 'resend');
  assert.equal(res.id, 're_test_123');
  assert.equal(captured.url, 'https://api.resend.com/emails');
  assert.equal(captured.init.method, 'POST');
  assert.equal(captured.init.headers.Authorization, 'Bearer re_fake_key');
  const body = JSON.parse(captured.init.body);
  assert.deepEqual(body.to, ['solo@example.com']);
  assert.match(body.subject, /482910/);
});