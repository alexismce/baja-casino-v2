import { randomInt } from 'node:crypto';
import { Router } from 'express';
import { AUTHORITATIVE_GAMES, resolveGameAction } from '../../../services/game-engine/games/registry.js';
import {
  startHand as startBlackjackHand,
  applyHandAction as applyBlackjackHandAction,
  evaluateHand as evaluateBlackjackHand
} from '../../../services/game-engine/games/blackjack-classic/engine.js';
import { MIN_RTP_BPS, MAX_RTP_BPS, createGameConfigStore } from '../lib/gameConfigStore.js';

const MAX_SIM_ROUNDS = 50000;

function isSafeInt(n) {
  return typeof n === 'number' && Number.isSafeInteger(n);
}

function defaultRequireAdmin(req, res, next) {
  const user = req.authUser || req.sessionUser || req.user || null;
  if (!user) {
    return res.status(401).json({ error: 'LOGIN_REQUIRED' });
  }
  const perms = req.access?.permissions;
  if (user.role !== 'admin' && !user.isAdmin && !perms?.['games:read']) {
    return res.status(403).json({ error: 'ADMIN_REQUIRED' });
  }
  return next();
}

function getActor(req) {
  const user = req.authUser || req.sessionUser || req.user || {};
  return String(user.email || user.username || user.id || 'admin');
}

function checkPermission(req, res, perm) {
  const user = req.authUser || req.sessionUser || req.user || {};
  if (user.role === 'admin' || user.isAdmin === true) return true;
  if (!req.access) return true; // Checked by requireAdmin upstream when RBAC middleware not mounted
  if (req.access.permissions?.[perm]) return true;
  res.status(403).json({ error: 'FORBIDDEN', required: perm });
  return false;
}

function runDemoRtpEstimate(gameId, bet, rounds, targetRtpBps) {
  const rtp = Number.isFinite(targetRtpBps) ? targetRtpBps / 10000 : 0.96;
  const hitChance = gameId === 'neon-drift' ? 0.44 : 0.34;
  const avgWinMult = rtp / hitChance;
  let wagered = 0;
  let returned = 0;
  let wins = 0;

  for (let i = 0; i < rounds; i += 1) {
    wagered += bet;
    const roll = randomInt(0, 10000) / 10000;
    if (roll < hitChance) {
      wins += 1;
      const tier = randomInt(0, 100);
      let mult = avgWinMult * 0.55;
      if (tier >= 96) mult = avgWinMult * 4.2;
      else if (tier >= 80) mult = avgWinMult * 1.65;
      else if (tier >= 45) mult = avgWinMult * 0.95;
      const payout = Math.round(bet * mult);
      returned += payout;
    }
  }

  return {
    gameId,
    action: 'demo_model',
    mode: 'estimated-demo-model',
    rounds,
    bet,
    targetRtpBps,
    wagered,
    returned,
    winRatePct: Number(((wins / rounds) * 100).toFixed(2)),
    observedRtpPct: Number(((returned / wagered) * 100).toFixed(2)),
    note: 'Client-side demo game: estimated CSPRNG math preview using target RTP. Zero wallet balance or ledger was modified.'
  };
}

function dealerUpcardValue(dealerHand) {
  const rank = dealerHand?.[0]?.rank;
  if (!rank) return 10;
  if (rank === 'A') return 11;
  if (rank === 'K' || rank === 'Q' || rank === 'J') return 10;
  return Number(rank) || 10;
}

