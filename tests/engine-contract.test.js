import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePath } from '../services/game-engine/security/verifySignature.js';
import { validateBet, spin } from '../services/game-engine/games/sun-stone/engine.js';
import { EVENTS, canSendPrivateMessage } from '../packages/shared-contracts/events.js';
import { EventBus } from '../packages/game-sdk/EventBus.js';

test('normalizePath strips query strings', () => {
  assert.equal(normalizePath('/internal/actions?foo=1'), '/internal/actions');
  assert.equal(normalizePath('/internal/wallet'), '/internal/wallet');
});

test('sun-stone bet validation and spin shape', () => {
  assert.equal(validateBet(25), true);
  assert.equal(validateBet(7), false);
  const res = spin(25);
  assert.equal(res.grid.length, 5);
  assert.ok(res.grid.every((col) => col.length === 3));
  assert.ok(res.payout >= 0);
});

test('social DM guard blocks self and shared active round', () => {
  assert.equal(canSendPrivateMessage({ id: 'u1' }, { id: 'u1' }), false);
  assert.equal(canSendPrivateMessage({ id: 'u1', activeRoundId: 'r1' }, { id: 'u2', activeRoundId: 'r1' }), false);
  assert.equal(canSendPrivateMessage({ id: 'u1', activeRoundId: 'r1' }, { id: 'u2', activeRoundId: 'r2' }), true);
  assert.equal(EVENTS.GAME_ACTION, 'dock:action');
});

test('EventBus emits and unsubscribes cleanly', () => {
  const bus = new EventBus();
  const seen = [];
  const off = bus.on('ping', (v) => seen.push(v));
  bus.emit('ping', 1);
  off();
  bus.emit('ping', 2);
  assert.deepEqual(seen, [1]);
});
