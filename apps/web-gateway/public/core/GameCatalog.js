import { createGameRegistry } from './GameRegistry.js';
import { validateManifest } from './manifestValidator.js';

export const CATALOG_URL = '/games/catalog.json';

const GAME_ID = /^[a-z0-9][a-z0-9_-]{1,63}$/;

const MAX_CARTRIDGES = 200;

function assertGameId(id) {
  if (
    typeof id !== 'string' ||
    !GAME_ID.test(id)
  ) {
    throw new Error('Invalid game ID');
  }
}

export function getManifestPath(gameId) {
  assertGameId(gameId);

  return `/games/${gameId}/manifest.json`;
}

export function getCartridgeEntry(gameId) {
  assertGameId(gameId);

  return `/games/${gameId}/index.js`;
}

export function getCartridgeStylesheet(gameId) {
  assertGameId(gameId);

  return `/games/${gameId}/theme.css`;
}

export function validateCatalog(catalog) {
  if (
    !catalog ||
    typeof catalog !== 'object' ||
    Array.isArray(catalog)
  ) {
    throw new Error('Invalid game catalog');
  }

  if (catalog.version !== 1) {
    throw new Error('Unsupported catalog version');
  }

  if (!Array.isArray(catalog.games)) {
    throw new Error('Catalog games must be an array');
  }

  if (catalog.games.length > MAX_CARTRIDGES) {
    throw new Error('Catalog exceeds maximum size');
  }

  const seen = new Set();

  return catalog.games.map(record => {
    if (
      !record ||
      typeof record !== 'object' ||
      Array.isArray(record)
    ) {
      throw new Error('Invalid catalog record');
    }

    assertGameId(record.id);

    if (seen.has(record.id)) {
      throw new Error(`Duplicate game ID: ${record.id}`);
    }

    seen.add(record.id);

    const expected = getManifestPath(record.id);

    if (record.manifest !== expected) {
      throw new Error(
        `Invalid manifest path: ${record.id}`
      );
    }

    return Object.freeze({
      id: record.id,
      manifest: expected
    });
  });
}

export function validateCartridgeManifest(
  gameId,
  manifest
) {
  assertGameId(gameId);

  if (
    !manifest ||
    typeof manifest !== 'object' ||
    Array.isArray(manifest)
  ) {
    throw new Error(`Invalid cartridge manifest: ${gameId}`);
  }

  if (manifest.id !== gameId) {
    throw new Error(`Manifest ID mismatch: ${gameId}`);
  }

  const validation = validateManifest(manifest);

  if (!validation.ok) {
    throw new Error(
      `Invalid manifest: ${validation.errors.join('; ')}`
    );
  }

  if (manifest.entry !== './index.js') {
    throw new Error(
      `Unsupported cartridge entry: ${gameId}`
    );
  }

  if (
    manifest.stylesheet !== undefined &&
    manifest.stylesheet !== './theme.css'
  ) {
    throw new Error(
      `Unsupported cartridge stylesheet: ${gameId}`
    );
  }

  if (manifest.economy?.currency !== 'VC') {
    throw new Error(
      `Unsupported cartridge currency: ${gameId}`
    );
  }

  const isDemo = manifest.mode === 'demoOnly';

  if (manifest.demoOnly !== isDemo) {
    throw new Error(
      `Inconsistent demo flag: ${gameId}`
    );
  }

  if (
    manifest.economy.authoritativeSettlement !== !isDemo
  ) {
    throw new Error(
      `Inconsistent settlement mode: ${gameId}`
    );
  }

  // Existing demo cartridges cannot self-promote
  // through changes to their public manifests.
  if (
    (gameId === 'poker' || gameId === 'candy-cluster') &&
    !isDemo
  ) {
    throw new Error(
      `Cartridge must remain demo-only: ${gameId}`
    );
  }

  return {
    ...manifest,

    ui: Object.freeze({
      ...(manifest.ui ?? {})
    }),

    economy: Object.freeze({
      ...manifest.economy
    })
  };
}

async function readJson(fetchFn, path) {
  const response = await fetchFn(path, {
    method: 'GET',
    credentials: 'same-origin',
    redirect: 'error',
    cache: 'no-store'
  });

  if (
    !response ||
    !response.ok ||
    typeof response.json !== 'function'
  ) {
    throw new Error(
      `Unable to load catalog resource: ${path}`
    );
  }

  return response.json();
}

export async function loadGameCatalog({
  fetchFn = globalThis.fetch
} = {}) {
  if (typeof fetchFn !== 'function') {
    throw new TypeError('GameCatalog requires a fetch function');
  }

  const catalog = await readJson(
    fetchFn,
    CATALOG_URL
  );

  const records = validateCatalog(catalog);

  const registry = createGameRegistry();

  const manifests = await Promise.all(
    records.map(async record => {
      const manifest = await readJson(
        fetchFn,
        record.manifest
      );

      return validateCartridgeManifest(
        record.id,
        manifest
      );
    })
  );

  for (const manifest of manifests) {
    registry.register(manifest);
  }

  return registry;
}
