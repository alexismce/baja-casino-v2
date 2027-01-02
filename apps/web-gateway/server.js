import pg from "pg";
import { randomUUID, createHash } from "node:crypto";
import { createProfileAuthRouter } from "./routes/profile-auth.js";
import { createComplianceRouter } from "./routes/compliance.js";
import { createVipRouter } from "./routes/vip.js";
import express from "express";
import path from "node:path";
import fs from "node:fs";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { createClient } from "redis";
import { createAdminGamesRouter } from "./routes/adminGames.js";
import { createGameConfigStore } from "./lib/gameConfigStore.js";
import { adminMfaSatisfied, attachAccess } from "./lib/rbac.js";
import { createAdminUsersRouter } from "./routes/adminUsers.js";
import { assertProductionConfig } from "./lib/productionConfig.js";
import { callEngine } from "./engine-client.js";
import { createRateLimit } from "./middleware/rate-limit.js";
import { saveLoungeMessage } from "./lib/socialRedis.js";
import {
  spin as sunStoneSpin,
  validateBet as validateSunStoneBet,
} from "../../services/game-engine/games/sun-stone/engine.js";

import { resolveGameAction } from "../../services/game-engine/games/registry.js";
import {
  startHand as startBlackjackHand,
  applyHandAction as applyBlackjackHandAction,
  validateBet as validateBlackjackBet,
  parseOptions as parseBlackjackOptions,
} from "../../services/game-engine/games/blackjack-classic/engine.js";

assertProductionConfig(process.env);

const app = express();
const httpServer = createServer(app);

const allowedOrigins = new Set(
  (process.env.PUBLIC_ORIGIN || "")
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean),
);

function isAllowedOriginValue(originHeader, hostHeader) {
  if (!originHeader) return true;
  const cleanOrigin = String(originHeader).trim().replace(/\/+$/, "");
  if (allowedOrigins.size > 0 && allowedOrigins.has(cleanOrigin)) {
    return true;
  }
  if (!hostHeader) return false;
  try {
    const parsedOrigin = new URL(cleanOrigin);
    if (
      parsedOrigin.protocol !== "http:" &&
      parsedOrigin.protocol !== "https:"
    ) {
      return false;
    }
    return (
      parsedOrigin.host.toLowerCase() ===
      String(hostHeader).split(",")[0].trim().toLowerCase()
    );
  } catch {
    return false;
  }
}

function isAllowedRequestOrigin(req) {
  const origin = req.get("origin");
  if (!origin) return true;
  const host = req.get("x-forwarded-host") || req.get("host") || "";
  return isAllowedOriginValue(origin, host);
}

function createInMemoryRedis() {
  const kv = new Map();
  const lists = new Map();
  const expiresAt = new Map();

  function purgeIfExpired(key) {
    const exp = expiresAt.get(key);
    if (exp && Date.now() >= exp) {
      kv.delete(key);
      lists.delete(key);
      expiresAt.delete(key);
    }
  }

  return {
    isReady: true,
    on: () => {},
    connect: async () => {},
    get: async (key) => {
      purgeIfExpired(key);
      return kv.has(key) ? kv.get(key) : null;
    },
    set: async (key, value, options) => {
      kv.set(key, String(value));
      if (options?.EX && Number(options.EX) > 0) {
        expiresAt.set(key, Date.now() + Number(options.EX) * 1000);
      } else {
        expiresAt.delete(key);
      }
      return "OK";
    },
    del: async (key) => {
      expiresAt.delete(key);
      lists.delete(key);
      return kv.delete(key) ? 1 : 0;
    },
    incr: async (key) => {
      purgeIfExpired(key);
      const next = Number(kv.get(key) || 0) + 1;
      kv.set(key, String(next));
      return next;
    },
    expire: async (key, seconds) => {
      if (Number(seconds) > 0) {
        expiresAt.set(key, Date.now() + Number(seconds) * 1000);
        return 1;
      }
      return 0;
    },
    eval: async (_script, { keys = [], arguments: args = [] } = {}) => {
      const key = keys[0];
      if (!key) return 0;
      purgeIfExpired(key);
      const next = Number(kv.get(key) || 0) + 1;
      kv.set(key, String(next));
      if (next === 1 && Number(args[0]) > 0) {
        expiresAt.set(key, Date.now() + Number(args[0]) * 1000);
      }
      return next;
    },
    multi: () => {
      const ops = [];
      const chain = {
        lPush: (key, val) => {
          ops.push(() => {
            const arr = lists.get(key) || [];
            arr.unshift(String(val));
            lists.set(key, arr);
            return arr.length;
          });
          return chain;
        },
        lTrim: (key, start, stop) => {
          ops.push(() => {
            const arr = lists.get(key) || [];
            const end = stop < 0 ? arr.length + stop + 1 : stop + 1;
            lists.set(key, arr.slice(start, end));
            return "OK";
          });
          return chain;
        },
        exec: async () => ops.map((fn) => fn()),
      };
      return chain;
    },
    lRange: async (key, start, stop) => {
      const arr = lists.get(key) || [];
      const end = stop < 0 ? arr.length + stop + 1 : stop + 1;
      return arr.slice(start, end);
    },
  };
}

