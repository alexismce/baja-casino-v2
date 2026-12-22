import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameRegistry } from '../apps/web-gateway/public/core/GameRegistry.js';
import { validateManifest } from '../apps/web-gateway/public/core/manifestValidator.js';

test('validateManifest accepts authoritative and demoOnly manifests', () => {
  assert.deepEqual(
    validateManifest({ id: 'sun-stone', title: 'Sun Stone', mode: 'authoritative', entry: './games/sun-stone.js', minBet: 10, maxBet: 500 }),
    { ok: true, errors: [] }
  );
  assert.deepEqual(
    validateManifest({ id: 'poker-demo', title: 'Poker Lounge', mode: 'demoOnly', entry: './games/poker.js' }),
    { ok: true, errors: [] }
  );
});

test('validateManifest rejects invalid manifests', () => {
  assert.equal(validateManifest(null).ok, false);
  assert.equal(validateManifest({ id: 'BAD ID', title: 'X', mode: 'authoritative', entry: './a.js' }).ok, false);
  assert.equal(validateManifest({ id: 'x-game', title: 'X', mode: 'invalid', entry: './a.js' }).ok, false);
  assert.equal(validateManifest({ id: 'x-game', title: 'X', mode: 'demoOnly', entry: 'https://evil.example/a.js' }).ok, false);
  assert.equal(validateManifest({ id: 'x-game', title: 'X', mode: 'authoritative', entry: './a.js', minBet: 100, maxBet: 50 }).ok, false);
});

test('GameRegistry blocks duplicates unless replace=true and exposes demoOnly flag', () => {
  const reg = createGameRegistry();
  reg.register({ id: 'sun-stone', title: 'Sun Stone', mode: 'authoritative', entry: './sun.js' });
  reg.register({ id: 'poker', title: 'Poker', mode: 'demoOnly', entry: './poker.js' });

  assert.throws(() => reg.register({ id: 'sun-stone', title: 'Dup', mode: 'authoritative', entry: './sun.js' }));
  assert.equal(reg.get('poker').demoOnly, true);
  assert.equal(reg.list({ includeDemo: false }).length, 1);
  assert.equal(reg.list({ includeDemo: false })[0].id, 'sun-stone');

  const replaced = reg.register(
    { id: 'poker', title: 'Poker v2', mode: 'demoOnly', entry: './poker2.js' },
    { replace: true }
  );
  assert.equal(replaced.title, 'Poker v2');
});
