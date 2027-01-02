import express from "express";
import crypto from "node:crypto";
import {
  generateEmailVerifyToken,
  generateLoginOtp,
  storeEmailVerifyToken,
  consumeEmailVerifyToken,
  storeLoginOtp,
  verifyAndConsumeLoginOtp,
} from "../lib/auth-tokens.js";
import { sendVerificationEmail, sendLoginOtpEmail } from "../lib/mailer.js";
import {
  CURRENT_PRIVACY_VERSION,
  CURRENT_TERMS_VERSION,
  makeComplianceSnapshot,
  validateRegistrationCompliance,
} from "../lib/playerCompliance.js";

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const DEFAULT_AVATAR_URL =
  "/assets/images_webp/lounge_hero_artwork_1796376654223.webp";
const MAX_PASSWORD_LENGTH = 128;
const APP_BASE_URL = (
  process.env.APP_BASE_URL || "https://baja-casino.com"
).replace(/\/+$/, "");

function sanitizeAvatarUrl(raw) {
  const value = String(raw || "").trim();
  if (
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\")
  ) {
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

function normalizeEmail(raw) {
  const email = String(raw || "")
    .trim()
    .toLowerCase();
  if (
    !email ||
    email.length > 120 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return "";
  }
  return email;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (typeof storedHash !== "string" || !storedHash.includes(":")) return false;
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex || !/^[0-9a-f]+$/i.test(keyHex)) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function createSessionToken() {
  return crypto.randomBytes(32).toString("hex"); // 64-hex chars
}

function hashEvidence(value) {
  return crypto
    .createHash("sha256")
    .update(String(value || ""))
    .digest("hex");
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

  async function issueSession(res, payload) {
    const token = createSessionToken();
    await redis.set(`session:${token}`, JSON.stringify(payload), {
      EX: SESSION_TTL_SECONDS,
    });
    setSessionCookie(res, token);
    return token;
  }

  // POST /api/auth/register
  router.post(
    "/auth/register",
    enforceOrigin,
    authLimiter,
    async (req, res) => {
      try {
        const username = String(req.body?.username || "")
          .trim()
          .toLowerCase();
        const displayName = sanitizeDisplayName(
          req.body?.displayName,
          username,
        );
        const email = normalizeEmail(req.body?.email);
        const password = String(req.body?.password || "");
        const compliance = validateRegistrationCompliance(req.body);
        if (!compliance.ok) {
          const messages = {
            INVALID_DATE_OF_BIRTH: "Please provide a valid date of birth.",
            AGE_RESTRICTED: "You must be at least 18 years old.",
            TERMS_REQUIRED: `You must accept the current Terms & Conditions (${CURRENT_TERMS_VERSION}).`,
            PRIVACY_REQUIRED: `You must accept the current Privacy Policy (${CURRENT_PRIVACY_VERSION}).`,
            INVALID_COUNTRY: "Please provide a valid country code.",
            INVALID_STATE: "Please provide a valid state or province code.",
          };
          return res.status(400).json({
            ok: false,
            error: compliance.code,
            message:
              messages[compliance.code] ||
              "Registration compliance validation failed.",
          });
        }
        const countryCode = compliance.countryCode;
        const stateCode = compliance.stateCode;
        const allowedFunds = new Set([
          "salary",
          "business",
          "savings",
          "investments",
          "other",
        ]);
        const rawFunds = String(req.body?.sourceOfFunds || "other")
          .trim()
          .toLowerCase();
        const sourceOfFunds = allowedFunds.has(rawFunds) ? rawFunds : "other";
        const phone =
          String(req.body?.phone || "")
            .trim()
            .slice(0, 32) || null;
        const promoCode =
          String(req.body?.promoCode || "")
            .trim()
            .toUpperCase()
            .slice(0, 48) || null;
        const city =
          String(req.body?.city || "")
            .trim()
            .slice(0, 80) || null;
        const whatsapp =
          String(req.body?.whatsapp || "")
            .trim()
            .slice(0, 32) || phone;

        if (!/^[a-z0-9_]{3,24}$/.test(username)) {
          return res.status(400).json({
            ok: false,
            error: "INVALID_USERNAME",
            message:
              "Username must be 3-24 characters (letters, numbers, underscore).",
          });
        }
        if (!email) {
          return res.status(400).json({
            ok: false,
            error: "INVALID_EMAIL",
            message: "Please enter a valid email address.",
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

        const userId = crypto.randomUUID();
        const canonicalPlayerId = userId;
        const passwordHash = hashPassword(password);
        const avatarUrl = DEFAULT_AVATAR_URL;
        const consentIpHash = hashEvidence(req.ip || "");
        const consentAgentHash = hashEvidence(req.get("user-agent") || "");

        if (pgPool) {
          const client = await pgPool.connect();
          try {
            await client.query("BEGIN");
            const exists = await client.query(
              "SELECT 1 FROM user_auth WHERE LOWER(username) = $1 OR LOWER(email) = $2 LIMIT 1",
              [username, email],
            );
            if (exists.rowCount > 0) {
              await client.query("ROLLBACK");
              return res.status(409).json({
                ok: false,
                error: "ACCOUNT_EXISTS",
                message: "That username or email is already registered.",
              });
            }

            await client.query(
              `INSERT INTO users (id, username, status) VALUES ($1, $2, 'active')`,
              [canonicalPlayerId, username],
            );
            await client.query(
              `INSERT INTO wallets (user_id, balance) VALUES ($1, 0)`,
              [canonicalPlayerId],
            );
            await client.query(
              `INSERT INTO user_auth (
               user_id, canonical_player_id, username, email, password_hash,
               accepted_terms_at, date_of_birth, country_code, state_code, city,
               source_of_funds, phone, whatsapp, promo_code, terms_version, privacy_version
             ) VALUES (
               $1, $2, $3, $4, $5, NOW(), $6, $7, $8, $9,
               $10, $11, $12, $13, $14, $15
             )`,
              [
                userId,
                canonicalPlayerId,
                username,
                email,
                passwordHash,
                compliance.dateOfBirth,
                countryCode,
                stateCode,
                city,
                sourceOfFunds,
                phone,
                whatsapp,
                promoCode,
                compliance.termsVersion,
                compliance.privacyVersion,
              ],
            );
            await client.query(
              `INSERT INTO player_compliance (
               user_id, canonical_player_id, age_status, kyc_status,
               sanctions_status, jurisdiction_status, risk_status,
               terms_version, privacy_version
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
              [
                userId,
                canonicalPlayerId,
                compliance.ageStatus,
                compliance.kycStatus,
                compliance.sanctionsStatus,
                compliance.jurisdictionStatus,
                compliance.riskStatus,
                compliance.termsVersion,
                compliance.privacyVersion,
              ],
            );
            await client.query(
              `INSERT INTO user_consent_events (
               id, user_id, consent_type, version, ip_hash, user_agent_hash
             ) VALUES
               ($1, $3, 'terms', $4, $6, $7),
               ($2, $3, 'privacy', $5, $6, $7)`,
              [
                crypto.randomUUID(),
                crypto.randomUUID(),
                userId,
                compliance.termsVersion,
                compliance.privacyVersion,
                consentIpHash,
                consentAgentHash,
              ],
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
              return res.status(409).json({
                ok: false,
                error: "ACCOUNT_EXISTS",
                message: "That username or email is already registered.",
              });
            }
            throw txErr;
          } finally {
            client.release();
          }
        } else {
          if (devUsers.has(username)) {
            return res.status(409).json({ ok: false, error: "USERNAME_TAKEN" });
          }
          for (const existing of devUsers.values()) {
            if (existing.email === email) {
              return res.status(409).json({
                ok: false,
                error: "ACCOUNT_EXISTS",
                message: "That username or email is already registered.",
              });
            }
          }
          devUsers.set(username, {
            userId,
            username,
            email,
            displayName,
            passwordHash,
            avatarUrl,
            vipTier: "bronze",
            status: "active",
            emailVerified: false,
            twoFactorEnabled: false,
            dateOfBirth: compliance.dateOfBirth,
            countryCode,
            stateCode,
            compliance: {
              ageStatus: compliance.ageStatus,
              kycStatus: compliance.kycStatus,
              sanctionsStatus: compliance.sanctionsStatus,
              jurisdictionStatus: compliance.jurisdictionStatus,
              riskStatus: compliance.riskStatus,
            },
          });
        }

        // Generate and store 24h email verification token in Redis
        const verifyToken = generateEmailVerifyToken();
        await storeEmailVerifyToken(redis, userId, verifyToken);
        const verifyUrl = `${APP_BASE_URL}/api/auth/verify-email?token=${encodeURIComponent(verifyToken)}`;
        sendVerificationEmail(email, verifyUrl).catch((err) => {
          console.error("[mailer] verification email failed:", err.message);
        });

        const sessionPayload = {
          userId,
          id: userId,
          username,
          email,
          displayName,
          avatarUrl,
          vipTier: "bronze",
          status: "active",
          emailVerified: false,
          twoFactorEnabled: false,
          compliance: {
            ageStatus: compliance.ageStatus,
            kycStatus: compliance.kycStatus,
            sanctionsStatus: compliance.sanctionsStatus,
            jurisdictionStatus: compliance.jurisdictionStatus,
            riskStatus: compliance.riskStatus,
          },
        };
        return res.status(201).json({
          ok: true,

          requiresEmailVerification: true,

          message:
            "Account created. Please confirm your email before signing in.",

          user: sessionPayload,
        });
      } catch (err) {
        console.error("register error:", err);
        return res.status(500).json({ ok: false, error: "REGISTER_FAILED" });
      }
    },
  );

  // GET /api/auth/verify-email?token=...
  router.get("/auth/verify-email", async (req, res) => {
    try {
      const token = String(req.query?.token || "");
      const userId = await consumeEmailVerifyToken(redis, token);
      if (!userId) {
        return res.redirect("/?verified=expired");
      }

      if (pgPool) {
        await pgPool.query(
          "UPDATE user_auth SET email_verified_at = COALESCE(email_verified_at, NOW()) WHERE user_id = $1",
          [userId],
        );
      } else {
        for (const rec of devUsers.values()) {
          if (rec.userId === userId) {
            rec.emailVerified = true;
            break;
          }
        }
      }

      return res.redirect("/?verified=ok");
    } catch (err) {
      console.error("verify-email error:", err);
      return res.redirect("/?verified=expired");
    }
  });

  // POST /api/auth/resend-verification
  router.post(
    "/auth/resend-verification",
    enforceOrigin,
    authLimiter,
    async (req, res) => {
      try {
        const email = normalizeEmail(req.body?.email);
        if (!email) {
          return res.status(400).json({ ok: false, error: "INVALID_EMAIL" });
        }

        let targetUserId = null;
        let targetEmail = email;
        let alreadyVerified = false;

        if (pgPool) {
          const result = await pgPool.query(
            `SELECT user_id, email, email_verified_at
           FROM user_auth
           WHERE LOWER(email) = $1
           LIMIT 1`,
            [email],
          );
          if (result.rowCount > 0) {
            targetUserId = result.rows[0].user_id;
            targetEmail = result.rows[0].email;
            alreadyVerified = Boolean(result.rows[0].email_verified_at);
          }
        } else {
          for (const rec of devUsers.values()) {
            if (rec.email === email) {
              targetUserId = rec.userId;
              targetEmail = rec.email;
              alreadyVerified = Boolean(rec.emailVerified);
              break;
            }
          }
        }

        // Always return 200 to prevent account enumeration
        if (targetUserId && !alreadyVerified) {
          const verifyToken = generateEmailVerifyToken();
          await storeEmailVerifyToken(redis, targetUserId, verifyToken);
          const verifyUrl = `${APP_BASE_URL}/api/auth/verify-email?token=${encodeURIComponent(verifyToken)}`;
          sendVerificationEmail(targetEmail, verifyUrl).catch((err) => {
            console.error("[mailer] resend verification failed:", err.message);
          });
        }

        return res.json({ ok: true });
      } catch (err) {
        console.error("resend-verification error:", err);
        return res.status(500).json({ ok: false, error: "RESEND_FAILED" });
      }
    },
  );

  // POST /api/auth/login
  router.post("/auth/login", enforceOrigin, authLimiter, async (req, res) => {
    try {
      const username = String(req.body?.username || "")
        .trim()
        .toLowerCase();
      const password = String(req.body?.password || "");

      if (!username || !password || password.length > MAX_PASSWORD_LENGTH) {
        return res
          .status(400)
          .json({ ok: false, error: "MISSING_CREDENTIALS" });
      }

      let record = null;
      if (pgPool) {
        const result = await pgPool.query(
          `SELECT a.user_id, a.username, a.email, a.password_hash,
                  a.email_verified_at, a.two_factor_enabled,
                  COALESCE(p.display_name, a.username) AS display_name,
                  COALESCE(p.bio, '') AS bio,
                  COALESCE(p.avatar_url, $2) AS avatar_url,
                  COALESCE(p.vip_tier, 'bronze') AS vip_tier,
                  pc.age_status, pc.kyc_status, pc.sanctions_status,
                  pc.jurisdiction_status, pc.risk_status,
                  pc.terms_version, pc.privacy_version,
                  pc.compliance_reviewed_at
           FROM user_auth a
           LEFT JOIN user_profiles p ON p.user_id = a.user_id
           LEFT JOIN player_compliance pc ON pc.user_id = a.user_id
           WHERE LOWER(a.username) = $1
           LIMIT 1`,
          [username, DEFAULT_AVATAR_URL],
        );
        if (result.rowCount === 0) {
          return res
            .status(401)
            .json({ ok: false, error: "INVALID_CREDENTIALS" });
        }
        const row = result.rows[0];
        record = {
          userId: row.user_id,
          username: row.username,
          email: row.email || "",
          passwordHash: row.password_hash,
          displayName: row.display_name,
          bio: row.bio || "",
          avatarUrl: sanitizeAvatarUrl(row.avatar_url),
          vipTier: row.vip_tier,
          status: "active",
          emailVerified: Boolean(row.email_verified_at),
          twoFactorEnabled: Boolean(row.two_factor_enabled),
          compliance: makeComplianceSnapshot(row),
        };
      } else {
        record = devUsers.get(username) || null;
      }

      if (!record || !verifyPassword(password, record.passwordHash)) {
        return res
          .status(401)
          .json({ ok: false, error: "INVALID_CREDENTIALS" });
      }

      if (!record.emailVerified) {
        return res.status(403).json({
          ok: false,
          error: "EMAIL_NOT_VERIFIED",
          message: "Please confirm your email address before signing in.",
          email: record.email,
        });
      }

      if (record.twoFactorEnabled && record.email) {
        const otp = generateLoginOtp();
        await storeLoginOtp(redis, record.userId, otp);
        sendLoginOtpEmail(record.email, otp).catch((err) => {
          console.error("[mailer] login otp failed:", err.message);
        });
        return res.json({
          ok: true,
          requires2FA: true,
          userId: record.userId,
          email: record.email,
        });
      }

      const sessionPayload = {
        userId: record.userId,
        id: record.userId,
        username: record.username,
        email: record.email || "",
        displayName: record.displayName,
        bio: record.bio || "",
        avatarUrl: sanitizeAvatarUrl(record.avatarUrl),
        vipTier: record.vipTier,
        status: record.status || "active",
        emailVerified: Boolean(record.emailVerified),
        twoFactorEnabled: Boolean(record.twoFactorEnabled),
        compliance: record.compliance || makeComplianceSnapshot(),
      };
      await issueSession(res, sessionPayload);

      return res.json({ ok: true, user: sessionPayload });
    } catch (err) {
      console.error("login error:", err);
      return res.status(500).json({ ok: false, error: "LOGIN_FAILED" });
    }
  });

  // POST /api/auth/verify-otp
  router.post(
    "/auth/verify-otp",
    enforceOrigin,
    authLimiter,
    async (req, res) => {
      try {
        const userId = String(req.body?.userId || "").trim();
        const code = String(req.body?.code || "").trim();
        if (!userId || !/^\d{6}$/.test(code)) {
          return res
            .status(400)
            .json({ ok: false, error: "INVALID_OTP_FORMAT" });
        }

        const ok = await verifyAndConsumeLoginOtp(redis, userId, code);
        if (!ok) {
          return res.status(401).json({
            ok: false,
            error: "INVALID_OR_EXPIRED_OTP",
            message: "Invalid or expired 6-digit verification code.",
          });
        }

        let sessionPayload = null;
        if (pgPool) {
          const result = await pgPool.query(
            `SELECT a.user_id, a.username, a.email,
                  a.email_verified_at, a.two_factor_enabled,
                  COALESCE(p.display_name, a.username) AS display_name,
                  COALESCE(p.bio, '') AS bio,
                  COALESCE(p.avatar_url, $2) AS avatar_url,
                  COALESCE(p.vip_tier, 'bronze') AS vip_tier,
                  pc.age_status, pc.kyc_status, pc.sanctions_status,
                  pc.jurisdiction_status, pc.risk_status,
                  pc.terms_version, pc.privacy_version,
                  pc.compliance_reviewed_at
           FROM user_auth a
           LEFT JOIN user_profiles p ON p.user_id = a.user_id
           LEFT JOIN player_compliance pc ON pc.user_id = a.user_id
           WHERE a.user_id = $1
           LIMIT 1`,
            [userId, DEFAULT_AVATAR_URL],
          );
          if (result.rowCount === 0) {
            return res.status(404).json({ ok: false, error: "USER_NOT_FOUND" });
          }
          const row = result.rows[0];
          sessionPayload = {
            userId: row.user_id,
            id: row.user_id,
            username: row.username,
            email: row.email || "",
            displayName: row.display_name,
            bio: row.bio || "",
            avatarUrl: sanitizeAvatarUrl(row.avatar_url),
            vipTier: row.vip_tier,
            status: "active",
            emailVerified: Boolean(row.email_verified_at),
            twoFactorEnabled: Boolean(row.two_factor_enabled),
            compliance: makeComplianceSnapshot(row),
          };
        } else {
          for (const rec of devUsers.values()) {
            if (rec.userId === userId) {
              sessionPayload = {
                userId: rec.userId,
                id: rec.userId,
                username: rec.username,
                email: rec.email || "",
                displayName: rec.displayName,
                bio: rec.bio || "",
                avatarUrl: sanitizeAvatarUrl(rec.avatarUrl),
                vipTier: rec.vipTier,
                status: rec.status || "active",
                emailVerified: Boolean(rec.emailVerified),
                twoFactorEnabled: Boolean(rec.twoFactorEnabled),
                compliance: rec.compliance || makeComplianceSnapshot(),
              };
              break;
            }
          }
        }

        if (!sessionPayload) {
          return res.status(404).json({ ok: false, error: "USER_NOT_FOUND" });
        }

        await issueSession(res, sessionPayload);
        return res.json({ ok: true, user: sessionPayload });
      } catch (err) {
        console.error("verify-otp error:", err);
        return res.status(500).json({ ok: false, error: "OTP_VERIFY_FAILED" });
      }
    },
  );

  // GET /api/auth/me
  router.get("/auth/me", authenticate, (req, res) => {
    const u = req.user || {};
    res.json({
      ok: true,
      user: {
        id: u.id || u.userId,
        username: u.username || u.id || u.userId,
        email: u.email || "",
        displayName: u.displayName || u.username || "Player",
        bio: u.bio || "",
        avatarUrl: sanitizeAvatarUrl(u.avatarUrl),
        vipTier: u.vipTier || "bronze",
        status: u.status || "active",
        emailVerified: Boolean(u.emailVerified),
        twoFactorEnabled: Boolean(u.twoFactorEnabled),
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
  router.post(
    "/profile",
    enforceOrigin,
    authenticate,
    profileLimiter,
    async (req, res) => {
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
          email: u.email || "",
          displayName,
          bio,
          avatarUrl,
          vipTier: u.vipTier || "bronze",
          status: u.status || "active",
          emailVerified: Boolean(u.emailVerified),
          twoFactorEnabled: Boolean(u.twoFactorEnabled),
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
        return res
          .status(500)
          .json({ ok: false, error: "PROFILE_UPDATE_FAILED" });
      }
    },
  );

  return router;
}
