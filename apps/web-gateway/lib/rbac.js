export const ROLE_PERMISSIONS = Object.freeze({
  owner: Object.freeze({
    "games:read": true,
    "games:toggle": true,
    "games:limits": true,
    "games:rtp": true,
    "games:simulate": true,
    "audit:read": true,
    "compliance:read": true,
    "compliance:review": true,
    "finance:read": true,
    "finance:approve": true,
    "fraud:manage": true,
    "support:read": true,
    "users:manage_roles": true,
  }),
  director: Object.freeze({
    "games:read": true,
    "games:toggle": true,
    "games:limits": true,
    "games:rtp": true,
    "games:simulate": true,
    "audit:read": true,
    "compliance:read": true,
    "compliance:review": true,
    "finance:read": true,
    "finance:approve": true,
    "fraud:manage": true,
    "support:read": true,
    "users:manage_roles": false,
  }),
  compliance: Object.freeze({
    "games:read": true,
    "games:toggle": false,
    "games:limits": false,
    "games:rtp": false,
    "games:simulate": false,
    "audit:read": true,
    "compliance:read": true,
    "compliance:review": true,
    "finance:read": true,
    "finance:approve": false,
    "fraud:manage": false,
    "support:read": true,
    "users:manage_roles": false,
  }),
  finance: Object.freeze({
    "games:read": false,
    "games:toggle": false,
    "games:limits": false,
    "games:rtp": false,
    "games:simulate": false,
    "audit:read": true,
    "compliance:read": true,
    "compliance:review": false,
    "finance:read": true,
    "finance:approve": true,
    "fraud:manage": false,
    "support:read": false,
    "users:manage_roles": false,
  }),
  fraud: Object.freeze({
    "games:read": false,
    "games:toggle": false,
    "games:limits": false,
    "games:rtp": false,
    "games:simulate": false,
    "audit:read": true,
    "compliance:read": true,
    "compliance:review": false,
    "finance:read": true,
    "finance:approve": false,
    "fraud:manage": true,
    "support:read": true,
    "users:manage_roles": false,
  }),
  support: Object.freeze({
    "games:read": false,
    "games:toggle": false,
    "games:limits": false,
    "games:rtp": false,
    "games:simulate": false,
    "audit:read": false,
    "compliance:read": true,
    "compliance:review": false,
    "finance:read": false,
    "finance:approve": false,
    "fraud:manage": false,
    "support:read": true,
    "users:manage_roles": false,
  }),
  game_ops: Object.freeze({
    "games:read": true,
    "games:toggle": true,
    "games:limits": true,
    "games:rtp": false,
    "games:simulate": true,
    "audit:read": false,
    "users:manage_roles": false,
  }),
  analyst: Object.freeze({
    "games:read": true,
    "games:toggle": false,
    "games:limits": false,
    "games:rtp": false,
    "games:simulate": true,
    "audit:read": true,
    "users:manage_roles": false,
  }),
  player: Object.freeze({
    "games:read": false,
    "games:toggle": false,
    "games:limits": false,
    "games:rtp": false,
    "games:simulate": false,
    "audit:read": false,
    "users:manage_roles": false,
  }),
});

export const ASSIGNABLE_ROLES = Object.freeze([
  "director",
  "compliance",
  "finance",
  "fraud",
  "support",
  "game_ops",
  "analyst",
  "player",
]);

function parseEmailSet(envValue) {
  return new Set(
    String(envValue || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function extractAuthUser(req) {
  return req?.authUser || req?.user || req?.sessionUser || null;
}

export function adminMfaSatisfied(user, env = process.env) {
  return env.NODE_ENV !== "production" || user?.twoFactorEnabled === true;
}

export async function resolveUserAccess(pgPool, user) {
  if (!user) {
    return {
      role: "player",
      permissions: ROLE_PERMISSIONS.player,
      source: "anonymous",
    };
  }

  const email = String(user.email || "")
    .trim()
    .toLowerCase();
  const userId = String(user.id || user.userId || user.sub || "").trim();
  const ownerEmails = parseEmailSet(process.env.OWNER_EMAILS);
  const legacyAdminEmails = parseEmailSet(process.env.ADMIN_EMAILS);

  if (email && ownerEmails.has(email)) {
    return {
      role: "owner",
      permissions: { ...ROLE_PERMISSIONS.owner },
      source: "env:OWNER_EMAILS",
    };
  }

  if (pgPool && typeof pgPool.query === "function") {
    try {
      const { rows } = await pgPool.query(
        `SELECT role, permissions
         FROM user_roles
         WHERE ($1 <> '' AND user_id = $1) OR ($2 <> '' AND LOWER(email) = $2)
         ORDER BY CASE role
           WHEN 'owner' THEN 1
           WHEN 'director' THEN 2
           WHEN 'game_ops' THEN 3
           WHEN 'analyst' THEN 4
           ELSE 5
         END
         LIMIT 1`,
        [userId, email],
      );

      if (rows[0]) {
        const role = Object.prototype.hasOwnProperty.call(
          ROLE_PERMISSIONS,
          rows[0].role,
        )
          ? rows[0].role
          : "player";
        const base = { ...ROLE_PERMISSIONS[role] };
        const overrides =
          rows[0].permissions && typeof rows[0].permissions === "object"
            ? rows[0].permissions
            : {};

        for (const [key, val] of Object.entries(overrides)) {
          if (
            Object.prototype.hasOwnProperty.call(base, key) &&
            typeof val === "boolean"
          ) {
            base[key] = val;
          }
        }

        if (role !== "owner") {
          base["users:manage_roles"] = false;
        }

        return { role, permissions: base, source: "db:user_roles" };
      }
    } catch (err) {
      console.error("[rbac] user_roles lookup failed:", err.message);
    }
  }

  if (email && legacyAdminEmails.has(email)) {
    return {
      role: "owner",
      permissions: { ...ROLE_PERMISSIONS.owner },
      source: "env:ADMIN_EMAILS",
    };
  }

  return {
    role: "player",
    permissions: { ...ROLE_PERMISSIONS.player },
    source: "default",
  };
}

export function attachAccess(pgPool) {
  return async function accessMiddleware(req, res, next) {
    const user = extractAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "LOGIN_REQUIRED" });
    }
    req.access = await resolveUserAccess(pgPool, user);
    return next();
  };
}

export function requirePermission(permission) {
  return function permissionGuard(req, res, next) {
    const user = extractAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "LOGIN_REQUIRED" });
    }
    const perms = req.access?.permissions || ROLE_PERMISSIONS.player;
    if (!perms[permission]) {
      return res.status(403).json({ error: "FORBIDDEN", required: permission });
    }
    return next();
  };
}
