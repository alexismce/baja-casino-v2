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

function enhanceRegistrationModal() {
  const modalForm = document.querySelector("#bc-auth-form, .bc-auth-modal form");
  if (!modalForm || modalForm.querySelector("#bc-country-select")) return;

  const extra = document.createElement("div");
  extra.id = "bc-extra-reg-fields";
  extra.style.display = "grid";
  extra.style.gridTemplateColumns = "1fr 1fr";
  extra.style.gap = "8px";
  extra.style.marginTop = "8px";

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

  const terms = modalForm.querySelector("#bc-terms-checkbox")?.closest("label, div");
  if (terms && terms.parentNode) {
    terms.parentNode.insertBefore(extra, terms);
  } else {
    modalForm.appendChild(extra);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  ensurePromoCloseButtons();
  moveSoundToggleToSidebarFooter();
  setTimeout(() => {
    ensurePromoCloseButtons();
    moveSoundToggleToSidebarFooter();
    enhanceRegistrationModal();
  }, 400);
});