let redis;
if (process.env.REDIS_URL) {
  const realRedis = createClient({
    url: process.env.REDIS_URL,
    socket: { reconnectStrategy: false, connectTimeout: 3000 },
  });
  realRedis.on("error", (err) => console.error("Redis error", err.message));
  try {
    await realRedis.connect();
    redis = realRedis;
  } catch (err) {
    if (process.env.NODE_ENV === "production") throw err;
    console.warn("Redis unavailable — using in-memory stub:", err.message);
    redis = createInMemoryRedis();
  }
} else {
  if (process.env.NODE_ENV === "production") {
    throw new Error("REDIS_URL is required in production");
  }
  console.warn(
    "REDIS_URL not set — using in-memory stub (data resets on restart)",
  );
  redis = createInMemoryRedis();
}

const io = new Server(httpServer, {
  maxHttpBufferSize: 16384,
  cors: { origin: [...allowedOrigins], credentials: true },
});

app.disable("x-powered-by");
app.enable("trust proxy");
app.use(express.json({ limit: "16kb" }));

app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; object-src 'none'; frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com https://*.run.app",
  );
  next();
});

app.use((req, res, next) => {
  const isHttps = req.secure || req.headers["x-forwarded-proto"] === "https";
  if (isHttps && !res.getHeader("Strict-Transport-Security")) {
    res.setHeader(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains",
    );
  }
  next();
});

app.get("/health", (_req, res) => {
  res.json({
    status: redis.isReady ? "ok" : "unavailable",
    service: "web-gateway",
  });
});

app.use(
  express.static("apps/web-gateway/public", {
    dotfiles: "ignore",
    setHeaders: (res, filePath) => {
      if (
        filePath.endsWith(".html") ||
        filePath.endsWith(".css") ||
        filePath.endsWith(".js")
      ) {
        res.setHeader("Cache-Control", "max-age=0, must-revalidate");
      } else if (
        filePath.endsWith(".webp") ||
        filePath.endsWith(".png") ||
        filePath.endsWith(".mp3")
      ) {
        res.setHeader(
          "Cache-Control",
          "public, max-age=86400, stale-while-revalidate",
        );
      }
    },
  }),
);

const GAMES_ROOT = path.resolve(process.cwd(), "games");

app.get("/games/:gameId/manifest.json", authenticate, async (req, res) => {
  const gameId = String(req.params.gameId || "").trim();
  if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(gameId)) {
    return res.status(404).json({ error: "GAME_NOT_FOUND" });
  }
  const manifestPath = path.resolve(GAMES_ROOT, gameId, "manifest.json");
  if (!manifestPath.startsWith(GAMES_ROOT + path.sep)) {
    return res.status(404).json({ error: "GAME_NOT_FOUND" });
  }
  try {
    const raw = fs.readFileSync(manifestPath, "utf8");
    const manifest = JSON.parse(raw);
    const cfg = await gameConfigStore.get(gameId);
    res.setHeader("Cache-Control", "no-store");
    return res.json(
      cfg ? gameConfigStore.applyToManifest(manifest, cfg) : manifest,
    );
  } catch {
    return res.status(404).json({ error: "GAME_NOT_FOUND" });
  }
});

app.use(
  "/games",
  authenticate,
  express.static("games", {
    dotfiles: "ignore",
    setHeaders: (res, filePath) => {
      if (
        filePath.endsWith(".json") ||
        filePath.endsWith(".js") ||
        filePath.endsWith(".css")
      ) {
        res.setHeader("Cache-Control", "no-store");
      }
    },
  }),
);
app.use(
  "/game-sdk",
  authenticate,
  express.static("packages/game-sdk", { dotfiles: "ignore" }),
);

