const NAV_ITEMS = [
  { href: "/", label: "★ Home", key: "home" },
  { href: "/lobby", label: "◆ Slot Games", key: "lobby" },
  { href: "/tables", label: "♠ Board Tables", key: "tables" },
  { href: "/vip", label: "VIP", key: "vip" },
  { href: "/legal", label: "Legal", key: "legal" }
];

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

  for (const item of NAV_ITEMS) {
    const a = document.createElement("a");
    a.className = item.key === activeKey ? "nav-link active" : "nav-link";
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

  const authSlot = document.createElement("div");
  authSlot.className = "topbar-auth-slot";
  authSlot.style.display = "flex";
  authSlot.style.alignItems = "center";
  authSlot.style.gap = "8px";
  right.append(authSlot);

  header.append(brand, nav, right);
  host.replaceChildren(header);

  hydrateTopbarAuth(authSlot);
}

function renderLoggedOut(container) {
  const signIn = document.createElement("a");
  signIn.href = "/profile";
  signIn.className = "btn btn-secondary btn-sm";
  signIn.textContent = "Sign In";

  const join = document.createElement("a");
  join.href = "/profile";
  join.className = "btn btn-primary btn-sm";
  join.textContent = "Join";

  container.replaceChildren(signIn, join);
}

function renderLoggedIn(container, user, balanceVC) {
  const avatar = document.createElement("img");
  avatar.src = user.avatarUrl || "/assets/images_webp/lounge_hero_artwork_1796376654223.webp";
  avatar.alt = user.displayName || user.username || "Player";
  avatar.style.width = "28px";
  avatar.style.height = "28px";
  avatar.style.borderRadius = "50%";
  avatar.style.objectFit = "cover";
  avatar.style.border = "1px solid var(--color-border-gold, #f5c451)";

  const vcBadge = document.createElement("span");
  vcBadge.className = "vc-pill";
  vcBadge.style.fontVariantNumeric = "tabular-nums";
  vcBadge.textContent = `${Number(balanceVC ?? 0).toLocaleString()} VC`;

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
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    } finally {
      window.location.href = "/";
    }
  });

  container.replaceChildren(avatar, vcBadge, profileLink, signOutBtn);
}

async function hydrateTopbarAuth(container) {
  try {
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

    let balanceVC = 0;
    try {
      const walletRes = await fetch("/api/wallet", { credentials: "same-origin" });
      if (walletRes.ok) {
        const wallet = await walletRes.json();
        balanceVC = wallet.balanceVC ?? wallet.balance ?? 0;
      }
    } catch {
      balanceVC = 0;
    }

    renderLoggedIn(container, meData.user, balanceVC);
  } catch {
    renderLoggedOut(container);
  }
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