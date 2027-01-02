import express from "express";
import { loadPlayerCompliance } from "../lib/complianceGate.js";

export function createComplianceRouter({ pgPool, authenticate }) {
  const router = express.Router();

  router.get("/compliance/status", authenticate, async (req, res) => {
    if (!pgPool) return res.status(503).json({ error: "DATABASE_UNAVAILABLE" });
    const userId = req.user?.id || req.user?.userId;
    try {
      const compliance = await loadPlayerCompliance(pgPool, userId);
      if (!compliance) {
        return res.status(404).json({ error: "COMPLIANCE_PROFILE_NOT_FOUND" });
      }
      res.setHeader("Cache-Control", "no-store");
      return res.json({ ok: true, compliance });
    } catch {
      return res.status(503).json({ error: "COMPLIANCE_UNAVAILABLE" });
    }
  });

  return router;
}
