import { randomInt } from 'node:crypto';

const SYMBOLS = ['777', 'diamond', 'gold-bar', 'bell', 'key'];
const ALLOWED_BETS = [10, 25, 50, 100, 250];
const TRIPLE_MULTIPLIERS = {
  '777': 25,
  'diamond': 15,
  'gold-bar': 10,
  'bell': 6,
  'key': 4
};

export function validateBet(bet) {
  return Number.isSafeInteger(bet) && ALLOWED_BETS.includes(bet);
}

export function spin(bet) {
  if (!validateBet(bet)) throw new Error('INVALID_BET');

  const reels = Array.from({ length: 3 }, () => SYMBOLS[randomInt(SYMBOLS.length)]);
  const [r1, r2, r3] = reels;

  let payout = 0;
  let matchType = 'none';

  if (r1 === r2 && r2 === r3) {
    payout = bet * TRIPLE_MULTIPLIERS[r1];
    matchType = 'triple';
  } else if (r1 === r2 || r2 === r3 || r1 === r3) {
    payout = bet * 2;
    matchType = 'pair';
  }

  return {
    reels,
    matchType,
    multiplier: payout > 0 ? Math.floor(payout / bet) : 0,
    payout
  };
}