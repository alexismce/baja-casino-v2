import express from 'express';
import pg from 'pg';
import { verifySignature } from './security/verifySignature.js';
import { executeAction } from './wallet/transaction.js';

const { Pool } = pg;
const app = express();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
pool.on('error', (err) => {
  console.error('Game Engine Postgres pool error:', err.code || err.message);
});
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

app.disable('x-powered-by');
app.use(express.json({
  limit: '16kb',
  verify(req, _res, buf) { req.rawBody = buf.toString('utf8'); }
}));

app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', service: 'game-engine' });
  } catch {
    res.status(503).json({ status: 'unavailable' });
  }
});

app.use('/internal', async (req, res, next) => {
  try {
    if (!(await verifySignature(req, pool))) {
      return res.status(401).json({ error: 'INVALID_INTERNAL_SIGNATURE' });
    }
    next();
  } catch {
    res.status(503).json({ error: 'SECURITY_SERVICE_UNAVAILABLE' });
  }
});

app.post('/internal/actions', async (req, res) => {
  const { userId, gameId, action, idempotencyKey, payload } = req.body ?? {};
  if (!UUID_V4.test(userId) || !UUID_V4.test(idempotencyKey)) {
    return res.status(400).json({ error: 'INVALID_IDENTIFIER' });
  }
  try {
    const result = await executeAction(pool, { userId, gameId, action, idempotencyKey, payload });
    res.json(result);
  } catch (err) {
    if (err.status === 422) return res.status(422).json({ error: err.message });
    res.status(500).json({ error: 'ENGINE_TRANSACTION_FAILED' });
  }
});

app.post('/internal/wallet', async (req, res) => {
  const { userId } = req.body ?? {};
  if (!UUID_V4.test(userId)) return res.status(400).json({ error: 'INVALID_USER' });
  try {
    const r = await pool.query(
      "SELECT w.balance FROM wallets w JOIN users u ON u.id = w.user_id WHERE w.user_id = $1 AND u.status = 'active'",
      [userId]
    );
    if (!r.rowCount) return res.status(404).json({ error: 'WALLET_NOT_FOUND' });
    res.json({ balance: Number(r.rows[0].balance) });
  } catch (err) {
    console.error('internal/wallet failed:', err);
    res.status(500).json({ error: 'WALLET_LOOKUP_FAILED' });
  }
});

const server = app.listen(Number(process.env.PORT || 4000), '::', () => {
  console.log('Private Game Engine ready');
});

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Game Engine received ${signal}, shutting down gracefully...`);
  const forceExit = setTimeout(() => process.exit(1), 8000);
  forceExit.unref?.();
  try {
    await new Promise((resolve) => server.close(() => resolve()));
    await pool.end().catch(() => {});
  } finally {
    clearTimeout(forceExit);
    process.exit(0);
  }
}

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    void shutdown(sig);
  });
}