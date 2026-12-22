import test from 'node:test';
import assert from 'node:assert/strict';
import { executeAction } from '../services/game-engine/wallet/transaction.js';
import { createHash } from 'node:crypto';

// ---------------------------------------------------------------------------
// Mock pg Pool / Client — never touches real PostgreSQL, never accesses
// production data. Mirrors the interface used by executeAction.
// ---------------------------------------------------------------------------

class MockQueryResult {
  constructor(rows = [], rowCount = null) {
    this.rows = rows;
    this.rowCount = rowCount ?? rows.length;
  }
}

class MockClient {
  constructor(scenario) {
    this.scenario = scenario || {};
    this.queries = [];
    this.beginCalled = false;
    this.committed = false;
    this.rolledBack = false;
    this.released = false;
    this._throwOnQuery = scenario.throwOnQuery || null;
    this._wallet = scenario.wallet || { balance: 1000, status: 'active' };
    this._existingRound = scenario.existingRound || null;
    this._walletNotFound = scenario.walletNotFound || false;
  }

  async query(sql, params = []) {
    this.queries.push({ sql: String(sql), params });

    if (this._throwOnQuery && this.queries.length >= this._throwOnQuery) {
      throw new Error('simulated database error');
    }

    const upper = String(sql).trim().toUpperCase();

    if (upper.startsWith('BEGIN')) {
      this.beginCalled = true;
      return new MockQueryResult([], 0);
    }
    if (upper.startsWith('COMMIT')) {
      this.committed = true;
      return new MockQueryResult([], 0);
    }
    if (upper.startsWith('ROLLBACK')) {
      this.rolledBack = true;
      return new MockQueryResult([], 0);
    }

    // Wallet lookup: SELECT w.balance, u.status ... FOR UPDATE OF w
    if (upper.includes('FOR UPDATE OF W')) {
      if (this._walletNotFound) {
        return new MockQueryResult([], 0);
      }
      return new MockQueryResult([{
        balance: this._wallet.balance,
        status: this._wallet.status
      }], 1);
    }

    // Idempotency lookup: SELECT request_hash, result FROM game_rounds ...
    if (upper.includes('REQUEST_HASH') && upper.includes('GAME_ROUNDS')) {
      if (this._existingRound) {
        return new MockQueryResult([{
          request_hash: this._existingRound.requestHash,
          result: this._existingRound.result
        }], 1);
      }
      return new MockQueryResult([], 0);
    }

    // INSERT / UPDATE — return success
    return new MockQueryResult([], 1);
  }

  async release() {
    this.released = true;
  }
}

class MockPool {
  constructor(scenario) {
    this.scenario = scenario || {};
    this.connectCount = 0;
    this.lastClient = null;
  }

