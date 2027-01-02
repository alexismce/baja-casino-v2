import { createAmbientAudioButton } from "./ambientAudio.js";
import { waitForAuthenticatedUser } from "./authGate.js";

const NAV_ITEMS = [
  { href: "/", label: "★ Home", key: "home" },
  { href: "/lobby?filter=slots", label: "◆ Slot Games", key: "lobby" },
  { href: "/lobby?filter=tables", label: "♠ Board Tables", key: "tables" },
  { href: "/vip", label: "VIP", key: "vip" },
  { href: "/legal", label: "Legal", key: "legal" },
];

const PROMO_DISMISSED_KEY = "bc_promo_dismissed";
const PROMO_HIDDEN_CARDS_KEY = "bc_promo_hidden_cards";

let activeAuthContainer = null;

export function mountPageShell(activeKey = "") {
  const host = document.getElementById("shared-topbar");
  if (!host) return;

  const header = document.createElement("header");
  header.className = "topbar";

  const brand = document.createElement("a");
  brand.className = "brand";
  brand.href = "/";

  const mark = document.createElement("span");
  mark.className = "brand-mark";
  mark.textContent = "BC";

  const labelWrap = document.createElement("span");
  const name = document.createElement("span");
  name.className = "brand-name";
  name.textContent = "Baja Casino";
  const sub = document.createElement("span");
  sub.className = "brand-sub";
  sub.textContent = "Virtual Credits Lounge";
  labelWrap.append(name, sub);
  brand.append(mark, labelWrap);

  const nav = document.createElement("nav");
  nav.className = "nav-links";
  nav.setAttribute("aria-label", "Primary");

  const urlFilter = (
    new URLSearchParams(window.location.search).get("filter") || ""
  ).toLowerCase();
  const effectiveActive =
    window.location.pathname === "/lobby" &&
    (urlFilter === "tables" || urlFilter === "mesas")
      ? "tables"
      : window.location.pathname === "/lobby"
        ? "lobby"
        : activeKey;
  for (const item of NAV_ITEMS) {
    const a = document.createElement("a");
    a.className = item.key === effectiveActive ? "nav-link active" : "nav-link";
    a.href = item.href;
    a.textContent = item.label;
    nav.append(a);
  }

  const right = document.createElement("div");
  right.className = "topbar-right";
  right.style.display = "flex";
  right.style.alignItems = "center";
  right.style.gap = "10px";

  const pill = document.createElement("span");
  pill.className = "vc-pill";
  const dot = document.createElement("span");
  dot.className = "vc-dot";
  const txt = document.createElement("span");
  txt.textContent = "VC Mode";
  pill.append(dot, txt);
  right.append(pill);

  let ambientBtn = createAmbientAudioButton();
  right.append(ambientBtn);

  if (document.getElementById("social-drawer")) {
    const loungeBtn = document.createElement("button");
    loungeBtn.type = "button";
    loungeBtn.id = "btn-social";
    loungeBtn.className = "btn btn-secondary btn-sm";
    loungeBtn.textContent = "Lounge";
    loungeBtn.dataset.bound = "pageShell";
    loungeBtn.setAttribute("aria-label", "Toggle Social Lounge");
    loungeBtn.addEventListener("click", () => {
      if (typeof window.modernUI?.toggleSocial === "function") {
        window.modernUI.toggleSocial();
      } else {
        document.getElementById("social-drawer")?.classList.toggle("open");
      }
    });
    right.append(loungeBtn);
  }

  if (activeKey && activeKey !== "home") {
    const noticesBtn = document.createElement("button");
    noticesBtn.type = "button";
    noticesBtn.id = "btn-toggle-notices";
    noticesBtn.className = "btn btn-secondary btn-sm btn-notices-toggle";
    noticesBtn.textContent = "Notices";
    noticesBtn.setAttribute("aria-label", "Toggle notifications panel");
    noticesBtn.addEventListener("click", () => {
      const dismissed = document.body.classList.contains(
        "promo-rail-dismissed",
      );
      if (dismissed) {
        try {
          localStorage.removeItem(PROMO_DISMISSED_KEY);
          localStorage.removeItem(PROMO_HIDDEN_CARDS_KEY);
        } catch {}
        document.body.classList.remove("promo-rail-dismissed");
        const existingRail = document.getElementById("desktop-promo-rail");
        if (existingRail) existingRail.remove();
        mountDesktopPromoRail(activeKey, { force: true });
      } else {
        try {
          localStorage.setItem(PROMO_DISMISSED_KEY, "1");
        } catch {}
        document.body.classList.add("promo-rail-dismissed");
      }
      noticesBtn.setAttribute(
        "aria-pressed",
        String(!document.body.classList.contains("promo-rail-dismissed")),
      );
    });
    right.append(noticesBtn);
  }

  const authSlot = document.createElement("div");
  authSlot.className = "topbar-auth-slot";
  authSlot.style.display = "flex";
  authSlot.style.alignItems = "center";
  authSlot.style.gap = "8px";
  right.append(authSlot);

  activeAuthContainer = authSlot;

  header.append(brand, nav, right);
  host.replaceChildren(header);

  void waitForAuthenticatedUser().then((user) => {
    window.ambientAudio?.bindButton(ambientBtn);
    hydrateTopbarAuth(authSlot, user);
    mountDesktopPromoRail(activeKey);
    applyUrlFilter();
    interceptFilterNav();
    showVerificationBannerFromUrl();
  });
}

