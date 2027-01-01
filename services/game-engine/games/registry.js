import { spin as sunStoneSpin, validateBet as validateSunStoneBet } from './sun-stone/engine.js';
import { spin as vault777Spin, validateBet as validateVault777Bet } from './vault-777/engine.js';
import { roll as diceClassicRoll, validateBet as validateDiceClassicBet, parseOptions as parseDiceOptions } from './dice-classic/engine.js';
import { spin as phantomTouchmanSpin, validateBet as validatePhantomTouchmanBet, parseOptions as parsePhantomTouchmanOptions } from './phantom-touchman/engine.js';
import {
  deal as blackjackDeal,
  hit as blackjackHit,
  stand as blackjackStand,
  doubleDown as blackjackDouble,
  validateBet as validateBlackjackBet,
  parseOptions as parseBlackjackOptions
} from './blackjack-classic/engine.js';

const noOptions = () => ({ ok: true, options: {} });

export const AUTHORITATIVE_GAMES = Object.freeze({
  'sun-stone': Object.freeze({
    reason: 'SUN_STONE_ROUND',
    actions: Object.freeze({
      spin: { validateBet: validateSunStoneBet, parseOptions: noOptions, execute: sunStoneSpin }
    })
  }),
  'vault-777': Object.freeze({
    reason: 'VAULT_777_ROUND',
    actions: Object.freeze({
      spin: { validateBet: validateVault777Bet, parseOptions: noOptions, execute: vault777Spin }
    })
  }),
  'dice-classic': Object.freeze({
    reason: 'DICE_CLASSIC_ROUND',
    actions: Object.freeze({
      roll: { validateBet: validateDiceClassicBet, parseOptions: parseDiceOptions, execute: diceClassicRoll }
    })
  }),
  'phantom-touchman': Object.freeze({
    reason: 'PHANTOM_TOUCHMAN_ROUND',
    actions: Object.freeze({
      spin: { validateBet: validatePhantomTouchmanBet, parseOptions: parsePhantomTouchmanOptions, execute: phantomTouchmanSpin }
    })
  }),
  'blackjack-classic': Object.freeze({
    reason: 'BLACKJACK_CLASSIC_ROUND',
    stateful: true,
    actions: Object.freeze({
      deal: { validateBet: validateBlackjackBet, parseOptions: parseBlackjackOptions, execute: blackjackDeal },
      hit: { validateBet: validateBlackjackBet, parseOptions: parseBlackjackOptions, execute: blackjackHit },
      stand: { validateBet: validateBlackjackBet, parseOptions: parseBlackjackOptions, execute: blackjackStand },
      double: { validateBet: validateBlackjackBet, parseOptions: parseBlackjackOptions, execute: blackjackDouble }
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