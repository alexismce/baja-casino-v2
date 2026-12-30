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