function showVerificationBannerFromUrl() {
  const status = new URLSearchParams(window.location.search).get("verified");
  if (!status || document.getElementById("bc-verify-toast")) return;

  const toast = document.createElement("div");
  toast.id = "bc-verify-toast";
  toast.setAttribute("role", "status");
  Object.assign(toast.style, {
    position: "fixed",
    bottom: "20px",
    right: "20px",
    zIndex: "10000",
    padding: "12px 16px",
    borderRadius: "10px",
    background: "#0f172a",
    color: "#f8fafc",
    fontSize: "14px",
    border: status === "ok" ? "1px solid #10b981" : "1px solid #f59e0b",
    boxShadow: "0 12px 30px rgba(0, 0, 0, 0.45)",
  });
  toast.textContent =
    status === "ok"
      ? "Email confirmed! Your Baja Casino account is verified."
      : "That confirmation link expired or was already used. Sign in to request a new one.";

  document.body.append(toast);
  setTimeout(() => toast.remove(), 6000);
}

function renderLoggedOut(container) {
  const signIn = document.createElement("button");
  signIn.type = "button";
  signIn.className = "btn btn-secondary btn-sm";
  signIn.textContent = "Sign In";
  signIn.addEventListener("click", () => openAuthModal("login"));

  const join = document.createElement("button");
  join.type = "button";
  join.className = "btn btn-primary btn-sm";
  join.textContent = "Join";
  join.addEventListener("click", () => openAuthModal("register"));

  container.replaceChildren(signIn, join);
}

const DEFAULT_AVATAR_URL =
  "/assets/images_webp/lounge_hero_artwork_1796376654223.webp";

function safeAvatarUrl(raw) {
  const val = String(raw || "").trim();
  if (!val.startsWith("/") || val.startsWith("//") || val.includes("\\")) {
    return DEFAULT_AVATAR_URL;
  }
  return val;
}

