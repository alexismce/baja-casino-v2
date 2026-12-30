function moveSoundToggleToSidebarFooter() {
  const soundBtn = document.getElementById("btn-ambient-audio");
  const sidebarFooter = document.querySelector(
    ".bc-sidebar-footer, .sidebar-footer, nav.sidebar footer, .bc-nav-footer"
  );
  if (soundBtn && sidebarFooter && !sidebarFooter.contains(soundBtn)) {
    sidebarFooter.appendChild(soundBtn);
  }
}

function ensurePromoCloseButtons() {
  const cards = document.querySelectorAll("#desktop-promo-rail .promo-rail-card");
  cards.forEach((card, idx) => {
    const existing = card.querySelector(".promo-rail-card-close");
    if (existing) {
      if (!existing.textContent.trim()) existing.textContent = "×";
      return;
    }
    const key = `bc_promo_card_hidden_${idx}`;
    if (sessionStorage.getItem(key) === "1") {
      card.remove();
      return;
    }
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "promo-rail-card-close bc-dismiss-x";
    btn.setAttribute("aria-label", "Close");
    btn.textContent = "×";
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      sessionStorage.setItem(key, "1");
      card.remove();
    });
    card.appendChild(btn);
  });
}

function makeLabeledField(labelText, el, fullWidth = false) {
  const wrap = document.createElement("div");
  wrap.className = fullWidth ? "bc-field-wrap full" : "bc-field-wrap";
  const lbl = document.createElement("label");
  lbl.textContent = labelText;
  if (el.id) lbl.htmlFor = el.id;
  wrap.append(lbl, el);
  return wrap;
}

function buildExtraRegFields() {
  const extra = document.createElement("div");
  extra.id = "bc-extra-reg-fields";

  const email = document.createElement("input");
  email.id = "bc-email-input";
  email.type = "email";
  email.name = "email";
  email.required = true;
  email.placeholder = "you@example.com";

  const country = document.createElement("select");
  country.id = "bc-country-select";
  country.name = "countryCode";
  country.required = true;
  [["MX", "Mexico (MX)"], ["US", "United States (US)"], ["OTHER", "Other"]].forEach(([val, label]) => {
    const opt = document.createElement("option");
    opt.value = val;
    opt.textContent = label;
    country.appendChild(opt);
  });

  const city = document.createElement("input");
  city.id = "bc-city-input";
  city.type = "text";
  city.name = "city";
  city.placeholder = "e.g. Tijuana";

  const phone = document.createElement("input");
  phone.id = "bc-phone-input";
  phone.type = "tel";
  phone.name = "phone";
  phone.required = true;
  phone.placeholder = "+52 664 000 0000";

  const whatsapp = document.createElement("input");
  whatsapp.id = "bc-whatsapp-input";
  whatsapp.type = "tel";
  whatsapp.name = "whatsapp";
  whatsapp.placeholder = "Same as phone if blank";

  const promo = document.createElement("input");
  promo.id = "bc-promo-input";
  promo.type = "text";
  promo.name = "promoCode";
  promo.placeholder = "Promo or gift card code (optional)";

  extra.append(
    makeLabeledField("Email *", email, true),
    makeLabeledField("Country / Region *", country),
    makeLabeledField("City", city),
    makeLabeledField("Phone Number *", phone),
    makeLabeledField("WhatsApp (optional)", whatsapp),
    makeLabeledField("Promo / Gift Card", promo, true)
  );
  return extra;
}

function enhanceRegistrationModal() {
  const forms = document.querySelectorAll("form");
  forms.forEach((form) => {
    const submitBtn = form.querySelector('button[type="submit"], button:not([type="button"])');
    const isAuthGate = form.querySelector('input[placeholder*="solo_baja"]') || /Create Account & Enter|Sign In/i.test(submitBtn?.textContent || "");
    const isPageShellModal = form.matches("#bc-auth-form, .bc-auth-modal form");
    if (!isAuthGate && !isPageShellModal) return;

    const isRegisterMode = /Create Account|Register|Join/i.test(submitBtn?.textContent || "");
    let existing = form.querySelector("#bc-extra-reg-fields");

    if (!isRegisterMode) {
      if (existing) existing.style.display = "none";
      return;
    }

    if (existing) {
      existing.style.display = "grid";
      return;
    }

    const extra = buildExtraRegFields();
    const terms = form.querySelector("#bc-terms-checkbox")?.closest("label, div");
    if (terms && terms.parentNode === form) {
      form.insertBefore(extra, terms);
    } else if (submitBtn && submitBtn.parentNode === form) {
      form.insertBefore(extra, submitBtn);
    } else if (submitBtn && submitBtn.parentNode) {
      submitBtn.parentNode.insertBefore(extra, submitBtn);
    } else {
      form.appendChild(extra);
    }
  });
}

function runAllFixes() {
  ensurePromoCloseButtons();
  moveSoundToggleToSidebarFooter();
  enhanceRegistrationModal();
}

document.addEventListener("DOMContentLoaded", () => {
  runAllFixes();
  let scheduled = false;
  const observer = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      runAllFixes();
    });
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
});

// --- Web Audio Hover/Click SFX & Card Spotlight/Tilt ---
let bcAudioCtx = null;
let bcSfxMuted = false;
let bcLastHoverAt = 0;