function normalizeSessionUser(rawSession) {
  if (!rawSession || typeof rawSession !== "object") {
    return null;
  }
  const id =
    typeof rawSession.id === "string" && rawSession.id.trim()
      ? rawSession.id.trim()
      : typeof rawSession.userId === "string" && rawSession.userId.trim()
        ? rawSession.userId.trim()
        : null;
  if (!id) {
    return null;
  }
  const status =
    typeof rawSession.status === "string" && rawSession.status.trim()
      ? rawSession.status.trim()
      : "active";
  return {
    ...rawSession,
    id,
    userId: id,
    status,
  };
}

async function resolveSessionFromCookieHeader(cookieHeader = "") {
  const sessionToken = cookieHeader
    .split(";")
    .map((v) => v.trim())
    .find((v) => v.startsWith("ll_session="))
    ?.slice("ll_session=".length);

  if (!sessionToken || !/^[a-f0-9]{64}$/i.test(sessionToken)) {
    return { error: "LOGIN_REQUIRED", status: 401 };
  }

  const raw = await redis.get(`session:${sessionToken}`);
  if (!raw) {
    return { error: "SESSION_EXPIRED", status: 401 };
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { error: "SESSION_UNAVAILABLE", status: 503 };
  }

  const user = normalizeSessionUser(parsed);
  if (!user) {
    return { error: "SESSION_EXPIRED", status: 401 };
  }
  if (user.status !== "active") {
    return { error: "ACCOUNT_UNAVAILABLE", status: 403 };
  }

  return { user };
}

async function authenticate(req, res, next) {
  try {
    const result = await resolveSessionFromCookieHeader(
      req.headers.cookie || "",
    );
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    req.user = result.user;
    next();
  } catch {
    res.status(503).json({
      error: "SESSION_UNAVAILABLE",
    });
  }
}

io.use(async (socket, next) => {
  try {
    const origin = socket.handshake.headers.origin || "";
    const host =
      socket.handshake.headers["x-forwarded-host"] ||
      socket.handshake.headers.host ||
      "";
    if (!isAllowedOriginValue(origin, host)) {
      return next(new Error("INVALID_ORIGIN"));
    }

    const result = await resolveSessionFromCookieHeader(
      socket.handshake.headers.cookie || "",
    );
    if (result.error) {
      return next(new Error(result.error));
    }

    socket.data.user = result.user;
    next();
  } catch {
    next(new Error("SESSION_UNAVAILABLE"));
  }
});

const LOUNGE_RATE_LIMIT_MS = 800;
const LOUNGE_MAX_LENGTH = 400;

io.on("connection", (socket) => {
  const user = socket.data.user;
  let lastSentAt = 0;

  socket.on("lounge:message", async (payload, ack) => {
    const reply = typeof ack === "function" ? ack : () => {};
    try {
      const now = Date.now();
      if (now - lastSentAt < LOUNGE_RATE_LIMIT_MS) {
        return reply({ ok: false, error: "RATE_LIMITED" });
      }

      const rawText = typeof payload?.text === "string" ? payload.text : "";
      const text = rawText.trim();
      if (!text) {
        return reply({ ok: false, error: "EMPTY_MESSAGE" });
      }
      if (text.length > LOUNGE_MAX_LENGTH) {
        return reply({ ok: false, error: "MESSAGE_TOO_LONG" });
      }

      lastSentAt = now;

      const saved = await saveLoungeMessage(redis, {
        userId: user.id,
        displayName: user.displayName || user.username || "Player",
        rawText: text,
      });

      const outbound = saved ?? {
        userId: user.id,
        text,
        createdAt: now,
      };

      io.emit("lounge:message", outbound);
      return reply({ ok: true, message: outbound });
    } catch (err) {
      console.error("lounge:message error:", err.message);
      return reply({ ok: false, error: "CHAT_UNAVAILABLE" });
    }
  });
});

const actionLimiter = createRateLimit(redis, {
  prefix: "game-action",
  maximum: 30,
  seconds: 10,
});

const authLimiter = createRateLimit(redis, {
  prefix: "auth",
  maximum: 20,
  seconds: 60,
});

const profileLimiter = createRateLimit(redis, {
  prefix: "profile-update",
  maximum: 15,
  seconds: 60,
});

