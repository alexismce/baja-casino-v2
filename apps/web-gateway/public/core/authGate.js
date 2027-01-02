import { createAmbientAudioButton } from "./ambientAudio.js";

const GATE_ID = "bc-auth-gate";

function getOrCreateAuthDeferred() {
  if (!window.__bcAuthDeferred) {
    let resolveFn;
    const promise = new Promise((resolve) => {
      resolveFn = resolve;
    });
    window.__bcAuthDeferred = { promise, resolve: resolveFn, resolved: false };
    window.__bcAuthReady = promise;
  }
  return window.__bcAuthDeferred;
}

function mountVerificationBanner(user) {
  if (!user || user.emailVerified || !user.email) return;
  if (document.getElementById("gate-verify-banner")) return;

  const banner = document.createElement("div");
  banner.id = "gate-verify-banner";
  banner.className = "auth-verify-banner";
  banner.setAttribute("role", "status");

  const msg = document.createElement("span");
  msg.textContent = `Verify your email (${user.email}) to unlock full account access.`;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn btn-secondary auth-resend-btn";
  btn.textContent = "Resend verification";

  btn.addEventListener("click", async () => {
    btn.disabled = true;
    msg.textContent = "Sending verification email...";
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email: user.email }),
      });
      msg.textContent = res.ok
        ? `Verification link sent to ${user.email}.`
        : "Could not resend verification email. Try again.";
    } catch {
      msg.textContent = "Network error while resending verification.";
    } finally {
      btn.disabled = false;
    }
  });

  banner.append(msg, btn);
  document.body?.prepend(banner);
}

function mountVerifiedQueryNotice() {
  const params = new URLSearchParams(window.location.search);
  const status = params.get("verified");
  if (!status) return;

  let notice = document.getElementById("gate-verify-status");
  if (!notice) {
    notice = document.createElement("div");
    notice.id = "gate-verify-status";
    notice.className = "auth-verify-banner is-floating";
    notice.setAttribute("role", "status");
    notice.style.cssText =
      "position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:9999;" +
      "padding:10px 16px;border-radius:8px;background:#152238;color:#f8fafc;" +
      "border:1px solid rgba(250,204,21,0.55);box-shadow:0 10px 30px rgba(0,0,0,0.45);" +
      "font-size:14px;max-width:92vw;text-align:center;";
  }

  notice.textContent =
    status === "ok"
      ? "Email verified successfully."
      : "Verification link expired or invalid. Request a new one.";

  const card = document.querySelector(`#${GATE_ID} .auth-gate-card`);
  if (card) {
    notice.classList.remove("is-floating");
    notice.style.cssText =
      "margin-bottom:12px;padding:10px 14px;border-radius:8px;" +
      "background:rgba(21,34,56,0.95);color:#f8fafc;border:1px solid rgba(250,204,21,0.55);" +
      "font-size:13px;text-align:center;";
    card.prepend(notice);
  } else if (!notice.isConnected) {
    document.body?.prepend(notice);
  }
}

mountVerifiedQueryNotice();

function resolveAuth(user) {
  window.__bcAuthenticatedUser = user;
  const deferred = getOrCreateAuthDeferred();
  if (!deferred.resolved) {
    deferred.resolved = true;
    deferred.resolve(user);
  }
  document.body?.classList.remove("auth-pending", "auth-locked");
  document.getElementById(GATE_ID)?.remove();
  window.dispatchEvent(
    new CustomEvent("bc:auth-unlocked", { detail: { user } }),
  );
  return user;
}

function buildInputField({
  id,
  labelText,
  type,
  placeholder,
  autocomplete,
  minLength,
  maxLength,
  required,
}) {
  const wrap = document.createElement("label");
  wrap.className = "auth-gate-field";

  const span = document.createElement("span");
  span.className = "auth-gate-label";
  span.textContent = labelText;

  const input = document.createElement("input");
  input.id = id;
  input.type = type;
  input.className = "auth-gate-input";
  input.placeholder = placeholder;
  input.autocomplete = autocomplete;
  if (minLength) input.minLength = minLength;
  if (maxLength) input.maxLength = maxLength;
  if (required) input.required = true;

  wrap.append(span, input);
  return { wrap, input };
}

