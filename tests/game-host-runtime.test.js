import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createGameRegistry
} from '../apps/web-gateway/public/core/GameRegistry.js';

import {
  createGameHost
} from '../apps/web-gateway/public/core/GameHost.js';

function makeRegistry() {
  const registry = createGameRegistry();

  registry.register({
    id: 'poker',
    title: 'Poker Demo',
    mode: 'demoOnly',
    entry: './index.js',
    ui: {
      primaryAction: 'deal'
    }
  });

  registry.register({
    id: 'candy-cluster',
    title: 'Candy Cluster',
    mode: 'demoOnly',
    entry: './index.js',
    ui: {
      primaryAction: 'swap'
    }
  });

  return registry;
}

function makeInstance(overrides = {}) {
  return {
    async mount() {},
    async unmount() {},
    ...overrides
  };
}

test('GameHost exposes primarySpace for keyboardGuard', () => {
  const host = createGameHost({
    registry: makeRegistry(),
    loader: async () => makeInstance()
  });

  assert.equal(typeof host.primarySpace, 'function');
  assert.equal(host.primarySpace(), undefined);
});

test('GameHost primarySpace sends manifest primaryAction', async () => {
  const actions = [];

  const host = createGameHost({
    registry: makeRegistry(),
    rootEl: {},

    loader: async () => makeInstance({
      onAction(action) {
        actions.push(action);
      }
    })
  });

  await host.load('poker');

  await host.primarySpace();

  assert.deepEqual(actions, ['deal']);
});

test('GameHost keyboard action is ignored after unmount', async () => {
  const actions = [];

  const host = createGameHost({
    registry: makeRegistry(),
    rootEl: {},

    loader: async () => makeInstance({
      onAction(action) {
        actions.push(action);
      }
    })
  });

  await host.load('poker');

  await host.unmount();

  await host.primarySpace();

  assert.deepEqual(actions, []);

  assert.deepEqual(host.getState(), {
    activeGameId: null,
    demoOnly: false,
    mode: null
  });
});

test('GameHost emits game:unmounted exactly once', async () => {
  const events = [];

  const host = createGameHost({
    registry: makeRegistry(),
    rootEl: {},

    eventBus: {
      emit(name, payload) {
        events.push({ name, payload });
      }
    },

    loader: async () => makeInstance()
  });

  await host.load('poker');

  await host.unmount();

  await host.unmount();

  const unmountEvents = events.filter(
    event => event.name === 'game:unmounted'
  );

  assert.equal(unmountEvents.length, 1);

  assert.equal(
    unmountEvents[0].payload.gameId,
    'poker'
  );
});

test('GameHost cancels pending loader when returning to lobby', async () => {
  let resolveLoader;

  let mounted = 0;
  let unmounted = 0;

  const host = createGameHost({
    registry: makeRegistry(),
    rootEl: {},

    loader: async () => {
      await new Promise(resolve => {
        resolveLoader = resolve;
      });

      return makeInstance({
        async mount() {
          mounted++;
        },

        async unmount() {
          unmounted++;
        }
      });
    }
  });

  const pending = host.load('poker');

  await new Promise(resolve => setImmediate(resolve));

  await host.unmount();

  resolveLoader();

  const result = await pending;

  assert.equal(result.stale, true);
  assert.equal(mounted, 0);
  assert.equal(unmounted, 1);
  assert.equal(host.getState().activeGameId, null);
});

test('GameHost rejects missing cartridge instances', async () => {
  const host = createGameHost({
    registry: makeRegistry(),
    rootEl: {},
    loader: async () => null
  });

  await assert.rejects(
    host.load('poker'),
    /Invalid cartridge lifecycle/
  );

  assert.equal(host.getState().activeGameId, null);
});

test('GameHost rejects incompatible cartridge lifecycle', async () => {
  const host = createGameHost({
    registry: makeRegistry(),
    rootEl: {},

    loader: async () => ({
      async mount() {}
    })
  });

  await assert.rejects(
    host.load('poker'),
    /Invalid cartridge lifecycle/
  );
});

test('GameHost rejects missing game container', async () => {
  const host = createGameHost({
    registry: makeRegistry(),
    loader: async () => makeInstance()
  });

  await assert.rejects(
    host.load('poker'),
    /Missing game mount container/
  );
});

test('GameHost cleans up a failed mount', async () => {
  let cleanupCount = 0;

  const events = [];

  const host = createGameHost({
    registry: makeRegistry(),
    rootEl: {},

    eventBus: {
      emit(name, payload) {
        events.push({ name, payload });
      }
    },

    loader: async () => makeInstance({
      async mount() {
        throw new Error('Test mount failure');
      },

      async unmount() {
        cleanupCount++;
      }
    })
  });

  await assert.rejects(
    host.load('poker'),
    /Test mount failure/
  );

  assert.equal(cleanupCount, 1);

  assert.equal(host.getState().activeGameId, null);

  assert.equal(events.at(-1).name, 'game:error');

  assert.equal(
    events.at(-1).payload.code,
    'GAME_LOAD_FAILED'
  );
});

test('GameHost rejects unknown games without changing active game', async () => {
  const host = createGameHost({
    registry: makeRegistry(),
    rootEl: {},
    loader: async () => makeInstance()
  });

  await host.load('poker');

  await assert.rejects(
    host.load('unknown-game'),
    /Unknown game/
  );

  assert.equal(host.getState().activeGameId, 'poker');
});

test('GameHost delegates keyboard action through onEvent fallback', async () => {
  const events = [];

  const host = createGameHost({
    registry: makeRegistry(),
    rootEl: {},

    loader: async () => makeInstance({
      onEvent(name, payload) {
        events.push({ name, payload });
      }
    })
  });

  await host.load('candy-cluster');

  host.primarySpace();

  assert.deepEqual(events, [
    {
      name: 'game:action',
      payload: {
        action: 'swap',
        source: 'keyboard'
      }
    }
  ]);
});