function renderLoggedIn(container, user, balanceVC) {
  const avatar = document.createElement("img");
  avatar.src = safeAvatarUrl(user.avatarUrl);
  avatar.alt = user.displayName || user.username || "Player";
  avatar.style.width = "28px";
  avatar.style.height = "28px";
  avatar.style.borderRadius = "50%";
  avatar.style.objectFit = "cover";
  avatar.style.border = "1px solid var(--color-border-gold, #f5c451)";

  const vcBadge = document.createElement("span");
  vcBadge.className = "vc-pill";
  vcBadge.dataset.role = "topbar-vc-balance";
  vcBadge.style.fontVariantNumeric = "tabular-nums";
  vcBadge.textContent = `${Number(balanceVC ?? 0).toLocaleString()} VC`;

  window.addEventListener("bc:wallet-refresh", (event) => {
    const next = event?.detail?.balance;
    if (typeof next === "number" && Number.isFinite(next)) {
      vcBadge.textContent = `${Math.floor(next).toLocaleString()} VC`;
    }
  });

  const profileLink = document.createElement("a");
  profileLink.href = "/profile";
  profileLink.className = "btn btn-secondary btn-sm";
  profileLink.textContent = "Profile";

  const signOutBtn = document.createElement("button");
  signOutBtn.type = "button";
  signOutBtn.className = "btn btn-secondary btn-sm";
  signOutBtn.textContent = "Sign Out";
  signOutBtn.addEventListener("click", async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
    } finally {
      window.location.reload();
    }
  });

  container.replaceChildren(avatar, vcBadge, profileLink, signOutBtn);
}

async function hydrateTopbarAuth(container, knownUser = null) {
  try {
    let user = knownUser;
    if (!user) {
      const meRes = await fetch("/api/auth/me", { credentials: "same-origin" });
      if (!meRes.ok) {
        renderLoggedOut(container);
        return;
      }
      const meData = await meRes.json();
      if (!meData?.ok || !meData.user) {
        renderLoggedOut(container);
        return;
      }
      user = meData.user;
    }

    let balanceVC = 0;
    try {
      const walletRes = await fetch("/api/wallet", {
        credentials: "same-origin",
      });
      if (walletRes.ok) {
        const wallet = await walletRes.json();
        balanceVC = wallet.balanceVC ?? wallet.balance ?? 0;
      }
    } catch {
      balanceVC = 0;
    }

    const bus = window.modernUI?.eventBus || window.eventBus;
    if (bus && typeof bus.emit === "function") {
      bus.emit("wallet:sync", { balance: Number(balanceVC) || 0 });
    }
    renderLoggedIn(container, user, balanceVC);
  } catch {
    renderLoggedOut(container);
  }
}