window.addEventListener("bc:sound-mute", (e) => {
  bcSfxMuted = Boolean(e?.detail?.muted ?? e?.detail);
});

function getBcAudioCtx() {
  if (!bcAudioCtx && (window.AudioContext || window.webkitAudioContext)) {
    bcAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (bcAudioCtx && bcAudioCtx.state === "suspended") {
    bcAudioCtx.resume().catch(() => {});
  }
  return bcAudioCtx;
}

function playCardHoverSfx() {
  if (bcSfxMuted) return;
  const nowMs = performance.now();
  if (nowMs - bcLastHoverAt < 65) return; // prevent rapid-sweep spam
  bcLastHoverAt = nowMs;

  const ctx = getBcAudioCtx();
  if (!ctx || ctx.state !== "running") return;

  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(520, t);
  osc.frequency.exponentialRampToValueAtTime(880, t + 0.045);

  gain.gain.setValueAtTime(0.001, t);
  gain.gain.exponentialRampToValueAtTime(0.045, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.07);
}

function playCardClickSfx() {
  if (bcSfxMuted) return;
  const ctx = getBcAudioCtx();
  if (!ctx || ctx.state !== "running") return;

  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(660, t);
  osc.frequency.exponentialRampToValueAtTime(990, t + 0.07);

  gain.gain.setValueAtTime(0.001, t);
  gain.gain.exponentialRampToValueAtTime(0.07, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.15);
}

function bindCardFx() {
  const cards = document.querySelectorAll(".game-card, .bc-game-card");
  cards.forEach((card) => {
    if (card.dataset.bcFxBound === "1") return;
    card.dataset.bcFxBound = "1";

    card.addEventListener("pointerenter", () => playCardHoverSfx());
    card.addEventListener("click", () => playCardClickSfx());

    card.addEventListener("pointermove", (e) => {
      const r = card.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      card.style.setProperty("--mx", `${x}px`);
      card.style.setProperty("--my", `${y}px`);
      const rx = ((y / r.height) - 0.5) * -6;
      const ry = ((x / r.width) - 0.5) * 6;
      card.style.transform = `perspective(800px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-6px) scale(1.02)`;
    });

    card.addEventListener("pointerleave", () => {
      card.style.transform = "";
    });
  });
}

document.addEventListener("pointerdown", () => getBcAudioCtx(), { once: true });
document.addEventListener("DOMContentLoaded", bindCardFx);

// --- Modal Polish: password eye toggle, consistent *, loading state ---
function polishAuthModal(form) {
  // 1. Consistent asterisks on Username / Display Name / Password
  form.querySelectorAll("label").forEach((lbl) => {
    if (lbl.querySelector("input, select, textarea")) {
      const textNode = Array.from(lbl.childNodes).find(
        (n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim()
      );
      if (textNode) {
        const txt = textNode.textContent.trim();
        if (["Username", "Display Name", "Password"].includes(txt)) {
          textNode.textContent = `${txt} *`;
        }
      }
      return;
    }
    const txt = lbl.textContent.trim();
    if (["Username", "Display Name", "Password"].includes(txt)) {
      lbl.textContent = `${txt} *`;
    }
  });

  // 2. Password show/hide toggle
  const pwInput = form.querySelector('input[type="password"]');
  if (pwInput && !pwInput.closest(".bc-pw-wrap")) {
    const wrap = document.createElement("div");
    wrap.className = "bc-pw-wrap";
    pwInput.parentNode.insertBefore(wrap, pwInput);
    wrap.appendChild(pwInput);

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "bc-pw-toggle";
    toggle.setAttribute("aria-label", "Show password");
    toggle.textContent = "Show";
    toggle.addEventListener("click", () => {
      const showing = pwInput.type === "text";
      pwInput.type = showing ? "password" : "text";
      toggle.textContent = showing ? "Show" : "Hide";
      toggle.setAttribute("aria-label", showing ? "Show password" : "Hide password");
      pwInput.focus();
    });
    wrap.appendChild(toggle);
  }

  // 3. Loading state on submit to prevent double-clicks
  if (form.dataset.bcLoadingBound !== "1") {
    form.dataset.bcLoadingBound = "1";
    form.addEventListener("submit", () => {
      const btn = form.querySelector('button[type="submit"]');
      if (!btn) return;
      const orig = btn.textContent;
      btn.dataset.origText = orig;
      btn.disabled = true;
      btn.classList.add("bc-btn-loading");
      btn.textContent = /Create Account/i.test(orig) ? "Creating Account..." : "Signing In...";
      setTimeout(() => {
        if (btn.disabled) {
          btn.disabled = false;
          btn.classList.remove("bc-btn-loading");
          btn.textContent = btn.dataset.origText || orig;
        }
      }, 6000);
    });
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const apply = () => {
    document.querySelectorAll("form").forEach((form) => {
      if (form.querySelector('input[placeholder*="solo_baja"]') || form.matches("#bc-auth-form, .bc-auth-modal form")) {
        polishAuthModal(form);
      }
    });
  };
  apply();
  new MutationObserver(apply).observe(document.body, { childList: true, subtree: true });
});

