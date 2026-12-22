import test from 'node:test';
import assert from 'node:assert/strict';

// ---------------------------------------------------------------------------
// Mock Engine client — never touches the real Game Engine, never makes
// production wallet requests. Mirrors apps/web-gateway/engine-client.js callEngine.
// ---------------------------------------------------------------------------
function makeMockEngine(options = {}) {
  const { walletResult, walletStatus, engineError } = options;
  return {
    callEngine: async (_path, payload) => {
      if (engineError) throw new Error(engineError);
      return { status: walletStatus, result: walletResult, receivedPayload: payload };
    }
  };
}

// ---------------------------------------------------------------------------
// Replicated /api/wallet route logic (mirrors apps/web-gateway/server.js).
// Tests the route handler with an injected mock Engine client.
// ---------------------------------------------------------------------------
async function walletRoute(req, engineClient) {
  try {
    const out = await engineClient.callEngine('/internal/wallet', { userId: req.user.id });
    return { status: out.status, body: out.result };
  } catch {
    return { status: 503, body: { error: 'ENGINE_UNAVAILABLE' } };
  }
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

test('valid authenticated session returns 200 with authoritative balance', async (t) => {
  const engine = makeMockEngine({ walletResult: { balance: 2513 }, walletStatus: 200 });
  const req = { user: { id: '550e8400-e29b-41d4-a716-446655440000' } };
  const result = await walletRoute(req, engine);
  assert.equal(result.status, 200);
  assert.equal(result.body.balance, 2513);
});

test('engine unavailable returns 503 ENGINE_UNAVAILABLE', async (t) => {
  const engine = makeMockEngine({ engineError: 'CONNECTION_REFUSED' });
  const req = { user: { id: '550e8400-e29b-41d4-a716-446655440000' } };
  const result = await walletRoute(req, engine);
  assert.equal(result.status, 503);
  assert.equal(result.body.error, 'ENGINE_UNAVAILABLE');
});

test('wallet not found returns 404 from engine', async (t) => {
  const engine = makeMockEngine({
    walletResult: { error: 'WALLET_NOT_FOUND' },
    walletStatus: 404
  });
  const req = { user: { id: '550e8400-e29b-41d4-a716-446655440000' } };
  const result = await walletRoute(req, engine);
  assert.equal(result.status, 404);
  assert.equal(result.body.error, 'WALLET_NOT_FOUND');
});

test('route sends server-derived userId to engine, never client-submitted identity', async (t) => {
  const serverUserId = '550e8400-e29b-41d4-a716-446655440000';
  const forgedUserId = 'forged-user-id';
  let receivedUserId = null;

  const engine = {
    callEngine: async (_path, payload) => {
      receivedUserId = payload.userId;
      return { status: 200, result: { balance: 100 } };
    }
  };

  const req = { user: { id: serverUserId }, body: { userId: forgedUserId } };
  await walletRoute(req, engine);
  assert.equal(receivedUserId, serverUserId);
  assert.notEqual(receivedUserId, forgedUserId);
});

test('cross-user access: route only queries the authenticated userId', async (t) => {
  const ownerId = '550e8400-e29b-41d4-a716-446655440000';
  const victimId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
  let queriedUserId = null;

  const engine = {
    callEngine: async (_path, payload) => {
      queriedUserId = payload.userId;
      return { status: 200, result: { balance: 5000 } };
    }
  };

  // Attacker's session identifies them as ownerId, but they try to read victim's wallet
  const req = { user: { id: ownerId } };
  await walletRoute(req, engine);
  assert.equal(queriedUserId, ownerId);
  assert.notEqual(queriedUserId, victimId);
});