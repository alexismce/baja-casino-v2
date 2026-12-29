import express from "express";
import crypto from "node:crypto";

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const DEFAULT_AVATAR_URL = "/assets/images_webp/lounge_hero_artwork_1796376654223.webp";
const MAX_PASSWORD_LENGTH = 128;

function sanitizeAvatarUrl(raw) {
  const value = String(raw || "").trim();
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return DEFAULT_AVATAR_URL;
  }
  return value.slice(0, 240);
}

function sanitizeDisplayName(raw, fallback) {
  const cleaned = String(raw ?? fallback ?? "Player")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim()
    .slice(0, 32);
  return cleaned || String(fallback || "Player").slice(0, 32);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, keyHex] = storedHash.split(":");
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function createSessionToken() {
  return crypto.randomBytes(32).toString("hex"); // 64-hex chars
}

function setSessionCookie(res, token) {
  res.setHeader(
    "Set-Cookie",
    `ll_session=${token}; Path=/; HttpOnly; SameSite=None; Secure; Partitioned; Max-Age=${SESSION_TTL_SECONDS}`,
  );
}

function clearSessionCookie(res) {
  res.setHeader(
    "Set-Cookie",
    "ll_session=; Path=/; HttpOnly; SameSite=None; Secure; Partitioned; Max-Age=0",
  );
}

function noopLimiter(_req, _res, next) {
  next();
}

