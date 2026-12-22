import { randomUUID, createHash } from 'node:crypto';
import { spin, validateBet } from '../games/sun-stone/engine.js';

function reject(code) {
  const e = new Error(code);
  e.status = 422;
  throw e;
}

export async function executeAction(pool, request) {
  const { userId, gameId, action, idempotencyKey, payload } = request;
  if (gameId !== 'sun-stone' || action !== 'spin') reject('GAME_ACTION_DISABLED');
  const bet = payload?.bet;
  if (!validateBet(bet)) reject('INVALID_BET');
  const requestHash = createHash('sha256')
    .update(JSON.stringify({ gameId, action, payload: { bet } }))
    .digest('hex');
  const db = await pool.connect();
  let inTx = false;
  try {
    await db.query('BEGIN');
    inTx = true;
    const wRes = await db.query(
      'SELECT w.balance, u.status FROM wallets w JOIN users u ON u.id = w.user_id WHERE w.user_id = $1 FOR UPDATE OF w',
      [userId]
    );
    if (!wRes.rowCount) reject('WALLET_NOT_FOUND');
    const wallet = wRes.rows[0];
    if (wallet.status !== 'active') reject('ACCOUNT_UNAVAILABLE');
    const prev = await db.query(
      'SELECT request_hash, result FROM game_rounds WHERE user_id = $1 AND idempotency_key = $2',
      [userId, idempotencyKey]
    );
    if (prev.rowCount) {
      if (prev.rows[0].request_hash !== requestHash) reject('IDEMPOTENCY_CONFLICT');
      await db.query('COMMIT');
      inTx = false;
      return { ...prev.rows[0].result, replayed: true, currentBalance: Number(wallet.balance) };
    }
    const balanceBefore = Number(wallet.balance);
    if (balanceBefore < bet) reject('INSUFFICIENT_BALANCE');
    const gameResult = spin(bet);
    const deltaVC = gameResult.payout - bet;
    const balanceAfter = balanceBefore + deltaVC;
    if (!Number.isSafeInteger(balanceAfter) || balanceAfter < 0) reject('INVALID_RESULT_BALANCE');
    const roundId = randomUUID();
    const response = { roundId, gameId, bet, payout: gameResult.payout, deltaVC, newBalance: balanceAfter, state: gameResult };
    await db.query(
      'INSERT INTO game_rounds (round_id, user_id, game_id, action, idempotency_key, request_hash, bet, payout, result) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [roundId, userId, gameId, action, idempotencyKey, requestHash, bet, gameResult.payout, JSON.stringify(response)]
    );
    await db.query(
      'UPDATE wallets SET balance = $1, updated_at = NOW() WHERE user_id = $2',
      [balanceAfter, userId]
    );
    await db.query(
      'INSERT INTO wallet_transactions (id, user_id, round_id, amount, balance_before, balance_after, reason) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [randomUUID(), userId, roundId, deltaVC, balanceBefore, balanceAfter, 'SUN_STONE_ROUND']
    );
    await db.query(
      'INSERT INTO audit_events (id, user_id, event_type, metadata) VALUES ($1,$2,$3,$4)',
      [randomUUID(), userId, 'GAME_ROUND_COMPLETED', JSON.stringify({ roundId, bet, payout: gameResult.payout, gameId })]
    );
    await db.query('COMMIT');
    inTx = false;
    return response;
  } catch (err) {
    if (inTx) {
      try { await db.query('ROLLBACK'); } catch {}
    }
    throw err;
  } finally {
    db.release();
  }
}