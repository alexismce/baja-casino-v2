import { mountPageShell, renderSiteFooter } from "/core/pageShell.js";

const DEFAULT_AVATAR_URL = "/assets/images_webp/lounge_hero_artwork_1796376654223.webp";

function safeAvatarUrl(raw) {
  const val = String(raw || "").trim();
  if (!val.startsWith("/") || val.startsWith("//") || val.includes("\\")) {
    return DEFAULT_AVATAR_URL;
  }
  return val;
}

mountPageShell("profile");
renderSiteFooter();

let mode = "login";
const authCard = document.getElementById("auth-card");
const profileCard = document.getElementById("profile-card");
const form = document.getElementById("auth-form");
const editForm = document.getElementById("edit-profile-form");
const editStatus = document.getElementById("edit-status");
const tabLogin = document.getElementById("tab-login");
const tabRegister = document.getElementById("tab-register");
const displayNameWrap = document.getElementById("display-name-wrap");
const submitBtn = document.getElementById("auth-submit");
const errorEl = document.getElementById("auth-error");

function setMode(next) {
  mode = next;
  if (errorEl) errorEl.textContent = "";
  const isReg = mode === "register";
  displayNameWrap?.classList.toggle("is-hidden", !isReg);
  if (submitBtn) submitBtn.textContent = isReg ? "Create Account" : "Sign In";
  if (tabLogin) tabLogin.className = isReg ? "btn btn-secondary btn-sm" : "btn btn-primary btn-sm";
  if (tabRegister) tabRegister.className = isReg ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm";
}

function showProfile(user) {
  authCard?.classList.add("is-hidden");
  profileCard?.classList.remove("is-hidden");
  const avatarUrl = safeAvatarUrl(user.avatarUrl);
  const nameEl = document.getElementById("profile-name");
  const metaEl = document.getElementById("profile-meta");
  const bioEl = document.getElementById("profile-bio-preview");
  const avatarEl = document.getElementById("profile-avatar");
  if (nameEl) nameEl.textContent = user.displayName || user.username;
  if (metaEl) metaEl.textContent = `@${user.username} · ${(user.vipTier || "bronze").toUpperCase()} VIP`;
  if (bioEl) bioEl.textContent = user.bio || "";
  if (avatarEl) avatarEl.src = avatarUrl;

  const editName = document.getElementById("edit-display-name");
  const editBio = document.getElementById("edit-bio");
  const editAvatar = document.getElementById("edit-avatar-url");
  if (editName) editName.value = user.displayName || user.username || "";
  if (editBio) editBio.value = user.bio || "";
  if (editAvatar) editAvatar.value = avatarUrl;
}

function showAuth() {
  profileCard?.classList.add("is-hidden");
  authCard?.classList.remove("is-hidden");
}

tabLogin?.addEventListener("click", () => setMode("login"));
tabRegister?.addEventListener("click", () => setMode("register"));

form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (errorEl) errorEl.textContent = "";
  const username = document.getElementById("auth-username")?.value.trim() || "";
  const password = document.getElementById("auth-password")?.value || "";
  const displayName = document.getElementById("auth-display-name")?.value.trim() || "";
  const endpoint = mode === "register" ? "/api/auth/register" : "/api/auth/login";
  const body = mode === "register" ? { username, password, displayName } : { username, password };

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      if (errorEl) errorEl.textContent = data.message || data.error || "Authentication failed.";
      return;
    }
    showProfile(data.user);
  } catch {
    if (errorEl) errorEl.textContent = "Network error. Please try again.";
  }
});

editForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const saveBtn = document.getElementById("edit-save-btn");
  if (saveBtn) saveBtn.disabled = true;
  if (editStatus) {
    editStatus.className = "profile-status";
    editStatus.textContent = "Saving...";
  }

  const payload = {
    display_name: document.getElementById("edit-display-name")?.value.trim() || "",
    bio: document.getElementById("edit-bio")?.value.trim() || "",
    avatar_url: document.getElementById("edit-avatar-url")?.value.trim() || "",
  };

  try {
    const res = await fetch("/api/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      if (editStatus) {
        editStatus.className = "profile-status is-error";
        editStatus.textContent = data.message || data.error || "Save failed.";
      }
      return;
    }
    showProfile(data.user);
    if (editStatus) {
      editStatus.className = "profile-status is-success";
      editStatus.textContent = "Profile saved!";
    }
  } catch {
    if (editStatus) {
      editStatus.className = "profile-status is-error";
      editStatus.textContent = "Network error while saving.";
    }
  } finally {
    if (saveBtn) saveBtn.disabled = false;
  }
});

document.getElementById("btn-logout")?.addEventListener("click", async () => {
  await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
  showAuth();
});

// Check existing session on load
(async () => {
  try {
    const res = await fetch("/api/auth/me", { credentials: "same-origin" });
    if (res.ok) {
      const data = await res.json();
      if (data.ok && data.user) showProfile(data.user);
      else showAuth();
    } else {
      showAuth();
    }
  } catch {
    showAuth();
  }
})();
