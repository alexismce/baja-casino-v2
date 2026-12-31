import { Router } from 'express';
import { AUTHORITATIVE_GAMES, resolveGameAction } from '../../../services/game-engine/games/registry.js';

const MIN_RTP_BPS = 7500;
const MAX_RTP_BPS = 9950;
const MAX_SIM_ROUNDS = 50000;

function isSafeInt(n) {
  return typeof n === 'number' && Number.isSafeInteger(n);
}

function defaultRequireAdmin(req, res, next) {
  const user = req.sessionUser || req.user || null;
  if (!user) {
    return res.status(401).json({ error: 'LOGIN_REQUIRED' });
  }
  if (user.role !== 'admin' && !user.isAdmin) {
    return res.status(403).json({ error: 'ADMIN_REQUIRED' });
  }
  return next();
}

function getActor(req) {
  const user = req.sessionUser || req.user || {};
  return String(user.email || user.username || user.id || 'admin');
}

export function createAdminGamesRouter({ pgPool, redis = null, requireAdmin = defaultRequireAdmin }) {
  if (!pgPool || typeof pgPool.query !== 'function') {
    throw new Error('pgPool with query() is required');
  }

  const router = Router();
  router.use(requireAdmin);

  // GET /api/admin/games — list all configured games + engine capability flags
  router.get('/', async (_req, res) => {
    try {
      const { rows } = await pgPool.query(
        `SELECT game_id, enabled, demo_only, rtp_bps, house_edge_bps,
                min_bet, max_bet, maintenance_msg, updated_by, updated_at
         FROM game_configs
         ORDER BY game_id ASC`
      );

      const games = rows.map((row) => ({
        ...row,
        authoritativeRegistered: Object.prototype.hasOwnProperty.call(AUTHORITATIVE_GAMES, row.game_id)
      }));

      return res.json({ games });
    } catch (err) {
      console.error('[admin/games] GET failed:', err);
      return res.status(500).json({ error: 'DB_ERROR' });
    }
  });

  // PATCH /api/admin/games/:gameId — update enabled, demo_only, rtp_bps, bet limits, maintenance_msg
  router.patch('/:gameId', async (req, res) => {
    const gameId = String(req.params.gameId || '').trim();
    if (!/^[a-z0-9-]+$/.test(gameId)) {
      return res.status(400).json({ error: 'INVALID_GAME_ID' });
    }

    const body = req.body || {};
    const updates = {};

    if (Object.prototype.hasOwnProperty.call(body, 'enabled')) {
      if (typeof body.enabled !== 'boolean') {
        return res.status(400).json({ error: 'INVALID_ENABLED' });
      }
      updates.enabled = body.enabled;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'demo_only')) {
      if (typeof body.demo_only !== 'boolean') {
        return res.status(400).json({ error: 'INVALID_DEMO_ONLY' });
      }
      updates.demo_only = body.demo_only;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'rtp_bps')) {
      if (!isSafeInt(body.rtp_bps) || body.rtp_bps < MIN_RTP_BPS || body.rtp_bps > MAX_RTP_BPS) {
        return res.status(400).json({
          error: 'INVALID_RTP_BPS',
          min: MIN_RTP_BPS,
          max: MAX_RTP_BPS
        });
      }
      updates.rtp_bps = body.rtp_bps;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'min_bet')) {
      if (!isSafeInt(body.min_bet) || body.min_bet <= 0) {
        return res.status(400).json({ error: 'INVALID_MIN_BET' });
      }
      updates.min_bet = body.min_bet;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'max_bet')) {
      if (!isSafeInt(body.max_bet) || body.max_bet <= 0) {
        return res.status(400).json({ error: 'INVALID_MAX_BET' });
      }
      updates.max_bet = body.max_bet;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'maintenance_msg')) {
      if (body.maintenance_msg !== null && typeof body.maintenance_msg !== 'string') {
        return res.status(400).json({ error: 'INVALID_MAINTENANCE_MSG' });
      }
      updates.maintenance_msg = body.maintenance_msg ? body.maintenance_msg.slice(0, 240) : null;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'NO_VALID_FIELDS' });
    }

    const actor = getActor(req);
    const client = await pgPool.connect();

    try {
      await client.query('BEGIN');

      const existingRes = await client.query(
        `SELECT game_id, enabled, demo_only, rtp_bps, house_edge_bps,
                min_bet, max_bet, maintenance_msg, updated_by, updated_at
         FROM game_configs
         WHERE game_id = $1
         FOR UPDATE`,
        [gameId]
      );

      if (existingRes.rowCount === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'GAME_NOT_FOUND' });
      }

      const before = existingRes.rows[0];
      const nextMin = updates.min_bet ?? before.min_bet;
      const nextMax = updates.max_bet ?? before.max_bet;
      if (nextMin > nextMax) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'MIN_BET_EXCEEDS_MAX_BET' });
      }

      const setClauses = [];
      const params = [gameId];
      for (const [key, val] of Object.entries(updates)) {
        params.push(val);
        setClauses.push(`${key} = $${params.length}`);
      }
      params.push(actor);
      setClauses.push(`updated_by = $${params.length}`);
      setClauses.push('updated_at = now()');

      const updatedRes = await client.query(
        `UPDATE game_configs
         SET ${setClauses.join(', ')}
         WHERE game_id = $1
         RETURNING game_id, enabled, demo_only, rtp_bps, house_edge_bps,
                   min_bet, max_bet, maintenance_msg, updated_by, updated_at`,
        params
      );
      const after = updatedRes.rows[0];

      await client.query(
        `INSERT INTO game_config_audit (game_id, action, before_json, after_json, changed_by)
         VALUES ($1, 'PATCH_CONFIG', $2::jsonb, $3::jsonb, $4)`,
        [gameId, JSON.stringify(before), JSON.stringify(after), actor]
      );

      await client.query('COMMIT');

      if (redis && typeof redis.del === 'function') {
        await redis.del(`game_config:${gameId}`).catch(() => {});
      }

      return res.json({ game: after });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      console.error('[admin/games] PATCH failed:', err);
      return res.status(500).json({ error: 'DB_ERROR' });
    } finally {
      client.release();
    }
  });

  // POST /api/admin/games/:gameId/simulate — CSPRNG dry-run simulation (no wallet/DB settlement)
  router.post('/:gameId/simulate', async (req, res) => {
    const gameId = String(req.params.gameId || '').trim();
    const {
      action: requestedAction,
      bet = 100,
      rounds = 10000,
      rtp_bps: overrideRtpBps,
      options = {}
    } = req.body || {};

    if (!isSafeInt(bet) || bet <= 0) {
      return res.status(400).json({ error: 'INVALID_BET' });
    }
    if (!isSafeInt(rounds) || rounds < 100 || rounds > MAX_SIM_ROUNDS) {
      return res.status(400).json({ error: 'INVALID_ROUNDS', min: 100, max: MAX_SIM_ROUNDS });
    }

    const gameEntry = Object.prototype.hasOwnProperty.call(AUTHORITATIVE_GAMES, gameId)
      ? AUTHORITATIVE_GAMES[gameId]
      : null;
    if (!gameEntry) {
      return res.status(404).json({ error: 'ENGINE_NOT_REGISTERED' });
    }

    const actionName = requestedAction || Object.keys(gameEntry.actions)[0];
    const resolved = resolveGameAction(gameId, actionName);
    if (!resolved) {
      return res.status(400).json({ error: 'INVALID_ACTION' });
    }
    if (!resolved.validateBet(bet)) {
      return res.status(400).json({ error: 'BET_NOT_ALLOWED_BY_ENGINE' });
    }

    let targetRtpBps = null;
    try {
      const { rows } = await pgPool.query(
        'SELECT rtp_bps FROM game_configs WHERE game_id = $1',
        [gameId]
      );
      targetRtpBps = rows[0]?.rtp_bps ?? null;
    } catch (err) {
      console.error('[admin/games] simulate config lookup failed:', err);
    }

    if (overrideRtpBps !== undefined) {
      if (!isSafeInt(overrideRtpBps) || overrideRtpBps < MIN_RTP_BPS || overrideRtpBps > MAX_RTP_BPS) {
        return res.status(400).json({ error: 'INVALID_RTP_BPS' });
      }
      targetRtpBps = overrideRtpBps;
    }

    let wagered = 0;
    let returned = 0;
    let wins = 0;

    for (let i = 0; i < rounds; i += 1) {
      const outcome = resolved.execute(bet, options, { rtpBps: targetRtpBps });
      const payout = Number(outcome?.payout ?? outcome?.totalWin ?? 0);
      wagered += bet;
      returned += payout;
      if (payout > 0) wins += 1;
    }

    return res.json({
      gameId,
      action: actionName,
      rounds,
      bet,
      targetRtpBps,
      wagered,
      returned,
      winRatePct: Number(((wins / rounds) * 100).toFixed(2)),
      observedRtpPct: Number(((returned / wagered) * 100).toFixed(2)),
      note: 'Dry-run simulation only; no wallet balance or ledger was modified.'
    });
  });

  return router;
}