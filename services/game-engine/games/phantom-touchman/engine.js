import { randomInt } from 'node:crypto';

export const ROWS = 3;
export const COLS = 5;
export const SYMBOLS = Object.freeze([
  'phantom-wild',
  'ectoplasm-scatter',
  'lantern-777',
  'glove-token',
  'key-relic',
  'coin-wisp'
]);

export const STANDARD_SYMBOLS = Object.freeze([
  'lantern-777',
  'glove-token',
  'key-relic',
  'coin-wisp'
]);

export const ALLOWED_BETS = Object.freeze([10, 25, 50, 100, 250]);

// Weighted reel strip distribution calibrated for ~95.5% base RTP (see tests/game-rtp.test.js).
export const SYMBOL_WEIGHTS = Object.freeze({
  'phantom-wild': 3,
  'ectoplasm-scatter': 2,
  'lantern-777': 5,
  'glove-token': 8,
  'key-relic': 11,
  'coin-wisp': 14
});

// Left-to-right horizontal row multipliers (relative to total spin bet).
export const PAYTABLE = Object.freeze({
  'phantom-wild': Object.freeze({ 3: 9.5, 4: 28, 5: 70 }),
  'lantern-777': Object.freeze({ 3: 4.8, 4: 14, 5: 36 }),
  'glove-token': Object.freeze({ 3: 2.4, 4: 7.2, 5: 17 }),
  'key-relic': Object.freeze({ 3: 1.4, 4: 3.8, 5: 9.5 }),
  'coin-wisp': Object.freeze({ 3: 0.72, 4: 1.9, 5: 4.8 })
});

export const HAUNT_TRIGGER_SCATTERS = 3;
export const HAUNT_AWARD_SPINS = 5;
export const HAUNT_MULTIPLIER = 2;

const TOTAL_WEIGHT = SYMBOLS.reduce((sum, s) => sum + SYMBOL_WEIGHTS[s], 0);

export function validateBet(bet) {
  return Number.isSafeInteger(bet) && ALLOWED_BETS.includes(bet);
}

export function parseOptions(raw = {}) {
  if (raw == null) return { ok: true, options: {} };
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'INVALID_OPTIONS' };
  }
  const lockedRows = [];
  if (Array.isArray(raw.lockedRows)) {
    for (const r of raw.lockedRows) {
      if (Number.isSafeInteger(r) && r >= 0 && r < ROWS && !lockedRows.includes(r)) {
        lockedRows.push(r);
      }
    }
  }
  // Never allow client to force arbitrary free spins or lock every row.
  return {
    ok: true,
    options: {
      lockedRows: lockedRows.slice(0, 1)
    }
  };
}

function pickSymbol(rng) {
  let r = rng(TOTAL_WEIGHT);
  for (const s of SYMBOLS) {
    if (r < SYMBOL_WEIGHTS[s]) return s;
    r -= SYMBOL_WEIGHTS[s];
  }
  return SYMBOLS[SYMBOLS.length - 1];
}

export function evaluateRow(rowSymbols) {
  if (!Array.isArray(rowSymbols) || rowSymbols.length !== COLS) return null;
  if (rowSymbols[0] === 'ectoplasm-scatter') return null;

  let target = null;
  for (let c = 0; c < COLS; c += 1) {
    const sym = rowSymbols[c];
    if (sym === 'ectoplasm-scatter') break;
    if (sym !== 'phantom-wild') {
      target = sym;
      break;
    }
  }
  if (!target) target = 'phantom-wild';

  let count = 0;
  for (let c = 0; c < COLS; c += 1) {
    const sym = rowSymbols[c];
    if (sym === target || sym === 'phantom-wild') {
      count += 1;
    } else {
      break;
    }
  }

  if (count < 3) return null;
  const mult = PAYTABLE[target]?.[count] || 0;
  if (mult <= 0) return null;

  return { symbol: target, count, multiplier: mult };
}

export const DEFAULT_RTP_BPS = 9550;
export const MIN_RTP_BPS = 7500;
export const MAX_RTP_BPS = 9950;

export function normalizeRtpBps(rawRtpBps) {
  if (rawRtpBps === undefined || rawRtpBps === null || rawRtpBps === '') return DEFAULT_RTP_BPS;
  const n = Number(rawRtpBps);
  if (!Number.isFinite(n)) return DEFAULT_RTP_BPS;
  return Math.max(MIN_RTP_BPS, Math.min(MAX_RTP_BPS, Math.round(n)));
}

/**
 * Execute one authoritative 3x5 horizontal row-spin for Phantom Touchman.
 * `options.rng` exists for deterministic tests only; engine never forwards client rng.
 */
