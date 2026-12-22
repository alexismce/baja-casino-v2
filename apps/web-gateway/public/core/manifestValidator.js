export const ALLOWED_MODES = new Set(['authoritative', 'demoOnly']);

export function validateManifest(manifest) {
  const errors = [];
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    return { ok: false, errors: ['manifest must be a plain object'] };
  }

  if (typeof manifest.id !== 'string' || !/^[a-z0-9][a-z0-9-_]{1,63}$/.test(manifest.id)) {
    errors.push('id must be a lowercase slug (2-64 chars)');
  }

  if (typeof manifest.title !== 'string' || manifest.title.trim().length === 0) {
    errors.push('title must be a non-empty string');
  }

  if (!ALLOWED_MODES.has(manifest.mode)) {
    errors.push("mode must be 'authoritative' or 'demoOnly'");
  }

  if (typeof manifest.entry !== 'string' || manifest.entry.trim().length === 0) {
    errors.push('entry must be a non-empty string');
  } else if (/^(https?:|data:|javascript:)/i.test(manifest.entry.trim())) {
    errors.push('entry must be a relative path, not a URL or scheme');
  }

  if (manifest.minBet !== undefined && (!Number.isSafeInteger(manifest.minBet) || manifest.minBet < 0)) {
    errors.push('minBet must be a non-negative safe integer');
  }

  if (manifest.maxBet !== undefined && (!Number.isSafeInteger(manifest.maxBet) || manifest.maxBet < 0)) {
    errors.push('maxBet must be a non-negative safe integer');
  }

  if (
    manifest.minBet !== undefined &&
    manifest.maxBet !== undefined &&
    Number.isSafeInteger(manifest.minBet) &&
    Number.isSafeInteger(manifest.maxBet) &&
    manifest.minBet > manifest.maxBet
  ) {
    errors.push('minBet cannot exceed maxBet');
  }

  return { ok: errors.length === 0, errors };
}