const vipLimiter = createRateLimit(redis, {
  prefix: "vip-action",
  maximum: 40,
  seconds: 10,
});

// ENGINE_URL alone decides: once set, the dev fallback is never used.
const hasExternalEngine = Boolean(process.env.ENGINE_URL);
const devWallets = new Map();
const devRounds = new Map();
const devBlackjackHands = new Map();
const MAX_DEV_ROUNDS = 2000;
const MAX_DEV_BLACKJACK_HANDS = 2000;
const GAME_ID_ALIASES = Object.freeze({
  vault777: "vault-777",
  sunstone: "sun-stone",
  blackjack: "blackjack-classic",
});

function canonicalizeGameId(rawId) {
  return Object.prototype.hasOwnProperty.call(GAME_ID_ALIASES, rawId)
    ? GAME_ID_ALIASES[rawId]
    : rawId;
}

function getDevBalance(userId) {
  if (!devWallets.has(userId)) {
    devWallets.set(userId, 1000);
  }
  return devWallets.get(userId);
}

app.get("/api/wallet", authenticate, async (req, res) => {
  if (!hasExternalEngine) {
    return res.json({ balance: getDevBalance(req.user.id), mode: "in-memory" });
  }
  try {
    const out = await callEngine("/internal/wallet", { userId: req.user.id });
    res.status(out.status).json(out.result);
  } catch {
    res.status(503).json({ error: "ENGINE_UNAVAILABLE" });
  }
});

