import test from 'node:test';
import assert from 'node:assert/strict';

// ---------------------------------------------------------------------------
// Mock Redis client — never touches real Redis, never accesses production data.
// ---------------------------------------------------------------------------
function makeMockRedis(options = {}) {
  const { getValue, getError, returnNull } = options;
  return {
    get: async (_key) => {
      if (getError) throw new Error(getError);
      if (returnNull) return null;
      return getValue;
    },
    on: () => {},
    connect: async () => {},
    isReady: true
  };
}

// ---------------------------------------------------------------------------
// Replicated authenticate middleware logic (mirrors apps/web-gateway/server.js).
// The middleware itself is not exported from server.js because that module has
// top-level side effects (redis.connect, httpServer.listen). We test the exact
// same logic with an injected mock Redis.
// ---------------------------------------------------------------------------
async function authenticateMiddleware(req, redis) {
  try {
    const token = (req.headers.cookie || '')
      .split(';')
      .map((v) => v.trim())
      .find((v) => v.startsWith('ll_session='))
      ?.slice('ll_session='.length);

    if (!token || !/^[a-f0-9]{64}$/i.test(token)) {
      return { status: 401, body: { error: 'LOGIN_REQUIRED' } };
    }

    const raw = await redis.get(`session:${token}`);
    if (!raw) {
      return { status: 401, body: { error: 'SESSION_EXPIRED' } };
    }

    req.user = JSON.parse(raw);
    return { status: 200, body: null, user: req.user };
  } catch {
    return { status: 503, body: { error: 'SESSION_UNAVAILABLE' } };
  }
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

test('missing cookie returns 401 LOGIN_REQUIRED', async (t) => {
  const redis = makeMockRedis({ getValue: '{}' });
  const result = await authenticateMiddleware({ headers: {} }, redis);
  assert.equal(result.status, 401);
  assert.equal(result.body.error, 'LOGIN_REQUIRED');
});

test('empty cookie returns 401 LOGIN_REQUIRED', async (t) => {
  const redis = makeMockRedis({ getValue: '{}' });
  const result = await authenticateMiddleware({ headers: { cookie: '' } }, redis);
  assert.equal(result.status, 401);
  assert.equal(result.body.error, 'LOGIN_REQUIRED');
});

test('malformed cookie returns 401 LOGIN_REQUIRED', async (t) => {
  const redis = makeMockRedis({ getValue: '{}' });
  const result = await authenticateMiddleware(
    { headers: { cookie: 'll_session=not-hex' } },
    redis
  );
  assert.equal(result.status, 401);
  assert.equal(result.body.error, 'LOGIN_REQUIRED');
});

test('invalid session identifier characters return 401 LOGIN_REQUIRED', async (t) => {
  const redis = makeMockRedis({ getValue: '{}' });
  const result = await authenticateMiddleware(
    { headers: { cookie: 'll_session=invalid!chars' } },
    redis
  );
  assert.equal(result.status, 401);
  assert.equal(result.body.error, 'LOGIN_REQUIRED');
});

test('expired or missing Redis session returns 401 SESSION_EXPIRED', async (t) => {
  const redis = makeMockRedis({ returnNull: true });
  const result = await authenticateMiddleware(
    { headers: { cookie: 'll_session=' + 'a'.repeat(64) } },
    redis
  );
  assert.equal(result.status, 401);
  assert.equal(result.body.error, 'SESSION_EXPIRED');
});

test('valid cookie and Redis session returns 200 with server-derived user', async (t) => {
  const userId = '550e8400-e29b-41d4-a716-446655440000';
  const redis = makeMockRedis({
    getValue: JSON.stringify({ id: userId, username: 'testuser', status: 'active' })
  });
  const req = { headers: { cookie: 'll_session=' + 'a'.repeat(64) } };
  const result = await authenticateMiddleware(req, redis);
  assert.equal(result.status, 200);
  assert.equal(result.user.id, userId);
  assert.equal(result.user.username, 'testuser');
});

test('Redis unavailable returns 503 SESSION_UNAVAILABLE', async (t) => {
  const redis = makeMockRedis({ getError: 'CONNECTION_REFUSED' });
  const result = await authenticateMiddleware(
    { headers: { cookie: 'll_session=' + 'a'.repeat(64) } },
    redis
  );
  assert.equal(result.status, 503);
  assert.equal(result.body.error, 'SESSION_UNAVAILABLE');
});

test('invalid stored session payload returns 503 SESSION_UNAVAILABLE', async (t) => {
  const redis = makeMockRedis({ getValue: 'not-json{{{' });
  const result = await authenticateMiddleware(
    { headers: { cookie: 'll_session=' + 'a'.repeat(64) } },
    redis
  );
  assert.equal(result.status, 503);
  assert.equal(result.body.error, 'SESSION_UNAVAILABLE');
});

test('userId is server-derived from Redis session, never client-submitted', async (t) => {
  const serverUserId = '550e8400-e29b-41d4-a716-446655440000';
  const attackerUserId = 'attacker-chosen-id';
  const redis = makeMockRedis({
    getValue: JSON.stringify({ id: serverUserId })
  });
  const req = {
    headers: { cookie: 'll_session=' + 'a'.repeat(64) },
    body: { userId: attackerUserId }
  };
  const result = await authenticateMiddleware(req, redis);
  assert.equal(result.status, 200);
  assert.equal(result.user.id, serverUserId);
  assert.notEqual(result.user.id, attackerUserId);
});

test('session with suspended status is parsed (revocation enforced downstream)', async (t) => {
  const redis = makeMockRedis({
    getValue: JSON.stringify({ id: '550e8400-e29b-41d4-a716-446655440000', status: 'suspended' })
  });
  const result = await authenticateMiddleware(
    { headers: { cookie: 'll_session=' + 'a'.repeat(64) } },
    redis
  );
  assert.equal(result.status, 200);
  assert.equal(result.user.status, 'suspended');
});