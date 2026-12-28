import pg from "pg";
import { createProfileAuthRouter } from "./routes/profile-auth.js";
import express from "express";
import path from "node:path";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { createClient } from "redis";
import { callEngine } from "./engine-client.js";
import { createRateLimit } from "./middleware/rate-limit.js";
import { saveLoungeMessage } from "./lib/socialRedis.js";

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

const io = new Server(httpServer, {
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
    setHeaders: (res, filePath) => {
      if (filePath.endsWith(".html")) {
        res.setHeader("Cache-Control", "max-age=0, must-revalidate");
      } else if (
        filePath.endsWith(".css") ||
        filePath.endsWith(".js") ||
        filePath.endsWith(".webp")
      ) {
        res.setHeader(
          "Cache-Control",
          "public, max-age=86400, stale-while-revalidate",
        );
      }
    },
  }),
);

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
    const result = await resolveSessionFromCookieHeader(req.headers.cookie || "");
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
    const origin = (socket.handshake.headers.origin || "").replace(/\/+$/, "");
    if (origin && allowedOrigins.size && !allowedOrigins.has(origin)) {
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
        text,
        createdAt: now,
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
  if (!req.is("application/json")) {
    return res.status(415).json({ error: "JSON_REQUIRED" });
  }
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

const pgPool = process.env.DATABASE_URL
  ? new pg.Pool({ connectionString: process.env.DATABASE_URL })
  : null;
app.use(
  "/api",
  createProfileAuthRouter({
    redis,
    authenticate,
    pgPool,
  }),
);
const SUITE_PAGES = new Map([
  ["/profile", "profile.html"],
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

httpServer.listen(Number(process.env.PORT || 3000), "::", () => {
  console.log("Lucky Lounge Gateway ready");
});

export { io };