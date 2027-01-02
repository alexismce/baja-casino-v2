import { makeComplianceSnapshot } from "./playerCompliance.js";

const DEFAULT_REQUIREMENTS = Object.freeze({
  ageStatuses: ["self_declared", "verified"],
  requireKyc: false,
  requireSanctionsClear: false,
  requireJurisdiction: false,
});

export function complianceIsEligible(snapshot, requirements = {}) {
  const policy = { ...DEFAULT_REQUIREMENTS, ...requirements };
  if (!snapshot || typeof snapshot !== "object") return false;
  if (!policy.ageStatuses.includes(snapshot.ageStatus)) return false;
  if (policy.requireKyc && snapshot.kycStatus !== "verified") return false;
  if (policy.requireSanctionsClear && snapshot.sanctionsStatus !== "clear")
    return false;
  if (policy.requireJurisdiction && snapshot.jurisdictionStatus !== "allowed")
    return false;
  return !["high", "blocked"].includes(snapshot.riskStatus);
}

export async function loadPlayerCompliance(pgPool, userId) {
  if (!pgPool || typeof pgPool.query !== "function" || !userId) return null;
  const result = await pgPool.query(
    `SELECT pc.age_status, pc.kyc_status, pc.sanctions_status,
            pc.jurisdiction_status, pc.risk_status,
            pc.terms_version, pc.privacy_version,
            pc.compliance_reviewed_at
       FROM player_compliance pc
       JOIN user_auth ua ON ua.user_id = pc.user_id
      WHERE ua.user_id = $1 OR ua.canonical_player_id::text = $1
      LIMIT 1`,
    [String(userId)],
  );
  return result.rows[0] ? makeComplianceSnapshot(result.rows[0]) : null;
}

export function createComplianceGate({ pgPool, requirements = {} }) {
  return async function requirePlayerCompliance(req, res, next) {
    const userId = req.user?.id || req.user?.userId;
    if (!userId) return res.status(401).json({ error: "LOGIN_REQUIRED" });
    try {
      const snapshot = await loadPlayerCompliance(pgPool, userId);
      if (!complianceIsEligible(snapshot, requirements)) {
        return res.status(403).json({
          error: "COMPLIANCE_REQUIRED",
          compliance: snapshot,
        });
      }
      req.compliance = snapshot;
      return next();
    } catch {
      return res.status(503).json({ error: "COMPLIANCE_UNAVAILABLE" });
    }
  };
}
