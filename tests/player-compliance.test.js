import test from "node:test";
import assert from "node:assert/strict";
import {
  CURRENT_PRIVACY_VERSION,
  CURRENT_TERMS_VERSION,
  validateRegistrationCompliance,
} from "../apps/web-gateway/lib/playerCompliance.js";

const at = new Date("2027-01-01T12:00:00.000Z");

function validRegistration(overrides = {}) {
  return {
    dateOfBirth: "2009-01-01",
    acceptedTerms: true,
    termsVersion: CURRENT_TERMS_VERSION,
    acceptedPrivacy: true,
    privacyVersion: CURRENT_PRIVACY_VERSION,
    countryCode: "mx",
    stateCode: "BCN",
    ...overrides,
  };
}

test("registration compliance accepts an eligible Mexico resident at exactly 18", () => {
  const result = validateRegistrationCompliance(validRegistration(), at);
  assert.equal(result.ok, true);
  assert.equal(result.age, 18);
  assert.equal(result.countryCode, "MX");
  assert.equal(result.jurisdictionStatus, "needs_review");
  assert.equal(result.ageStatus, "self_declared");
});

test("registration compliance rejects a player one day under 18", () => {
  const result = validateRegistrationCompliance(
    validRegistration({ dateOfBirth: "2009-01-02" }),
    at,
  );
  assert.equal(result.ok, false);
  assert.equal(result.code, "AGE_RESTRICTED");
  assert.equal(result.age, 17);
});

test("registration compliance rejects impossible and non-ISO dates", () => {
  for (const dateOfBirth of ["2009-02-29", "2008-13-01", "01/01/2000", ""]) {
    const result = validateRegistrationCompliance(
      validRegistration({ dateOfBirth }),
      at,
    );
    assert.equal(result.ok, false, dateOfBirth);
    assert.equal(result.code, "INVALID_DATE_OF_BIRTH", dateOfBirth);
  }
});

test("registration compliance requires current terms and privacy versions", () => {
  const terms = validateRegistrationCompliance(
    validRegistration({ termsVersion: "old-terms" }),
    at,
  );
  const privacy = validateRegistrationCompliance(
    validRegistration({ acceptedPrivacy: false }),
    at,
  );
  assert.equal(terms.code, "TERMS_REQUIRED");
  assert.equal(privacy.code, "PRIVACY_REQUIRED");
});

test("registration compliance rejects invalid country and state codes", () => {
  const country = validateRegistrationCompliance(
    validRegistration({ countryCode: "MEXICO" }),
    at,
  );
  const state = validateRegistrationCompliance(
    validRegistration({ stateCode: "!" }),
    at,
  );
  assert.equal(country.code, "INVALID_COUNTRY");
  assert.equal(state.code, "INVALID_STATE");
});
