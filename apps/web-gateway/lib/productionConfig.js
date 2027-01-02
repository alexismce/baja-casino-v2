const REQUIRED_PRODUCTION_VARIABLES = [
  "REDIS_URL",
  "DATABASE_URL",
  "ENGINE_URL",
  "INTERNAL_ENGINE_SECRET",
  "PUBLIC_ORIGIN",
];

export function validateProductionConfig(env = process.env) {
  if (env.NODE_ENV !== "production") return [];

  const errors = [];
  for (const name of REQUIRED_PRODUCTION_VARIABLES) {
    if (!String(env[name] || "").trim()) errors.push(`MISSING_${name}`);
  }

  if (String(env.INTERNAL_ENGINE_SECRET || "").length < 32) {
    errors.push("INTERNAL_ENGINE_SECRET_TOO_SHORT");
  }
  if (String(env.ENABLE_REAL_MONEY_RAILS || "").toLowerCase() === "true") {
    errors.push("REAL_MONEY_RAILS_NOT_IMPLEMENTED");
  }
  const realMoneyMode = String(env.REAL_MONEY_MODE || "disabled").toLowerCase();
  if (!["disabled", "sandbox"].includes(realMoneyMode)) {
    errors.push("INVALID_REAL_MONEY_MODE");
  }
  return errors;
}

export function assertProductionConfig(env = process.env) {
  const errors = validateProductionConfig(env);
  if (errors.length > 0) {
    throw new Error(`Production configuration rejected: ${errors.join(", ")}`);
  }
}
