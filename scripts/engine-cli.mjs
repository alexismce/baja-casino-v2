import { resolveGameAction, AUTHORITATIVE_GAMES } from '../services/game-engine/games/registry.js';

const [,, gameId = 'dice-classic', action = 'roll', betArg = '100', roundsArg = '10000'] = process.argv;
const bet = Number(betArg);
const rounds = Number(roundsArg);

const resolved = resolveGameAction(gameId, action);
if (!resolved) {
  console.error(`Unknown game/action: ${gameId}:${action}`);
  console.error('Available:', Object.keys(AUTHORITATIVE_GAMES));
  process.exit(1);
}

if (!resolved.validateBet(bet)) {
  console.error(`Invalid bet ${bet} for ${gameId}`);
  process.exit(1);
}

let wagered = 0;
let returned = 0;
let wins = 0;

for (let i = 0; i < rounds; i += 1) {
  const res = resolved.execute(bet);
  wagered += bet;
  returned += res.payout ?? res.totalWin ?? 0;
  if ((res.payout ?? res.totalWin ?? 0) > 0) wins += 1;
}

console.log(JSON.stringify({
  gameId,
  action,
  reason: resolved.reason,
  rounds,
  bet,
  wagered,
  returned,
  winRatePct: Number(((wins / rounds) * 100).toFixed(2)),
  observedRtpPct: Number(((returned / wagered) * 100).toFixed(2))
}, null, 2));