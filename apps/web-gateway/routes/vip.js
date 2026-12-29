import express from "express";
import {
  normalizeVipState,
  applyRoundToVipState,
  claimVipRewards,
  buildVipSnapshot,
} from "../lib/vipSystem.js";

function noopLimiter(_req, _res, next) {
  next();
}

function getSessionTokenFromCookie(cookieHeader = "") {
  const token = cookieHeader
    .split(";")
    .map((v) => v.trim())
    .find((v) => v.startsWith("ll_session="))
    ?.slice("ll_session=".length);
  return token && /^[a-f0-9]{64}$/i.test(token) ? token : null;
}

export function createVipRouter({
  redis,
  authenticate,
  checkOrigin = null,
  vipLimiter = noopLimiter,
  creditDevWallet = null,
  getDevBalance = null,
}) {
  const router = express.Router();

  const enforceOrigin = (req, res, next) => {
    if (typeof checkOrigin === "function" && !checkOrigin(req)) {
      return res.status(403).json({ ok: false, error: "INVALID_ORIGIN" });
    }
    return next();
  };

  async function loadUserVipState(userId) {
    const raw = await redis.get(`vip:state:${userId}`);
    if (!raw) return normalizeVipState(null);
    try {
      return normalizeVipState(JSON.parse(raw));
    } catch {
      return normalizeVipState(null);
    }
  }

  async function saveUserVipState(userId, state) {
    await redis.set(`vip:state:${userId}`, JSON.stringify(state));
  }

  async function syncSessionVipTier(req, tierId) {
    const token = getSessionTokenFromCookie(req.headers.cookie || "");
    if (!token) return;
    try {
      const raw = await redis.get(`session:${token}`);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.vipTier !== tierId) {
        parsed.vipTier = tierId;
        await redis.set(`session:${token}`, JSON.stringify(parsed), {
          EX: 60 * 60 * 24 * 7,
        });
      }
    } catch {
      // Non-fatal: session tier will refresh on next status fetch
    }
  }

  // GET /api/vip/status
  router.get("/vip/status", authenticate, async (req, res) => {
    try {
      const userId = req.user.id || req.user.userId;
      const state = await loadUserVipState(userId);
      const snapshot = buildVipSnapshot(state);
      return res.json({ ok: true, vip: snapshot });
    } catch (err) {
      console.error("vip status error:", err.message);
      return res.status(503).json({ ok: false, error: "VIP_UNAVAILABLE" });
    }
  });

  // POST /api/vip/record
  router.post("/vip/record", enforceOrigin, authenticate, vipLimiter, async (req, res) => {
    try {
      const userId = req.user.id || req.user.userId;
      const { gameId, bet, payout } = req.body ?? {};
      const current = await loadUserVipState(userId);
      const result = applyRoundToVipState(current, {
        gameId: typeof gameId === "string" ? gameId.trim() : "",
        bet,
        payout,
      });

      await saveUserVipState(userId, result.state);
      if (result.tierUp) {
        await syncSessionVipTier(req, result.tierUp.id);
      }

      return res.json({
        ok: true,
        xpEarned: result.xpEarned,
        cashbackEarnedVC: result.cashbackEarnedVC,
        tierUp: result.tierUp,
        newlyUnlockedBadges: result.newlyUnlockedBadges,
        vip: buildVipSnapshot(result.state),
      });
    } catch (err) {
      if (
        err.message === "INVALID_GAME_ID" ||
        err.message === "INVALID_BET" ||
        err.message === "INVALID_PAYOUT"
      ) {
        return res.status(400).json({ ok: false, error: err.message });
      }
      console.error("vip record error:", err.message);
      return res.status(503).json({ ok: false, error: "VIP_UNAVAILABLE" });
    }
  });

  // POST /api/vip/claim-cashback
  router.post("/vip/claim-cashback", enforceOrigin, authenticate, vipLimiter, async (req, res) => {
    try {
      const userId = req.user.id || req.user.userId;
      const current = await loadUserVipState(userId);
      const result = claimVipRewards(current);

      if (result.claimedVC <= 0) {
        return res.status(409).json({
          ok: false,
          error: "NO_REWARDS_PENDING",
          vip: buildVipSnapshot(result.state),
        });
      }

      await saveUserVipState(userId, result.state);

      let newBalance = null;
      if (typeof creditDevWallet === "function") {
        newBalance = creditDevWallet(userId, result.claimedVC);
      } else if (typeof getDevBalance === "function") {
        newBalance = getDevBalance(userId);
      }

      return res.json({
        ok: true,
        claimedVC: result.claimedVC,
        cashbackVC: result.cashbackVC,
        tierBonusVC: result.tierBonusVC,
        newBalance,
        newlyUnlockedBadges: result.newlyUnlockedBadges,
        vip: buildVipSnapshot(result.state),
      });
    } catch (err) {
      console.error("vip claim error:", err.message);
      return res.status(503).json({ ok: false, error: "VIP_UNAVAILABLE" });
    }
  });

  return router;
}
