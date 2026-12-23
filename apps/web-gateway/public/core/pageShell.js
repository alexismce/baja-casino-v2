const NAV_ITEMS = [
  { href: "/", label: "Home", key: "home" },
  { href: "/pages/lobby.html", label: "Lobby", key: "lobby" },
  { href: "/pages/catalog.html", label: "Catalog", key: "catalog" },
  { href: "/pages/tables.html", label: "Tables", key: "tables" },
  { href: "/pages/vip.html", label: "VIP", key: "vip" },
  { href: "/pages/legal.html", label: "Legal", key: "legal" }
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
  const pill = document.createElement("span");
  pill.className = "vc-pill";
  const dot = document.createElement("span");
  dot.className = "vc-dot";
  const txt = document.createElement("span");
  txt.textContent = "VC Mode";
  pill.append(dot, txt);
  right.append(pill);

  header.append(brand, nav, right);
  host.replaceChildren(header);
}