const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const COUNTRY_PATTERN = /^[A-Z]{2}$/;
const STATE_PATTERN = /^[A-Z0-9-]{2,8}$/;

export const MINIMUM_AGE = 18;
export const CURRENT_TERMS_VERSION = "mx-vc-2027-01-01";
export const CURRENT_PRIVACY_VERSION = "mx-privacy-2027-01-01";

export function parseDateOfBirth(value) {
  const raw = typeof value === "string" ? value.trim() : "";
  const match = DATE_PATTERN.exec(raw);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return { raw, date };
}

export function ageAtDate(dateOfBirth, at = new Date()) {
  if (!(dateOfBirth instanceof Date) || Number.isNaN(dateOfBirth.getTime()))
    return null;
  const year = at.getUTCFullYear();
  const month = at.getUTCMonth();
  const day = at.getUTCDate();
  let age = year - dateOfBirth.getUTCFullYear();
  const birthdayHasPassed =
    month > dateOfBirth.getUTCMonth() ||
    (month === dateOfBirth.getUTCMonth() && day >= dateOfBirth.getUTCDate());
  if (!birthdayHasPassed) age -= 1;
  return age;
}

export function validateRegistrationCompliance(input = {}, at = new Date()) {
  const dateOfBirth = parseDateOfBirth(input.dateOfBirth);
  if (!dateOfBirth) {
    return { ok: false, code: "INVALID_DATE_OF_BIRTH" };
  }

  const age = ageAtDate(dateOfBirth.date, at);
  if (age < MINIMUM_AGE) {
    return { ok: false, code: "AGE_RESTRICTED", age };
  }

  if (
    input.acceptedTerms !== true ||
    input.termsVersion !== CURRENT_TERMS_VERSION
  ) {
    return { ok: false, code: "TERMS_REQUIRED" };
  }

  if (
    input.acceptedPrivacy !== true ||
    input.privacyVersion !== CURRENT_PRIVACY_VERSION
  ) {
    return { ok: false, code: "PRIVACY_REQUIRED" };
  }

  const countryCode = String(input.countryCode || "")
    .trim()
    .toUpperCase();
  if (!COUNTRY_PATTERN.test(countryCode)) {
    return { ok: false, code: "INVALID_COUNTRY" };
  }

  const stateCodeRaw = String(input.stateCode || "")
    .trim()
    .toUpperCase();
  const stateCode = stateCodeRaw || null;
  if (stateCode && !STATE_PATTERN.test(stateCode)) {
    return { ok: false, code: "INVALID_STATE" };
  }

  return {
    ok: true,
    dateOfBirth: dateOfBirth.raw,
    countryCode,
    stateCode,
    age,
    termsVersion: CURRENT_TERMS_VERSION,
    privacyVersion: CURRENT_PRIVACY_VERSION,
    ageStatus: "self_declared",
    kycStatus: "not_started",
    sanctionsStatus: "not_screened",
    jurisdictionStatus: countryCode === "MX" ? "needs_review" : "not_eligible",
    riskStatus: "unassessed",
  };
}

export function makeComplianceSnapshot(record = {}) {
  const eligibleByCountry =
    String(record.country_code || "").toUpperCase() === "MX";
  return {
    ageStatus: record.age_status || "unknown",
    kycStatus: record.kyc_status || "not_started",
    sanctionsStatus: record.sanctions_status || "not_screened",
    jurisdictionStatus:
      record.jurisdiction_status ||
      (eligibleByCountry ? "needs_review" : "not_eligible"),
    riskStatus: record.risk_status || "unassessed",
    termsVersion: record.terms_version || null,
    privacyVersion: record.privacy_version || null,
    reviewedAt: record.compliance_reviewed_at || null,
  };
}
