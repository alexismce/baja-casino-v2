import crypto from 'node:crypto';

export const ALLOWED_BETS = Object.freeze([10, 25, 50, 100, 250, 500]);
export const MIN_TARGET = 5;
export const MAX_TARGET = 95;
export const DEFAULT_TARGET = 50;
export const HOUSE_EDGE_BPS = 200; // 2.00% house edge -> 98.00% RTP

/**
 * Validates that a bet is a positive safe integer in the allowed chip set.
 */
export function validateBet(bet) {
  if (typeof bet !== 'number' || !Number.isSafeInteger(bet) || bet <= 0) {
    return false;
  }
  return ALLOWED_BETS.includes(bet);
}

/**
 * Validates roll target and direction ('under' | 'over').
 */
export function validateTarget(target = DEFAULT_TARGET, direction = 'under') {
  if (typeof target !== 'number' || !Number.isSafeInteger(target)) {
    return { ok: false, error: 'INVALID_TARGET' };
  }
  if (target < MIN_TARGET || target > MAX_TARGET) {
    return { ok: false, error: 'TARGET_OUT_OF_RANGE' };
  }
  if (direction !== 'under' && direction !== 'over') {
    return { ok: false, error: 'INVALID_DIRECTION' };
  }
  return { ok: true, target, direction };
}

/**
 * Reads the player's target and direction from a request payload, applying the
 * defaults, and validates them. Returns the options to execute and hash.
 */
export function parseOptions(payload = {}) {
  const target = payload?.target ?? DEFAULT_TARGET;
  const direction = payload?.direction ?? 'under';
  const check = validateTarget(target, direction);
  if (!check.ok) return { ok: false, error: check.error };
  return { ok: true, options: { target: check.target, direction: check.direction } };
}

/**
 * Computes exact win chance and payout multiplier (integer basis-point safe).
 */
export function computeOdds(target = DEFAULT_TARGET, direction = 'under', rtpBps = 10000 - HOUSE_EDGE_BPS) {
  const winChance = direction === 'under' ? (target - 1) : (100 - target);
  const safeRtpBps = Math.min(9950, Math.max(7500, Number.isFinite(Number(rtpBps)) ? Math.round(Number(rtpBps)) : (10000 - HOUSE_EDGE_BPS)));
  const rtpFactor = safeRtpBps / 10000;
  const multiplier = Number(((100 / winChance) * rtpFactor).toFixed(4));
  return { winChance, multiplier, rtpPct: Number((rtpFactor * 100).toFixed(2)) };
}

/**
 * Executes a single authoritative Dice Classic round using CSPRNG.
 */
export function roll(bet, options = {}, config = {}) {
  if (!validateBet(bet)) {
    throw new Error('INVALID_BET');
  }

  const targetVal = options.target ?? DEFAULT_TARGET;
  const dirVal = options.direction ?? 'under';
  const check = validateTarget(targetVal, dirVal);
  if (!check.ok) {
    throw new Error(check.error);
  }

  const serverSeed = options.serverSeed || crypto.randomBytes(32).toString('hex');
  const serverSeedHash = crypto.createHash('sha256').update(serverSeed).digest('hex');

  // Uniform 1..100 roll via crypto.randomInt
  const rolled = crypto.randomInt(1, 101);
  const won = check.direction === 'under' ? rolled < check.target : rolled > check.target;
  const { winChance, multiplier, rtpPct } = computeOdds(check.target, check.direction, config?.rtpBps);
  const payout = won ? Math.floor(bet * multiplier) : 0;

  return {
    gameId: 'dice-classic',
    action: 'roll',
    bet,
    target: check.target,
    direction: check.direction,
    winChance,
    multiplier,
    rtpPct,
    roll: rolled,
    won,
    payout,
    net: payout - bet,
    audit: {
      serverSeedHash,
      ts: new Date().toISOString()
    }
  };
}