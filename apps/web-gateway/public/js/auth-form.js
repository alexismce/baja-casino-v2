function isAtLeast18(dobValue) {
  if (!dobValue) return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dobValue.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dob = new Date(Date.UTC(year, month - 1, day));
  if (
    dob.getUTCFullYear() !== year ||
    dob.getUTCMonth() !== month - 1 ||
    dob.getUTCDate() !== day
  ) {
    return false;
  }

  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  let age = todayUtc.getUTCFullYear() - year;
  const monthDiff = todayUtc.getUTCMonth() - (month - 1);
  if (monthDiff < 0 || (monthDiff === 0 && todayUtc.getUTCDate() < day)) {
    age -= 1;
  }
  return age >= 18;
}

document.addEventListener("DOMContentLoaded", () => {
  const tabs = document.querySelectorAll('[role="tab"]');
  const panels = document.querySelectorAll('[role="tabpanel"]');
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((t) => t.setAttribute("aria-selected", "false"));
      panels.forEach((p) => { p.hidden = true; });
      tab.setAttribute("aria-selected", "true");
      const targetPanel = document.getElementById(tab.getAttribute("aria-controls"));
      if (targetPanel) targetPanel.hidden = false;
    });
  });

  document.querySelectorAll(".pw-toggle").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = document.getElementById(btn.dataset.target);
      if (!input) return;
      const isHidden = input.type === "password";
      input.type = isHidden ? "text" : "password";
      btn.textContent = isHidden ? "Hide" : "Show";
      btn.setAttribute("aria-pressed", String(isHidden));
      btn.setAttribute("aria-label", isHidden ? "Hide password" : "Show password");
    });
  });

  const dobInput = document.getElementById("reg-dob");
  const dobError = document.getElementById("reg-dob-error");
  const ageTerms = document.getElementById("reg-age-terms");
  const ageError = document.getElementById("reg-age-terms-error");
  const form = document.getElementById("register-form");

  const syncDobAge = () => {
    if (!dobInput) return true;
    const ok = isAtLeast18(dobInput.value);
    dobInput.setAttribute("aria-invalid", String(!ok));
    if (dobError) {
      dobError.hidden = ok;
      dobError.textContent = ok ? "" : "You must be at least 18 years old.";
    }
    if (ageTerms && ok && !ageTerms.checked) {
      ageTerms.checked = true;
      ageTerms.dispatchEvent(new Event("change", { bubbles: true }));
    }
    return ok;
  };

  dobInput?.addEventListener("change", syncDobAge);
  dobInput?.addEventListener("input", syncDobAge);

  form?.addEventListener("submit", (e) => {
    const ageOk = syncDobAge();
    const termsOk = Boolean(ageTerms?.checked);
    if (ageError) {
      ageError.hidden = termsOk;
      ageError.textContent = termsOk ? "" : "You must confirm you are 18+ and accept the Terms & Conditions.";
    }
    if (!ageOk || !termsOk) {
      e.preventDefault();
    }
  });
});