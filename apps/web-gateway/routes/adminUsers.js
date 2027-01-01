import { Router } from 'express';
import { ASSIGNABLE_ROLES, ROLE_PERMISSIONS, extractAuthUser, requirePermission } from '../lib/rbac.js';

export function createAdminUsersRouter({ pgPool, redis = null }) {
  if (!pgPool || typeof pgPool.query !== 'function') {
    throw new Error('pgPool with query() is required');
  }

  const router = Router();
  router.use(requirePermission('users:manage_roles'));

  router.get('/roles', async (_req, res) => {
    try {
      const { rows } = await pgPool.query(
        `SELECT user_id, email, role, permissions, granted_by, updated_at
         FROM user_roles
         ORDER BY CASE role
           WHEN 'owner' THEN 1
           WHEN 'director' THEN 2
           WHEN 'game_ops' THEN 3
           WHEN 'analyst' THEN 4
           ELSE 5
         END, email ASC`
      );
      return res.json({ users: rows, assignableRoles: ASSIGNABLE_ROLES });
    } catch (err) {
      console.error('[admin/users] GET roles failed:', err);
      return res.status(500).json({ error: 'DB_ERROR' });
    }
  });

  router.put('/roles', async (req, res) => {
    const actorUser = extractAuthUser(req) || {};
    const actor = String(actorUser.email || actorUser.id || 'owner');
    const email = String(req.body?.email || '').trim().toLowerCase();
    const userId = String(req.body?.user_id || `user:${email}`).trim();
    const role = String(req.body?.role || '').trim();
    const rawPerms = req.body?.permissions && typeof req.body.permissions === 'object'
      ? req.body.permissions
      : {};

    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'INVALID_EMAIL' });
    }
    if (!ASSIGNABLE_ROLES.includes(role)) {
      return res.status(400).json({ error: 'INVALID_ROLE', allowed: ASSIGNABLE_ROLES });
    }

    const sanitizedPerms = { ...ROLE_PERMISSIONS[role] };
    for (const [key, val] of Object.entries(rawPerms)) {
      if (Object.prototype.hasOwnProperty.call(sanitizedPerms, key) && typeof val === 'boolean') {
        sanitizedPerms[key] = val;
      }
    }
    sanitizedPerms['users:manage_roles'] = false;

    const client = await pgPool.connect();
    try {
      await client.query('BEGIN');

      const existing = await client.query(
        'SELECT role FROM user_roles WHERE LOWER(email) = $1 FOR UPDATE',
        [email]
      );
      if (existing.rows[0]?.role === 'owner') {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'CANNOT_DEMOTE_OWNER' });
      }

      if (role === 'director') {
        const directors = await client.query(
          "SELECT COUNT(*)::int AS cnt FROM user_roles WHERE role = 'director' AND LOWER(email) <> $1",
          [email]
        );
        if (directors.rows[0].cnt >= 1) {
          await client.query('ROLLBACK');
          return res.status(409).json({ error: 'DIRECTOR_SEAT_OCCUPIED' });
        }
      }

      const { rows } = await client.query(
        `INSERT INTO user_roles (user_id, email, role, permissions, granted_by, updated_at)
         VALUES ($1, $2, $3, $4::jsonb, $5, now())
         ON CONFLICT (email) DO UPDATE
         SET role = EXCLUDED.role,
             permissions = EXCLUDED.permissions,
             granted_by = EXCLUDED.granted_by,
             updated_at = now()
         RETURNING user_id, email, role, permissions, granted_by, updated_at`,
        [userId, email, role, JSON.stringify(sanitizedPerms), actor]
      );

      await client.query('COMMIT');

      if (redis && typeof redis.del === 'function') {
        await redis.del(`rbac:${email}`).catch(() => {});
      }

      return res.json({ user: rows[0] });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      console.error('[admin/users] PUT role failed:', err);
      return res.status(500).json({ error: 'DB_ERROR' });
    } finally {
      client.release();
    }
  });

  return router;
}