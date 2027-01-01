function moveSoundToggleToSidebarFooter() {
  // Keep #btn-ambient-audio inside #shared-topbar so it stays visible and accessible
  // across every route (home, lobby, catalog, vip, legal, profile) and never gets clipped.
  return;
}

function isOver18Iso(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ""))) return false;
  const [y, m, d] = iso.split("-").map(Number);
  const now = new Date();
  let age = now.getFullYear() - y;
  const md = (now.getMonth() + 1) - m;
  if (md < 0 || (md === 0 && now.getDate() < d)) age--;
  return age >= 18;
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

  const MX_STATES = [
    ["BC", "Baja California"], ["BS", "Baja California Sur"], ["SON", "Sonora"],
    ["SIN", "Sinaloa"], ["CHH", "Chihuahua"], ["COA", "Coahuila"], ["NLE", "Nuevo Leon"],
    ["TAM", "Tamaulipas"], ["CMX", "Ciudad de Mexico"], ["MEX", "Estado de Mexico"],
    ["JAL", "Jalisco"], ["MIC", "Michoacan"], ["GUA", "Guanajuato"], ["QUE", "Queretaro"],
    ["SLP", "San Luis Potosi"], ["YUC", "Yucatan"], ["ROO", "Quintana Roo"], ["GRO", "Guerrero"],
    ["OAX", "Oaxaca"], ["CHP", "Chiapas"], ["PUE", "Puebla"], ["VER", "Veracruz"],
    ["DUR", "Durango"], ["ZAC", "Zacatecas"], ["AGU", "Aguascalientes"], ["COL", "Colima"],
    ["NAY", "Nayarit"], ["HID", "Hidalgo"], ["MOR", "Morelos"], ["TLA", "Tlaxcala"], ["CAM", "Campeche"], ["TAB", "Tabasco"]
  ];
  const US_STATES = [
    ["CA", "California"], ["AZ", "Arizona"], ["TX", "Texas"], ["NV", "Nevada"],
    ["NM", "New Mexico"], ["FL", "Florida"], ["NY", "New York"], ["IL", "Illinois"],
    ["WA", "Washington"], ["OR", "Oregon"], ["CO", "Colorado"]
  ];
  function maxDob18Iso() {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 18);
    return d.toISOString().slice(0, 10);
  }

  const dob = document.createElement("input");
  dob.id = "bc-dob-input";
  dob.type = "date";
  dob.name = "dateOfBirth";
  dob.required = true;
  dob.autocomplete = "bday";
  dob.max = maxDob18Iso();

  const dobErr = document.createElement("div");
  dobErr.id = "bc-dob-error";
  dobErr.style.cssText = "color:#ff6b6b;font-size:12px;margin-top:4px;display:none;";
  dobErr.textContent = "You must be at least 18 years old to register.";

  const stateSelect = document.createElement("select");
  stateSelect.id = "bc-state-select";
  stateSelect.name = "stateCode";
  stateSelect.required = true;

  const stateOther = document.createElement("input");
  stateOther.id = "bc-state-other";
  stateOther.type = "text";
  stateOther.placeholder = "State / Province";
  stateOther.style.display = "none";

  function populateStates(code) {
    const list = code === "US" ? US_STATES : MX_STATES;
    const isOther = code === "OTHER";
    stateSelect.style.display = isOther ? "none" : "";
    stateOther.style.display = isOther ? "" : "none";
    stateSelect.required = !isOther;
    stateOther.required = isOther;
    stateSelect.replaceChildren();
    list.forEach(([val, label]) => {
      const opt = document.createElement("option");
      opt.value = val;
      opt.textContent = label;
      stateSelect.appendChild(opt);
    });
    if (code === "MX") stateSelect.value = "BC";
    if (code === "US") stateSelect.value = "CA";
  }
  populateStates("MX");

  const country = document.createElement("select");
  country.id = "bc-country-select";
  country.addEventListener("change", () => populateStates(country.value));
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

  const dobWrap = makeLabeledField("Date of Birth *", dob);
  dobWrap.appendChild(dobErr);
  const stateWrap = makeLabeledField("State *", stateSelect);
  stateWrap.appendChild(stateOther);
  extra.append(
    makeLabeledField("Email *", email, true),
    dobWrap,
    makeLabeledField("Country / Region *", country),
    stateWrap,
    makeLabeledField("City", city),
    makeLabeledField("Phone Number *", phone),
  );
  return extra;
}

function setExtraFieldsEnabled(container, enabled) {
  if (!container) return;
  const countryVal = container.querySelector("#bc-country-select")?.value || "MX";
  const isOtherCountry = countryVal === "OTHER";
  container.querySelectorAll("input, select, textarea").forEach((el) => {
    if (!enabled) {
      el.disabled = true;
      return;
    }
    if (el.id === "bc-state-select") {
      el.disabled = isOtherCountry;
    } else if (el.id === "bc-state-other") {
      el.disabled = !isOtherCountry;
    } else {
      el.disabled = false;
    }
  });
}

