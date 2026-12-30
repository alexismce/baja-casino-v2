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

function buildExtraRegFields() {
  const extra = document.createElement("div");
  extra.id = "bc-extra-reg-fields";

  const country = document.createElement("select");
  country.id = "bc-country-select";
  country.name = "countryCode";
  [["MX", "Mexico (MX)"], ["US", "United States (US)"], ["OTHER", "Other"]].forEach(([val, label]) => {
    const opt = document.createElement("option");
    opt.value = val;
    opt.textContent = label;
    country.appendChild(opt);
  });

  const funds = document.createElement("select");
  funds.id = "bc-funds-select";
  funds.name = "sourceOfFunds";
  [
    ["salary", "Salary / Job"],
    ["business", "Business Income"],
    ["savings", "Savings"],
    ["investments", "Investments"],
    ["other", "Gift / Other"],
  ].forEach(([val, label]) => {
    const opt = document.createElement("option");
    opt.value = val;
    opt.textContent = label;
    funds.appendChild(opt);
  });

  const phone = document.createElement("input");
  phone.type = "tel";
  phone.name = "phone";
  phone.placeholder = "Phone / WhatsApp";

  const promo = document.createElement("input");
  promo.type = "text";
  promo.name = "promoCode";
  promo.placeholder = "Promo / Gift Card (optional)";

  extra.append(country, funds, phone, promo);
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
