import { randomInt } from 'node:crypto';
const SYMBOLS = ['sun', 'jaguar', 'eagle', 'gem', 'bars'];
const ALLOWED_BETS = [10, 25, 50, 100, 250];
const PAYLINES = [
  [1,1,1,1,1],[0,0,0,0,0],[2,2,2,2,2],
  [0,1,2,1,0],[2,1,0,1,2],[0,0,1,2,2],
  [2,2,1,0,0],[1,0,0,0,1],[1,2,2,2,1]
];
export function validateBet(bet) { return Number.isSafeInteger(bet) && ALLOWED_BETS.includes(bet); }
export function spin(bet) {
  if (!validateBet(bet)) throw new Error('INVALID_BET');
  const grid = Array.from({ length: 5 }, () => Array.from({ length: 3 }, () => SYMBOLS[randomInt(SYMBOLS.length)]));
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
      const amount = bet * matches;
      payout += amount;
      winningLines.push({ line: i + 1, symbol: first, matches, amount });
    }
  }
  const suns = grid.flat().filter((s) => s === 'sun').length;
  const scatterPrize = suns >= 3 ? bet * 3 : 0;
  payout += scatterPrize;
  return { grid, winningLines, suns, scatterPrize, payout };
}
