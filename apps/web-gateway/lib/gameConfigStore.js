import fs from 'node:fs';
import path from 'node:path';
import { AUTHORITATIVE_GAMES } from '../../../services/game-engine/games/registry.js';

export const MIN_RTP_BPS = 7500;
export const MAX_RTP_BPS = 9950;
const MAX_AUDIT_ENTRIES = 120;

function readJsonSafe(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

export const DEFAULT_GAME_RTP_BPS = Object.freeze({
  'sun-stone': 9600,
  'vault-777': 9550,
  'phantom-touchman': 9550,
  'dice-classic': 9800,
  'blackjack-classic': 9850,
  'roulette-european': 9730,
  'baccarat-lounge': 9890,
  'video-poker-jacks': 9950
});

export function loadCatalogDefaults(catalogFile = path.resolve(process.cwd(), 'games/catalog.json')) {
  const gamesDir = path.dirname(catalogFile);
  const catalog = readJsonSafe(catalogFile);
  const entries = Array.isArray(catalog?.games) ? catalog.games : [];
  const defaults = new Map();

  for (const rec of entries) {
    const id = typeof rec?.id === 'string' ? rec.id.trim() : '';
    if (!id || !/^[a-z0-9][a-z0-9_-]{1,63}$/.test(id)) continue;

    const manifestPath = path.resolve(gamesDir, id, 'manifest.json');
    if (!manifestPath.startsWith(gamesDir + path.sep)) continue;
    const manifest = readJsonSafe(manifestPath) || {};
    const econ = manifest.economy || {};
    const isAuthoritativeRegistered = Object.prototype.hasOwnProperty.call(AUTHORITATIVE_GAMES, id);
    const availableBets = Array.isArray(econ.availableBets) && econ.availableBets.length
      ? econ.availableBets.filter((n) => Number.isSafeInteger(n) && n > 0)
      : [10, 25, 50, 100, 250, 500];
    const minBet = Number.isSafeInteger(econ.minBet) && econ.minBet > 0 ? econ.minBet : Math.min(...availableBets);
    const maxBet = Number.isSafeInteger(econ.maxBet) && econ.maxBet >= minBet ? econ.maxBet : Math.max(...availableBets);
    const fallbackRtpBps = Object.prototype.hasOwnProperty.call(DEFAULT_GAME_RTP_BPS, id)
      ? DEFAULT_GAME_RTP_BPS[id]
      : 9600;
    const rtpBps = Number.isSafeInteger(econ.rtpBps) && econ.rtpBps >= MIN_RTP_BPS && econ.rtpBps <= MAX_RTP_BPS
      ? econ.rtpBps
      : fallbackRtpBps;

    defaults.set(id, {
      game_id: id,
      title: String(manifest.title || id),
      category: String(manifest.category || manifest.ui?.category || 'slots'),
      thumb: String(manifest.thumb || manifest.ui?.thumb || ''),
      enabled: manifest.enabled !== false,
      demo_only: !isAuthoritativeRegistered ? true : manifest.mode !== 'authoritative',
      rtp_bps: rtpBps,
      default_rtp_bps: rtpBps,
      house_edge_bps: 10000 - rtpBps,
      min_bet: minBet,
      max_bet: maxBet,
      available_bets: availableBets,
      maintenance_msg: null,
      updated_by: 'catalog-default',
      updated_at: null,
      authoritativeRegistered: isAuthoritativeRegistered
    });
  }

  return defaults;
}

export function createGameConfigStore({ pgPool = null, redis = null, catalogFile } = {}) {
  const defaults = loadCatalogDefaults(catalogFile);
  const memoryOverrides = new Map();
  const memoryAudit = [];

  function hasPg() {
    return Boolean(pgPool && typeof pgPool.query === 'function');
  }

  function mergeRow(base, row) {
    if (!row) return { ...base };
    const rtpBps = Number.isSafeInteger(Number(row.rtp_bps))
      ? Math.max(MIN_RTP_BPS, Math.min(MAX_RTP_BPS, Number(row.rtp_bps)))
      : base.rtp_bps;
    const minBet = Number.isSafeInteger(Number(row.min_bet)) && Number(row.min_bet) > 0
      ? Number(row.min_bet)
      : base.min_bet;
    const maxBet = Number.isSafeInteger(Number(row.max_bet)) && Number(row.max_bet) >= minBet
      ? Number(row.max_bet)
      : Math.max(minBet, base.max_bet);
    const demoOnly = base.authoritativeRegistered ? Boolean(row.demo_only) : true;

    return {
      ...base,
      enabled: typeof row.enabled === 'boolean' ? row.enabled : base.enabled,
      demo_only: demoOnly,
      rtp_bps: rtpBps,
      house_edge_bps: 10000 - rtpBps,
      min_bet: minBet,
      max_bet: maxBet,
      maintenance_msg: row.maintenance_msg ? String(row.maintenance_msg).slice(0, 240) : null,
      updated_by: row.updated_by ? String(row.updated_by) : base.updated_by,
      updated_at: row.updated_at || base.updated_at
    };
  }

  function getStorageMode() {
    return hasPg() ? 'postgres' : 'memory';
  }

  async function readPgRows() {
    if (!hasPg()) return null;
    try {
      const { rows } = await pgPool.query(
        `SELECT game_id, enabled, demo_only, rtp_bps, house_edge_bps,
                min_bet, max_bet, maintenance_msg, updated_by, updated_at
         FROM game_configs
         ORDER BY game_id ASC`
      );
      return rows;
    } catch {
      return null;
    }
  }

  async function loadAll() {
    const merged = new Map();
    for (const [id, base] of defaults.entries()) {
      merged.set(id, mergeRow(base, memoryOverrides.get(id)));
    }

    const pgRows = await readPgRows();
    if (pgRows) {
      for (const row of pgRows) {
        const id = String(row.game_id || '').trim();
        const base = defaults.get(id);
        if (base) {
          merged.set(id, mergeRow(base, row));
        }
      }
    }

    return [...merged.values()].sort((a, b) => a.title.localeCompare(b.title));
  }

  async function get(gameId) {
    const id = String(gameId || '').trim();
    const base = defaults.get(id);
    if (!base) return null;

    if (hasPg()) {
      try {
        const { rows } = await pgPool.query(
          `SELECT game_id, enabled, demo_only, rtp_bps, house_edge_bps,
                  min_bet, max_bet, maintenance_msg, updated_by, updated_at
           FROM game_configs
           WHERE game_id = $1`,
          [id]
        );
        if (rows[0]) return mergeRow(base, rows[0]);
      } catch {
        // Fall through to memory override when table unavailable
      }
    }

    return mergeRow(base, memoryOverrides.get(id));
  }

  function recordMemoryAudit(gameId, action, before, after, actor) {
    memoryAudit.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      game_id: gameId,
      action,
      before_json: {
        enabled: before.enabled,
        demo_only: before.demo_only,
        rtp_bps: before.rtp_bps,
        min_bet: before.min_bet,
        max_bet: before.max_bet,
        maintenance_msg: before.maintenance_msg
      },
      after_json: {
        enabled: after.enabled,
        demo_only: after.demo_only,
        rtp_bps: after.rtp_bps,
        min_bet: after.min_bet,
        max_bet: after.max_bet,
        maintenance_msg: after.maintenance_msg
      },
      changed_by: actor,
      created_at: new Date().toISOString()
    });
    if (memoryAudit.length > MAX_AUDIT_ENTRIES) {
      memoryAudit.length = MAX_AUDIT_ENTRIES;
    }
  }

  async function update(gameId, updates, actor = 'admin') {
    const id = String(gameId || '').trim();
    const base = defaults.get(id);
    if (!base) return { error: 'GAME_NOT_FOUND', status: 404 };

    const before = await get(id);
    const nextDemoOnly = updates.demo_only !== undefined ? updates.demo_only : before.demo_only;
    if (nextDemoOnly === false && !base.authoritativeRegistered) {
      return { error: 'ENGINE_NOT_REGISTERED', status: 400 };
    }

    const next = {
      ...before,
      enabled: updates.enabled !== undefined ? updates.enabled : before.enabled,
      demo_only: nextDemoOnly,
      rtp_bps: updates.rtp_bps !== undefined ? updates.rtp_bps : before.rtp_bps,
      min_bet: updates.min_bet !== undefined ? updates.min_bet : before.min_bet,
      max_bet: updates.max_bet !== undefined ? updates.max_bet : before.max_bet,
      maintenance_msg: updates.maintenance_msg !== undefined ? updates.maintenance_msg : before.maintenance_msg,
      updated_by: actor,
      updated_at: new Date().toISOString()
    };
    next.house_edge_bps = 10000 - next.rtp_bps;

    if (next.min_bet > next.max_bet) {
      return { error: 'MIN_BET_EXCEEDS_MAX_BET', status: 400 };
    }

    let persistedInPg = false;
    if (hasPg() && typeof pgPool.connect === 'function') {
      const client = await pgPool.connect().catch(() => null);
      if (client) {
        try {
          await client.query('BEGIN');
          await client.query(
            `INSERT INTO game_configs (
               game_id, enabled, demo_only, rtp_bps, house_edge_bps,
               min_bet, max_bet, maintenance_msg, updated_by, updated_at
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())
             ON CONFLICT (game_id) DO UPDATE SET
               enabled = EXCLUDED.enabled,
               demo_only = EXCLUDED.demo_only,
               rtp_bps = EXCLUDED.rtp_bps,
               house_edge_bps = EXCLUDED.house_edge_bps,
               min_bet = EXCLUDED.min_bet,
               max_bet = EXCLUDED.max_bet,
               maintenance_msg = EXCLUDED.maintenance_msg,
               updated_by = EXCLUDED.updated_by,
               updated_at = now()`,
            [
              id,
              next.enabled,
              next.demo_only,
              next.rtp_bps,
              next.house_edge_bps,
              next.min_bet,
              next.max_bet,
              next.maintenance_msg,
              actor
            ]
          );
          await client.query(
            `INSERT INTO game_config_audit (game_id, action, before_json, after_json, changed_by)
             VALUES ($1, 'PATCH_CONFIG', $2::jsonb, $3::jsonb, $4)`,
            [id, JSON.stringify(before), JSON.stringify(next), actor]
          );
          await client.query('COMMIT');
          persistedInPg = true;
        } catch (err) {
          await client.query('ROLLBACK').catch(() => {});
          console.error('[gameConfigStore] Postgres update failed, using memory override:', err.message);
        } finally {
          client.release();
        }
      }
    }

    memoryOverrides.set(id, {
      enabled: next.enabled,
      demo_only: next.demo_only,
      rtp_bps: next.rtp_bps,
      min_bet: next.min_bet,
      max_bet: next.max_bet,
      maintenance_msg: next.maintenance_msg,
      updated_by: next.updated_by,
      updated_at: next.updated_at
    });
    recordMemoryAudit(id, 'PATCH_CONFIG', before, next, actor);

    if (redis && typeof redis.del === 'function') {
      await redis.del(`game_config:${id}`).catch(() => {});
    }

    return {
      game: next,
      storageMode: persistedInPg ? 'postgres' : 'memory'
    };
  }

  async function reset(gameId, actor = 'admin') {
    const id = String(gameId || '').trim();
    const base = defaults.get(id);
    if (!base) return { error: 'GAME_NOT_FOUND', status: 404 };

    return update(
      id,
      {
        enabled: base.enabled,
        demo_only: base.demo_only,
        rtp_bps: base.rtp_bps,
        min_bet: base.min_bet,
        max_bet: base.max_bet,
        maintenance_msg: null
      },
      actor
    );
  }

  async function getAudit(limit = 30) {
    const safeLimit = Math.max(1, Math.min(100, Number(limit) || 30));
    if (hasPg()) {
      try {
        const { rows } = await pgPool.query(
          `SELECT id, game_id, action, before_json, after_json, changed_by, created_at
           FROM game_config_audit
           ORDER BY created_at DESC
           LIMIT $1`,
          [safeLimit]
        );
        if (rows.length > 0) return rows;
      } catch {
        // Fallback to memory audit
      }
    }
    return memoryAudit.slice(0, safeLimit);
  }

  function applyToManifest(manifest, config) {
    if (!manifest || !config) return manifest;
    const isAuthoritativeRegistered = Boolean(config.authoritativeRegistered);
    const isDemo = !isAuthoritativeRegistered ? true : Boolean(config.demo_only);
    const baseEcon = manifest.economy || {};
    const rawBets = Array.isArray(baseEcon.availableBets) ? baseEcon.availableBets : [10, 25, 50, 100, 250, 500];
    const filteredBets = rawBets.filter((b) => Number.isSafeInteger(b) && b >= config.min_bet && b <= config.max_bet);
    const availableBets = filteredBets.length > 0
      ? filteredBets
      : (config.min_bet === config.max_bet ? [config.min_bet] : [config.min_bet, config.max_bet]);
    const defaultBet = availableBets.includes(baseEcon.defaultBet) ? baseEcon.defaultBet : availableBets[0];

    return {
      ...manifest,
      enabled: Boolean(config.enabled),
      maintenanceMsg: config.maintenance_msg || null,
      mode: isDemo ? 'demoOnly' : 'authoritative',
      demoOnly: isDemo,
      economy: {
        ...baseEcon,
        currency: 'VC',
        authoritativeSettlement: !isDemo,
        minBet: config.min_bet,
        maxBet: config.max_bet,
        defaultBet,
        availableBets,
        rtpBps: config.rtp_bps
      }
    };
  }

  return {
    defaults,
    getStorageMode,
    loadAll,
    get,
    update,
    reset,
    getAudit,
    applyToManifest
  };
}