app.post("/api/game/action", authenticate, actionLimiter, async (req, res) => {
  if (!isAllowedRequestOrigin(req)) {
    return res.status(403).json({ error: "INVALID_ORIGIN" });
  }
  if (!req.is("application/json")) {
    return res.status(415).json({ error: "JSON_REQUIRED" });
  }
  const { gameId: rawGameId, action, idempotencyKey, payload } = req.body ?? {};
  if (
    typeof rawGameId !== "string" ||
    !/^[a-z0-9][a-z0-9_-]{1,63}$/.test(rawGameId)
  ) {
    return res.status(400).json({ error: "INVALID_GAME_ID" });
  }
  const gameId = canonicalizeGameId(rawGameId);
  if (typeof action !== "string" || !/^[a-z0-9_-]{1,40}$/.test(action)) {
    return res.status(400).json({ error: "INVALID_ACTION" });
  }
  const liveCfg = await gameConfigStore.get(gameId);
  if (liveCfg && liveCfg.enabled === false) {
    return res.status(422).json({
      error: "GAME_DISABLED",
      maintenanceMsg:
        liveCfg.maintenance_msg ||
        "This game is temporarily disabled by an administrator.",
    });
  }
  if (hasExternalEngine) {
    // Note: blackjack-classic is multi-step stateful; keep disabled on single-shot external engine until blackjack_hands DB table is deployed.
    const enabled =
      (gameId === "sun-stone" &&
        action === "spin" &&
        process.env.ENABLE_SUN_STONE === "true") ||
      (gameId === "vault-777" &&
        action === "spin" &&
        process.env.ENABLE_VAULT_777 === "true") ||
      (gameId === "dice-classic" &&
        action === "roll" &&
        process.env.ENABLE_DICE_CLASSIC === "true") ||
      (gameId === "phantom-touchman" &&
        action === "spin" &&
        process.env.ENABLE_PHANTOM_TOUCHMAN === "true");
    if (!enabled) return res.status(422).json({ error: "GAME_DISABLED" });
    if (
      liveCfg &&
      typeof payload?.bet === "number" &&
      (payload.bet < liveCfg.min_bet || payload.bet > liveCfg.max_bet)
    ) {
      return res.status(422).json({
        error: "BET_OUT_OF_RANGE",
        minBet: liveCfg.min_bet,
        maxBet: liveCfg.max_bet,
      });
    }
    if (!process.env.INTERNAL_ENGINE_SECRET) {
      return res.status(503).json({ error: "ENGINE_UNAVAILABLE" });
    }
    try {
      const forwardedPayload =
        gameId === "dice-classic"
          ? {
              bet: payload?.bet,
              target: payload?.target,
              direction: payload?.direction,
              rtpBps: liveCfg?.rtp_bps,
            }
          : gameId === "phantom-touchman"
            ? {
                bet: payload?.bet,
                hauntActive: Boolean(payload?.hauntActive),
                hauntSpins: Number(payload?.hauntSpins || 0),
                lockedRows: Array.isArray(payload?.lockedRows)
                  ? payload.lockedRows
                  : [],
                rtpBps: liveCfg?.rtp_bps,
              }
            : { bet: payload?.bet, rtpBps: liveCfg?.rtp_bps };
      const out = await callEngine("/internal/actions", {
        userId: req.user.id,
        gameId,
        action,
        idempotencyKey,
        payload: forwardedPayload,
      });
      return res.status(out.status).json(out.result);
    } catch {
      return res
        .status(503)
        .json({ error: "ACTION_STATUS_UNKNOWN", retryWithSameKey: true });
    }
  }
  // Dev fallback (no ENGINE_URL): supports all registered engine games in memory.
  const devEnabled =
    (gameId === "sun-stone" && process.env.ENABLE_SUN_STONE !== "false") ||
    (gameId === "vault-777" && process.env.ENABLE_VAULT_777 !== "false") ||
    (gameId === "dice-classic" &&
      process.env.ENABLE_DICE_CLASSIC !== "false") ||
    (gameId === "phantom-touchman" &&
      process.env.ENABLE_PHANTOM_TOUCHMAN !== "false") ||
    (gameId === "blackjack-classic" &&
      process.env.ENABLE_BLACKJACK_CLASSIC !== "false");
  const resolved = devEnabled ? resolveGameAction(gameId, action) : null;
  if (!resolved) {
    return res.status(422).json({ error: "GAME_DISABLED" });
  }
  {
    const key = typeof idempotencyKey === "string" ? idempotencyKey.trim() : "";
    if (!key || key.length > 128)
      return res.status(422).json({ error: "INVALID_IDEMPOTENCY_KEY" });

    // Multi-step stateful Blackjack hand handling (server stores deck & hidden dealer hole card).
    if (gameId === "blackjack-classic") {
      const parsedOpts = parseBlackjackOptions(payload);
      if (!parsedOpts.ok) {
        return res.status(422).json({ error: parsedOpts.error });
      }
      const opts = parsedOpts.options;
      const hashPayload =
        action === "deal"
          ? { bet: payload?.bet }
          : { handId: opts.handId || null };
      const requestHash = createHash("sha256")
        .update(JSON.stringify({ gameId, action, payload: hashPayload }))
        .digest("hex");
      const cacheKey = `${req.user.id}:${key}`;
      if (devRounds.has(cacheKey)) {
        const prev = devRounds.get(cacheKey);
        if (prev.requestHash !== requestHash) {
          return res.status(422).json({ error: "IDEMPOTENCY_CONFLICT" });
        }
        return res.json({
          ...prev.response,
          replayed: true,
          currentBalance: getDevBalance(req.user.id),
        });
      }

      const balanceBefore = getDevBalance(req.user.id);
      let view;
      let deltaVC = 0;
      let roundBet = 0;

      if (action === "deal") {
        const bet = payload?.bet;
        if (!validateBlackjackBet(bet)) {
          return res.status(422).json({ error: "INVALID_BET" });
        }
        if (liveCfg && (bet < liveCfg.min_bet || bet > liveCfg.max_bet)) {
          return res.status(422).json({
            error: "BET_OUT_OF_RANGE",
            minBet: liveCfg.min_bet,
            maxBet: liveCfg.max_bet,
          });
        }
        if (balanceBefore < bet) {
          return res.status(422).json({ error: "INSUFFICIENT_BALANCE" });
        }
        const started = startBlackjackHand(bet, {}, { rtpBps: liveCfg?.rtp_bps });
        view = started.view;
        roundBet = bet;
        deltaVC = view.payout - bet;
        if (view.phase === "player_turn") {
          if (
            devBlackjackHands.size >= MAX_DEV_BLACKJACK_HANDS &&
            !devBlackjackHands.has(req.user.id)
          ) {
            const oldestUser = devBlackjackHands.keys().next().value;
            if (oldestUser !== undefined) devBlackjackHands.delete(oldestUser);
          }
          devBlackjackHands.set(req.user.id, started.hand);
        } else {
          devBlackjackHands.delete(req.user.id);
        }
      } else {
        const activeHand = devBlackjackHands.get(req.user.id);
        if (!activeHand || activeHand.phase !== "player_turn") {
          return res.status(422).json({ error: "NO_ACTIVE_HAND" });
        }
        if (opts.handId && opts.handId !== activeHand.handId) {
          return res.status(422).json({ error: "NO_ACTIVE_HAND" });
        }
        if (action === "double") {
          if (activeHand.playerHand.length !== 2 || activeHand.doubled) {
            return res.status(422).json({ error: "DOUBLE_NOT_ALLOWED" });
          }
          if (balanceBefore < activeHand.initialBet) {
            return res.status(422).json({ error: "INSUFFICIENT_BALANCE" });
          }
        }
        let step;
        try {
          step = applyBlackjackHandAction(activeHand, action);
        } catch (err) {
          return res
            .status(422)
            .json({ error: err.message || "INVALID_ACTION" });
        }
        view = step.view;
        roundBet = step.extraDebit;
        deltaVC = view.payout - step.extraDebit;
        if (view.phase === "settled") {
          devBlackjackHands.delete(req.user.id);
        } else {
          devBlackjackHands.set(req.user.id, step.hand);
        }
      }

      const balanceAfter = balanceBefore + deltaVC;
      devWallets.set(req.user.id, balanceAfter);
      const response = {
        roundId: randomUUID(),
        gameId,
        action,
        bet: roundBet,
        payout: view.payout,
        deltaVC,
        newBalance: balanceAfter,
        state: view,
      };
      if (devRounds.size >= MAX_DEV_ROUNDS) {
        const oldestKey = devRounds.keys().next().value;
        if (oldestKey !== undefined) devRounds.delete(oldestKey);
      }
      devRounds.set(cacheKey, { requestHash, response });
      return res.json(response);
    }

    const bet = payload?.bet;
    if (!resolved.validateBet(bet)) {
      return res.status(422).json({ error: "INVALID_BET" });
    }
    if (liveCfg && (bet < liveCfg.min_bet || bet > liveCfg.max_bet)) {
      return res.status(422).json({
        error: "BET_OUT_OF_RANGE",
        minBet: liveCfg.min_bet,
        maxBet: liveCfg.max_bet,
      });
    }
    const parsedOptions = resolved.parseOptions(payload);
    if (!parsedOptions.ok) {
      return res.status(422).json({ error: parsedOptions.error });
    }
    const options = parsedOptions.options;
    const requestHash = createHash("sha256")
      .update(JSON.stringify({ gameId, action, payload: { bet, ...options } }))
      .digest("hex");
    const cacheKey = `${req.user.id}:${key}`;
    if (devRounds.has(cacheKey)) {
      const prev = devRounds.get(cacheKey);
      if (prev.requestHash !== requestHash) {
        return res.status(422).json({ error: "IDEMPOTENCY_CONFLICT" });
      }
      return res.json({
        ...prev.response,
        replayed: true,
        currentBalance: getDevBalance(req.user.id),
      });
    }
    const balanceBefore = getDevBalance(req.user.id);
    if (balanceBefore < bet) {
      return res.status(422).json({ error: "INSUFFICIENT_BALANCE" });
    }
    const gameResult = resolved.execute(bet, options, {
      rtpBps: liveCfg?.rtp_bps,
    });
    const deltaVC = gameResult.payout - bet;
    const balanceAfter = balanceBefore + deltaVC;
    devWallets.set(req.user.id, balanceAfter);
    const response = {
      roundId: randomUUID(),
      gameId,
      bet,
      payout: gameResult.payout,
      deltaVC,
      newBalance: balanceAfter,
      state: gameResult,
    };
    if (devRounds.size >= MAX_DEV_ROUNDS) {
      const oldestKey = devRounds.keys().next().value;
      if (oldestKey !== undefined) devRounds.delete(oldestKey);
    }
    devRounds.set(cacheKey, { requestHash, response });
    return res.json(response);
  }
});

