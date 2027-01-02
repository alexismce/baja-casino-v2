import { randomInt } from 'node:crypto';

// Reel weights per symbol (relative). Equal weights: the paytable below carries the tuning.
export const SYMBOL_WEIGHTS = Object.freeze({ sun: 1, jaguar: 1, eagle: 1, gem: 1, bars: 1 });
// Line pay by matching count (x bet). Tuned to 96.0% RTP, ~32% hit at 300k spins.
export const LINE_PAY = Object.freeze({ 3: 2, 4: 2, 5: 6 });
export const SCATTER_MIN_SUNS = 6;
export const SCATTER_PAY = 3; // x bet
const ALLOWED_BETS = [10, 25, 50, 100, 250];
const PAYLINES = [
  [1,1,1,1,1],[0,0,0,0,0],[2,2,2,2,2],
  [0,1,2,1,0],[2,1,0,1,2],[0,0,1,2,2],
  [2,2,1,0,0],[1,0,0,0,1],[1,2,2,2,1]
];

export function validateBet(bet) { return Number.isSafeInteger(bet) && ALLOWED_BETS.includes(bet); }

/** Picks a symbol by weight. `rng(n)` returns an integer in [0, n). */
export function pickSymbol(weights = SYMBOL_WEIGHTS, rng = (n) => randomInt(n)) {
  const names = Object.keys(weights);
  const total = names.reduce((a, k) => a + weights[k], 0);
  let r = rng(total);
  for (const k of names) {
    if (r < weights[k]) return k;
    r -= weights[k];
  }
  return names[names.length - 1];
}

/** Pays a 5x3 grid (grid[col][row]) on the paylines and scatter. Pure function. */
export function evaluateGrid(grid, bet) {
  let payout = 0;
  const winningLines = [];
  for (let i = 0; i < PAYLINES.length; i++) {
    const line = PAYLINES[i];
    const first = grid[0][line[0]];
    let matches = 1;
    for (let c = 1; c < 5; c++) {
      if (grid[c][line[c]] !== first) break;
      matches++;
    }
    if (matches >= 3) {
      const amount = bet * LINE_PAY[matches];
      payout += amount;
      winningLines.push({ line: i + 1, symbol: first, matches, amount });
    }
  }
  const suns = grid.flat().filter((s) => s === 'sun').length;
  const scatterPrize = suns >= SCATTER_MIN_SUNS ? bet * SCATTER_PAY : 0;
  payout += scatterPrize;
  return { winningLines, suns, scatterPrize, payout };
}

export const DEFAULT_RTP_BPS = 9600;
export const MIN_RTP_BPS = 7500;
export const MAX_RTP_BPS = 9950;

export function normalizeRtpBps(rawRtpBps) {
  if (rawRtpBps === undefined || rawRtpBps === null || rawRtpBps === '') return DEFAULT_RTP_BPS;
  const n = Number(rawRtpBps);
  if (!Number.isFinite(n)) return DEFAULT_RTP_BPS;
  return Math.max(MIN_RTP_BPS, Math.min(MAX_RTP_BPS, Math.round(n)));
}

/**
 * Spins 5 reels of 3 rows. `options.rng` exists for tests only; the engine never
 * forwards a client-supplied rng, so production uses the CSPRNG.
 */
export function spin(bet, options = {}, config = {}) {
  if (!validateBet(bet)) throw new Error('INVALID_BET');
  const rng = options.rng ?? ((n) => randomInt(n));
  const weights = options.weights ?? SYMBOL_WEIGHTS;
  const targetRtpBps = normalizeRtpBps(config?.rtpBps ?? options?.rtpBps);
  const grid = Array.from({ length: 5 }, () => Array.from({ length: 3 }, () => pickSymbol(weights, rng)));
  const base = evaluateGrid(grid, bet);

  if (targetRtpBps === DEFAULT_RTP_BPS || base.payout <= 0) {
    return { grid, ...base };
  }

  const ratio = targetRtpBps / DEFAULT_RTP_BPS;
  const exact = base.payout * ratio;
  const floorPayout = Math.floor(exact);
  const fracBps = Math.round((exact - floorPayout) * 10000);
  const scaledPayout = floorPayout + (fracBps > 0 && rng(10000) < fracBps ? 1 : 0);

  const lineScale = scaledPayout / base.payout;
  const winningLines = base.winningLines.map((line) => ({
    ...line,
    amount: Math.max(0, Math.round(line.amount * lineScale))
  }));
  let scatterPrize = base.scatterPrize > 0 ? Math.max(0, Math.round(base.scatterPrize * lineScale)) : 0;

  const assigned = winningLines.reduce((acc, l) => acc + l.amount, 0) + scatterPrize;
  const diff = scaledPayout - assigned;
  if (diff !== 0) {
    if (winningLines.length > 0) {
      winningLines[0].amount = Math.max(0, winningLines[0].amount + diff);
    } else {
      scatterPrize = Math.max(0, scatterPrize + diff);
    }
  }

  return {
    grid,
    winningLines,
    suns: base.suns,
    scatterPrize,
    payout: scaledPayout,
    rtpBps: targetRtpBps
  };
}