export function openAuthModal(initialMode = "login") {
  const existing = document.getElementById("bc-auth-modal");
  if (existing) existing.remove();

  let mode = initialMode === "register" ? "register" : "login";
  let pendingEmail = "";
  let pendingUserId = null;

  const overlay = document.createElement("div");
  overlay.id = "bc-auth-modal";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "Account Authentication");
  Object.assign(overlay.style, {
    position: "fixed",
    inset: "0",
    background: "rgba(2, 6, 23, 0.78)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: "9999",
    padding: "16px",
  });

  const card = document.createElement("div");
  Object.assign(card.style, {
    width: "100%",
    maxWidth: "400px",
    background: "#0f172a",
    border: "1px solid var(--color-border-gold, #f5c451)",
    borderRadius: "14px",
    padding: "24px",
    boxShadow: "0 20px 50px rgba(0, 0, 0, 0.6)",
    color: "#f8fafc",
    position: "relative",
  });

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.setAttribute("aria-label", "Close");
  closeBtn.textContent = "×";
  Object.assign(closeBtn.style, {
    position: "absolute",
    top: "12px",
    right: "14px",
    background: "transparent",
    border: "none",
    color: "#94a3b8",
    fontSize: "24px",
    lineHeight: "1",
    cursor: "pointer",
  });

  const title = document.createElement("h2");
  title.style.margin = "0 0 12px";
  title.style.fontSize = "20px";

  const tabs = document.createElement("div");
  tabs.style.display = "flex";
  tabs.style.gap = "8px";
  tabs.style.marginBottom = "16px";

  const tabLogin = document.createElement("button");
  tabLogin.type = "button";
  tabLogin.textContent = "Sign In";

  const tabRegister = document.createElement("button");
  tabRegister.type = "button";
  tabRegister.textContent = "Create Account";
  tabs.append(tabLogin, tabRegister);

  const form = document.createElement("form");
  form.style.display = "flex";
  form.style.flexDirection = "column";
  form.style.gap = "12px";

  function makeField(
    labelText,
    type,
    placeholder,
    autocomplete,
    minLength,
    maxLength,
  ) {
    const wrap = document.createElement("label");
    wrap.style.display = "flex";
    wrap.style.flexDirection = "column";
    wrap.style.gap = "4px";
    wrap.style.fontSize = "14px";

    const span = document.createElement("span");
    span.textContent = labelText;

    const input = document.createElement("input");
    input.type = type;
    input.placeholder = placeholder;
    input.autocomplete = autocomplete;
    if (minLength) input.minLength = minLength;
    if (maxLength) input.maxLength = maxLength;
    Object.assign(input.style, {
      padding: "10px 12px",
      borderRadius: "8px",
      border: "1px solid #334155",
      background: "#1e293b",
      color: "#f8fafc",
      fontSize: "14px",
    });

    wrap.append(span, input);
    return { wrap, input };
  }

  const userField = makeField(
    "Username",
    "text",
    "e.g. solo_baja",
    "username",
    3,
    24,
  );
  userField.input.required = true;

  const displayField = makeField(
    "Display Name",
    "text",
    "e.g. Solo",
    "nickname",
    0,
    32,
  );

  const emailField = makeField(
    "Email",
    "email",
    "you@example.com",
    "email",
    3,
    120,
  );

  const passField = makeField(
    "Password",
    "password",
    "At least 8 characters",
    "current-password",
    8,
    128,
  );
  passField.input.required = true;

  // Terms & Conditions + 18+ VC-only checkbox
  const termsWrap = document.createElement("label");
  Object.assign(termsWrap.style, {
    display: "flex",
    alignItems: "flex-start",
    gap: "8px",
    fontSize: "12px",
    color: "#cbd5e1",
    lineHeight: "1.4",
    cursor: "pointer",
  });
  const termsCheckbox = document.createElement("input");
  termsCheckbox.type = "checkbox";
  termsCheckbox.id = "bc-terms-checkbox";
  termsCheckbox.style.marginTop = "2px";
  const termsText = document.createElement("span");
  termsText.append("I am 18+ and accept the ");
  const termsLink = document.createElement("a");
  termsLink.href = "/legal";
  termsLink.target = "_blank";
  termsLink.rel = "noopener noreferrer";
  termsLink.textContent = "Terms & Conditions";
  termsLink.style.color = "#f5c451";
  termsText.append(termsLink, " (Virtual Credits entertainment only).");
  termsWrap.append(termsCheckbox, termsText);

  const privacyWrap = termsWrap.cloneNode(false);
  const privacyCheckbox = document.createElement("input");
  privacyCheckbox.type = "checkbox";
  privacyCheckbox.id = "bc-privacy-checkbox";
  privacyCheckbox.style.marginTop = "2px";
  const privacyText = document.createElement("span");
  privacyText.append("I accept the Privacy Policy and data processing notice.");
  privacyWrap.append(privacyCheckbox, privacyText);

  const errorEl = document.createElement("p");
  Object.assign(errorEl.style, {
    color: "#f87171",
    fontSize: "13px",
    minHeight: "18px",
    margin: "0",
  });

  const submitBtn = document.createElement("button");
  submitBtn.type = "submit";
  submitBtn.className = "btn btn-primary";

  form.append(
    userField.wrap,
    displayField.wrap,
    emailField.wrap,
    passField.wrap,
    termsWrap,
    privacyWrap,
    errorEl,
    submitBtn,
  );

  // Verify email pending view
  const verifyBox = document.createElement("div");
  verifyBox.style.display = "none";
  verifyBox.style.flexDirection = "column";
  verifyBox.style.gap = "12px";

  const verifyMsg = document.createElement("p");
  verifyMsg.style.margin = "0";
  verifyMsg.style.fontSize = "14px";
  verifyMsg.style.color = "#cbd5e1";

  const verifyStatus = document.createElement("p");
  verifyStatus.style.margin = "0";
  verifyStatus.style.fontSize = "12px";
  verifyStatus.style.color = "#94a3b8";

  const resendBtn = document.createElement("button");
  resendBtn.type = "button";
  resendBtn.className = "btn btn-secondary";
  resendBtn.textContent = "Resend confirmation email";

  const backToLoginBtn = document.createElement("button");
  backToLoginBtn.type = "button";
  backToLoginBtn.className = "btn btn-primary";
  backToLoginBtn.textContent = "Back to Sign In";

  verifyBox.append(verifyMsg, resendBtn, verifyStatus, backToLoginBtn);

  // 2FA OTP view
  const otpForm = document.createElement("form");
  otpForm.style.display = "none";
  otpForm.style.flexDirection = "column";
  otpForm.style.gap = "12px";

  const otpMsg = document.createElement("p");
  otpMsg.style.margin = "0";
  otpMsg.style.fontSize = "14px";
  otpMsg.style.color = "#cbd5e1";

  const otpField = makeField(
    "6-digit verification code",
    "text",
    "000000",
    "one-time-code",
    6,
    6,
  );
  otpField.input.inputMode = "numeric";
  otpField.input.pattern = "\\d{6}";
  otpField.input.required = true;

  const otpError = document.createElement("p");
  Object.assign(otpError.style, {
    color: "#f87171",
    fontSize: "13px",
    minHeight: "18px",
    margin: "0",
  });

  const otpSubmitBtn = document.createElement("button");
  otpSubmitBtn.type = "submit";
  otpSubmitBtn.className = "btn btn-primary";
  otpSubmitBtn.textContent = "Verify & Sign In";

  otpForm.append(otpMsg, otpField.wrap, otpError, otpSubmitBtn);

  card.append(closeBtn, title, tabs, form, verifyBox, otpForm);
  overlay.append(card);
  document.body.append(overlay);

  function closeModal() {
    document.removeEventListener("keydown", onKeyDown);
    overlay.remove();
  }

  function onKeyDown(e) {
    if (e.key === "Escape") closeModal();
  }

  function syncMode(nextMode) {
    mode = nextMode;
    const isReg = mode === "register";
    tabs.style.display = "flex";
    form.style.display = "flex";
    verifyBox.style.display = "none";
    otpForm.style.display = "none";

    title.textContent = isReg ? "Join Baja Casino" : "Sign In to Baja Casino";
    displayField.wrap.style.display = isReg ? "flex" : "none";
    emailField.wrap.style.display = isReg ? "flex" : "none";
    emailField.input.required = isReg;
    termsWrap.style.display = isReg ? "flex" : "none";
    privacyWrap.style.display = isReg ? "flex" : "none";
    termsCheckbox.required = isReg;
    privacyCheckbox.required = isReg;
    passField.input.autocomplete = isReg ? "new-password" : "current-password";
    submitBtn.textContent = isReg ? "Create Account" : "Sign In";
    tabLogin.className = isReg
      ? "btn btn-secondary btn-sm"
      : "btn btn-primary btn-sm";
    tabRegister.className = isReg
      ? "btn btn-primary btn-sm"
      : "btn btn-secondary btn-sm";
    errorEl.textContent = "";
  }

  function showVerifyPending(email) {
    pendingEmail = email;
    tabs.style.display = "none";
    form.style.display = "none";
    otpForm.style.display = "none";
    verifyBox.style.display = "flex";
    title.textContent = "Check your email";
    verifyMsg.textContent = `We sent a confirmation link to ${email}. Click it to verify your account.`;
    verifyStatus.textContent = "";
  }

  function showOtpStep(userId, email) {
    pendingUserId = userId;
    pendingEmail = email || "";
    tabs.style.display = "none";
    form.style.display = "none";
    verifyBox.style.display = "none";
    otpForm.style.display = "flex";
    title.textContent = "Two-Step Verification";
    otpMsg.textContent = email
      ? `Enter the 6-digit code sent to ${email}.`
      : "Enter the 6-digit verification code sent to your email.";
    otpError.textContent = "";
    otpField.input.value = "";
    otpField.input.focus();
  }

  syncMode(mode);
  userField.input.focus();

  closeBtn.addEventListener("click", closeModal);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closeModal();
  });
  document.addEventListener("keydown", onKeyDown);
  tabLogin.addEventListener("click", () => syncMode("login"));
  tabRegister.addEventListener("click", () => syncMode("register"));
  backToLoginBtn.addEventListener("click", () => syncMode("login"));

  resendBtn.addEventListener("click", async () => {
    if (!pendingEmail) return;
    resendBtn.disabled = true;
    verifyStatus.textContent = "Sending...";
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email: pendingEmail }),
      });
      verifyStatus.textContent = res.ok
        ? "Confirmation email sent. Check your inbox or spam folder."
        : "Could not resend right now. Please wait a moment and try again.";
    } catch {
      verifyStatus.textContent = "Network error. Please try again.";
    } finally {
      resendBtn.disabled = false;
    }
  });

  otpForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    otpError.textContent = "";
    otpSubmitBtn.disabled = true;
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          userId: pendingUserId,
          code: otpField.input.value.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        otpError.textContent =
          data.message || data.error || "Invalid or expired code.";
        return;
      }
      closeModal();
      if (activeAuthContainer) {
        await hydrateTopbarAuth(activeAuthContainer);
      }
      if (window.location.pathname === "/profile") {
        window.location.reload();
      }
    } catch {
      otpError.textContent = "Network error. Please try again.";
    } finally {
      otpSubmitBtn.disabled = false;
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorEl.textContent = "";

    const username = userField.input.value.trim();
    const password = passField.input.value;
    const displayName = displayField.input.value.trim();
    const email = emailField.input.value.trim();
    const dateOfBirth = document.getElementById("bc-dob-input")?.value || "";
    const countryCode =
      document.getElementById("bc-country-select")?.value || "MX";
    const stateSelect = document.getElementById("bc-state-select")?.value || "";
    const stateOther = document.getElementById("bc-state-other")?.value || "";
    const stateCode = countryCode === "OTHER" ? stateOther : stateSelect;
    const city = document.getElementById("bc-city-input")?.value || "";
    const phone = document.getElementById("bc-phone-input")?.value || "";
    const whatsapp =
      document.getElementById("bc-whatsapp-input")?.value || phone;
    const promoCode = document.getElementById("bc-promo-input")?.value || "";

    if (mode === "register" && !termsCheckbox.checked) {
      errorEl.textContent =
        "Please confirm you are 18+ and accept the Terms & Conditions.";
      return;
    }
    if (mode === "register" && !privacyCheckbox.checked) {
      errorEl.textContent =
        "Please accept the Privacy Policy and data processing notice.";
      return;
    }

    submitBtn.disabled = true;
    const endpoint =
      mode === "register" ? "/api/auth/register" : "/api/auth/login";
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
            acceptedTerms: termsCheckbox.checked,
            termsVersion: "mx-vc-2027-01-01",
            acceptedPrivacy: privacyCheckbox.checked,
            privacyVersion: "mx-privacy-2027-01-01",
          }
        : { username, password };

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        errorEl.textContent =
          data.message || data.error || "Authentication failed.";
        return;
      }

      if (data.requires2FA) {
        showOtpStep(data.userId, data.email);
        return;
      }

      if (mode === "register" && data.requiresEmailVerification) {
        showVerifyPending(email);
        return;
      }

      closeModal();
      if (activeAuthContainer) {
        await hydrateTopbarAuth(activeAuthContainer);
      }
      if (window.location.pathname === "/profile") {
        window.location.reload();
      }
    } catch {
      errorEl.textContent = "Network error. Please try again.";
    } finally {
      submitBtn.disabled = false;
    }
  });
}

