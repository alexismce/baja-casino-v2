import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../apps/web-gateway/public/core/EventBus.js';
import { WalletStore } from '../apps/web-gateway/public/core/WalletStore.js';

if (!globalThis.document) {
  globalThis.document = { getElementById: () => null };
}

test('EventBus emits and receives events', (t) => {
  const bus = new EventBus();
  const seen = [];
  bus.on('test:event', (v) => seen.push(v));
  bus.emit('test:event', 1);
  bus.emit('test:event', 2);
  assert.deepEqual(seen, [1, 2]);
});

test('EventBus off() stops delivery', (t) => {
  const bus = new EventBus();
  const seen = [];
  const off = bus.on('ping', (v) => seen.push(v));
  bus.emit('ping', 1);
  off();
  bus.emit('ping', 2);
  assert.deepEqual(seen, [1]);
});

test('EventBus supports multiple subscribers for same event', (t) => {
  const bus = new EventBus();
  const a = [], b = [];
  bus.on('multi', (v) => a.push(v));
  bus.on('multi', (v) => b.push(v));
  bus.emit('multi', 'x');
  assert.deepEqual(a, ['x']);
  assert.deepEqual(b, ['x']);
});

test('EventBus emit to unknown event does not throw', (t) => {
  const bus = new EventBus();
  assert.doesNotThrow(() => bus.emit('nonexistent', {}));
});

test('EventBus subscriber errors do not break other subscribers', (t) => {
  const bus = new EventBus();
  const seen = [];
  bus.on('boom', () => { throw new Error('subscriber failure'); });
  bus.on('boom', (v) => seen.push(v));
  assert.doesNotThrow(() => bus.emit('boom', 'ok'));
  assert.deepEqual(seen, ['ok']);
});

test('WalletStore.sync should NOT re-subscribe by calling sync again (feedback loop prevention)', (t) => {
  // This test documents the correct ownership: wallet:sync is observer-only.
  // A subscriber that calls WalletStore.sync() inside a wallet:sync handler
  // would create: sync -> emit wallet:sync -> sync -> emit wallet:sync -> ...
  // We assert that WalletStore.sync itself never subscribes to wallet:sync.
  const bus = new EventBus();
  const store = new WalletStore(bus);
  let syncCalls = 0;
  bus.on('wallet:sync', () => { syncCalls++; /* observer only: do NOT call store.sync() */ });
  store.sync({ newBalance: 100 });
  assert.equal(syncCalls, 1);
  assert.equal(store.getBalance(), 100);
});