export function createProfileAuthRouter({
  redis,
  authenticate,
  pgPool = null,
  checkOrigin = null,
  authLimiter = noopLimiter,
  profileLimiter = noopLimiter,
}) {
  const router = express.Router();

  const enforceOrigin = (req, res, next) => {
    if (typeof checkOrigin === "function" && !checkOrigin(req)) {
      return res.status(403).json({ ok: false, error: "INVALID_ORIGIN" });
    }
    return next();
  };

  // In-memory fallback map ONLY if pgPool is not wired yet (keeps local dev working)
  const devUsers = new Map();

  // POST /api/auth/register
  router.post("/auth/register", enforceOrigin, authLimiter, async (req, res) => {
    try {
      const username = String(req.body?.username || "").trim().toLowerCase();
      const displayName = sanitizeDisplayName(req.body?.displayName, username);
      const password = String(req.body?.password || "");

      if (!/^[a-z0-9_]{3,24}$/.test(username)) {
        return res.status(400).json({
          ok: false,
          error: "INVALID_USERNAME",
          message: "Username must be 3-24 characters (letters, numbers, underscore).",
        });
      }
      if (password.length < 8) {
        return res.status(400).json({
          ok: false,
          error: "WEAK_PASSWORD",
          message: "Password must be at least 8 characters.",
        });
      }
      if (password.length > MAX_PASSWORD_LENGTH) {
        return res.status(400).json({
          ok: false,
          error: "PASSWORD_TOO_LONG",
          message: `Password must be at most ${MAX_PASSWORD_LENGTH} characters.`,
        });
      }

      const userId = `u_${crypto.randomBytes(12).toString("hex")}`;
      const passwordHash = hashPassword(password);
      const avatarUrl = DEFAULT_AVATAR_URL;

      if (pgPool) {
        const client = await pgPool.connect();
        try {
          await client.query("BEGIN");
          const exists = await client.query(
            "SELECT 1 FROM user_auth WHERE LOWER(username) = $1 LIMIT 1",
            [username],
          );
          if (exists.rowCount > 0) {
            await client.query("ROLLBACK");
            return res.status(409).json({ ok: false, error: "USERNAME_TAKEN" });
          }

          await client.query(
            "INSERT INTO user_auth (user_id, username, password_hash) VALUES ($1, $2, $3)",
            [userId, username, passwordHash],
          );
          await client.query(
            `INSERT INTO user_profiles (user_id, username, display_name, avatar_url)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (user_id) DO NOTHING`,
            [userId, username, displayName, avatarUrl],
          );
          await client.query(
            "INSERT INTO user_stats (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING",
            [userId],
          );
          await client.query("COMMIT");
        } catch (txErr) {
          await client.query("ROLLBACK").catch(() => {});
          if (txErr?.code === "23505") {
            return res.status(409).json({ ok: false, error: "USERNAME_TAKEN" });
          }
          throw txErr;
        } finally {
          client.release();
        }
      } else {
        if (devUsers.has(username)) {
          return res.status(409).json({ ok: false, error: "USERNAME_TAKEN" });
        }
        devUsers.set(username, {
          userId,
          username,
          displayName,
          passwordHash,
          avatarUrl,
          vipTier: "bronze",
          status: "active",
        });
      }

      const token = createSessionToken();
      const sessionPayload = {
        userId,
        id: userId,
        username,
        displayName,
        avatarUrl,
        vipTier: "bronze",
        status: "active",
      };
      await redis.set(`session:${token}`, JSON.stringify(sessionPayload), {
        EX: SESSION_TTL_SECONDS,
      });

      setSessionCookie(res, token);
      return res.status(201).json({ ok: true, user: sessionPayload });
    } catch (err) {
      console.error("register error:", err);
      return res.status(500).json({ ok: false, error: "REGISTER_FAILED" });
    }
  });

  // POST /api/auth/login
  router.post("/auth/login", enforceOrigin, authLimiter, async (req, res) => {
    try {
      const username = String(req.body?.username || "").trim().toLowerCase();
      const password = String(req.body?.password || "");

      if (!username || !password || password.length > MAX_PASSWORD_LENGTH) {
        return res.status(400).json({ ok: false, error: "MISSING_CREDENTIALS" });
      }

      let record = null;
      if (pgPool) {
        const result = await pgPool.query(
          `SELECT a.user_id, a.username, a.password_hash,
                  COALESCE(p.display_name, a.username) AS display_name,
                  COALESCE(p.bio, '') AS bio,
                  COALESCE(p.avatar_url, $2) AS avatar_url,
                  COALESCE(p.vip_tier, 'bronze') AS vip_tier
           FROM user_auth a
           LEFT JOIN user_profiles p ON p.user_id = a.user_id
           WHERE LOWER(a.username) = $1
           LIMIT 1`,
          [username, DEFAULT_AVATAR_URL],
        );
        if (result.rowCount === 0) {
          return res.status(401).json({ ok: false, error: "INVALID_CREDENTIALS" });
        }
        const row = result.rows[0];
        record = {
          userId: row.user_id,
          username: row.username,
          passwordHash: row.password_hash,
          displayName: row.display_name,
          bio: row.bio || "",
          avatarUrl: sanitizeAvatarUrl(row.avatar_url),
          vipTier: row.vip_tier,
          status: "active",
        };
      } else {
        record = devUsers.get(username) || null;
      }

      if (!record || !verifyPassword(password, record.passwordHash)) {
        return res.status(401).json({ ok: false, error: "INVALID_CREDENTIALS" });
      }

      const token = createSessionToken();
      const sessionPayload = {
        userId: record.userId,
        id: record.userId,
        username: record.username,
        displayName: record.displayName,
        bio: record.bio || "",
        avatarUrl: sanitizeAvatarUrl(record.avatarUrl),
        vipTier: record.vipTier,
        status: record.status || "active",
      };
      await redis.set(`session:${token}`, JSON.stringify(sessionPayload), {
        EX: SESSION_TTL_SECONDS,
      });

      setSessionCookie(res, token);
      return res.json({ ok: true, user: sessionPayload });
    } catch (err) {
      console.error("login error:", err);
      return res.status(500).json({ ok: false, error: "LOGIN_FAILED" });
    }
  });

  // GET /api/auth/me
  router.get("/auth/me", authenticate, (req, res) => {
    const u = req.user || {};
    res.json({
      ok: true,
      user: {
        id: u.id || u.userId,
        username: u.username || u.id || u.userId,
        displayName: u.displayName || u.username || "Player",
        bio: u.bio || "",
        avatarUrl: sanitizeAvatarUrl(u.avatarUrl),
        vipTier: u.vipTier || "bronze",
        status: u.status || "active",
      },
    });
  });

  // POST /api/auth/logout
  router.post("/auth/logout", enforceOrigin, async (req, res) => {
    try {
      const cookieHeader = req.headers.cookie || "";
      const token = cookieHeader
        .split(";")
        .map((v) => v.trim())
        .find((v) => v.startsWith("ll_session="))
        ?.slice("ll_session=".length);

      if (token && /^[a-f0-9]{64}$/i.test(token)) {
        await redis.del(`session:${token}`);
      }
    } catch (err) {
      console.error("logout redis error:", err.message);
    }

    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // POST /api/profile
  router.post("/profile", enforceOrigin, authenticate, profileLimiter, async (req, res) => {
    try {
      const u = req.user || {};
      const userId = u.id || u.userId;
      if (!userId) {
        return res.status(401).json({ ok: false, error: "LOGIN_REQUIRED" });
      }

      const displayName = sanitizeDisplayName(
        req.body?.display_name ?? req.body?.displayName,
        u.displayName ?? u.username ?? "Player",
      );
      const bio = String(req.body?.bio ?? "")
        .replace(/[\u0000-\u001F\u007F]/g, "")
        .trim()
        .slice(0, 240);
      const avatarUrl = sanitizeAvatarUrl(
        req.body?.avatar_url ?? req.body?.avatarUrl ?? u.avatarUrl,
      );

      if (pgPool) {
        await pgPool.query(
          `UPDATE user_profiles
           SET display_name = $1,
               bio = $2,
               avatar_url = $3,
               updated_at = NOW()
           WHERE user_id = $4`,
          [displayName, bio, avatarUrl, userId],
        );
      }

      const updatedUser = {
        userId,
        id: userId,
        username: u.username || userId,
        displayName,
        bio,
        avatarUrl,
        vipTier: u.vipTier || "bronze",
        status: u.status || "active",
      };

      // Refresh Redis session so the new display name / avatar show up immediately
      const cookieHeader = req.headers.cookie || "";
      const token = cookieHeader
        .split(";")
        .map((v) => v.trim())
        .find((v) => v.startsWith("ll_session="))
        ?.slice("ll_session=".length);

      if (token && /^[a-f0-9]{64}$/i.test(token)) {
        await redis.set(`session:${token}`, JSON.stringify(updatedUser), {
          EX: SESSION_TTL_SECONDS,
        });
      }

      return res.json({ ok: true, user: updatedUser });
    } catch (err) {
      console.error("profile update error:", err);
      return res.status(500).json({ ok: false, error: "PROFILE_UPDATE_FAILED" });
    }
  });

  return router;
}