import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { createClient } from 'redis';
import { callEngine } from './engine-client.js';
import { createRateLimit } from './middleware/rate-limit.js';

const app = express();
const httpServer = createServer(app);
const allowedOrigins = new Set(
  (process.env.PUBLIC_ORIGIN || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean)
);

const redis = createClient({ url: process.env.REDIS_URL });
redis.on('error', (err) => console.error('Redis error', err.message));
await redis.connect();

new Server(httpServer, {
  maxHttpBufferSize: 16384,
  cors: { origin: [...allowedOrigins], credentials: true }
});

app.disable('x-powered-by');
app.use(express.json({ limit: '16kb' }));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', "default-src 'self'; object-src 'none'; frame-ancestors 'none'");
  next();
});

app.get('/health', (_req, res) => {
  res.json({ status: redis.isReady ? 'ok' : 'unavailable', service: 'web-gateway' });
});

app.use(express.static('apps/web-gateway/public'));
app.use('/games', express.static('games'));
app.use('/game-sdk', express.static('packages/game-sdk'));

function normalizeSessionUser(rawSession) {
  if (!rawSession || typeof rawSession !== 'object') {
    return null;
  }

  const id = typeof rawSession.id === 'string' && rawSession.id.trim()
    ? rawSession.id.trim()
    : (typeof rawSession.userId === 'string' && rawSession.userId.trim()
      ? rawSession.userId.trim()
      : null);

  if (!id) {
    return null;
  }

  const status = typeof rawSession.status === 'string' && rawSession.status.trim()
    ? rawSession.status.trim()
    : 'active';

  return {
    ...rawSession,
    id,
    userId: id,
    status
  };
}

async function authenticate(req, res, next) {
  try {
    const cookies = req.headers.cookie || '';
    const sessionToken = cookies
      .split(';')
      .map(v => v.trim())
      .find(v => v.startsWith('ll_session='))
      ?.slice('ll_session='.length);

    if (
      !sessionToken ||
      !/^[a-f0-9]{64}$/i.test(sessionToken)
    ) {
      return res.status(401).json({
        error: 'LOGIN_REQUIRED'
      });
    }

    const session = await redis.get(
      `session:${sessionToken}`
    );

    if (!session) {
      return res.status(401).json({
        error: 'SESSION_EXPIRED'
      });
    }

    let parsed;
    try {
      parsed = JSON.parse(session);
    } catch {
      return res.status(503).json({
        error: 'SESSION_UNAVAILABLE'
      });
    }

    const user = normalizeSessionUser(parsed);
    if (!user) {
      return res.status(401).json({
        error: 'SESSION_EXPIRED'
      });
    }

    if (user.status !== 'active') {
      return res.status(403).json({
        error: 'ACCOUNT_UNAVAILABLE'
      });
    }

    req.user = user;
    next();
  } catch {
    res.status(503).json({
      error: 'SESSION_UNAVAILABLE'
    });
  }
}
const actionLimiter = createRateLimit(redis, { prefix: 'game-action', maximum: 30, seconds: 10 });

app.get('/api/wallet', authenticate, async (req, res) => {
  try {
    const out = await callEngine('/internal/wallet', { userId: req.user.id });
    res.status(out.status).json(out.result);
  } catch {
    res.status(503).json({ error: 'ENGINE_UNAVAILABLE' });
  }
});

app.post('/api/game/action', authenticate, actionLimiter, async (req, res) => {
  const origin = (req.get('origin') || '').replace(/\/+$/, '');
  if (origin && allowedOrigins.size && !allowedOrigins.has(origin)) {
    return res.status(403).json({ error: 'INVALID_ORIGIN' });
  }
  if (!req.is('application/json')) return res.status(415).json({ error: 'JSON_REQUIRED' });

  const { gameId, action, idempotencyKey, payload } = req.body ?? {};
  if (gameId !== 'sun-stone' || action !== 'spin' || process.env.ENABLE_SUN_STONE !== 'true') {
    return res.status(422).json({ error: 'GAME_DISABLED' });
  }
  try {
    const out = await callEngine('/internal/actions', {
      userId: req.user.id, gameId, action, idempotencyKey, payload: { bet: payload?.bet }
    });
    res.status(out.status).json(out.result);
  } catch {
    res.status(503).json({ error: 'ACTION_STATUS_UNKNOWN', retryWithSameKey: true });
  }
});

httpServer.listen(Number(process.env.PORT || 3000), '::', () => {
  console.log('Lucky Lounge Gateway ready');
});
