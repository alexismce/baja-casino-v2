const STORAGE_KEY = "baja_last_game_id";

function getCatalogContainer() {
  return document.getElementById("game-catalog");
}

function getStageContainer() {
  return document.getElementById("game-stage");
}

function setFloorActive(active) {
  const hero = document.getElementById("welcome-hero");
  const floor = document.getElementById("lounge-floor");
  if (hero && active) hero.classList.add("is-compact");
  if (floor && active) floor.classList.add("is-active");
}

function buildGameCard(game, onSelect) {
  const card = document.createElement("article");
  card.className = "catalog-card";
  card.dataset.gameId = game.id || "";

  const title = document.createElement("h3");
  title.textContent = game.title || game.id || "Cartucho";

  const meta = document.createElement("span");
  meta.className = "catalog-meta lounge-mono";
  const category = game.category || (game.id === "poker" ? "tables" : "slots");
  const gated = Boolean(game.demoOnly) || game.enabled === false;
  meta.textContent = gated ? `${category.toUpperCase()} · VC DEMO` : `${category.toUpperCase()} · VC`;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn-secondary";
  btn.textContent = game.id === "sun-stone" && game.demoOnly ? "Vista / Gated" : "Jugar";
  btn.addEventListener("click", () => onSelect(game));

  card.append(title, meta, btn);
  return card;
}

export async function initSuiteShell() {
  const listEl = getCatalogContainer();
  if (!listEl) return;

  const searchInput = document.getElementById("catalog-search");
  const filterButtons = [...document.querySelectorAll(".filter-chip[data-filter]")];
  let activeFilter = "all";
  let games = [];

  try {
    const res = await fetch("/games/catalog.json", { credentials: "same-origin" });
    if (res.ok) {
      const payload = await res.json();
      games = Array.isArray(payload?.games) ? payload.games : [];
    }
  } catch {
    games = [];
  }

  const selectGame = (game) => {
    if (!game?.id) return;
    try { localStorage.setItem(STORAGE_KEY, game.id); } catch {}
    setFloorActive(true);

    if (window.BajaGameHost && typeof window.BajaGameHost.mount === "function") {
      window.BajaGameHost.mount(game.id);
      return;
    }

    const stage = getStageContainer();
    if (stage) {
      window.dispatchEvent(new CustomEvent("baja:select-game", { detail: { gameId: game.id, game } }));
    }
  };

  const render = () => {
    const q = (searchInput?.value || "").trim().toLowerCase();
    const filtered = games.filter((g) => {
      const cat = (g.category || (g.id === "poker" ? "tables" : "slots")).toLowerCase();
      const matchesFilter =
        activeFilter === "all" ||
        (activeFilter === "slots" && cat.includes("slot")) ||
        (activeFilter === "tables" && (cat.includes("table") || g.id === "poker")) ||
        (activeFilter === "demo" && Boolean(g.demoOnly));
      const haystack = `${g.id || ""} ${g.title || ""} ${cat}`.toLowerCase();
      return matchesFilter && (!q || haystack.includes(q));
    });

    listEl.replaceChildren();
    if (filtered.length === 0) {
      const empty = document.createElement("p");
      empty.className = "catalog-empty";
      empty.textContent = "Sin cartuchos para ese filtro.";
      listEl.appendChild(empty);
      return;
    }

    for (const g of filtered) {
      listEl.appendChild(buildGameCard(g, selectGame));
    }
  };

  for (const btn of filterButtons) {
    btn.addEventListener("click", () => {
      activeFilter = btn.dataset.filter || "all";
      for (const b of filterButtons) b.classList.toggle("is-active", b === btn);
      render();
    });
  }

  searchInput?.addEventListener("input", render);
  render();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initSuiteShell, { once: true });
} else {
  initSuiteShell();
}
