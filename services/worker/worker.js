import pg from 'pg';

const { Pool } = pg;
const ssl = process.env.PGSSLMODE === 'disable'
  ? false
  : (process.env.DATABASE_URL?.includes('railway') || process.env.NODE_ENV === 'production'
      ? { rejectUnauthorized: false }
      : false);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 3,
  ...(ssl ? { ssl } : {})
});

pool.on('error', (err) => {
  console.error('Worker Postgres pool error:', err.code || err.message);
});

let stopping = false;
let shuttingDown = false;
let activeTick = null;
let wakeSleep = null;

async function shutdown(sig) {
  if (shuttingDown) return;
  shuttingDown = true;
  stopping = true;
  console.log(`Worker received ${sig}, shutting down gracefully...`);
  const forceExit = setTimeout(() => process.exit(1), 8000);
  forceExit.unref?.();
  if (wakeSleep) wakeSleep();
  try {
    if (activeTick) await activeTick.catch(() => {});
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

async function tick() {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    const evs = await db.query(
      'SELECT * FROM audit_events WHERE processed_at IS NULL ORDER BY created_at LIMIT 50 FOR UPDATE SKIP LOCKED'
    );
    for (const ev of evs.rows) {
      if (ev.event_type === 'GAME_ROUND_COMPLETED') {
        const d = ev.metadata || {};
        if (!Number.isSafeInteger(d.bet) || !Number.isSafeInteger(d.payout) || d.bet < 0 || d.payout < 0) {
          await db.query("UPDATE audit_events SET severity = 'critical' WHERE id = $1", [ev.id]);
        }
      }
      await db.query('UPDATE audit_events SET processed_at = NOW() WHERE id = $1', [ev.id]);
    }
    await db.query("DELETE FROM engine_nonces WHERE created_at < NOW() - INTERVAL '5 minutes'");
    await db.query('COMMIT');
  } catch (err) {
    try { await db.query('ROLLBACK'); } catch {}
    console.error('Worker error', err.code || err.message);
  } finally {
    db.release();
  }
}

console.log('Lucky Lounge Worker started');
while (!stopping) {
  try {
    activeTick = tick();
    await activeTick;
  } catch (err) {
    console.error('Worker unavailable', err.message);
  } finally {
    activeTick = null;
  }
  if (stopping) break;
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      wakeSleep = null;
      resolve();
    }, 5000);
    wakeSleep = () => {
      clearTimeout(timer);
      wakeSleep = null;
      resolve();
    };
  });
}
