// Contrato lógico (JSDoc / interfaz interna)
/**
 * @typedef {'unverified'|'pending'|'manual_review'|'approved'|'rejected'|'expired'} KycStatus
 * @typedef {{
 *   playerUuid: string,
 *   jurisdiction: string,
 *   level: 'tier_0'|'tier_1_basic'|'tier_2_enhanced',
 *   callbackUrl: string,
 *   idempotencyKey: string
 * }} KycSessionRequest
 */