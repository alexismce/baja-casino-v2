import test from 'node:test';
import assert from 'node:assert/strict';
import { spin, validateBet } from '../services/game-engine/games/vault-777/engine.js';
import { resolveGameAction, AUTHORITATIVE_GAMES } from '../services/game-engine/games/registry.js';

test('vault-777 validateBet accepts allowed safe integers only', () => {
  for (const bet of [10, 25, 50, 100, 250]) {
    assert.equal(validateBet(bet), true, `expected ${bet} to be valid`);
  }
  for (const bad of [0, -10, 15, 500, 10.5, NaN, Infinity, '10', null]) {
    assert.equal(validateBet(bad), false, `expected ${String(bad)} to be invalid`);
  }
});

test('vault-777 spin returns valid 3-reel shape and throws on invalid bet', () => {
  assert.throws(() => spin(999), /INVALID_BET/);

  const res = spin(25);
  assert.ok(Array.isArray(res.reels));
  assert.equal(res.reels.length, 3);
  assert.ok(['none', 'pair', 'triple'].includes(res.matchType));
  assert.equal(typeof res.multiplier, 'number');
  assert.equal(typeof res.payout, 'number');
  assert.ok(res.payout >= 0);

  if (res.matchType === 'none') {
    assert.equal(res.payout, 0);
    assert.equal(res.multiplier, 0);
  } else {
    assert.ok(res.payout > 0);
    assert.equal(res.multiplier, Math.floor(res.payout / 25));
  }
});

test('registry resolves sun-stone and vault-777 and rejects unknown/prototype keys', () => {
  assert.ok(AUTHORITATIVE_GAMES['sun-stone']);
  assert.ok(AUTHORITATIVE_GAMES['vault-777']);

  const sun = resolveGameAction('sun-stone', 'spin');
  assert.equal(sun.reason, 'SUN_STONE_ROUND');
  assert.equal(typeof sun.validateBet, 'function');
  assert.equal(typeof sun.execute, 'function');

  const vault = resolveGameAction('vault-777', 'spin');
  assert.equal(vault.reason, 'VAULT_777_ROUND');
  assert.equal(typeof vault.validateBet, 'function');
  assert.equal(typeof vault.execute, 'function');

  assert.equal(resolveGameAction('unknown-game', 'spin'), null);
  assert.equal(resolveGameAction('vault-777', 'cashout'), null);
  assert.equal(resolveGameAction('toString', 'spin'), null);
  assert.equal(resolveGameAction('__proto__', 'spin'), null);
});