function simulateBlackjackRounds(bet, rounds, targetRtpBps) {
  let wagered = 0;
  let returned = 0;
  let wins = 0;

  for (let i = 0; i < rounds; i += 1) {
    const started = startBlackjackHand(bet, {}, { rtpBps: targetRtpBps });
    let hand = started.hand;

    while (hand.phase === 'player_turn') {
      const pEval = evaluateBlackjackHand(hand.playerHand);
      const up = dealerUpcardValue(hand.dealerHand);
      const shouldHit = pEval.soft
        ? (pEval.total <= 17 || (pEval.total === 18 && up >= 9))
        : (pEval.total <= 11 || (pEval.total <= 16 && up >= 7));
      const next = applyBlackjackHandAction(hand, shouldHit ? 'hit' : 'stand');
      hand = next.hand;
    }

    wagered += hand.bet;
    returned += hand.payout;
    if (hand.payout > 0) wins += 1;
  }

  return {
    gameId: 'blackjack-classic',
    action: 'full_hand_basic',
    mode: 'engine-csprng',
    rounds,
    bet,
    targetRtpBps,
    wagered,
    returned,
    winRatePct: Number(((wins / rounds) * 100).toFixed(2)),
    observedRtpPct: Number(((returned / wagered) * 100).toFixed(2)),
    note: 'Dry-run Blackjack CSPRNG simulation (full hands with basic hit/stand strategy); no wallet balance or ledger was modified.'
  };
}

