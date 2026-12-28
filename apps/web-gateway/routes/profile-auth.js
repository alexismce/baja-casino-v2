import express from "express";

export function createProfileAuthRouter({ redis, authenticate }) {
  const router = express.Router();

  // GET /api/auth/me
  router.get("/auth/me", authenticate, (req, res) => {
    const u = req.user || {};
    res.json({
      ok: true,
      user: {
        id: u.id,
        username: u.username || u.id,
        displayName: u.displayName || u.username || "Player",
        avatarUrl:
          u.avatarUrl ||
          "/assets/images_webp/lounge_hero_artwork_1796376654223.webp",
        vipTier: u.vipTier || "bronze",
        status: u.status || "active",
      },
    });
  });

  // POST /api/auth/logout
  router.post("/auth/logout", async (req, res) => {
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

    res.setHeader(
      "Set-Cookie",
      "ll_session=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0",
    );
    res.json({ ok: true });
  });

  return router;
}