const pgPool = process.env.DATABASE_URL
  ? new pg.Pool({ connectionString: process.env.DATABASE_URL })
  : null;
if (pgPool) {
  pgPool.on("error", (err) => {
    console.error("Gateway Postgres pool error:", err.code || err.message);
  });
}
const CATALOG_FILE = path.resolve(process.cwd(), "games/catalog.json");
const gameConfigStore = createGameConfigStore({
  pgPool,
  redis,
  catalogFile: CATALOG_FILE,
});

function creditDevWallet(userId, amountVC) {
  const safeAmount = Math.max(0, Math.floor(Number(amountVC) || 0));
  const next = getDevBalance(userId) + safeAmount;
  devWallets.set(userId, next);
  return next;
}

app.get("/api/games/status", authenticate, async (_req, res) => {
  try {
    const list = await gameConfigStore.loadAll();
    const games = {};
    for (const g of list) {
      games[g.game_id] = {
        enabled: g.enabled,
        minBet: g.min_bet,
        maxBet: g.max_bet,
        rtpBps: g.rtp_bps,
        demoOnly: g.demo_only,
        maintenanceMsg: g.maintenance_msg,
        title: g.title,
        category: g.category,
      };
    }
    res.setHeader("Cache-Control", "no-store");
    return res.json({ games });
  } catch {
    return res.status(500).json({ error: "CONFIG_STATUS_ERROR" });
  }
});

