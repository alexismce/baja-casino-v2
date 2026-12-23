export const SUITE_ROUTES = Object.freeze({
  welcome: { path: "/", page: "/index.html", mode: "vc-only", requiresAuth: false },
  lobby:   { path: "/lobby", page: "/pages/lobby.html", mode: "vc-only", requiresAuth: false },
  catalog: { path: "/catalog", page: "/pages/catalog.html", mode: "vc-only", requiresAuth: false },
  tables:  { path: "/tables", page: "/pages/tables.html", mode: "vc-only", requiresAuth: false },
  vip:     { path: "/vip", page: "/pages/vip.html", mode: "vc-only", requiresAuth: false },
  legal:   { path: "/legal", page: "/pages/legal.html", mode: "vc-only", requiresAuth: false }
});

export function mountRouteNotice(containerId, title, body) {
  const el = document.getElementById(containerId);
  if (!el) return;
  el.replaceChildren();

  const card = document.createElement("div");
  card.className = "suite-notice-card";

  const h = document.createElement("h3");
  h.textContent = title;

  const p = document.createElement("p");
  p.textContent = body;

  card.append(h, p);
  el.appendChild(card);
}

const routeKey = document.body?.dataset?.suiteRoute || "welcome";
const meta = SUITE_ROUTES[routeKey] || SUITE_ROUTES.welcome;
mountRouteNotice(
  "suite-route-mount",
  `Ruta activa: ${meta.path}`,
  "Modo créditos virtuales (VC) habilitado. Liquidación real bloqueada hasta validar jurisdicción, KYC/AML y PSP."
);