function enhanceRegistrationModal() {
  const forms = document.querySelectorAll("form");
  forms.forEach((form) => {
    if (form.id === "auth-form" || form.id === "edit-profile-form") return;
    const submitBtn = form.querySelector('button[type="submit"], button:not([type="button"])');
    const isAuthGate = form.querySelector('input[placeholder*="solo_baja"]') || /Create Account & Enter|Sign In/i.test(submitBtn?.textContent || "");
    const isPageShellModal = form.matches("#bc-auth-form, .bc-auth-modal form");
    if (!isAuthGate && !isPageShellModal) return;
    if (form.querySelector('input[type="email"]:not(#bc-email-input)')) return;

    const isRegisterMode = /Create Account|Register|Join/i.test(submitBtn?.textContent || "");
    let existing = form.querySelector("#bc-extra-reg-fields");

    if (!isRegisterMode) {
      if (existing) {
        existing.style.display = "none";
        setExtraFieldsEnabled(existing, false);
      }
      return;
    }

    if (existing) {
      existing.style.display = "grid";
      setExtraFieldsEnabled(existing, true);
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
      const loadingText = /Create Account/i.test(orig)
        ? "Creating Account..."
        : /Verify/i.test(orig)
          ? "Verifying..."
          : "Signing In...";
      btn.dataset.origText = orig;
      btn.disabled = true;
      btn.classList.add("bc-btn-loading");
      btn.textContent = loadingText;

      const restore = () => {
        btn.classList.remove("bc-btn-loading");
        if (btn.textContent === loadingText) {
          btn.textContent = btn.dataset.origText || orig;
        }
      };

      const attrObs = new MutationObserver(() => {
        if (!btn.disabled) {
          attrObs.disconnect();
          restore();
        }
      });
      attrObs.observe(btn, { attributes: true, attributeFilter: ["disabled"] });

      setTimeout(() => {
        attrObs.disconnect();
        if (btn.disabled) {
          btn.disabled = false;
        }
        restore();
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


  function getModalMode(root) {
    const scope = root || document;
    const tabs = Array.from(scope.querySelectorAll("button, [role=\"tab\"], .tab, .auth-tab"));
    for (const el of tabs) {
      const txt = (el.textContent || "").trim();
      const active =
        el.getAttribute("aria-selected") === "true" ||
        el.classList.contains("active") ||
        el.classList.contains("is-active") ||
        el.dataset.active === "true";
      if (!active) continue;
      if (/^sign\s*in$/i.test(txt) || /^log\s*in$/i.test(txt)) return "login";
      if (/create\s*account|register|sign\s*up/i.test(txt)) return "register";
    }
    return "unknown";
  }

  function isRegisterContext(form) {
    if (!form) return false;
    const host = form.closest("[role=\"dialog\"], .modal, .auth-modal, .auth-card, .auth-panel") || document;
    const tabs = Array.from(host.querySelectorAll("button, [role=\"tab\"], .tab, .auth-tab"));
    for (const el of tabs) {
      const txt = (el.textContent || "").trim();
      const active =
        el.getAttribute("aria-selected") === "true" ||
        el.classList.contains("active") ||
        el.classList.contains("is-active") ||
        el.dataset.active === "true";
      if (!active) continue;
      if (/^sign\s*in$/i.test(txt) || /^log\s*in$/i.test(txt)) return false;
      if (/create\s*account|register|sign\s*up/i.test(txt)) return true;
    }
    const submitBtn = form.querySelector("button[type=\"submit\"], .btn-primary, .submit-btn");
    const btnText = (submitBtn && submitBtn.textContent || "").trim();
    if (/create\s*account|register|sign\s*up/i.test(btnText)) return true;
    if (/sign\s*in|log\s*in/i.test(btnText)) return false;
    return Boolean(form.querySelector("#bc-extra-reg-fields, #bc-dob-input, #bc-country-select"));
  }

  function purgeConfirmPassword(scope) {
    const root = scope || document;
    root.querySelectorAll("[data-bc-confirm-wrap=\"1\"], #bc-confirm-password-input").forEach((el) => {
      const wrap = el.closest("[data-bc-confirm-wrap=\"1\"]");
      (wrap || el).remove();
    });
  }

  function findPrimaryPasswordInput(form, confirmEl) {
    if (!form) return null;
    const named = form.querySelector("input[name=\"password\"]");
    if (named && named !== confirmEl) return named;
    const all = Array.from(form.querySelectorAll("input[type=\"password\"], input[data-bc-pw=\"1\"], input[data-bc-revealed=\"1\"]"));
    return all.find((el) => el !== confirmEl && el.id !== "bc-confirm-password-input") || null;
  }

  function syncConfirmValidity(form, reportIfMismatch) {
    if (!form) return true;
    const confirmEl = form.querySelector("#bc-confirm-password-input");
    if (!confirmEl) return true;
    const pwEl = findPrimaryPasswordInput(form, confirmEl);
    if (!pwEl) {
      confirmEl.setCustomValidity("");
      return true;
    }
    const mismatch = String(confirmEl.value || "").length > 0 && String(pwEl.value || "") !== String(confirmEl.value || "");
    confirmEl.setCustomValidity(mismatch ? "Passwords do not match." : "");
    if (mismatch && reportIfMismatch && typeof confirmEl.reportValidity === "function") {
      confirmEl.reportValidity();
    }
    return !mismatch;
  }

  function syncAuthFormFields() {
    const forms = Array.from(document.querySelectorAll("form"));
    if (!forms.length) {
      purgeConfirmPassword(document);
      return;
    }
    forms.forEach((form) => {
      if (!isRegisterContext(form)) {
        purgeConfirmPassword(form);
        return;
      }
      const pw = findPrimaryPasswordInput(form, null);
      if (!pw || form.querySelector("#bc-confirm-password-input")) return;

      const pwRow = pw.closest(".field, .form-group, label") || pw.parentElement;
      const pwLabel = pwRow && pwRow.querySelector("label");
      const field = document.createElement("div");
      field.setAttribute("data-bc-confirm-wrap", "1");
      if (pwRow && pwRow.className) field.className = pwRow.className;

      const confirmInput = document.createElement("input");
      confirmInput.id = "bc-confirm-password-input";
      confirmInput.type = "password";
      confirmInput.required = true;
      confirmInput.autocomplete = "new-password";
      confirmInput.placeholder = "Re-type your password";
      if (pw.className) confirmInput.className = pw.className;
      confirmInput.style.cssText = pw.style.cssText || "width:100%;box-sizing:border-box;";

      const lbl = document.createElement("label");
      lbl.htmlFor = confirmInput.id;
      lbl.textContent = "Confirm Password *";
      if (pwLabel && pwLabel.className) lbl.className = pwLabel.className;

      field.style.marginTop = "12px";
      field.append(lbl, confirmInput);

      if (pwRow && pwRow.parentNode === form) pwRow.insertAdjacentElement("afterend", field);
      else if (pwRow && pwRow.parentElement) pwRow.parentElement.insertAdjacentElement("afterend", field);
      else pw.insertAdjacentElement("afterend", field);
    });
  }

  document.addEventListener("input", (e) => {
    const target = e.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (target.id === "bc-dob-input") {
      const err = document.getElementById("bc-dob-error");
      const ok = !target.value || isOver18Iso(target.value);
      if (err) err.style.display = ok ? "none" : "block";
      target.setCustomValidity(ok ? "" : "You must be at least 18 years old to register.");
    }
    const form = target.closest("form");
    if (form && (target.id === "bc-confirm-password-input" || target.name === "password" || target.type === "password")) {
      syncConfirmValidity(form, false);
    }
  });

  document.addEventListener("change", (e) => {
    const target = e.target;
    if (!(target instanceof HTMLInputElement)) return;
    const form = target.closest("form");
    if (form && (target.id === "bc-confirm-password-input" || target.name === "password" || target.type === "password")) {
      syncConfirmValidity(form, false);
    }
  });

  document.addEventListener("submit", (e) => {
    const form = e.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (!syncConfirmValidity(form, true)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);

  document.addEventListener("click", (e) => {
    const btn = e.target && e.target.closest && e.target.closest("button, [role=\"tab\"], .tab, .auth-tab");
    if (btn && /sign\s*in|log\s*in/i.test(btn.textContent || "")) {
      purgeConfirmPassword(document);
    }
    setTimeout(() => {
      syncAuthFormFields();
      document.querySelectorAll("form").forEach((f) => syncConfirmValidity(f, false));
    }, 0);
    setTimeout(() => {
      syncAuthFormFields();
      document.querySelectorAll("form").forEach((f) => syncConfirmValidity(f, false));
    }, 60);
  }, true);

  let authSyncScheduled = false;
  const authObserver = new MutationObserver(() => {
    if (authSyncScheduled) return;
    authSyncScheduled = true;
    requestAnimationFrame(() => {
      authSyncScheduled = false;
      syncAuthFormFields();
      document.querySelectorAll("form").forEach((f) => syncConfirmValidity(f, false));
    });
  });
  if (document.body) {
    authObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-selected", "aria-hidden", "hidden", "data-mode", "data-auth-mode", "data-active"]
    });
    syncAuthFormFields();
  }
