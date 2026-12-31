import { spin as sunStoneSpin, validateBet as validateSunStoneBet } from './sun-stone/engine.js';
import { spin as vault777Spin, validateBet as validateVault777Bet } from './vault-777/engine.js';
import { roll as diceClassicRoll, validateBet as validateDiceClassicBet } from './dice-classic/engine.js';

export const AUTHORITATIVE_GAMES = Object.freeze({
  'sun-stone': Object.freeze({
    reason: 'SUN_STONE_ROUND',
    actions: Object.freeze({
      spin: { validateBet: validateSunStoneBet, execute: sunStoneSpin }
    })
  }),
    'vault-777': Object.freeze({
    reason: 'VAULT_777_ROUND',
    actions: Object.freeze({
      spin: { validateBet: validateVault777Bet, execute: vault777Spin }
    })
  }),
  'dice-classic': Object.freeze({
    reason: 'DICE_CLASSIC_ROUND',
    actions: Object.freeze({
      roll: { validateBet: validateDiceClassicBet, execute: diceClassicRoll }
    })
  })
});

export function resolveGameAction(gameId, action) {
  const game = Object.prototype.hasOwnProperty.call(AUTHORITATIVE_GAMES, gameId)
    ? AUTHORITATIVE_GAMES[gameId]
    : null;
  if (!game) return null;

  const handler = Object.prototype.hasOwnProperty.call(game.actions, action)
    ? game.actions[action]
    : null;
  if (!handler) return null;

  return { reason: game.reason, ...handler };
}