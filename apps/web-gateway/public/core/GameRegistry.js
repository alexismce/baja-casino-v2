import { validateManifest } from './manifestValidator.js';

export function createGameRegistry() {
  const entries = new Map();

  function register(manifest, { replace = false } = {}) {
    const check = validateManifest(manifest);
    if (!check.ok) {
      throw new Error(`Invalid game manifest: ${check.errors.join('; ')}`);
    }

    if (entries.has(manifest.id) && !replace) {
      throw new Error(`Game already registered: ${manifest.id}`);
    }

    const record = Object.freeze({
      ...manifest,
      demoOnly: manifest.mode === 'demoOnly'
    });
    entries.set(manifest.id, record);
    return record;
  }

  function get(gameId) {
    return entries.get(gameId) ?? null;
  }

  function has(gameId) {
    return entries.has(gameId);
  }

  function list({ includeDemo = true } = {}) {
    const all = Array.from(entries.values());
    return includeDemo ? all : all.filter((m) => !m.demoOnly);
  }

  return { register, get, has, list };
}
