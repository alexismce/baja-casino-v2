const RESEND_ENDPOINT = 'https://api.resend.com/emails';

export async function sendEmail({ to, subject, html, text }, opts = {}) {
  const apiKey = opts.apiKey ?? process.env.RESEND_API_KEY;
  const from = opts.from ?? process.env.EMAIL_FROM ?? 'Baja Casino <hello@mail.baja-casino.com>';
  const fetchImpl = opts.fetch ?? globalThis.fetch;

  if (!to || !subject) {
    throw new Error('INVALID_EMAIL_PAYLOAD');
  }

  // Local / dev fallback when RESEND_API_KEY is not configured
  if (!apiKey) {
    console.info('[mailer:console-fallback]', JSON.stringify({ from, to, subject, text }));
    return { delivered: true, provider: 'console', id: 'dev-' + Date.now() };
  }

  const res = await fetchImpl(RESEND_ENDPOINT, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ from, to: [to], subject, html, text })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`RESEND_FAILED_${res.status}: ${errText}`);
  }

  const data = await res.json();
  return { delivered: true, provider: 'resend', id: data?.id ?? null };
}

export function sendVerificationEmail(to, verifyUrl, opts = {}) {
  return sendEmail({
    to,
    subject: 'Confirm your Baja Casino email',
    text: `Welcome to Baja Casino! Confirm your email address by opening this link (expires in 24 hours):\n\n${verifyUrl}`,
    html: `<div style="font-family:Arial,sans-serif;background:#0b0f19;color:#f8fafc;padding:24px;border-radius:12px;">
      <h2 style="color:#f5c451;margin:0 0 12px;">Welcome to Baja Casino</h2>
      <p style="margin:0 0 18px;">Please confirm your email address to activate your account.</p>
      <a href="${verifyUrl}" style="display:inline-block;background:#f5c451;color:#0b0e14;font-weight:700;padding:12px 20px;border-radius:8px;text-decoration:none;">Confirm Email</a>
      <p style="margin:18px 0 0;font-size:12px;color:#94a3b8;">This link expires in 24 hours. Virtual Credits entertainment only · 18+.</p>
    </div>`
  }, opts);
}

export function sendLoginOtpEmail(to, code, opts = {}) {
  return sendEmail({
    to,
    subject: `Your Baja Casino login code: ${code}`,
    text: `Your 6-digit verification code is: ${code}\n\nThis code expires in 10 minutes. Do not share it with anyone.`,
    html: `<div style="font-family:Arial,sans-serif;background:#0b0f19;color:#f8fafc;padding:24px;border-radius:12px;">
      <h2 style="color:#f5c451;margin:0 0 12px;">Baja Casino Login Verification</h2>
      <p style="margin:0 0 14px;">Enter this 6-digit code to finish signing in:</p>
      <div style="font-size:28px;font-weight:800;letter-spacing:6px;color:#f5c451;background:#111827;padding:14px 20px;border-radius:8px;display:inline-block;">${code}</div>
      <p style="margin:16px 0 0;font-size:12px;color:#94a3b8;">Expires in 10 minutes. If you did not request this, ignore this email.</p>
    </div>`
  }, opts);
}
