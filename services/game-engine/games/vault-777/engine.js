import { randomInt } from 'node:crypto';

const SYMBOLS = ['777', 'diamond', 'gold-bar', 'bell', 'key'];
// Reel weights in the same order as SYMBOLS. Exact RTP 95.5% (see tests/game-rtp.test.js).
export const SYMBOL_WEIGHTS = Object.freeze({ '777': 3, 'diamond': 5, 'gold-bar': 3, 'bell': 4, 'key': 5 });
const ALLOWED_BETS = [10, 25, 50, 100, 250];
const TRIPLE_MULTIPLIERS = {
  '777': 25,
  'diamond': 15,
  'gold-bar': 10,
  'bell': 6,
  'key': 4
};
// Pairs return the stake (1x). A 2x pair would push RTP past 100% for any reel weighting.
export const PAIR_MULTIPLIER = 1;

export function validateBet(bet) {
  return Number.isSafeInteger(bet) && ALLOWED_BETS.includes(bet);
}

function pickSymbol(rng) {
  const total = SYMBOLS.reduce((a, s) => a + SYMBOL_WEIGHTS[s], 0);
  let r = rng(total);
  for (const s of SYMBOLS) {
    if (r < SYMBOL_WEIGHTS[s]) return s;
    r -= SYMBOL_WEIGHTS[s];
  }
  return SYMBOLS[SYMBOLS.length - 1];
}

/** `options.rng` exists for tests only; the engine never forwards a client rng. */
export function spin(bet, options = {}) {
  if (!validateBet(bet)) throw new Error('INVALID_BET');
  const rng = options.rng ?? ((n) => randomInt(n));

  const reels = Array.from({ length: 3 }, () => pickSymbol(rng));
  const [r1, r2, r3] = reels;

  let payout = 0;
  let matchType = 'none';

  if (r1 === r2 && r2 === r3) {
    payout = bet * TRIPLE_MULTIPLIERS[r1];
    matchType = 'triple';
  } else if (r1 === r2 || r2 === r3 || r1 === r3) {
    payout = bet * PAIR_MULTIPLIER;
    matchType = 'pair';
  }

  return {
    reels,
    matchType,
    multiplier: payout > 0 ? Math.floor(payout / bet) : 0,
    payout
  };
}