function mountAuthGate(initialMode = "login") {
  document.body?.classList.remove("auth-pending");
  document.body?.classList.add("auth-locked");

  const existing = document.getElementById(GATE_ID);
  if (existing) return existing;

  let mode = initialMode === "register" ? "register" : "login";

  const overlay = document.createElement("div");
  overlay.id = GATE_ID;
  overlay.className = "auth-gate-overlay";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-labelledby", "auth-gate-title");

  const backdrop = document.createElement("div");
  backdrop.className = "auth-gate-backdrop";
  backdrop.setAttribute("aria-hidden", "true");

  const audioCorner = document.createElement("div");
  audioCorner.className = "auth-gate-audio";
  audioCorner.append(createAmbientAudioButton());

  const card = document.createElement("section");
  card.className = "auth-gate-card";

  const brand = document.createElement("div");
  brand.className = "auth-gate-brand";

  const mark = document.createElement("span");
  mark.className = "auth-gate-mark";
  mark.textContent = "BC";

  const title = document.createElement("h1");
  title.id = "auth-gate-title";
  title.className = "auth-gate-title";
  title.textContent = "Baja Casino";

  const subtitle = document.createElement("p");
  subtitle.className = "auth-gate-subtitle";
  subtitle.textContent =
    "Private Members Lounge · Sign in or create an account to enter and play.";

  brand.append(mark, title, subtitle);

  const tabs = document.createElement("div");
  tabs.className = "auth-gate-tabs";
  tabs.setAttribute("role", "tablist");

  const tabLogin = document.createElement("button");
  tabLogin.type = "button";
  tabLogin.className = "auth-gate-tab";
  tabLogin.setAttribute("role", "tab");
  tabLogin.textContent = "Sign In";

  const tabRegister = document.createElement("button");
  tabRegister.type = "button";
  tabRegister.className = "auth-gate-tab";
  tabRegister.setAttribute("role", "tab");
  tabRegister.textContent = "Create Account";

  tabs.append(tabLogin, tabRegister);

  const form = document.createElement("form");
  form.className = "auth-gate-form";
  form.noValidate = false;

  const userField = buildInputField({
    id: "gate-username",
    labelText: "Username",
    type: "text",
    placeholder: "e.g. solo_baja",
    autocomplete: "username",
    minLength: 3,
    maxLength: 24,
    required: true,
  });

  const displayField = buildInputField({
    id: "gate-display-name",
    labelText: "Display Name",
    type: "text",
    placeholder: "e.g. Solo",
    autocomplete: "nickname",
    maxLength: 32,
    required: false,
  });

  const passField = buildInputField({
    id: "gate-password",
    labelText: "Password",
    type: "password",
    placeholder: "At least 8 characters",
    autocomplete: "current-password",
    minLength: 8,
    maxLength: 128,
    required: true,
  });

  const errorEl = document.createElement("p");
  errorEl.className = "auth-gate-error";
  errorEl.setAttribute("role", "alert");

  const submitBtn = document.createElement("button");
  submitBtn.type = "submit";
  submitBtn.className = "btn btn-primary auth-gate-submit";

  const footerNote = document.createElement("p");
  footerNote.className = "auth-gate-note";
  footerNote.textContent =
    "Virtual Credits entertainment only · 18+ · No real-money rails";
  const termsWrap = document.createElement("label");
  termsWrap.className = "auth-gate-terms";
  const termsBox = document.createElement("input");
  termsBox.type = "checkbox";
  termsBox.id = "gate-accepted-terms";
  termsBox.name = "acceptedTerms";
  termsWrap.append(
    termsBox,
    document.createTextNode(
      " I confirm I am 18+ and accept the Terms & Conditions.",
    ),
  );
  const privacyWrap = document.createElement("label");
  privacyWrap.className = "auth-gate-terms";
  const privacyBox = document.createElement("input");
  privacyBox.type = "checkbox";
  privacyBox.id = "gate-accepted-privacy";
  privacyBox.name = "acceptedPrivacy";
  privacyWrap.append(
    privacyBox,
    document.createTextNode(
      " I accept the Privacy Policy and data processing notice.",
    ),
  );

  const otpField = buildInputField({
    id: "gate-otp",
    labelText: "6-digit code from your email",
    type: "text",
    placeholder: "123456",
    autocomplete: "one-time-code",
    minLength: 6,
    maxLength: 6,
    required: false,
  });
  otpField.wrap.classList.add("is-hidden");
  otpField.input.inputMode = "numeric";

  form.append(
    userField.wrap,
    displayField.wrap,
    passField.wrap,
    otpField.wrap,
    termsWrap,
    privacyWrap,
    errorEl,
    submitBtn,
  );
  card.append(brand, tabs, form, footerNote);
  overlay.append(backdrop, audioCorner, card);
  document.body.append(overlay);
  mountVerifiedQueryNotice();

  function syncMode(nextMode) {
    mode = nextMode === "register" ? "register" : "login";
    const isReg = mode === "register";
    tabLogin.classList.toggle("is-active", !isReg);
    tabLogin.setAttribute("aria-selected", String(!isReg));
    tabRegister.classList.toggle("is-active", isReg);
    tabRegister.setAttribute("aria-selected", String(isReg));
    displayField.wrap.classList.toggle("is-hidden", !isReg);
    termsWrap.classList.toggle("is-hidden", !isReg);
    privacyWrap.classList.toggle("is-hidden", !isReg);
    termsBox.required = isReg;
    privacyBox.required = isReg;
    if (pendingOtpUserId) setOtpStep(false);
    passField.input.autocomplete = isReg ? "new-password" : "current-password";
    submitBtn.textContent = isReg
      ? "Create Account & Enter"
      : "Sign In & Enter";
    errorEl.textContent = "";
  }

  tabLogin.addEventListener("click", () => {
    syncMode("login");
    userField.input.focus();
  });
  tabRegister.addEventListener("click", () => {
    syncMode("register");
    userField.input.focus();
  });

  let pendingOtpUserId = null;

  function setOtpStep(on) {
    [userField.wrap, displayField.wrap, passField.wrap, termsWrap].forEach(
      (el) => el.classList.toggle("is-hidden", on),
    );
    otpField.wrap.classList.toggle("is-hidden", !on);
    form.noValidate = on;
    submitBtn.textContent = on
      ? "Verify & Enter"
      : mode === "register"
        ? "Create Account & Enter"
        : "Sign In & Enter";
    if (!on) {
      pendingOtpUserId = null;
      otpField.input.value = "";
    }
  }

  async function submitOtp() {
    const code = otpField.input.value.trim();
    if (!/^\d{6}$/.test(code)) {
      errorEl.textContent = "Enter the 6-digit code from your email.";
      return;
    }
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ userId: pendingOtpUserId, code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !data.user) {
        errorEl.textContent =
          data.message || "Invalid or expired 6-digit code.";
        return;
      }
      pendingOtpUserId = null;
      resolveAuth(data.user);
    } catch {
      errorEl.textContent = "Network error. Please try again.";
    }
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorEl.textContent = "";
    submitBtn.disabled = true;
    if (pendingOtpUserId) {
      await submitOtp();
      submitBtn.disabled = false;
      return;
    }

    const username = userField.input.value.trim();
    const password = passField.input.value;
    const displayName = displayField.input.value.trim();
    const endpoint =
      mode === "register" ? "/api/auth/register" : "/api/auth/login";
    const email = (
      document.getElementById("bc-email-input")?.value || ""
    ).trim();
    const countryCode =
      document.getElementById("bc-country-select")?.value || "MX";
    const city = (document.getElementById("bc-city-input")?.value || "").trim();
    const phone = (
      document.getElementById("bc-phone-input")?.value || ""
    ).trim();
    const whatsapp =
      (document.getElementById("bc-whatsapp-input")?.value || "").trim() ||
      phone;
    const promoCode = (
      document.getElementById("bc-promo-input")?.value || ""
    ).trim();
    const dateOfBirth = document.getElementById("bc-dob-input")?.value || "";
    const stateSelect = document.getElementById("bc-state-select")?.value || "";
    const stateOther = document.getElementById("bc-state-other")?.value || "";
    const stateCode = countryCode === "OTHER" ? stateOther : stateSelect;
    const termsVersion = "mx-vc-2027-01-01";
    const privacyVersion = "mx-privacy-2027-01-01";
    const body =
      mode === "register"
        ? {
            username,
            password,
            displayName,
            email,
            dateOfBirth,
            countryCode,
            stateCode,
            city,
            phone,
            whatsapp,
            promoCode,
            acceptedTerms: termsBox.checked,
            termsVersion,
            acceptedPrivacy: privacyBox.checked,
            privacyVersion,
          }
        : { username, password };

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.requires2FA) {
        pendingOtpUserId = data.userId;
        setOtpStep(true);
        errorEl.textContent =
          "We emailed you a 6-digit code. Enter it to finish signing in.";
        otpField.input.focus();
        return;
      }
      if (!res.ok || !data?.ok || !data.user) {
        errorEl.textContent =
          data.message ||
          (data.error === "INVALID_CREDENTIALS"
            ? "Invalid username or password."
            : data.error === "USERNAME_TAKEN"
              ? "That username is already taken."
              : data.error || "Authentication failed. Please try again.");
        return;
      }

      if (mode === "register" && data.requiresEmailVerification) {
        mountVerificationBanner(data.user);
        syncMode("login");
        errorEl.textContent =
          data.message ||
          "Check your email to confirm your account before signing in.";
        return;
      }
      mountVerificationBanner(data.user);
      resolveAuth(data.user);
    } catch {
      errorEl.textContent = "Network error. Please try again.";
    } finally {
      submitBtn.disabled = false;
    }
  });

  syncMode(mode);
  window.setTimeout(() => userField.input.focus(), 50);
  return overlay;
}

export function waitForAuthenticatedUser() {
  const deferred = getOrCreateAuthDeferred();
  if (deferred.resolved) {
    return deferred.promise;
  }

  if (!window.__bcAuthCheckStarted) {
    window.__bcAuthCheckStarted = true;
    void (async () => {
      try {
        const res = await fetch("/api/auth/me", { credentials: "same-origin" });
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          if (data?.ok && data.user) {
            mountVerificationBanner(data.user);
            resolveAuth(data.user);
            return;
          }
        }
      } catch {
        // Fall through to locked login gate when session verification fails.
      }
      const params = new URLSearchParams(window.location.search);
      const initialMode =
        params.get("mode") === "register" ? "register" : "login";
      mountAuthGate(initialMode);
    })();
  }

  return deferred.promise;
}
