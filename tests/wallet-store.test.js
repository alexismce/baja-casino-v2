import test from 'node:test';
import assert from 'node:assert/strict';
import { WalletStore } from '../apps/web-gateway/public/core/WalletStore.js';

// Stub document for WalletStore.sync which calls document.getElementById
if (!globalThis.document) {
  globalThis.document = { getElementById: () => null };
}

function makeBus() {
  const emitted = [];
  return {
    emit(event, payload) { emitted.push({ event, payload }); },
    emitted
  };
}

function makeBalanceEl() {
  return { textContent: '' };
}

test('WalletStore accepts zero balance', (t) => {
  const bus = makeBus();
  const store = new WalletStore(bus);
  store.sync({ newBalance: 0 });
  assert.equal(store.getBalance(), 0);
  assert.equal(bus.emitted.length, 1);
  assert.equal(bus.emitted[0].event, 'wallet:sync');
});

test('WalletStore accepts valid positive safe integers', (t) => {
  const bus = makeBus();
  const store = new WalletStore(bus);
  store.sync({ newBalance: 2513 });
  assert.equal(store.getBalance(), 2513);
});

test('WalletStore rejects negative balance', (t) => {
  const bus = makeBus();
  const store = new WalletStore(bus);
  assert.throws(() => store.sync({ newBalance: -1 }), /Invalid wallet balance/);
  assert.equal(store.getBalance(), 0, 'previous balance preserved after invalid input');
});

test('WalletStore rejects NaN', (t) => {
  const bus = makeBus();
  const store = new WalletStore(bus);
  assert.throws(() => store.sync({ newBalance: NaN }), /Invalid wallet balance/);
  assert.equal(store.getBalance(), 0);
});

test('WalletStore rejects Infinity', (t) => {
  const bus = makeBus();
  const store = new WalletStore(bus);
  assert.throws(() => store.sync({ newBalance: Infinity }), /Invalid wallet balance/);
  assert.equal(store.getBalance(), 0);
});

test('WalletStore rejects decimals', (t) => {
  const bus = makeBus();
  const store = new WalletStore(bus);
  assert.throws(() => store.sync({ newBalance: 10.5 }), /Invalid wallet balance/);
  assert.equal(store.getBalance(), 0);
});

test('WalletStore rejects unsafe integers', (t) => {
  const bus = makeBus();
  const store = new WalletStore(bus);
  assert.throws(() => store.sync({ newBalance: Number.MAX_SAFE_INTEGER + 1 }), /Invalid wallet balance/);
  assert.equal(store.getBalance(), 0);
});

test('WalletStore formats displayed balance', (t) => {
  const bus = makeBus();
  const el = makeBalanceEl();
  globalThis.document.getElementById = () => el;
  const store = new WalletStore(bus);
  store.sync({ newBalance: 2513 });
  assert.equal(el.textContent, '2,513');
});

test('WalletStore emits one notification per accepted update', (t) => {
  const bus = makeBus();
  const store = new WalletStore(bus);
  store.sync({ newBalance: 100 });
  store.sync({ newBalance: 150 });
  assert.equal(bus.emitted.length, 2);
  assert.equal(bus.emitted[0].payload.balance, 100);
  assert.equal(bus.emitted[1].payload.balance, 150);
  assert.equal(bus.emitted[1].payload.deltaVC, 0);
});

test('WalletStore carries deltaVC and roundId in event', (t) => {
  const bus = makeBus();
  const store = new WalletStore(bus);
  store.sync({ newBalance: 2463, roundId: 'round-42', deltaVC: -50 });
  const ev = bus.emitted[0];
  assert.equal(ev.payload.roundId, 'round-42');
  assert.equal(ev.payload.deltaVC, -50);
});

test('WalletStore preserves previous balance after invalid input', (t) => {
  const bus = makeBus();
  const store = new WalletStore(bus);
  store.sync({ newBalance: 500 });
  assert.throws(() => store.sync({ newBalance: -10 }));
  assert.equal(store.getBalance(), 500);
  assert.equal(bus.emitted.length, 1, 'only the valid sync emitted');
});