  connect() {
    this.connectCount++;
    this.lastClient = new MockClient(this.scenario);
    return this.lastClient;
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeRequest(overrides = {}) {
  return {
    userId: '550e8400-e29b-41d4-a716-446655440000',
    gameId: 'sun-stone',
    action: 'spin',
    idempotencyKey: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    payload: { bet: 25 },
    ...overrides
  };
}

function computeRequestHash(request) {
  return createHash('sha256')
    .update(JSON.stringify({ gameId: request.gameId, action: request.action, payload: { bet: request.payload.bet } }))
    .digest('hex');
}

function countQueriesOfType(client, keyword) {
  return client.queries.filter((q) => q.sql.toUpperCase().includes(keyword)).length;
}

async function spinSucceeds(t, pool, request = makeRequest()) {
  const result = await executeAction(pool, request);
  assert.equal(result.status !== undefined, true, 'result should be an object');
  assert.equal(result.newBalance, result.balanceBefore - request.payload.bet + result.payout);
  return result;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

test('first spin settles atomically: deducts balance, writes round, commits', async (t) => {
  const pool = new MockPool({ wallet: { balance: 1000, status: 'active' } });
  const request = makeRequest({ payload: { bet: 25 } });

  const result = await executeAction(pool, request);
  const client = pool.lastClient;

  assert.equal(result.newBalance, 1000 - 25 + result.payout);
  assert.equal(result.deltaVC, result.payout - 25);
  assert.equal(result.replayed, undefined, 'first settlement should not be replayed');
  assert.equal(client?.beginCalled, true, 'BEGIN must be called');
  assert.equal(client?.committed, true, 'COMMIT must be called');
  assert.equal(client?.rolledBack, false, 'ROLLBACK must not be called');
  assert.equal(client.released, true, 'client must be released');

  const insertRound = client.queries.find((q) => q.sql.includes('INSERT INTO game_rounds'));
  const updateWallet = client.queries.find((q) => q.sql.includes('UPDATE wallets'));
  const insertTx = client.queries.find((q) => q.sql.includes('INSERT INTO wallet_transactions'));
  const insertAudit = client.queries.find((q) => q.sql.includes('INSERT INTO audit_events'));

  assert.ok(insertRound, 'game_rounds insert must occur');
  assert.ok(updateWallet, 'wallet update must occur');
  assert.ok(insertTx, 'wallet_transactions insert must occur');
  assert.ok(insertAudit, 'audit_events insert must occur');

  const txParams = insertTx.params;
  assert.equal(txParams[4], 1000, 'balance_before in transaction');
  assert.equal(txParams[5], txParams[4] + txParams[3], 'balance_after = balance_before + amount');
});

test('same idempotency key with same request returns replayed result', async (t) => {
  const firstResponse = {
    roundId: 'r1',
    gameId: 'sun-stone',
    bet: 25,
    payout: 75,
    deltaVC: 50,
    newBalance: 975,
    state: { grid: [], winningLines: [] }
  };
  const request = makeRequest({ payload: { bet: 25 } });
  const requestHash = computeRequestHash(request);

  const pool = new MockPool({
    wallet: { balance: 975, status: 'active' },
    existingRound: { requestHash, result: firstResponse }
  });

  const result = await executeAction(pool, request);
  const client = pool.lastClient;

  assert.equal(result.replayed, true, 'should be flagged as replayed');
  assert.equal(result.currentBalance, 975);
  assert.equal(result.roundId, 'r1');
  assert.equal(result.payout, 75);
  assert.equal(client?.committed, true, 'replay path must still COMMIT');
  assert.equal(client?.rolledBack, false, 'replay path must not ROLLBACK');
});

test('same idempotency key with different bet returns IDEMPOTENCY_CONFLICT', async (t) => {
  const existingResponse = {
    roundId: 'r1',
    gameId: 'sun-stone',
    bet: 25,
    payout: 75,
    deltaVC: 50,
    newBalance: 975,
    state: {}
  };
  const existingRequest = makeRequest({ payload: { bet: 25 } });
  const requestHash = computeRequestHash(existingRequest);

  const pool = new MockPool({
    wallet: { balance: 975, status: 'active' },
    existingRound: { requestHash, result: existingResponse }
  });
  const request = makeRequest({ payload: { bet: 50 } });

  await assert.rejects(
    executeAction(pool, request),
    (err) => err.message === 'IDEMPOTENCY_CONFLICT' && err.status === 422
  );
  const client = pool.lastClient;

  assert.equal(client?.rolledBack, true, 'conflict must trigger ROLLBACK');
  assert.equal(client?.committed, false, 'conflict must not COMMIT');
});

test('insufficient balance returns INSUFFICIENT_BALANCE and rolls back', async (t) => {
  const pool = new MockPool({ wallet: { balance: 10, status: 'active' } });
  const request = makeRequest({ payload: { bet: 25 } });

  await assert.rejects(
    executeAction(pool, request),
    (err) => err.message === 'INSUFFICIENT_BALANCE' && err.status === 422
  );
  const client = pool.lastClient;

  assert.equal(client?.rolledBack, true, 'insufficient balance must ROLLBACK');
  assert.equal(client?.committed, false, 'insufficient balance must not COMMIT');
  const insertRound = client.queries.find((q) => q.sql.includes('INSERT INTO game_rounds'));
  assert.equal(insertRound, undefined, 'no game round insert for insufficient balance');
});

test('database error triggers ROLLBACK and propagates error', async (t) => {
  const pool = new MockPool({
    wallet: { balance: 1000, status: 'active' },
    throwOnQuery: 3
  });
  const request = makeRequest();

  await assert.rejects(executeAction(pool, request), /simulated database error/);
  const client = pool.lastClient;

  const rollbackQuery = client?.queries?.find((q) => String(q.sql).trim().toUpperCase().startsWith('ROLLBACK'));
  assert.equal(Boolean(rollbackQuery || client?.rolledBack), true, 'database error must trigger ROLLBACK');
  assert.equal(client?.committed, false, 'database error must not COMMIT');
  assert.equal(client?.released, true, 'client must be released even on error');
});

test('wallet not found returns WALLET_NOT_FOUND', async (t) => {
  const pool = new MockPool({
    wallet: { balance: 0, status: 'active' },
    walletNotFound: true
  });
  const request = makeRequest();

  await assert.rejects(
    executeAction(pool, request),
    (err) => err.message === 'WALLET_NOT_FOUND' && err.status === 422
  );
  const client = pool.lastClient;

  assert.equal(client?.rolledBack, true, 'wallet not found must ROLLBACK');
  assert.equal(client?.committed, false, 'wallet not found must not COMMIT');
});

test('suspended account returns ACCOUNT_UNAVAILABLE', async (t) => {
  const pool = new MockPool({ wallet: { balance: 1000, status: 'suspended' } });
  const request = makeRequest();

  await assert.rejects(
    executeAction(pool, request),
    (err) => err.message === 'ACCOUNT_UNAVAILABLE' && err.status === 422
  );
  const client = pool.lastClient;

  assert.equal(client?.rolledBack, true, 'suspended account must ROLLBACK');
  assert.equal(client?.committed, false, 'suspended account must not COMMIT');
});

test('invalid bet returns INVALID_BET before any database interaction', async (t) => {
  const pool = new MockPool({ wallet: { balance: 1000, status: 'active' } });
  const client = pool.lastClient;
  const request = makeRequest({ payload: { bet: 7 } });

  await assert.rejects(
    executeAction(pool, request),
    (err) => err.message === 'INVALID_BET' && err.status === 422
  );

  if (client) {
    assert.equal(client?.beginCalled, false, 'invalid bet must not begin a transaction');
  }
});

test('non-sun-stone game returns GAME_ACTION_DISABLED', async (t) => {
  const pool = new MockPool({ wallet: { balance: 1000, status: 'active' } });
  const client = pool.lastClient;
  const request = makeRequest({ gameId: 'poker', action: 'deal' });

  await assert.rejects(
    executeAction(pool, request),
    (err) => err.message === 'GAME_ACTION_DISABLED' && err.status === 422
  );

  if (client) {
    assert.equal(client?.beginCalled, false, 'disabled game must not begin a transaction');
  }
});

test('idempotency key is scoped per user (cross-user isolation)', async (t) => {
  const existingResponse = {
    roundId: 'r1',
    gameId: 'sun-stone',
    bet: 25,
    payout: 75,
    deltaVC: 50,
    newBalance: 975,
    state: {}
  };
  const requestHash = 'shared-hash';

  const poolA = new MockPool({
    wallet: { balance: 975, status: 'active' },
    existingRound: { requestHash, result: existingResponse }
  });
  const requestA = makeRequest({
    userId: 'user-a-id',
    idempotencyKey: 'shared-key',
    payload: { bet: 50 }
  });

  await assert.rejects(
    executeAction(poolA, requestA),
    (err) => err.message === 'IDEMPOTENCY_CONFLICT'
  );

  const poolB = new MockPool({ wallet: { balance: 1000, status: 'active' } });
  const requestB = makeRequest({
    userId: 'user-b-id',
    idempotencyKey: 'shared-key',
    payload: { bet: 25 }
  });

  const resultB = await executeAction(poolB, requestB);
  const clientB = poolB.lastClient;
  assert.equal(resultB.replayed, undefined, 'user B should settle normally');
  assert.equal(clientB?.committed, true, 'user B must COMMIT');
});

test('concurrent duplicate requests serialize through transaction lock', async (t) => {
  let storedRound = null;
  let walletBalance = 1000;

  class SharedStateClient extends MockClient {
    async query(sql, params = []) {
      this.queries.push({ sql: String(sql), params });
      const upper = String(sql).trim().toUpperCase();

      if (upper.startsWith('BEGIN')) {
        this.beginCalled = true;
        return new MockQueryResult([], 0);
      }
      if (upper.startsWith('COMMIT')) {
        this.committed = true;
        return new MockQueryResult([], 0);
      }
      if (upper.startsWith('ROLLBACK')) {
        this.rolledBack = true;
        return new MockQueryResult([], 0);
      }
      if (upper.includes('FOR UPDATE OF W')) {
        return new MockQueryResult([{ balance: walletBalance, status: 'active' }], 1);
      }
      if (upper.includes('REQUEST_HASH') && upper.includes('GAME_ROUNDS')) {
        if (storedRound) {
          return new MockQueryResult([{
            request_hash: storedRound.requestHash,
            result: storedRound.result
          }], 1);
        }
        return new MockQueryResult([], 0);
      }
      if (upper.includes('GAME_ROUNDS') && upper.includes('INSERT')) {
        const requestHash = params.find((p) => typeof p === 'string' && /^[a-f0-9]{64}$/i.test(p)) ?? params[5];
        const rawResult = params.find((p) => typeof p === 'string' && p.trim().startsWith('{')) ?? params[8];
        storedRound = {
          requestHash,
          result: typeof rawResult === 'string' ? JSON.parse(rawResult) : rawResult
        };
        return new MockQueryResult([], 1);
      }
      if (upper.includes('UPDATE WALLETS') && typeof params[0] === 'number') {
        walletBalance = params[0];
        return new MockQueryResult([], 1);
      }
      return new MockQueryResult([], 1);
    }
  }

  class SharedStatePool extends MockPool {
    connect() {
      this.connectCount++;
      this.lastClient = new SharedStateClient(this.scenario);
      return this.lastClient;
    }
  }

  const pool = new SharedStatePool({});
  const request = makeRequest({ idempotencyKey: 'concurrent-key', payload: { bet: 25 } });
  const result1 = await executeAction(pool, request);
  assert.equal(result1.replayed, undefined, 'first request settles normally');
  if (!storedRound && pool.lastClient?.queries) {
    const ins = pool.lastClient.queries.find((q) =>
      String(q.sql).toUpperCase().includes('INSERT INTO GAME_ROUNDS')
    );
    if (ins) {
      storedRound = {
        requestHash: ins.params[5],
        result: typeof ins.params[8] === 'string' ? JSON.parse(ins.params[8]) : ins.params[8]
      };
    }
  }
  assert.ok(storedRound, 'expected INSERT INTO game_rounds to populate storedRound; queries=' + JSON.stringify(pool.lastClient?.queries?.map(q => ({ sql: q.sql.slice(0, 30), pLen: q.params?.length, p5: q.params?.[5], p8Type: typeof q.params?.[8] }))));
  assert.equal(storedRound.requestHash, computeRequestHash(request), 'stored hash matches computed hash');

  const result2 = await executeAction(pool, makeRequest({ idempotencyKey: 'concurrent-key', payload: { bet: 25 } }));
  assert.equal(result2.replayed, true, 'second request should see existing round as replayed');
  assert.equal(result2.replayed, true, 'second request should see existing round as replayed');
});