export function renderSiteFooter(target = document.body) {
  if (!target) return null;
  const existing = target.querySelector("footer.site-footer");
  if (existing) return existing;

  const footer = document.createElement("footer");
  footer.className = "site-footer";
  footer.textContent = "© 2026 Alexis Felix — Baja Casino (VC Mode)";
  target.append(footer);
  return footer;
}

function readHiddenPromoCards() {
  try {
    const raw = localStorage.getItem(PROMO_HIDDEN_CARDS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function saveHiddenPromoCards(hiddenSet) {
  try {
    localStorage.setItem(
      PROMO_HIDDEN_CARDS_KEY,
      JSON.stringify([...hiddenSet]),
    );
  } catch {}
}

function setPromoRailDismissed(dismissed) {
  document.body.classList.toggle("promo-rail-dismissed", dismissed);
  const toggleBtn = document.getElementById("btn-toggle-notices");
  if (toggleBtn) {
    toggleBtn.setAttribute("aria-pressed", String(!dismissed));
  }
  try {
    if (dismissed) {
      localStorage.setItem(PROMO_DISMISSED_KEY, "1");
    } else {
      localStorage.removeItem(PROMO_DISMISSED_KEY);
    }
  } catch {}
}

function mountDesktopPromoRail(activeKey = "", { force = false } = {}) {
  if (activeKey === "home") return;
  if (window.matchMedia && !window.matchMedia("(min-width: 1320px)").matches)
    return;
  if (document.getElementById("desktop-promo-rail")) return;

  let persistedDismissed = false;
  try {
    persistedDismissed = localStorage.getItem(PROMO_DISMISSED_KEY) === "1";
  } catch {}

  const hiddenCards = force ? new Set() : readHiddenPromoCards();
  const notices = [
    {
      id: "spotlight",
      title: "Featured Spotlight",
      body:
        activeKey === "tables"
          ? "Play Blackjack Classic in VC Mode with instant demo hands."
          : "Spin Tenochtitlan: Sun Stone in VC Mode with instant demo rounds.",
      href:
        activeKey === "tables" ? "/lobby?filter=tables" : "/lobby?filter=slots",
      cta: activeKey === "tables" ? "Open Tables" : "Play Slot Games",
      primary: true,
    },
    {
      id: "vip-notice",
      title: "VIP & VC Notice",
      body: "Track your tier, customize your avatar, and manage profile details anytime. Virtual Credits only · 18+.",
      href: "/vip",
      cta: "View VIP Perks",
      primary: false,
    },
  ].filter((n) => !hiddenCards.has(n.id));

  if (!force && (persistedDismissed || notices.length === 0)) {
    setPromoRailDismissed(true);
    return;
  }

  setPromoRailDismissed(false);

  const rail = document.createElement("aside");
  rail.id = "desktop-promo-rail";
  rail.className = "desktop-promo-rail";
  rail.setAttribute("aria-label", "Lounge Notifications");

  const header = document.createElement("div");
  header.className = "promo-rail-header";
  const headerTitle = document.createElement("span");
  headerTitle.className = "promo-rail-header-title";
  headerTitle.textContent = "Notifications";
  const dismissAllBtn = document.createElement("button");
  dismissAllBtn.type = "button";
  dismissAllBtn.className = "promo-rail-dismiss-all";
  dismissAllBtn.setAttribute("aria-label", "Dismiss all notifications");
  dismissAllBtn.textContent = "Dismiss all";
  dismissAllBtn.addEventListener("click", () => {
    setPromoRailDismissed(true);
  });
  header.append(headerTitle, dismissAllBtn);
  rail.append(header);

  for (const notice of notices) {
    const card = document.createElement("div");
    card.className = "promo-rail-card";
    card.dataset.noticeId = notice.id;

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "promo-rail-card-close";
    closeBtn.setAttribute("aria-label", `Dismiss ${notice.title}`);
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", () => {
      hiddenCards.add(notice.id);
      saveHiddenPromoCards(hiddenCards);
      card.remove();
      if (!rail.querySelector(".promo-rail-card")) {
        setPromoRailDismissed(true);
      }
    });

    const heading = document.createElement("h4");
    heading.textContent = notice.title;

    const body = document.createElement("p");
    body.textContent = notice.body;

    const link = document.createElement("a");
    link.href = notice.href;
    link.className = notice.primary
      ? "btn btn-primary btn-sm"
      : "btn btn-secondary btn-sm";
    link.textContent = notice.cta;

    card.append(closeBtn, heading, body, link);
    rail.append(card);
  }

  document.body.append(rail);
}

function applyFilterInPlace(target) {
  const normalized =
    target === "mesas" || target === "tables" ? "tables" : target;
  const chip = document.querySelector(
    `.filter-chip[data-filter="${normalized}"]`,
  );
  if (chip) {
    chip.click();
    return true;
  }
  const labelMatch =
    normalized === "tables"
      ? "board tables"
      : normalized === "slots"
        ? "slots"
        : normalized === "instant"
          ? "instant & arcade"
          : "all games";
  const btn = Array.from(document.querySelectorAll("button")).find(
    (b) => b.textContent.trim().toLowerCase() === labelMatch,
  );
  if (btn) {
    btn.click();
    return true;
  }
  return false;
}

function interceptFilterNav() {
  if (window.__bcFilterInterceptInstalled) return;
  window.__bcFilterInterceptInstalled = true;

  document.addEventListener("click", (e) => {
    const link = e.target.closest("a[href]");
    if (!link) return;
    const href = link.getAttribute("href") || "";
    if (!href.includes("/lobby?filter=") && href !== "/tables") return;

    const target =
      href === "/tables"
        ? "tables"
        : (
            new URL(link.href, window.location.origin).searchParams.get(
              "filter",
            ) || ""
          ).toLowerCase();

    if (!target) return;

    const onFilterablePage =
      window.location.pathname === "/lobby" ||
      window.location.pathname === "/catalog";
    if (onFilterablePage && applyFilterInPlace(target)) {
      e.preventDefault();
      const nextUrl = `${window.location.pathname}?filter=${target}`;
      window.history.replaceState(null, "", nextUrl);
      document.querySelectorAll(".nav-link").forEach((el) => {
        const key = el.textContent.includes("Board Tables")
          ? "tables"
          : el.textContent.includes("Slot Games")
            ? "lobby"
            : "";
        if (key)
          el.classList.toggle(
            "active",
            key === (target === "tables" ? "tables" : "lobby"),
          );
      });
    }
  });
}

export function applyUrlFilter() {
  const f = (
    new URLSearchParams(window.location.search).get("filter") || ""
  ).toLowerCase();
  if (!f) return;
  const target =
    f === "mesas" || f === "tables"
      ? "tables"
      : f === "slots" || f === "demo" || f === "instant"
        ? f
        : "all";
  let attempts = 0;
  const trySelect = () => {
    const chip = document.querySelector(
      `.filter-chip[data-filter="${target}"]`,
    );
    if (chip) {
      if (!chip.classList.contains("is-active")) chip.click();
      return;
    }
    if (attempts++ < 40) setTimeout(trySelect, 100);
  };
  if (document.readyState === "complete") {
    setTimeout(trySelect, 150);
  } else {
    window.addEventListener("load", () => setTimeout(trySelect, 150), {
      once: true,
    });
  }
}
