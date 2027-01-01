import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import {
  CATALOG_URL,
  getManifestPath,
  getCartridgeEntry,
  getCartridgeStylesheet,
  validateCatalog,
  validateCartridgeManifest,
  loadGameCatalog
} from '../apps/web-gateway/public/core/GameCatalog.js';

function catalog() {
  return {
    version: 1,

    games: [
      {
        id: 'poker',
        manifest: '/games/poker/manifest.json'
      },

      {
        id: 'candy-cluster',
        manifest: '/games/candy-cluster/manifest.json'
      }
    ]
  };
}

function manifest(id = 'poker') {
  return {
    id,
    title: 'Local Game',
    mode: 'demoOnly',
    demoOnly: true,
    entry: './index.js',

    ui: {
      primaryAction: 'deal'
    },

    economy: {
      currency: 'VC',
      authoritativeSettlement: false
    }
  };
}

function mockFetch() {
  return async path => {
    const resources = {
      '/games/catalog.json': catalog(),

      '/games/poker/manifest.json':
        manifest('poker'),

      '/games/candy-cluster/manifest.json':
        manifest('candy-cluster')
    };

    return {
      ok: Object.hasOwn(resources, path),
      json: async () => resources[path]
    };
  };
}

test('GameCatalog exposes canonical resource paths', () => {
  assert.equal(
    CATALOG_URL,
    '/games/catalog.json'
  );

  assert.equal(
    getManifestPath('poker'),
    '/games/poker/manifest.json'
  );

  assert.equal(
    getCartridgeEntry('poker'),
    '/games/poker/index.js'
  );

  assert.equal(
    getCartridgeStylesheet('poker'),
    '/games/poker/theme.css'
  );
});

test('GameCatalog validates catalog records', () => {
  const records = validateCatalog(catalog());

  assert.equal(records.length, 2);

  assert.equal(records[0].id, 'poker');

  assert.equal(Object.isFrozen(records[0]), true);
});

test('GameCatalog rejects duplicate game IDs', () => {
  const data = catalog();

  data.games.push(data.games[0]);

  assert.throws(
    () => validateCatalog(data),
    /Duplicate game ID/
  );
});

test('GameCatalog rejects unsupported schema versions', () => {
  const data = catalog();

  data.version = 999;

  assert.throws(
    () => validateCatalog(data),
    /Unsupported catalog version/
  );
});

test('GameCatalog rejects malformed catalog structures', () => {
  assert.throws(() => validateCatalog(null));

  assert.throws(() => validateCatalog([]));

  assert.throws(() => validateCatalog({
    version: 1,
    games: {}
  }));
});

test('GameCatalog rejects excessive catalog sizes', () => {
  assert.throws(
    () => validateCatalog({
      version: 1,
      games: Array.from({ length: 201 }, () => ({}))
    }),
    /maximum size/
  );
});

test('GameCatalog rejects external manifest URLs', () => {
  const data = catalog();

  data.games[0].manifest =
    'https://example.invalid/poker.json';

  assert.throws(
    () => validateCatalog(data),
    /Invalid manifest path/
  );
});

test('GameCatalog rejects path traversal and URL-like game IDs', () => {
  const invalid = [
    '../poker',
    'poker/../../engine',
    '/absolute',
    '//example.invalid',
    'file:test',
    'poker%2Ftest',
    'poker?x=1',
    'poker#test',
    'BAD ID',
    'poker\\test'
  ];

  for (const id of invalid) {
    assert.throws(
      () => getCartridgeEntry(id),
      /Invalid game ID/
    );
  }
});

test('GameCatalog rejects mismatched cartridge identity', () => {
  assert.throws(
    () => validateCartridgeManifest(
      'poker',
      manifest('candy-cluster')
    ),
    /Manifest ID mismatch/
  );
});

test('GameCatalog rejects unsafe cartridge entry paths', () => {
  const entries = [
    '../index.js',
    '/games/poker/index.js',
    '//example.invalid/game.js',
    'https://example.invalid/game.js',
    './other.js',
    './index.js?test=1'
  ];

  for (const entry of entries) {
    const data = manifest();

    data.entry = entry;

    assert.throws(
      () => validateCartridgeManifest('poker', data)
    );
  }
});

test('GameCatalog rejects unapproved stylesheets', () => {
  const data = manifest();

  data.stylesheet = '../unapproved.css';

  assert.throws(
    () => validateCartridgeManifest('poker', data),
    /Unsupported cartridge stylesheet/
  );
});

test('GameCatalog enforces VC-only currency', () => {
  const data = manifest();

  data.economy.currency = 'NOT_VC';

  assert.throws(
    () => validateCartridgeManifest('poker', data),
    /Unsupported cartridge currency/
  );
});

test('GameCatalog rejects inconsistent demo metadata', () => {
  const data = manifest();

  data.demoOnly = false;

  assert.throws(
    () => validateCartridgeManifest('poker', data),
    /Inconsistent demo flag/
  );
});

test('GameCatalog rejects demo settlement enablement', () => {
  const data = manifest();

  data.economy.authoritativeSettlement = true;

  assert.throws(
    () => validateCartridgeManifest('poker', data),
    /Inconsistent settlement mode/
  );
});

test('GameCatalog prevents Poker and Candy from self-promoting', () => {
  for (const id of ['poker', 'candy-cluster']) {
    const data = manifest(id);

    data.mode = 'authoritative';
    data.demoOnly = false;
    data.economy.authoritativeSettlement = true;

    assert.throws(
      () => validateCartridgeManifest(id, data),
      /must remain demo-only/
    );
  }
});

test('GameCatalog loads a registry using mocked resources', async () => {
  const registry = await loadGameCatalog({
    fetchFn: mockFetch()
  });

  assert.equal(registry.list().length, 2);

  assert.equal(registry.has('poker'), true);

  assert.equal(registry.has('candy-cluster'), true);

  assert.equal(registry.get('poker').demoOnly, true);

  assert.equal(
    registry.list({ includeDemo: false }).length,
    0
  );
});

test('GameCatalog rejects failed resource responses', async () => {
  await assert.rejects(
    loadGameCatalog({
      fetchFn: async () => ({
        ok: false
      })
    }),
    /Unable to load catalog resource/
  );
});

test('GameCatalog rejects invalid JSON responses', async () => {
  await assert.rejects(
    loadGameCatalog({
      fetchFn: async () => ({
        ok: true,

        json: async () => {
          throw new SyntaxError('Invalid JSON');
        }
      })
    }),
    /Invalid JSON/
  );
});

test('GameCatalog rejects missing fetch implementation', async () => {
  await assert.rejects(
    loadGameCatalog({
      fetchFn: null
    }),
    /fetch function/
  );
});

test('GameCatalog validates actual repository manifests and entries', async () => {
  const rawCatalog = await readFile(
    new URL('../games/catalog.json', import.meta.url),
    'utf8'
  );

  const records = validateCatalog(
    JSON.parse(rawCatalog)
  );

  assert.equal(records.length, 14);

  for (const record of records) {
    const rawManifest = await readFile(
      new URL(
        `../games/${record.id}/manifest.json`,
        import.meta.url
      ),
      'utf8'
    );

    const validated = validateCartridgeManifest(
      record.id,
      JSON.parse(rawManifest)
    );

    assert.equal(validated.mode, 'demoOnly');

    assert.equal(
      validated.economy.authoritativeSettlement,
      false
    );

    const entry = await readFile(
      new URL(
        `../games/${record.id}/index.js`,
        import.meta.url
      ),
      'utf8'
    );

    assert.ok(entry.length > 0);
  }
});

