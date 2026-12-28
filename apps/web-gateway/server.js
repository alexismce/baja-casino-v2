import express from "express";
import path from "node:path";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { createClient } from "redis";
import { saveLoungeMessage } from "./lib/socialRedis.js";
import { callEngine } from "./engine-client.js";
import { createRateLimit } from "./middleware/rate-limit.js";

const app = express();
const httpServer = createServer(app);
const allowedOrigins = new Set(
  (process.env.PUBLIC_ORIGIN || "")
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean),
);

const redis = createClient({ url: process.env.REDIS_URL });
redis.on("error", (err) => console.error("Redis error", err.message));
await redis.connect();

new Server(httpServer, {
  maxHttpBufferSize: 16384,
  cors: { origin: [...allowedOrigins], credentials: true },
});

app.disable("x-powered-by");
app.enable("trust proxy");
app.use(express.json({ limit: "16kb" }));
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; object-src 'none'; frame-ancestors 'none'",
  );
  next();
});

app.use((req, res, next) => {
  const isHttps = req.secure || req.headers["x-forwarded-proto"] === "https";
  if (isHttps && !res.getHeader("Strict-Transport-Security")) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
});

app.get("/health", (_req, res) => {
  res.json({
    status: redis.isReady ? "ok" : "unavailable",
    service: "web-gateway",
  });
});

app.use(express.static("apps/web-gateway/public", {
  setHeaders: (res, path, stat) => {
    if (path.endsWith('.html')) {
      res.setHeader('Cache-Control', 'max-age=0, must-revalidate');
    } else if (path.endsWith('.css') || path.endsWith('.js') || path.endsWith('.webp')) {
      res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate');
    }
  }
}));
app.use("/games", express.static("games"));
app.use("/game-sdk", express.static("packages/game-sdk"));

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

async function authenticate(req, res, next) {
  try {
    const cookies = req.headers.cookie || "";
    const sessionToken = cookies
      .split(";")
      .map((v) => v.trim())
      .find((v) => v.startsWith("ll_session="))
      ?.slice("ll_session=".length);

    if (!sessionToken || !/^[a-f0-9]{64}$/i.test(sessionToken)) {
      return res.status(401).json({
        error: "LOGIN_REQUIRED",
      });
    }

    const session = await redis.get(`session:${sessionToken}`);

    if (!session) {
      return res.status(401).json({
        error: "SESSION_EXPIRED",
      });
    }

    let parsed;
    try {
      parsed = JSON.parse(session);
    } catch {
      return res.status(503).json({
        error: "SESSION_UNAVAILABLE",
      });
    }

    const user = normalizeSessionUser(parsed);
    if (!user) {
      return res.status(401).json({
        error: "SESSION_EXPIRED",
      });
    }

    if (user.status !== "active") {
      return res.status(403).json({
        error: "ACCOUNT_UNAVAILABLE",
      });
    }

    req.user = user;
    next();
  } catch {
    res.status(503).json({
      error: "SESSION_UNAVAILABLE",
    });
  }
}
const actionLimiter = createRateLimit(redis, {
  prefix: "game-action",
  maximum: 30,
  seconds: 10,
});

app.get("/api/wallet", authenticate, async (req, res) => {
  try {
    const out = await callEngine("/internal/wallet", { userId: req.user.id });
    res.status(out.status).json(out.result);
  } catch {
    res.status(503).json({ error: "ENGINE_UNAVAILABLE" });
  }
});

app.post("/api/game/action", authenticate, actionLimiter, async (req, res) => {
  const origin = (req.get("origin") || "").replace(/\/+$/, "");
  if (origin && allowedOrigins.size && !allowedOrigins.has(origin)) {
    return res.status(403).json({ error: "INVALID_ORIGIN" });
  }
  if (!req.is("application/json"))
    return res.status(415).json({ error: "JSON_REQUIRED" });

  const { gameId, action, idempotencyKey, payload } = req.body ?? {};
  if (
    gameId !== "sun-stone" ||
    action !== "spin" ||
    process.env.ENABLE_SUN_STONE !== "true"
  ) {
    return res.status(422).json({ error: "GAME_DISABLED" });
  }
  try {
    const out = await callEngine("/internal/actions", {
      userId: req.user.id,
      gameId,
      action,
      idempotencyKey,
      payload: { bet: payload?.bet },
    });
    res.status(out.status).json(out.result);
  } catch {
    res
      .status(503)
      .json({ error: "ACTION_STATUS_UNKNOWN", retryWithSameKey: true });
  }
});

const SUITE_PAGES = new Map([
  ["/lobby", "lobby.html"],
  ["/catalog", "catalog.html"],
  ["/tables", "tables.html"],
  ["/vip", "vip.html"],
  ["/legal", "legal.html"],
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

const BLOCKED_RAILS_PREFIXES = [
  "/api/cashier",
  "/api/deposits",
  "/api/withdrawals",
  "/cashier",
  "/deposit",
  "/withdraw",
];

app.use((req, res, next) => {
  const isBlocked = BLOCKED_RAILS_PREFIXES.some(
    (prefix) => req.path === prefix || req.path.startsWith(`${prefix}/`),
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
    req.path.startsWith("/core/")
  ) {
    // Cache-Control: no-cache for API/asset routes
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    return res.status(404).json({
      error: "NOT_FOUND",
      settlementMode: "vc-only",
    });
  }

  // HTML routes: max-age=0, must-revalidate to always fresh
  if (req.path === "/" || SUITE_PAGES.has(req.path)) {
    res.setHeader("Cache-Control", "max-age=0, must-revalidate");
  }

  return res.status(404).sendFile(SUITE_INDEX_FILE, (err) => {
    if (err) next(err);
  });
});

app.use((err, _req, res, _next) => {
  console.error("Unhandled error:", err);
  const status = err.status || 500;
  const message = process.env.NODE_ENV === "production" ? "INTERNAL_SERVER_ERROR" : err.message;
  res.status(status).json({ error: message });
});

httpServer.listen(Number(process.env.PORT || 3000), "::", () => {
  console.log("Lucky Lounge Gateway ready");
});