export function spin(bet, options = {}, config = {}) {
  if (!validateBet(bet)) throw new Error('INVALID_BET');
  const rng = options.rng ?? ((n) => randomInt(n));
  const targetRtpBps = normalizeRtpBps(config?.rtpBps ?? options?.rtpBps);
  const spinsLeftBefore = Number.isSafeInteger(options.hauntSpins) && options.hauntSpins > 0
    ? Math.min(options.hauntSpins, 20)
    : 0;
  const inHaunt = Boolean(options.hauntActive) && spinsLeftBefore > 0;
  const incomingLocked = inHaunt && Array.isArray(options.lockedRows)
    ? options.lockedRows.filter((r) => Number.isSafeInteger(r) && r >= 0 && r < ROWS).slice(0, 1)
    : [];
  const activeMult = inHaunt ? HAUNT_MULTIPLIER : 1;

  const grid = Array.from({ length: ROWS }, (_, r) => {
    if (inHaunt && incomingLocked.includes(r)) {
      return Array.from({ length: COLS }, () => 'phantom-wild');
    }
    return Array.from({ length: COLS }, () => pickSymbol(rng));
  });

  let scatterCount = 0;
  const wildRows = [];
  for (let r = 0; r < ROWS; r += 1) {
    let hasWild = false;
    for (let c = 0; c < COLS; c += 1) {
      if (grid[r][c] === 'ectoplasm-scatter') scatterCount += 1;
      if (grid[r][c] === 'phantom-wild') hasWild = true;
    }
    if (hasWild) wildRows.push(r);
  }

  const winningRows = [];
  const rowWins = [];
  let totalMult = 0;

  for (let r = 0; r < ROWS; r += 1) {
    // Locked wild rows during Free Spin Haunt act as support; avoid double-paying unspun static lock rows on base calculation unless matched naturally
    const evalWin = evaluateRow(grid[r]);
    if (evalWin) {
      const effectiveRowMult = evalWin.multiplier * activeMult;
      const rowPayout = Math.floor(bet * effectiveRowMult);
      winningRows.push(r);
      rowWins.push({
        row: r,
        symbol: evalWin.symbol,
        count: evalWin.count,
        multiplier: effectiveRowMult,
        payout: rowPayout
      });
      totalMult += effectiveRowMult;
    }
  }

  const basePayout = Math.floor(bet * totalMult);
  let payout = basePayout;

  if (targetRtpBps !== DEFAULT_RTP_BPS && basePayout > 0) {
    const ratio = targetRtpBps / DEFAULT_RTP_BPS;
    const exact = basePayout * ratio;
    const floorPayout = Math.floor(exact);
    const fracBps = Math.round((exact - floorPayout) * 10000);
    payout = floorPayout + (fracBps > 0 && rng(10000) < fracBps ? 1 : 0);

    const rowScale = payout / basePayout;
    for (const rw of rowWins) {
      rw.payout = Math.max(0, Math.round(rw.payout * rowScale));
      rw.multiplier = Number((rw.payout / bet).toFixed(2));
    }
    const rowSum = rowWins.reduce((acc, rw) => acc + rw.payout, 0);
    const diff = payout - rowSum;
    if (diff !== 0 && rowWins.length > 0) {
      rowWins[0].payout = Math.max(0, rowWins[0].payout + diff);
      rowWins[0].multiplier = Number((rowWins[0].payout / bet).toFixed(2));
    }
    totalMult = Number((payout / bet).toFixed(2));
  }

  const triggered = scatterCount >= HAUNT_TRIGGER_SCATTERS;
  let nextSpins = spinsLeftBefore > 0 ? spinsLeftBefore - 1 : 0;
  let nextLocked = nextSpins > 0 ? incomingLocked.slice(0, 1) : [];

  if (triggered) {
    nextSpins = Math.min(20, nextSpins + HAUNT_AWARD_SPINS);
    if (wildRows.length > 0 && nextLocked.length === 0) {
      nextLocked = [wildRows[0]];
    } else if (nextLocked.length === 0) {
      nextLocked = [1]; // Center row turns spectral wild on Haunt trigger
    }
  }

  const haunt = {
    active: nextSpins > 0,
    triggered,
    spinsRemaining: nextSpins,
    multiplier: nextSpins > 0 ? HAUNT_MULTIPLIER : 1,
    lockedRows: nextSpins > 0 ? nextLocked : []
  };

  return {
    grid,
    winningRows,
    rowWins,
    scatterCount,
    multiplier: totalMult,
    payout,
    ...(targetRtpBps !== DEFAULT_RTP_BPS ? { rtpBps: targetRtpBps } : {}),
    state: {
      grid,
      winningRows,
      rowWins,
      scatterCount,
      haunt
    }
  };
}