app.use(
  "/api",
  createVipRouter({
    redis,
    authenticate,
    checkOrigin: isAllowedRequestOrigin,
    vipLimiter,
    creditDevWallet: hasExternalEngine ? null : creditDevWallet,
    getDevBalance: hasExternalEngine ? null : getDevBalance,
  }),
);

app.use(
  "/api",
  createProfileAuthRouter({
    redis,
    authenticate,
    pgPool,
    checkOrigin: isAllowedRequestOrigin,
    authLimiter,
    profileLimiter,
  }),
);

app.use(
  "/api",
  createComplianceRouter({
    pgPool,
    authenticate,
  }),
);

function requireAdmin(req, res, next) {
  const user = req.authUser || req.user || req.sessionUser || null;
  if (!user) return res.status(401).json({ error: "LOGIN_REQUIRED" });
  const allowlist = String(process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const ownerlist = String(process.env.OWNER_EMAILS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const email = String(user.email || "").toLowerCase();
  const perms = req.access?.permissions;
  const isAdmin =
    user.role === "admin" ||
    user.isAdmin === true ||
    Boolean(perms?.["games:read"]) ||
    (email && (allowlist.includes(email) || ownerlist.includes(email)));
  if (!isAdmin) return res.status(403).json({ error: "ADMIN_REQUIRED" });
  if (!adminMfaSatisfied(user)) {
    return res.status(403).json({ error: "ADMIN_MFA_REQUIRED" });
  }
  return next();
}

function requireAdminMutationOrigin(req, res, next) {
  if (
    ["POST", "PUT", "PATCH", "DELETE"].includes(req.method) &&
    !isAllowedRequestOrigin(req)
  ) {
    return res.status(403).json({ error: "INVALID_ORIGIN" });
  }
  return next();
}

app.use(
  "/api/admin/games",
  authenticate,
  requireAdminMutationOrigin,
  pgPool ? attachAccess(pgPool) : (_req, _res, next) => next(),
  requireAdmin,
  createAdminGamesRouter({
    pgPool,
    redis,
    configStore: gameConfigStore,
    requireAdmin,
  }),
);

if (pgPool) {
  app.use(
    "/api/admin/users",
    authenticate,
    requireAdminMutationOrigin,
    attachAccess(pgPool),
    createAdminUsersRouter({ pgPool, redis }),
  );
} else {
  app.use("/api/admin/users", authenticate, requireAdmin, (_req, res) => {
    res.status(503).json({ error: "DATABASE_UNAVAILABLE" });
  });
}

const SUITE_PAGES = new Map([
  ["/profile", "profile.html"],
  ["/lobby", "lobby.html"],
  ["/catalog", "catalog.html"],
  ["/tables", "tables.html"],
  ["/vip", "vip.html"],
  ["/legal", "legal.html"],
  ["/admin", "admin.html"],
]);

const SUITE_PAGES_DIR = path.resolve(
  process.cwd(),
  "apps/web-gateway/public/pages",
);
const SUITE_INDEX_FILE = path.resolve(
  process.cwd(),
  "apps/web-gateway/public/index.html",
);

app.use((req, res, next) => {
  if (req.path === "/" || SUITE_PAGES.has(req.path)) {
    res.setHeader("X-Settlement-Mode", "vc-only");
  }
  next();
});

app.get(Array.from(SUITE_PAGES.keys()), (req, res, next) => {
  const fileName = SUITE_PAGES.get(req.path);
  if (!fileName) return next();
  res.sendFile(path.join(SUITE_PAGES_DIR, fileName), (err) => {
    if (err) next(err);
  });
});

// CATALOG_FILE defined above with gameConfigStore

function getActiveCatalogGameIds() {
  try {
    const raw = fs.readFileSync(CATALOG_FILE, "utf8");
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed?.games) ? parsed.games : [];
    return new Set(
      list
        .map((g) => (typeof g?.id === "string" ? g.id.trim() : ""))
        .filter(Boolean),
    );
  } catch {
    return new Set();
  }
}

app.get("/play/:gameId", async (req, res) => {
  try {
    const session = await resolveSessionFromCookieHeader(
      req.headers.cookie || "",
    );
    if (session.error) {
      if (
        req.headers.accept?.includes("application/json") &&
        !req.headers.accept?.includes("text/html")
      ) {
        return res
          .status(session.status)
          .json({ error: session.error, settlementMode: "vc-only" });
      }
      return res.redirect(302, "/?auth=required");
    }
  } catch {
    return res
      .status(503)
      .json({ error: "SESSION_UNAVAILABLE", settlementMode: "vc-only" });
  }
  const gameId = String(req.params.gameId || "").trim();
  if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(gameId)) {
    return res
      .status(404)
      .json({ error: "GAME_NOT_FOUND", settlementMode: "vc-only" });
  }
  const activeIds = getActiveCatalogGameIds();
  if (!activeIds.has(gameId)) {
    return res
      .status(404)
      .json({ error: "GAME_NOT_ACTIVE", settlementMode: "vc-only" });
  }
  return res.redirect(302, `/lobby?game=${encodeURIComponent(gameId)}`);
});