export function createAdminGamesRouter({
  pgPool = null,
  redis = null,
  configStore = null,
  requireAdmin = defaultRequireAdmin
} = {}) {
  const store = configStore || createGameConfigStore({ pgPool, redis });
  const router = Router();
  router.use(requireAdmin);

  // GET /api/admin/games — list all 13 catalog games merged with live admin config
  router.get('/', async (req, res) => {
    if (!checkPermission(req, res, 'games:read')) return;
    try {
      const games = await store.loadAll();
      const audit = await store.getAudit(10);
      const user = req.authUser || req.sessionUser || req.user || {};
      const canAll = user.role === 'admin' || user.isAdmin === true || !req.access;
      const permissions = canAll
        ? {
            'games:read': true,
            'games:toggle': true,
            'games:limits': true,
            'games:rtp': true,
            'games:simulate': true,
            'audit:read': true
          }
        : req.access.permissions;
      return res.json({
        games,
        storageMode: store.getStorageMode(),
        recentAuditCount: audit.length,
        actor: getActor(req),
        role: canAll ? 'admin' : (req.access?.role || 'admin'),
        permissions
      });
    } catch (err) {
      console.error('[admin/games] GET failed:', err);
      return res.status(500).json({ error: 'STORE_ERROR' });
    }
  });

  // GET /api/admin/games/audit — recent game configuration change log
  router.get('/audit', async (req, res) => {
    if (!checkPermission(req, res, 'audit:read')) return;
    try {
      const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 30));
      const entries = await store.getAudit(limit);
      return res.json({ entries, storageMode: store.getStorageMode() });
    } catch (err) {
      console.error('[admin/games] GET audit failed:', err);
      return res.status(500).json({ error: 'STORE_ERROR' });
    }
  });

  // PATCH /api/admin/games/:gameId — update enabled, demo_only, rtp_bps, bet limits, maintenance_msg
  router.patch('/:gameId', async (req, res) => {
    const gameId = String(req.params.gameId || '').trim();
    if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(gameId)) {
      return res.status(400).json({ error: 'INVALID_GAME_ID' });
    }

    const body = req.body || {};
    const updates = {};

    if (Object.prototype.hasOwnProperty.call(body, 'enabled')) {
      if (!checkPermission(req, res, 'games:toggle')) return;
      if (typeof body.enabled !== 'boolean') {
        return res.status(400).json({ error: 'INVALID_ENABLED' });
      }
      updates.enabled = body.enabled;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'demo_only')) {
      if (!checkPermission(req, res, 'games:toggle')) return;
      if (typeof body.demo_only !== 'boolean') {
        return res.status(400).json({ error: 'INVALID_DEMO_ONLY' });
      }
      updates.demo_only = body.demo_only;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'rtp_bps')) {
      if (!checkPermission(req, res, 'games:rtp')) return;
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
      if (!checkPermission(req, res, 'games:limits')) return;
      if (!isSafeInt(body.min_bet) || body.min_bet <= 0) {
        return res.status(400).json({ error: 'INVALID_MIN_BET' });
      }
      updates.min_bet = body.min_bet;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'max_bet')) {
      if (!checkPermission(req, res, 'games:limits')) return;
      if (!isSafeInt(body.max_bet) || body.max_bet <= 0) {
        return res.status(400).json({ error: 'INVALID_MAX_BET' });
      }
      updates.max_bet = body.max_bet;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'maintenance_msg')) {
      if (!checkPermission(req, res, 'games:toggle')) return;
      if (body.maintenance_msg !== null && typeof body.maintenance_msg !== 'string') {
        return res.status(400).json({ error: 'INVALID_MAINTENANCE_MSG' });
      }
      updates.maintenance_msg = body.maintenance_msg ? body.maintenance_msg.trim().slice(0, 240) || null : null;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'NO_VALID_FIELDS' });
    }

    const result = await store.update(gameId, updates, getActor(req));
    if (result.error) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    return res.json(result);
  });

  // POST /api/admin/games/:gameId/reset — restore catalog manifest defaults
  router.post('/:gameId/reset', async (req, res) => {
    if (!checkPermission(req, res, 'games:rtp')) return;
    const gameId = String(req.params.gameId || '').trim();
    if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(gameId)) {
      return res.status(400).json({ error: 'INVALID_GAME_ID' });
    }
    const result = await store.reset(gameId, getActor(req));
    if (result.error) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    return res.json(result);
  });

  // POST /api/admin/games/:gameId/simulate — CSPRNG dry-run simulation (no wallet/DB settlement)
  router.post('/:gameId/simulate', async (req, res) => {
    if (!checkPermission(req, res, 'games:simulate')) return;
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

    const cfg = await store.get(gameId);
    if (!cfg) {
      return res.status(404).json({ error: 'GAME_NOT_FOUND' });
    }

    let targetRtpBps = cfg.rtp_bps;
    if (overrideRtpBps !== undefined) {
      if (!isSafeInt(overrideRtpBps) || overrideRtpBps < MIN_RTP_BPS || overrideRtpBps > MAX_RTP_BPS) {
        return res.status(400).json({ error: 'INVALID_RTP_BPS', min: MIN_RTP_BPS, max: MAX_RTP_BPS });
      }
      targetRtpBps = overrideRtpBps;
    }

    const gameEntry = Object.prototype.hasOwnProperty.call(AUTHORITATIVE_GAMES, gameId)
      ? AUTHORITATIVE_GAMES[gameId]
      : null;

    if (!gameEntry) {
      return res.json(runDemoRtpEstimate(gameId, bet, rounds, targetRtpBps));
    }

    if (gameId === 'blackjack-classic' && !requestedAction) {
      const resolvedDeal = resolveGameAction(gameId, 'deal');
      if (!resolvedDeal || !resolvedDeal.validateBet(bet)) {
        return res.status(400).json({ error: 'BET_NOT_ALLOWED_BY_ENGINE' });
      }
      return res.json(simulateBlackjackRounds(bet, rounds, targetRtpBps));
    }

    const actionName = requestedAction || Object.keys(gameEntry.actions)[0];
    const resolved = resolveGameAction(gameId, actionName);
    if (!resolved) {
      return res.status(400).json({ error: 'INVALID_ACTION' });
    }
    if (!resolved.validateBet(bet)) {
      return res.status(400).json({ error: 'BET_NOT_ALLOWED_BY_ENGINE' });
    }
    const parsedOptions = resolved.parseOptions(options);
    if (!parsedOptions.ok) {
      return res.status(400).json({ error: parsedOptions.error });
    }

    let wagered = 0;
    let returned = 0;
    let wins = 0;

    for (let i = 0; i < rounds; i += 1) {
      const outcome = resolved.execute(bet, parsedOptions.options, { rtpBps: targetRtpBps });
      const payout = Number(outcome?.payout ?? outcome?.totalWin ?? 0);
      wagered += bet;
      returned += payout;
      if (payout > 0) wins += 1;
    }

    return res.json({
      gameId,
      action: actionName,
      mode: 'engine-csprng',
      rounds,
      bet,
      targetRtpBps,
      wagered,
      returned,
      winRatePct: Number(((wins / rounds) * 100).toFixed(2)),
      observedRtpPct: Number(((returned / wagered) * 100).toFixed(2)),
      note: 'Dry-run server engine simulation only; no wallet balance or ledger was modified.'
    });
  });

  return router;
}