const BLOCKED_RAILS_PREFIXES = [
  "/api/cashier",
  "/api/deposits",
  "/api/withdrawals",
  "/cashier",
  "/deposit",
  "/withdraw",
];

app.use((req, res, next) => {
  const lowerPath = req.path.toLowerCase();
  const isBlocked = BLOCKED_RAILS_PREFIXES.some(
    (prefix) => lowerPath === prefix || lowerPath.startsWith(`${prefix}/`),
  );
  if (!isBlocked) return next();
  return res.status(403).json({
    error: "REAL_MONEY_RAILS_DISABLED",
    settlementMode: "vc-only",
  });
});

app.use((req, res, next) => {
  if (res.headersSent) return next();
  if (
    req.path.startsWith("/api/") ||
    req.path.startsWith("/games/") ||
    req.path.startsWith("/game-sdk/") ||
    req.path.startsWith("/assets/") ||
    req.path.startsWith("/styles/") ||
    req.path.startsWith("/core/") ||
    req.path.startsWith("/ui/")
  ) {
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    return res.status(404).json({
      error: "NOT_FOUND",
      settlementMode: "vc-only",
    });
  }
  res.setHeader("Cache-Control", "max-age=0, must-revalidate");
  return res.status(404).sendFile(SUITE_INDEX_FILE, (err) => {
    if (err) next(err);
  });
});

app.use((err, _req, res, _next) => {
  console.error("Unhandled error:", err);
  const status = err.status || 500;
  const message =
    process.env.NODE_ENV === "production"
      ? "INTERNAL_SERVER_ERROR"
      : err.message;
  res.status(status).json({ error: message });
});

httpServer.listen(Number(process.env.PORT || 3000), "0.0.0.0", () => {
  console.log(
    "Lucky Lounge Gateway ready on 0.0.0.0:" + Number(process.env.PORT || 3000),
  );
});

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Gateway received ${signal}, shutting down gracefully...`);
  const forceExit = setTimeout(() => process.exit(1), 8000);
  forceExit.unref?.();
  try {
    await new Promise((resolve) => io.close(() => resolve()));
    // Drop existing HTTP connections immediately so Railway won't wait on keep-alive sockets.
    if (typeof httpServer.closeAllConnections === "function") {
      httpServer.closeAllConnections();
    }
    await new Promise((resolve) => httpServer.close(() => resolve()));
    if (redis && typeof redis.quit === "function") {
      await redis.quit().catch(() => {});
    }
    if (pgPool) {
      await pgPool.end().catch(() => {});
    }
  } finally {
    clearTimeout(forceExit);
    process.exit(0);
  }
}

for (const sig of ["SIGTERM", "SIGINT"]) {
  process.on(sig, () => {
    void shutdown(sig);
  });
}

process.on("uncaughtException", (err) => {
  console.error("Uncaught exception:", err.message);
  void shutdown("uncaughtException");
});

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled rejection:", String(reason));
  void shutdown("unhandledRejection");
});

export { io };
